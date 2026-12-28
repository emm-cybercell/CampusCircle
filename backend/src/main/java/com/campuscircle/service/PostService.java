package com.campuscircle.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.campuscircle.common.BizException;
import com.campuscircle.common.PageResult;
import com.campuscircle.common.UserContext;
import com.campuscircle.dto.post.FeedQuery;
import com.campuscircle.dto.post.MediaItem;
import com.campuscircle.dto.post.PostCreateRequest;
import com.campuscircle.dto.post.PostUpdateRequest;
import com.campuscircle.dto.post.PostVO;
import com.campuscircle.dto.user.UserVO;
import com.campuscircle.entity.LikeRecord;
import com.campuscircle.entity.Post;
import com.campuscircle.entity.PostMedia;
import com.campuscircle.entity.Rating;
import com.campuscircle.entity.User;
import com.campuscircle.mapper.LikeRecordMapper;
import com.campuscircle.mapper.PostMapper;
import com.campuscircle.mapper.PostMediaMapper;
import com.campuscircle.mapper.RatingMapper;
import com.campuscircle.mapper.UserMapper;
import com.campuscircle.security.UrlSanitizer;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.util.StringUtils;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class PostService {

    private static final BigDecimal REVIEW_RISK = new BigDecimal("0.60");
    private static final String STATUS_PUBLISHED = "PUBLISHED";
    private static final String STATUS_PENDING = "PENDING";

    private final PostMapper postMapper;
    private final PostMediaMapper postMediaMapper;
    private final UserMapper userMapper;
    private final LikeRecordMapper likeRecordMapper;
    private final RatingMapper ratingMapper;
    private final TagService tagService;
    private final SensitiveWordService sensitiveWordService;
    private final AiService aiService;

    @Transactional
    public PostVO create(Long userId, PostCreateRequest request) {
        String content = normalize(request.getContent());
        List<MediaItem> media = request.getMedia() == null ? List.of() : request.getMedia();
        validateMedia(media);
        List<String> tags = tagService.clean(request.getTags());
        if (content.isEmpty() && media.isEmpty()) {
            throw new BizException("写点什么，或者配一张图吧");
        }

        Post post = new Post();
        post.setUserId(userId);
        post.setContent(content);
        post.setStatus(STATUS_PUBLISHED);
        post.setVisibility("PUBLIC");
        post.setDfaLevel("NONE");
        post.setAppealStatus("NONE");
        post.setAppealCount(0);
        post.setDeletedByAdmin(0);
        post.setRiskScore(BigDecimal.ZERO);
        post.setLikeCount(0);
        post.setCommentCount(0);
        post.setRatingSum(0);
        post.setRatingCount(0);
        post.setCreatedAt(LocalDateTime.now());
        post.setUpdatedAt(LocalDateTime.now());
        applySensitiveScan(post, content);

        postMapper.insert(post);
        saveMedia(post.getId(), media);
        tagService.attach(post.getId(), tags);

        if (STATUS_PUBLISHED.equals(post.getStatus()) && !content.isEmpty()) {
            triggerModeration(post.getId(), content);
        }
        return detail(post.getId(), userId);
    }

    public PageResult<PostVO> feed(FeedQuery query, Long viewerId) {
        LocalDateTime from = query.getDateFrom() == null ? null : query.getDateFrom().atStartOfDay();
        LocalDateTime to = query.getDateTo() == null ? null : query.getDateTo().plusDays(1).atStartOfDay();
        Page<Post> page = new Page<>(query.safePage(), query.safeSize());
        String kw = UrlSanitizer.escapeLike(trimToNull(query.getKeyword()));
        IPage<Post> result = postMapper.selectFeed(page, query.getTagId(), kw, from, to);
        return PageResult.of(assemble(result.getRecords(), viewerId), result.getTotal(), query.safePage(), query.safeSize());
    }

    public PageResult<PostVO> myPosts(Long userId, int page, int size) {
        Page<Post> p = new Page<>(Math.max(page, 1), Math.min(Math.max(size, 1), 50));
        IPage<Post> result = postMapper.selectMine(p, userId);
        return PageResult.of(assemble(result.getRecords(), userId), result.getTotal(), (int) p.getCurrent(), (int) p.getSize());
    }

    public PostVO detail(Long postId, Long viewerId) {
        Post post = requirePost(postId);
        boolean owner = viewerId != null && post.getUserId().equals(viewerId);
        boolean admin = UserContext.isAdmin();
        boolean isPrivate = "PRIVATE".equalsIgnoreCase(post.getVisibility());
        if ((!STATUS_PUBLISHED.equals(post.getStatus()) || isPrivate) && !owner && !admin) {
            throw BizException.notFound("动态不存在或无权查看");
        }
        if (!owner && !admin) {
            User author = userMapper.selectById(post.getUserId());
            if (author == null || author.getStatus() == null || author.getStatus() != 1) {
                throw BizException.notFound("动态不存在或无权查看");
            }
        }
        return assemble(List.of(post), viewerId).get(0);
    }

    @Transactional
    public PostVO update(Long postId, Long userId, PostUpdateRequest request) {
        Post post = requirePost(postId);
        if (!post.getUserId().equals(userId)) {
            throw BizException.forbidden("只能编辑自己的动态");
        }
        if ("REJECTED".equals(post.getStatus()) || "PENDING".equals(post.getAppealStatus())) {
            throw new BizException("未通过审核或申诉中的动态不可直接编辑，请提交申诉");
        }
        String content = request.getContent() == null ? post.getContent() : normalize(request.getContent());
        List<MediaItem> media = request.getMedia();
        if (media != null) {
            validateMedia(media);
        }
        List<String> tags = request.getTags() == null ? null : tagService.clean(request.getTags());

        boolean hasMedia = media != null ? !media.isEmpty()
                : postMediaMapper.selectCount(new LambdaQueryWrapper<PostMedia>().eq(PostMedia::getPostId, postId)) > 0;
        if (content.isEmpty() && !hasMedia) {
            throw new BizException("正文和媒体不能同时为空");
        }

        // 若原帖本就在人工待审队列，保持 PENDING 不允许通过编辑自行放行
        post.setStatus(STATUS_PENDING.equals(post.getStatus()) ? STATUS_PENDING : STATUS_PUBLISHED);
        post.setRiskScore(BigDecimal.ZERO);
        post.setReviewNote(null);
        post.setDfaLevel("NONE");
        applySensitiveScan(post, content);

        postMapper.update(null, new LambdaUpdateWrapper<Post>()
                .eq(Post::getId, postId)
                .set(Post::getContent, content)
                .set(Post::getStatus, post.getStatus())
                .set(Post::getDfaLevel, post.getDfaLevel())
                .set(Post::getRiskScore, post.getRiskScore())
                .set(Post::getReviewNote, post.getReviewNote())
                .set(Post::getUpdatedAt, LocalDateTime.now()));

        if (media != null) {
            postMediaMapper.delete(new LambdaQueryWrapper<PostMedia>().eq(PostMedia::getPostId, postId));
            saveMedia(postId, media);
        }
        if (tags != null) {
            tagService.clear(postId);
            tagService.attach(postId, tags);
        }
        if (STATUS_PUBLISHED.equals(post.getStatus()) && !content.isEmpty()) {
            triggerModeration(postId, content);
        }
        return detail(postId, userId);
    }

    @Transactional
    public void delete(Long postId, Long userId) {
        Post post = requirePost(postId);
        if (!post.getUserId().equals(userId)) {
            throw BizException.forbidden("只能删除自己的动态");
        }
        int updated = postMapper.softDeleteByAuthor(postId, userId);
        if (updated == 0) {
            throw BizException.notFound("动态不存在或已删除");
        }
    }

    public List<PostVO> toVOList(List<Post> posts, Long viewerId) {
        return assemble(posts, viewerId);
    }

    private List<PostVO> assemble(List<Post> posts, Long viewerId) {
        if (posts == null || posts.isEmpty()) {
            return List.of();
        }
        List<Long> postIds = posts.stream().map(Post::getId).toList();
        Set<Long> authorIds = posts.stream().map(Post::getUserId).collect(Collectors.toCollection(LinkedHashSet::new));
        Map<Long, User> authors = userMapper.selectBatchIds(authorIds).stream()
                .collect(Collectors.toMap(User::getId, u -> u, (a, b) -> a, LinkedHashMap::new));

        Map<Long, List<MediaItem>> mediaMap = new LinkedHashMap<>();
        postMediaMapper.selectList(new LambdaQueryWrapper<PostMedia>()
                        .in(PostMedia::getPostId, postIds)
                        .orderByAsc(PostMedia::getSortNo)
                        .orderByAsc(PostMedia::getId))
                .forEach(m -> mediaMap.computeIfAbsent(m.getPostId(), k -> new ArrayList<>()).add(toMediaItem(m)));

        Map<Long, List<String>> tagNames = tagService.namesByPosts(postIds);

        Set<Long> liked = new LinkedHashSet<>();
        Map<Long, Integer> myScores = new LinkedHashMap<>();
        if (viewerId != null) {
            likeRecordMapper.selectList(new LambdaQueryWrapper<LikeRecord>()
                            .eq(LikeRecord::getUserId, viewerId)
                            .in(LikeRecord::getPostId, postIds))
                    .forEach(like -> liked.add(like.getPostId()));
            ratingMapper.selectList(new LambdaQueryWrapper<Rating>()
                            .eq(Rating::getUserId, viewerId)
                            .in(Rating::getPostId, postIds))
                    .forEach(rating -> myScores.put(rating.getPostId(), rating.getScore()));
        }

        List<PostVO> result = new ArrayList<>(posts.size());
        boolean admin = UserContext.isAdmin();
        for (Post post : posts) {
            boolean canSeeReview = admin || (viewerId != null && post.getUserId().equals(viewerId));
            int ratingCount = post.getRatingCount() == null ? 0 : post.getRatingCount();
            int ratingSum = post.getRatingSum() == null ? 0 : post.getRatingSum();
            double avg = ratingCount == 0 ? 0
                    : Math.round(ratingSum * 10.0 / ratingCount) / 10.0;
            result.add(new PostVO(
                    post.getId(),
                    UserVO.from(authors.get(post.getUserId())),
                    post.getContent(),
                    post.getStatus(),
                    canSeeReview && post.getRiskScore() != null ? post.getRiskScore().doubleValue() : null,
                    canSeeReview ? post.getReviewNote() : null,
                    post.getLikeCount() == null ? 0 : post.getLikeCount(),
                    post.getCommentCount() == null ? 0 : post.getCommentCount(),
                    avg,
                    ratingCount,
                    liked.contains(post.getId()),
                    myScores.get(post.getId()),
                    tagNames.getOrDefault(post.getId(), List.of()),
                    mediaMap.getOrDefault(post.getId(), List.of()),
                    post.getCreatedAt(),
                    post.getUpdatedAt()));
        }
        return result;
    }

    private void triggerModeration(Long postId, String content) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    aiService.moderateAsync(postId, content);
                }
            });
        } else {
            aiService.moderateAsync(postId, content);
        }
    }

    private void applySensitiveScan(Post post, String content) {
        SensitiveWordService.Scan scan = sensitiveWordService.scan(content);
        if (scan.worst() == null) {
            return;
        }
        String words = scan.hits().stream()
                .map(SensitiveWordService.Hit::word)
                .limit(3)
                .collect(Collectors.joining("、"));
        switch (scan.worst()) {
            case BLOCK -> {
                post.setDfaLevel("BLOCK");
                throw new BizException(42201, "内容包含违规敏感词（" + words + "），已被拦截");
            }
            case REVIEW -> {
                post.setStatus(STATUS_PENDING);
                post.setDfaLevel("DOWNGRADE");
                post.setRiskScore(REVIEW_RISK);
                post.setReviewNote("命中待复核词：" + words);
            }
            case TIP -> {
                post.setDfaLevel("HINT");
                post.setReviewNote("命中提示词：" + words);
            }
        }
    }

    private void saveMedia(Long postId, List<MediaItem> media) {
        int sort = 0;
        for (MediaItem item : media) {
            PostMedia entity = new PostMedia();
            entity.setPostId(postId);
            entity.setMediaType(item.getMediaType());
            entity.setUrl(UrlSanitizer.normalizeUploadUrl(item.getUrl()));
            entity.setCoverUrl(item.getCoverUrl() == null || item.getCoverUrl().isBlank()
                    ? null : UrlSanitizer.normalizeUploadUrl(item.getCoverUrl()));
            entity.setDurationS(item.getDurationS());
            entity.setWidth(item.getWidth());
            entity.setHeight(item.getHeight());
            entity.setSizeBytes(item.getSizeBytes());
            entity.setSortNo(sort++);
            entity.setCreatedAt(LocalDateTime.now());
            postMediaMapper.insert(entity);
        }
    }

    private void validateMedia(List<MediaItem> media) {
        if (media.size() > 9) {
            throw new BizException("最多上传 9 张图片");
        }
        long videos = media.stream().filter(item -> "VIDEO".equals(item.getMediaType())).count();
        if (videos > 0 && media.size() > 1) {
            throw new BizException("视频动态仅支持 1 个视频");
        }
        for (MediaItem item : media) {
            if (UrlSanitizer.normalizeUploadUrl(item.getUrl()) == null) {
                throw new BizException("请先通过上传接口获取合法媒体地址");
            }
            if (item.getCoverUrl() != null && !item.getCoverUrl().isBlank()
                    && UrlSanitizer.normalizeUploadUrl(item.getCoverUrl()) == null) {
                throw new BizException("视频封面地址不合法");
            }
        }
    }

    private Post requirePost(Long postId) {
        Post post = postMapper.selectById(postId);
        if (post == null || post.getDeletedAt() != null) {
            throw BizException.notFound("动态不存在或已删除");
        }
        return post;
    }

    private MediaItem toMediaItem(PostMedia entity) {
        MediaItem item = new MediaItem();
        item.setMediaType(entity.getMediaType());
        item.setUrl(entity.getUrl());
        item.setCoverUrl(entity.getCoverUrl());
        item.setDurationS(entity.getDurationS());
        item.setWidth(entity.getWidth());
        item.setHeight(entity.getHeight());
        item.setSizeBytes(entity.getSizeBytes());
        return item;
    }

    private String normalize(String value) {
        return value == null ? "" : value.trim();
    }

    private String trimToNull(String value) {
        if (!StringUtils.hasText(value)) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.length() > 50 ? trimmed.substring(0, 50) : trimmed;
    }
}
