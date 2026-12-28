package com.campuscircle.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.campuscircle.common.BizException;
import com.campuscircle.common.PageResult;
import com.campuscircle.dto.admin.AuditLogVO;
import com.campuscircle.dto.admin.ReviewRequest;
import com.campuscircle.dto.admin.TrendPointVO;
import com.campuscircle.dto.auth.LoginRequest;
import com.campuscircle.dto.auth.LoginResponse;
import com.campuscircle.dto.auth.PasswordChangeRequest;
import com.campuscircle.dto.post.PostVO;
import com.campuscircle.dto.user.UserVO;
import com.campuscircle.entity.AuditLog;
import com.campuscircle.entity.Comment;
import com.campuscircle.entity.Post;
import com.campuscircle.entity.Tag;
import com.campuscircle.entity.User;
import com.campuscircle.mapper.AuditLogMapper;
import com.campuscircle.mapper.CommentMapper;
import com.campuscircle.mapper.PostMapper;
import com.campuscircle.mapper.TagMapper;
import com.campuscircle.mapper.UserMapper;
import com.campuscircle.security.UrlSanitizer;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.math.BigDecimal;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class AdminService {

    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("MM-dd");
    private static final DateTimeFormatter FULL_FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");
    private static final String TEMP_PWD_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
    private static final SecureRandom RANDOM = new SecureRandom();

    private final UserMapper userMapper;
    private final PostMapper postMapper;
    private final CommentMapper commentMapper;
    private final AuditLogMapper auditLogMapper;
    private final TagMapper tagMapper;
    private final AuthService authService;
    private final PostService postService;
    private final AuditService auditService;
    private final PasswordEncoder passwordEncoder;
    private final JdbcTemplate jdbcTemplate;

    public LoginResponse login(LoginRequest request) {
        return authService.login(request, true);
    }

    public UserVO me(Long adminId) {
        return UserVO.from(authService.load(adminId));
    }

    @Transactional
    public LoginResponse changePassword(Long adminId, PasswordChangeRequest request) {
        LoginResponse resp = authService.changePassword(adminId, request);
        auditService.record(adminId, "USER", adminId, "ADMIN_CHANGE_PWD", "管理员更新登录密码", null, null);
        return resp;
    }

    @Transactional
    public void logout(Long adminId) {
        authService.logout(adminId);
    }

    // ---------------- Users ----------------
    public PageResult<Map<String, Object>> users(int page, int size, String keyword, Integer status) {
        Page<User> p = new Page<>(Math.max(page, 1), Math.min(Math.max(size, 1), 50));
        LambdaQueryWrapper<User> wrapper = new LambdaQueryWrapper<User>().orderByDesc(User::getCreatedAt);
        if (status != null && (status == 0 || status == 1)) {
            wrapper.eq(User::getStatus, status);
        }
        if (StringUtils.hasText(keyword)) {
            String k = keyword.trim();
            wrapper.and(w -> w.like(User::getUsername, k)
                    .or().like(User::getStudentNo, k)
                    .or().like(User::getNickname, k));
        }
        IPage<User> result = userMapper.selectPage(p, wrapper);
        List<Map<String, Object>> list = result.getRecords().stream().map(this::toAdminUserRow).toList();
        return PageResult.of(list, result.getTotal(), (int) p.getCurrent(), (int) p.getSize());
    }

    @Transactional
    public Map<String, Object> createUser(Long adminId, Map<String, Object> body) {
        String username = body.get("username") == null ? "" : String.valueOf(body.get("username")).trim();
        String nickname = body.get("nickname") == null ? "" : String.valueOf(body.get("nickname")).trim();
        String className = body.get("className") == null ? "" : String.valueOf(body.get("className")).trim();
        String rawPwd = body.get("password") == null ? "" : String.valueOf(body.get("password")).trim();
        if (!username.matches("[A-Za-z0-9_-]{4,32}")) {
            throw new BizException("账号需为 4–32 位字母、数字、下划线或短横线");
        }
        if (nickname.isEmpty() || nickname.length() > 20) {
            throw new BizException("昵称长度需为 1–20 个字符");
        }
        Long dup = userMapper.selectCount(new LambdaQueryWrapper<User>()
                .eq(User::getUsername, username).or().eq(User::getStudentNo, username));
        if (dup != null && dup > 0) {
            throw new BizException("该账号或学号已存在");
        }
        boolean generated = rawPwd.isEmpty();
        String finalPwd = generated ? generateTempPassword(12) : rawPwd;
        if (finalPwd.length() < 8 || finalPwd.length() > 32) {
            throw new BizException("初始密码需为 8–32 位");
        }

        User u = new User();
        u.setUsername(username);
        u.setStudentNo(username);
        u.setPasswordHash(passwordEncoder.encode(finalPwd));
        u.setNickname(nickname);
        u.setClassName(className.isEmpty() ? "校园社区" : className);
        u.setBio("");
        u.setRole("USER");
        u.setStatus(1);
        u.setMustChangePwd(1);
        u.setTokenVersion(1);
        u.setCreatedAt(LocalDateTime.now());
        u.setUpdatedAt(LocalDateTime.now());
        userMapper.insert(u);

        auditService.record(adminId, "USER", u.getId(), "CREATE_USER", "管理员开户：" + username, null, "1");
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("user", toAdminUserRow(u));
        out.put("tempPassword", finalPwd);
        return out;
    }

    @Transactional
    public Map<String, Object> updateUserStatus(Long adminId, Long targetId, int status) {
        User target = userMapper.selectById(targetId);
        if (target == null) {
            throw BizException.notFound("用户不存在");
        }
        if (target.getId().equals(adminId)) {
            throw new BizException("不能修改自己的账号状态");
        }
        if ("ADMIN".equals(target.getRole())) {
            throw new BizException("不能操作管理员账号");
        }
        String before = String.valueOf(target.getStatus());
        LambdaUpdateWrapper<User> uw = new LambdaUpdateWrapper<User>()
                .eq(User::getId, targetId)
                .set(User::getStatus, status)
                .set(User::getUpdatedAt, LocalDateTime.now());
        if (status == 0) {
            uw.setSql("token_version = token_version + 1");
        }
        userMapper.update(null, uw);
        auditService.record(adminId, "USER", targetId, status == 1 ? "ENABLE_USER" : "DISABLE_USER",
                status == 0 ? "管理员禁用并吊销旧令牌" : "管理员恢复启用", before, String.valueOf(status));
        return toAdminUserRow(userMapper.selectById(targetId));
    }

    @Transactional
    public Map<String, Object> resetUserPassword(Long adminId, Long targetId) {
        User target = userMapper.selectById(targetId);
        if (target == null) {
            throw BizException.notFound("用户不存在");
        }
        if ("ADMIN".equals(target.getRole())) {
            throw new BizException("不能重置其他管理员密码");
        }
        String tempPwd = generateTempPassword(12);
        userMapper.update(null, new LambdaUpdateWrapper<User>()
                .eq(User::getId, targetId)
                .set(User::getPasswordHash, passwordEncoder.encode(tempPwd))
                .set(User::getMustChangePwd, 1)
                .setSql("token_version = token_version + 1")
                .set(User::getUpdatedAt, LocalDateTime.now()));
        auditService.record(adminId, "USER", targetId, "RESET_PASSWORD", "重置密码并强制首次登录改密", null, null);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("userId", targetId);
        out.put("username", target.getUsername());
        out.put("tempPassword", tempPwd);
        return out;
    }

    private Map<String, Object> toAdminUserRow(User u) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", u.getId());
        m.put("username", u.getUsername());
        m.put("studentNo", u.getStudentNo());
        m.put("nickname", u.getNickname());
        m.put("className", u.getClassName());
        m.put("avatarUrl", u.getAvatarUrl());
        m.put("bio", u.getBio());
        m.put("role", u.getRole());
        m.put("status", u.getStatus());
        m.put("mustChangePwd", u.getMustChangePwd() != null && u.getMustChangePwd() == 1);
        m.put("lastLoginAt", u.getLastLoginAt() == null ? null : u.getLastLoginAt().format(FULL_FMT));
        m.put("createdAt", u.getCreatedAt() == null ? null : u.getCreatedAt().format(FULL_FMT));
        return m;
    }

    // ---------------- Posts & Moderation ----------------
    public PageResult<Map<String, Object>> adminPosts(int page, int size, String status, String keyword) {
        int safePage = Math.max(page, 1);
        int safeSize = Math.min(Math.max(size, 1), 50);
        String kw = StringUtils.hasText(keyword) ? UrlSanitizer.escapeLike(keyword.trim()) : null;
        Page<Post> p = new Page<>(safePage, safeSize);
        IPage<Post> result = postMapper.selectAdminPage(p, StringUtils.hasText(status) ? status.trim() : null, kw);
        List<Map<String, Object>> list = toAdminPostList(result.getRecords());
        return PageResult.of(list, result.getTotal(), safePage, safeSize);
    }

    public Map<String, Object> adminPostDetail(Long postId) {
        Post post = postMapper.selectById(postId);
        if (post == null || post.getDeletedAt() != null) {
            throw BizException.notFound("动态不存在或已删除");
        }
        return toAdminPostList(List.of(post)).get(0);
    }

    public List<PostVO> reviewQueue(Long adminId) {
        List<Post> posts = postMapper.selectReviewQueue(new BigDecimal("0.40"), 50);
        return postService.toVOList(posts, adminId);
    }

    @Transactional
    public Map<String, Object> review(Long adminId, Long postId, ReviewRequest request) {
        Post post = postMapper.selectById(postId);
        if (post == null || post.getDeletedAt() != null) {
            throw BizException.notFound("动态不存在或已删除");
        }
        boolean approve = "APPROVE".equals(request.getAction());
        String targetStatus = approve ? "PUBLISHED" : "REJECTED";
        String rawReason = StringUtils.hasText(request.getReason()) ? request.getReason().trim() : (approve ? "人工审核通过" : "人工审核驳回");
        if (rawReason.length() > 230) {
            rawReason = rawReason.substring(0, 230);
        }
        String note = "[人工] " + rawReason;
        BigDecimal risk = approve ? BigDecimal.ZERO.setScale(2) : null;
        postMapper.updateReviewState(postId, targetStatus, risk, note);

        // 若该帖正在申诉中，同步闭环更新 appeal_status 与 appeal_reply
        if ("PENDING".equals(post.getAppealStatus())) {
            String nextAppeal = approve ? "APPROVED" : "REJECTED";
            jdbcTemplate.update(
                    "UPDATE post SET appeal_status=?, appeal_reply=?, updated_at=NOW() WHERE id=?",
                    nextAppeal, rawReason, postId);
        }
        auditService.record(adminId, "POST", postId, request.getAction(), rawReason, post.getStatus(), targetStatus);
        notifyAuthor(adminId, post.getUserId(), postId, post.getTitle(),
                approve ? ("你的动态已通过审核：" + rawReason) : ("你的动态未通过审核：" + rawReason));
        return adminPostDetail(postId);
    }

    @Transactional
    public void deletePost(Long adminId, Long postId, String reason) {
        Post post = postMapper.selectById(postId);
        if (post == null || post.getDeletedAt() != null) {
            throw BizException.notFound("动态不存在或已删除");
        }
        String cleanReason = StringUtils.hasText(reason) ? reason.trim() : "管理员删除";
        if (cleanReason.length() > 240) {
            cleanReason = cleanReason.substring(0, 240);
        }
        postMapper.adminSoftDelete(postId);
        jdbcTemplate.update("UPDATE tag t SET use_count=(SELECT COUNT(*) FROM post_tag pt JOIN post p ON p.id=pt.post_id WHERE pt.tag_id=t.id AND p.deleted_at IS NULL)");
        auditService.record(adminId, "POST", postId, "DELETE", cleanReason, post.getStatus(), "DELETED");
        notifyAuthor(adminId, post.getUserId(), postId, post.getTitle(), "你的动态已被管理员删除：" + cleanReason);
    }

    // ---------------- Appeals Closed Loop ----------------
    public PageResult<Map<String, Object>> appeals(int page, int size, String status) {
        int safePage = Math.max(page, 1);
        int safeSize = Math.min(Math.max(size, 1), 50);
        LambdaQueryWrapper<Post> wrapper = new LambdaQueryWrapper<Post>()
                .isNull(Post::getDeletedAt)
                .ne(Post::getAppealStatus, "NONE");
        if (StringUtils.hasText(status) && !"ALL".equalsIgnoreCase(status)) {
            wrapper.eq(Post::getAppealStatus, status.trim().toUpperCase());
        }
        wrapper.orderByDesc(Post::getAppealedAt).orderByDesc(Post::getId);
        Page<Post> p = new Page<>(safePage, safeSize);
        IPage<Post> res = postMapper.selectPage(p, wrapper);
        return PageResult.of(toAdminPostList(res.getRecords()), res.getTotal(), safePage, safeSize);
    }

    @Transactional
    public Map<String, Object> resolveAppeal(Long adminId, Long postId, ReviewRequest request) {
        Post post = postMapper.selectById(postId);
        if (post == null || post.getDeletedAt() != null) {
            throw BizException.notFound("动态不存在或已删除");
        }
        if (!"PENDING".equals(post.getAppealStatus())) {
            throw new BizException("该动态当前没有待处理的申诉");
        }
        boolean approve = "APPROVE".equals(request.getAction());
        String reply = StringUtils.hasText(request.getReason()) ? request.getReason().trim()
                : (approve ? "申诉通过，内容已恢复发布" : "经复核，维持原审核结论");
        if (reply.length() > 240) {
            reply = reply.substring(0, 240);
        }
        String nextPostStatus = approve ? "PUBLISHED" : "REJECTED";
        String nextAppealStatus = approve ? "APPROVED" : "REJECTED";
        BigDecimal nextRisk = approve ? BigDecimal.ZERO.setScale(2) : post.getRiskScore();
        jdbcTemplate.update(
                "UPDATE post SET status=?, risk_score=?, review_note=?, appeal_status=?, appeal_reply=?, updated_at=NOW() WHERE id=?",
                nextPostStatus, nextRisk, "[人工] " + reply, nextAppealStatus, reply, postId);

        auditService.record(adminId, "APPEAL", postId, approve ? "APPEAL_APPROVE" : "APPEAL_REJECT",
                reply, post.getStatus(), nextPostStatus);
        notifyAuthor(adminId, post.getUserId(), postId, post.getTitle(),
                approve ? ("你的申诉已通过：" + reply) : ("你的申诉未通过：" + reply));
        return adminPostDetail(postId);
    }

    private List<Map<String, Object>> toAdminPostList(List<Post> posts) {
        if (posts == null || posts.isEmpty()) {
            return List.of();
        }
        List<PostVO> vos = postService.toVOList(posts, null);
        Map<Long, PostVO> voMap = vos.stream().collect(Collectors.toMap(PostVO::id, v -> v, (a, b) -> a));
        List<Map<String, Object>> out = new ArrayList<>(posts.size());
        for (Post p : posts) {
            PostVO vo = voMap.get(p.getId());
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", p.getId());
            m.put("title", p.getTitle() == null ? "" : p.getTitle());
            m.put("content", p.getContent());
            m.put("status", p.getStatus());
            m.put("visibility", p.getVisibility() == null ? "PUBLIC" : p.getVisibility());
            m.put("dfaLevel", p.getDfaLevel() == null ? "NONE" : p.getDfaLevel());
            m.put("riskScore", p.getRiskScore() == null ? 0.0 : p.getRiskScore().doubleValue());
            m.put("reviewNote", p.getReviewNote() == null ? "" : p.getReviewNote());
            m.put("appealStatus", p.getAppealStatus() == null ? "NONE" : p.getAppealStatus());
            m.put("appealReason", p.getAppealReason() == null ? "" : p.getAppealReason());
            m.put("appealReply", p.getAppealReply() == null ? "" : p.getAppealReply());
            m.put("appealCount", p.getAppealCount() == null ? 0 : p.getAppealCount());
            m.put("appealedAt", p.getAppealedAt() == null ? null : p.getAppealedAt().format(FULL_FMT));
            m.put("likeCount", p.getLikeCount() == null ? 0 : p.getLikeCount());
            m.put("commentCount", p.getCommentCount() == null ? 0 : p.getCommentCount());
            m.put("ratingAvg", vo == null ? 0.0 : vo.ratingAvg());
            m.put("ratingCount", p.getRatingCount() == null ? 0 : p.getRatingCount());
            m.put("author", vo == null ? null : vo.author());
            m.put("tags", vo == null ? List.of() : vo.tags());
            m.put("media", vo == null ? List.of() : vo.media());
            m.put("createdAt", p.getCreatedAt() == null ? null : p.getCreatedAt().format(FULL_FMT));
            m.put("updatedAt", p.getUpdatedAt() == null ? null : p.getUpdatedAt().format(FULL_FMT));
            out.add(m);
        }
        return out;
    }

    // ---------------- Comments ----------------
    public PageResult<Map<String, Object>> comments(int page, int size, String keyword) {
        int safePage = Math.max(page, 1);
        int safeSize = Math.min(Math.max(size, 1), 50);
        StringBuilder where = new StringBuilder(" WHERE c.deleted_at IS NULL AND c.status = 1");
        List<Object> args = new ArrayList<>();
        if (StringUtils.hasText(keyword)) {
            String like = "%" + UrlSanitizer.escapeLike(keyword.trim()) + "%";
            where.append(" AND (c.content LIKE ? OR u.nickname LIKE ? OR p.title LIKE ?)");
            args.add(like);
            args.add(like);
            args.add(like);
        }
        String from = " FROM comment c JOIN sys_user u ON u.id = c.user_id JOIN post p ON p.id = c.post_id" + where;
        Long total = jdbcTemplate.queryForObject("SELECT COUNT(*)" + from, Long.class, args.toArray());
        List<Object> pageArgs = new ArrayList<>(args);
        pageArgs.add(safeSize);
        pageArgs.add((safePage - 1) * safeSize);
        List<Map<String, Object>> list = jdbcTemplate.query(
                "SELECT c.id, c.post_id, c.user_id, c.parent_id, c.content, c.created_at, " +
                        "u.nickname AS author_name, u.username AS author_username, p.title AS post_title, p.content AS post_content" +
                        from + " ORDER BY c.created_at DESC, c.id DESC LIMIT ? OFFSET ?",
                (rs, i) -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", rs.getLong("id"));
                    m.put("postId", rs.getLong("post_id"));
                    m.put("userId", rs.getLong("user_id"));
                    m.put("parentId", rs.getLong("parent_id"));
                    m.put("content", rs.getString("content"));
                    m.put("authorName", rs.getString("author_name"));
                    m.put("authorUsername", rs.getString("author_username"));
                    String pt = rs.getString("post_title");
                    if (pt == null || pt.isBlank()) {
                        String pc = rs.getString("post_content");
                        pt = pc == null ? "" : (pc.length() > 24 ? pc.substring(0, 24) + "…" : pc);
                    }
                    m.put("postTitle", pt);
                    Timestamp ct = rs.getTimestamp("created_at");
                    m.put("createdAt", ct == null ? null : ct.toLocalDateTime().format(FULL_FMT));
                    return m;
                }, pageArgs.toArray());
        return PageResult.of(list, total == null ? 0 : total, safePage, safeSize);
    }

    @Transactional
    public void deleteComment(Long adminId, Long commentId, String reason) {
        Comment c = commentMapper.selectById(commentId);
        if (c == null || c.getDeletedAt() != null) {
            throw BizException.notFound("评论不存在或已删除");
        }
        LocalDateTime now = LocalDateTime.now();
        int updated = commentMapper.update(null, new LambdaUpdateWrapper<Comment>()
                .eq(Comment::getId, commentId)
                .isNull(Comment::getDeletedAt)
                .set(Comment::getStatus, 0)
                .set(Comment::getDeletedAt, now));
        int childUpdated = 0;
        if (updated > 0 && (c.getParentId() == null || c.getParentId() == 0)) {
            childUpdated = commentMapper.update(null, new LambdaUpdateWrapper<Comment>()
                    .eq(Comment::getParentId, commentId)
                    .isNull(Comment::getDeletedAt)
                    .set(Comment::getStatus, 0)
                    .set(Comment::getDeletedAt, now));
        }
        if (updated > 0) {
            postMapper.updateCommentCount(c.getPostId(), -(updated + childUpdated));
        }
        String cleanReason = StringUtils.hasText(reason) ? reason.trim() : "管理员删除违规评论";
        auditService.record(adminId, "COMMENT", commentId, "DELETE_COMMENT", cleanReason, "1", "0");
    }

    // ---------------- Tags ----------------
    public List<Tag> tags() {
        return tagMapper.selectList(new LambdaQueryWrapper<Tag>().orderByDesc(Tag::getUseCount).orderByAsc(Tag::getId));
    }

    @Transactional
    public Tag createTag(Long adminId, String rawName) {
        String name = cleanTag(rawName);
        Long exists = tagMapper.selectCount(new LambdaQueryWrapper<Tag>().eq(Tag::getName, name));
        if (exists != null && exists > 0) {
            throw new BizException("标签已存在");
        }
        Tag tag = new Tag();
        tag.setName(name);
        tag.setUseCount(0);
        tag.setCreatedAt(LocalDateTime.now());
        tagMapper.insert(tag);
        auditService.record(adminId, "TAG", tag.getId(), "CREATE_TAG", "新建标签 #" + name, null, name);
        return tag;
    }

    @Transactional
    public Tag renameTag(Long adminId, Long tagId, String rawName) {
        Tag tag = tagMapper.selectById(tagId);
        if (tag == null) {
            throw BizException.notFound("标签不存在");
        }
        String name = cleanTag(rawName);
        if (name.equals(tag.getName())) {
            return tag;
        }
        Long dup = tagMapper.selectCount(new LambdaQueryWrapper<Tag>().eq(Tag::getName, name).ne(Tag::getId, tagId));
        if (dup != null && dup > 0) {
            throw new BizException("目标标签名已存在");
        }
        String before = tag.getName();
        tag.setName(name);
        tagMapper.updateById(tag);
        auditService.record(adminId, "TAG", tagId, "RENAME_TAG", "重命名标签：" + before + " -> " + name, before, name);
        return tag;
    }

    @Transactional
    public void deleteTag(Long adminId, Long tagId) {
        Tag tag = tagMapper.selectById(tagId);
        if (tag == null) {
            throw BizException.notFound("标签不存在");
        }
        jdbcTemplate.update("DELETE FROM post_tag WHERE tag_id = ?", tagId);
        tagMapper.deleteById(tagId);
        auditService.record(adminId, "TAG", tagId, "DELETE_TAG", "删除标签 #" + tag.getName(), tag.getName(), null);
    }

    private String cleanTag(String raw) {
        String name = raw == null ? "" : raw.trim().replaceFirst("^#+", "").trim();
        if (name.isEmpty() || name.length() > 16) {
            throw new BizException("标签名长度需为 1–16 个字符");
        }
        return name;
    }

    // ---------------- Stats & Audit Logs ----------------
    public Map<String, Object> overview() {
        LocalDateTime todayStart = LocalDate.now().atStartOfDay();
        long totalUsers = userMapper.selectCount(null);
        long disabledUsers = userMapper.selectCount(new LambdaQueryWrapper<User>().eq(User::getStatus, 0));
        long todayUsers = userMapper.selectCount(new LambdaQueryWrapper<User>().ge(User::getCreatedAt, todayStart));
        long totalPosts = postMapper.selectCount(new LambdaQueryWrapper<Post>().isNull(Post::getDeletedAt));
        long pendingPosts = postMapper.selectCount(new LambdaQueryWrapper<Post>()
                .isNull(Post::getDeletedAt).eq(Post::getStatus, "PENDING"));
        long pendingAppeals = postMapper.selectCount(new LambdaQueryWrapper<Post>()
                .isNull(Post::getDeletedAt).eq(Post::getAppealStatus, "PENDING"));
        long totalComments = commentMapper.selectCount(new LambdaQueryWrapper<Comment>()
                .isNull(Comment::getDeletedAt).eq(Comment::getStatus, 1));
        long todayPosts = postMapper.selectCount(new LambdaQueryWrapper<Post>()
                .isNull(Post::getDeletedAt).ge(Post::getCreatedAt, todayStart));
        long todayComments = commentMapper.selectCount(new LambdaQueryWrapper<Comment>()
                .isNull(Comment::getDeletedAt).eq(Comment::getStatus, 1).ge(Comment::getCreatedAt, todayStart));

        Map<String, Object> m = new LinkedHashMap<>();
        m.put("totalUsers", totalUsers);
        m.put("disabledUsers", disabledUsers);
        m.put("todayUsers", todayUsers);
        m.put("totalPosts", totalPosts);
        m.put("todayPosts", todayPosts);
        m.put("pendingPosts", pendingPosts);
        m.put("pendingAppeals", pendingAppeals);
        m.put("totalComments", totalComments);
        m.put("todayComments", todayComments);
        return m;
    }

    public List<TrendPointVO> trend(int days) {
        int d = Math.min(Math.max(days, 7), 30);
        LocalDate start = LocalDate.now().minusDays(d - 1L);
        Map<String, long[]> bucket = new LinkedHashMap<>();
        for (int i = 0; i < d; i++) {
            bucket.put(start.plusDays(i).format(DAY), new long[3]);
        }
        fill(bucket, postMapper.countByDay(start.atStartOfDay()), 0);
        fill(bucket, commentMapper.countByDay(start.atStartOfDay()), 1);
        fill(bucket, userMapper.countByDay(start.atStartOfDay()), 2);
        List<TrendPointVO> points = new ArrayList<>(bucket.size());
        bucket.forEach((day, values) ->
                points.add(new TrendPointVO(day, values[0], values[1], values[2])));
        return points;
    }

    private void fill(Map<String, long[]> bucket, List<Map<String, Object>> rows, int index) {
        for (Map<String, Object> row : rows) {
            LocalDate day = LocalDate.parse(String.valueOf(row.get("day")));
            long[] values = bucket.get(day.format(DAY));
            if (values != null) {
                values[index] = ((Number) row.get("total")).longValue();
            }
        }
    }

    public PageResult<AuditLogVO> auditLogs(int page, int size, String targetType, String action, String keyword) {
        Page<AuditLog> p = new Page<>(Math.max(page, 1), Math.min(Math.max(size, 1), 50));
        LambdaQueryWrapper<AuditLog> wrapper = new LambdaQueryWrapper<AuditLog>()
                .orderByDesc(AuditLog::getCreatedAt)
                .orderByDesc(AuditLog::getId);
        if (StringUtils.hasText(targetType) && !"ALL".equalsIgnoreCase(targetType)) {
            wrapper.eq(AuditLog::getTargetType, targetType.trim().toUpperCase());
        }
        if (StringUtils.hasText(action) && !"ALL".equalsIgnoreCase(action)) {
            wrapper.eq(AuditLog::getAction, action.trim().toUpperCase());
        }
        if (StringUtils.hasText(keyword)) {
            wrapper.like(AuditLog::getReason, keyword.trim());
        }
        IPage<AuditLog> result = auditLogMapper.selectPage(p, wrapper);
        Set<Long> adminIds = result.getRecords().stream().map(AuditLog::getAdminId).collect(Collectors.toSet());
        Map<Long, String> names = adminIds.isEmpty() ? Map.of()
                : userMapper.selectBatchIds(adminIds).stream()
                .collect(Collectors.toMap(User::getId, User::getNickname));
        List<AuditLogVO> list = result.getRecords().stream()
                .map(log -> new AuditLogVO(log.getId(), log.getAdminId(), names.get(log.getAdminId()),
                        log.getTargetType(), log.getTargetId(), log.getAction(), log.getReason(),
                        log.getBeforeStatus(), log.getAfterStatus(), log.getCreatedAt()))
                .toList();
        return PageResult.of(list, result.getTotal(), (int) p.getCurrent(), (int) p.getSize());
    }

    private void notifyAuthor(Long adminId, Long targetUserId, Long postId, String postTitle, String snippet) {
        if (targetUserId == null || targetUserId <= 0 || targetUserId.equals(adminId)) {
            return;
        }
        String pt = postTitle == null ? "" : postTitle;
        if (pt.length() > 120) pt = pt.substring(0, 120);
        String sn = snippet == null ? "" : snippet;
        if (sn.length() > 250) sn = sn.substring(0, 250);
        jdbcTemplate.update(
                "INSERT INTO notification(type, actor_id, target_user_id, post_id, post_title, snippet, is_read, created_at) VALUES('AUDIT',?,?,?,?,?,0,NOW())",
                adminId, targetUserId, postId, pt, sn);
    }

    private String generateTempPassword(int length) {
        StringBuilder sb = new StringBuilder(length);
        sb.append("ABCDEFGHJKLMNPQRSTUVWXYZ".charAt(RANDOM.nextInt(24)));
        sb.append("abcdefghijkmnpqrstuvwxyz".charAt(RANDOM.nextInt(24)));
        sb.append("23456789".charAt(RANDOM.nextInt(8)));
        for (int i = 3; i < length; i++) {
            sb.append(TEMP_PWD_CHARS.charAt(RANDOM.nextInt(TEMP_PWD_CHARS.length())));
        }
        return sb.toString();
    }
}
