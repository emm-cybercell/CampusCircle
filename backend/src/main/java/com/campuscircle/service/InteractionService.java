package com.campuscircle.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.campuscircle.common.BizException;
import com.campuscircle.common.UserContext;
import com.campuscircle.dto.comment.CommentCreateRequest;
import com.campuscircle.dto.comment.CommentVO;
import com.campuscircle.dto.interaction.LikeResult;
import com.campuscircle.dto.interaction.RatingResult;
import com.campuscircle.dto.user.UserVO;
import com.campuscircle.entity.Comment;
import com.campuscircle.entity.LikeRecord;
import com.campuscircle.entity.Post;
import com.campuscircle.entity.Rating;
import com.campuscircle.entity.User;
import com.campuscircle.mapper.CommentMapper;
import com.campuscircle.mapper.LikeRecordMapper;
import com.campuscircle.mapper.PostMapper;
import com.campuscircle.mapper.RatingMapper;
import com.campuscircle.mapper.UserMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class InteractionService {

    private final PostMapper postMapper;
    private final LikeRecordMapper likeRecordMapper;
    private final RatingMapper ratingMapper;
    private final CommentMapper commentMapper;
    private final UserMapper userMapper;
    private final SensitiveWordService sensitiveWordService;

    @Transactional
    public LikeResult toggleLike(Long postId, Long userId) {
        requireVisibleForUser(postId, userId);
        LikeRecord existing = likeRecordMapper.selectOne(new LambdaQueryWrapper<LikeRecord>()
                .eq(LikeRecord::getPostId, postId)
                .eq(LikeRecord::getUserId, userId));
        if (existing != null) {
            int deleted = likeRecordMapper.deleteById(existing.getId());
            if (deleted > 0) {
                postMapper.updateLikeCount(postId, -1);
            }
            Post fresh = postMapper.selectById(postId);
            return new LikeResult(false, fresh.getLikeCount() == null ? 0 : fresh.getLikeCount());
        }
        try {
            LikeRecord record = new LikeRecord();
            record.setPostId(postId);
            record.setUserId(userId);
            record.setCreatedAt(LocalDateTime.now());
            likeRecordMapper.insert(record);
            postMapper.updateLikeCount(postId, 1);
        } catch (DuplicateKeyException ignored) {
        }
        Post fresh = postMapper.selectById(postId);
        return new LikeResult(true, fresh.getLikeCount() == null ? 0 : fresh.getLikeCount());
    }

    @Transactional
    public RatingResult rate(Long postId, Long userId, int score) {
        requireVisibleForUser(postId, userId);
        Rating existing = ratingMapper.selectOne(new LambdaQueryWrapper<Rating>()
                .eq(Rating::getPostId, postId)
                .eq(Rating::getUserId, userId));
        int deltaSum = 0;
        int deltaCount = 0;
        if (existing == null) {
            Rating rating = new Rating();
            rating.setPostId(postId);
            rating.setUserId(userId);
            rating.setScore(score);
            rating.setCreatedAt(LocalDateTime.now());
            rating.setUpdatedAt(LocalDateTime.now());
            try {
                ratingMapper.insert(rating);
                deltaSum = score;
                deltaCount = 1;
            } catch (DuplicateKeyException e) {
                Rating raced = ratingMapper.selectOne(new LambdaQueryWrapper<Rating>()
                        .eq(Rating::getPostId, postId)
                        .eq(Rating::getUserId, userId));
                if (raced != null && raced.getScore() != score) {
                    deltaSum = score - raced.getScore();
                    raced.setScore(score);
                    raced.setUpdatedAt(LocalDateTime.now());
                    ratingMapper.updateById(raced);
                }
            }
        } else {
            deltaSum = score - existing.getScore();
            if (deltaSum != 0) {
                existing.setScore(score);
                existing.setUpdatedAt(LocalDateTime.now());
                ratingMapper.updateById(existing);
            }
        }
        if (deltaSum != 0 || deltaCount != 0) {
            postMapper.updateRating(postId, deltaSum, deltaCount);
        }
        Post post = postMapper.selectById(postId);
        int count = post.getRatingCount() == null ? 0 : post.getRatingCount();
        int sum = post.getRatingSum() == null ? 0 : post.getRatingSum();
        double avg = count == 0 ? 0 : Math.round(sum * 10.0 / count) / 10.0;
        return new RatingResult(avg, count, score);
    }

    @Transactional
    public CommentVO comment(Long postId, Long userId, CommentCreateRequest request) {
        requireVisibleForUser(postId, userId);
        String content = request.getContent().trim();
        SensitiveWordService.Scan scan = sensitiveWordService.scan(content);
        if (scan.worst() == SensitiveWordService.Level.BLOCK || scan.worst() == SensitiveWordService.Level.REVIEW) {
            throw new BizException("评论包含敏感内容，请修改后再发");
        }
        long parentId = request.getParentId() == null ? 0L : request.getParentId();
        if (parentId > 0) {
            Comment parent = commentMapper.selectById(parentId);
            if (parent == null || parent.getDeletedAt() != null || !parent.getPostId().equals(postId)) {
                throw new BizException("回复的评论不存在");
            }
            if (parent.getParentId() != null && parent.getParentId() != 0) {
                throw new BizException("只支持两级评论");
            }
        }

        Comment comment = new Comment();
        comment.setPostId(postId);
        comment.setUserId(userId);
        comment.setParentId(parentId);
        comment.setContent(content);
        comment.setStatus(1);
        comment.setCreatedAt(LocalDateTime.now());
        commentMapper.insert(comment);
        postMapper.updateCommentCount(postId, 1);

        User author = userMapper.selectById(userId);
        return new CommentVO(comment.getId(), UserVO.from(author), content, parentId,
                comment.getCreatedAt(), new ArrayList<>());
    }

    public List<CommentVO> comments(Long postId) {
        Long viewerId = UserContext.get() == null ? null : UserContext.get().id();
        Post post = postMapper.selectById(postId);
        if (post == null || post.getDeletedAt() != null) {
            throw BizException.notFound("动态不存在或已删除");
        }
        boolean owner = viewerId != null && post.getUserId().equals(viewerId);
        boolean admin = UserContext.isAdmin();
        boolean isPrivate = "PRIVATE".equalsIgnoreCase(post.getVisibility());
        if ((!"PUBLISHED".equals(post.getStatus()) || isPrivate) && !owner && !admin) {
            throw BizException.notFound("动态不存在或无权查看");
        }
        List<Comment> list = commentMapper.selectList(new LambdaQueryWrapper<Comment>()
                .eq(Comment::getPostId, postId)
                .eq(Comment::getStatus, 1)
                .isNull(Comment::getDeletedAt)
                .orderByAsc(Comment::getCreatedAt)
                .orderByAsc(Comment::getId));
        if (list.isEmpty()) {
            return List.of();
        }
        Map<Long, User> users = userMapper.selectBatchIds(
                        list.stream().map(Comment::getUserId).collect(Collectors.toSet()))
                .stream().collect(Collectors.toMap(User::getId, u -> u));

        Map<Long, CommentVO> roots = new LinkedHashMap<>();
        for (Comment item : list) {
            if (item.getParentId() == null || item.getParentId() == 0) {
                roots.put(item.getId(), new CommentVO(item.getId(), UserVO.from(users.get(item.getUserId())),
                        item.getContent(), 0L, item.getCreatedAt(), new ArrayList<>()));
            }
        }
        for (Comment item : list) {
            if (item.getParentId() != null && item.getParentId() != 0) {
                CommentVO root = roots.get(item.getParentId());
                if (root != null) {
                    root.replies().add(new CommentVO(item.getId(), UserVO.from(users.get(item.getUserId())),
                            item.getContent(), item.getParentId(), item.getCreatedAt(), new ArrayList<>()));
                }
            }
        }
        return new ArrayList<>(roots.values());
    }

    @Transactional
    public void deleteComment(Long commentId, Long userId) {
        Comment comment = commentMapper.selectById(commentId);
        if (comment == null || comment.getDeletedAt() != null) {
            throw BizException.notFound("评论不存在或已删除");
        }
        if (!comment.getUserId().equals(userId) && !UserContext.isAdmin()) {
            throw BizException.forbidden("只能删除自己的评论");
        }
        LocalDateTime now = LocalDateTime.now();
        int updated = commentMapper.update(null, new LambdaUpdateWrapper<Comment>()
                .eq(Comment::getId, commentId)
                .isNull(Comment::getDeletedAt)
                .set(Comment::getStatus, 0)
                .set(Comment::getDeletedAt, now));
        if (updated == 0) {
            return;
        }
        int childDeleted = 0;
        if (comment.getParentId() == null || comment.getParentId() == 0) {
            childDeleted = commentMapper.update(null, new LambdaUpdateWrapper<Comment>()
                    .eq(Comment::getParentId, commentId)
                    .isNull(Comment::getDeletedAt)
                    .set(Comment::getStatus, 0)
                    .set(Comment::getDeletedAt, now));
        }
        postMapper.updateCommentCount(comment.getPostId(), -(updated + childDeleted));
    }

    private Post requireVisibleForUser(Long postId, Long userId) {
        Post post = postMapper.selectById(postId);
        if (post == null || post.getDeletedAt() != null || !"PUBLISHED".equals(post.getStatus())) {
            throw BizException.notFound("动态不存在或仍在审核中");
        }
        boolean owner = userId != null && post.getUserId().equals(userId);
        if ("PRIVATE".equalsIgnoreCase(post.getVisibility()) && !owner) {
            throw BizException.notFound("动态不存在或无权互动");
        }
        if (!owner) {
            User author = userMapper.selectById(post.getUserId());
            if (author == null || author.getStatus() == null || author.getStatus() != 1) {
                throw BizException.notFound("动态不存在或暂不可互动");
            }
        }
        return post;
    }
}
