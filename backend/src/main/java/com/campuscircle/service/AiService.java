package com.campuscircle.service;

import com.campuscircle.common.BizException;
import com.campuscircle.config.AiProperties;
import com.campuscircle.dto.ai.AiRewriteRequest;
import com.campuscircle.dto.ai.AiRewriteResponse;
import com.campuscircle.dto.ai.AiTagsRequest;
import com.campuscircle.dto.ai.AiTagsResponse;
import com.campuscircle.entity.Post;
import com.campuscircle.mapper.PostMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.Optional;

@Slf4j
@Service
@RequiredArgsConstructor
public class AiService {

    private final AiGateway aiGateway;
    private final AiProperties aiProperties;
    private final PostMapper postMapper;
    private final TagService tagService;

    public AiRewriteResponse rewrite(AiRewriteRequest request) {
        Optional<String> rewritten = aiGateway.rewrite(request.getText().trim(), request.getTone());
        return rewritten
                .map(text -> new AiRewriteResponse(text, false))
                .orElseGet(() -> new AiRewriteResponse(request.getText().trim(), true));
    }

    public AiTagsResponse suggestTags(Long userId, AiTagsRequest request) {
        if (!StringUtils.hasText(request.getContent()) && !StringUtils.hasText(request.getImageDesc())) {
            throw new BizException("写点内容或补充图片描述，AI 才有依据打标签");
        }
        List<String> fallback = userId == null ? List.of() : tagService.historyTags(userId, 3);
        Optional<List<String>> generated = aiGateway.suggestTags(request.getContent(), request.getImageDesc());
        if (generated.isPresent()) {
            List<String> tags = tagService.clean(generated.get());
            if (!tags.isEmpty()) {
                return new AiTagsResponse(tags, false);
            }
        }
        List<String> tags = fallback.isEmpty() ? List.of("校园生活") : fallback;
        return new AiTagsResponse(tags, true);
    }

    /**
     * 异步语义审核：绝不覆盖人工已审核（含人工通过/驳回）或已删除的帖子。
     */
    @Async("aiExecutor")
    public void moderateAsync(Long postId, String content) {
        if (!aiProperties.configured() || !StringUtils.hasText(content)) {
            return;
        }
        Optional<AiGateway.Moderation> result = aiGateway.moderate(content);
        if (result.isEmpty()) {
            return;
        }
        try {
            Post post = postMapper.selectById(postId);
            if (post == null || post.getDeletedAt() != null || "REJECTED".equals(post.getStatus())) {
                return;
            }
            // 若已由人工审核备注标记过，不再被异步 AI 覆盖
            if (post.getReviewNote() != null && post.getReviewNote().startsWith("[人工]")) {
                return;
            }
            AiGateway.Moderation moderation = result.get();
            BigDecimal score = BigDecimal.valueOf(moderation.score()).setScale(2, RoundingMode.HALF_UP);
            String reason = moderation.reason() == null || moderation.reason().isBlank()
                    ? "模型未给出理由" : moderation.reason();
            if (score.compareTo(new BigDecimal("0.80")) >= 0) {
                postMapper.updateReviewStateIfNotHuman(postId, "PENDING", score, "AI 语义审核命中高风险：" + reason);
            } else if (score.compareTo(new BigDecimal("0.40")) >= 0) {
                postMapper.updateReviewStateIfNotHuman(postId, post.getStatus(), score, "AI 建议人工复核：" + reason);
            }
        } catch (Exception e) {
            log.warn("AI 审核结果落库失败，postId={}：{}", postId, e.getMessage());
        }
    }
}
