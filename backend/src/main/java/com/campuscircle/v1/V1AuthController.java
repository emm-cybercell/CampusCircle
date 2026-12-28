package com.campuscircle.v1;

import com.campuscircle.dto.ai.AiRewriteRequest;
import com.campuscircle.dto.ai.AiRewriteResponse;
import com.campuscircle.dto.ai.AiTagsRequest;
import com.campuscircle.dto.ai.AiTagsResponse;
import com.campuscircle.entity.Tag;
import com.campuscircle.security.UrlSanitizer;
import com.campuscircle.service.AiService;
import com.campuscircle.service.FileStorageService;
import com.campuscircle.service.TagService;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.sql.PreparedStatement;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class V1AuthController {

    private final V1Common common;
    private final V1JwtService jwtService;
    private final JdbcTemplate jdbc;
    private final PasswordEncoder passwordEncoder;
    private final FileStorageService fileStorageService;
    private final AiService aiService;
    private final TagService tagService;

    // 0 register (open public registration with strong password validation)
    @PostMapping("/auth/register")
    @Transactional
    public Map<String, Object> register(@RequestBody Map<String, Object> body) {
        String account = V1Common.str(body.get("studentNo"));
        if (account.isEmpty()) account = V1Common.str(body.get("username"));
        String nickname = V1Common.str(body.get("nickname"));
        String className = V1Common.str(body.get("className"));
        String password = body.get("password") == null ? "" : String.valueOf(body.get("password"));
        String confirm = body.get("confirmPassword") == null ? password : String.valueOf(body.get("confirmPassword"));

        if (!account.matches("[A-Za-z0-9_-]{4,32}")) {
            throw new V1Exception(400, "账号/学号需为 4–32 位字母、数字、下划线或短横线");
        }
        if (nickname.isEmpty() || nickname.length() > 20) {
            throw new V1Exception(400, "昵称长度需为 1–20 个字符");
        }
        if (className.length() > 40) {
            throw new V1Exception(400, "院系/班级名称不能超过 40 个字符");
        }
        validateStrongPassword(password);
        if (!password.equals(confirm)) {
            throw new V1Exception(400, "两次输入的密码不一致");
        }

        V1Common.Dfa nickDfa = common.checkDfa(nickname);
        if ("BLOCK".equals(nickDfa.level())) {
            throw new V1Exception(42201, "昵称包含不合规词汇，请更换");
        }
        if (common.userRowByAccount(account) != null) {
            throw new V1Exception(409, "该账号已被注册，请直接登录或更换账号");
        }

        final String fAccount = account;
        String hash = passwordEncoder.encode(password);
        String finalClass = className.isEmpty() ? V1Common.DEFAULT_CLASS_NAME : className;
        KeyHolder kh = new GeneratedKeyHolder();
        try {
            jdbc.update(con -> {
                PreparedStatement ps = con.prepareStatement(
                        "INSERT INTO sys_user(username, student_no, password_hash, nickname, bio, class_name, role, status, must_change_pwd, token_version, last_login_at, created_at, updated_at) " +
                                "VALUES(?,?,?,?,?,?, 'USER', 1, 0, 1, NOW(), NOW(), NOW())",
                        Statement.RETURN_GENERATED_KEYS);
                ps.setString(1, fAccount);
                ps.setString(2, fAccount);
                ps.setString(3, hash);
                ps.setString(4, nickname);
                ps.setString(5, "");
                ps.setString(6, finalClass);
                return ps;
            }, kh);
        } catch (DuplicateKeyException e) {
            throw new V1Exception(409, "该账号已被注册，请直接登录");
        }
        long uid = V1Common.keyId(kh);
        Map<String, Object> user = common.userRow(uid);
        Map<String, Object> pair = jwtService.issuePair(uid, 1, "USER");
        Map<String, Object> data = new LinkedHashMap<>(pair);
        data.put("mustChangePwd", false);
        data.put("user", common.toUserDto(user, true));
        return V1Resp.ok(data, "注册成功");
    }

    // 1 login
    @PostMapping("/auth/login")
    public Map<String, Object> login(@RequestBody Map<String, Object> body) {
        String account = V1Common.str(body.get("studentNo"));
        if (account.isEmpty()) account = V1Common.str(body.get("username"));
        String password = body.get("password") == null ? "" : String.valueOf(body.get("password"));
        if (!account.matches("[A-Za-z0-9_-]{4,32}")) {
            throw new V1Exception(400, "账号/学号格式不正确（4–32 位字母或数字）");
        }
        if (password.isEmpty()) throw new V1Exception(400, "请输入登录密码");
        Map<String, Object> user = common.userRowByAccount(account);
        if (user == null || !passwordEncoder.matches(password, V1Common.str(user.get("password_hash")))) {
            throw new V1Exception(400, "账号或密码错误");
        }
        if (!"1".equals(String.valueOf(user.get("status")))) {
            throw new V1Exception(40301, "账号已被管理员禁用");
        }
        long uid = V1Common.lng(user.get("id"));
        int tv = ((Number) user.get("token_version")).intValue();
        jdbc.update("UPDATE sys_user SET last_login_at=NOW() WHERE id=?", uid);
        Map<String, Object> pair = jwtService.issuePair(uid, tv, V1Common.str(user.get("role")));
        Map<String, Object> data = new LinkedHashMap<>(pair);
        data.put("mustChangePwd", V1Common.bool(user.get("must_change_pwd")));
        data.put("user", common.toUserDto(user, true));
        return V1Resp.ok(data);
    }

    // 2 refresh
    @PostMapping("/auth/refresh")
    public Map<String, Object> refresh(@RequestBody Map<String, Object> body) {
        String rt = V1Common.str(body.get("refreshToken"));
        if (rt.isEmpty()) throw new V1Exception(40102, "刷新令牌已过期或无效，请重新登录");
        V1JwtService.TokenClaims claims = jwtService.parse(rt, "refresh", 40102);
        Map<String, Object> user = common.userRow(claims.userId());
        if (user == null || !"1".equals(String.valueOf(user.get("status")))
                || ((Number) user.get("token_version")).intValue() != claims.tv()) {
            throw new V1Exception(40102, "登录状态已失效，请重新登录");
        }
        return V1Resp.ok(jwtService.issuePair(claims.userId(), claims.tv(), V1Common.str(user.get("role"))));
    }

    // 2.5 current user & logout
    @GetMapping("/auth/me")
    public Map<String, Object> me() {
        long uid = V1Context.getUserId();
        Map<String, Object> user = common.userRow(uid);
        if (user == null) throw new V1Exception(40102, "登录状态已失效，请重新登录");
        return V1Resp.ok(common.toUserDto(user, true));
    }

    @PostMapping("/auth/logout")
    @Transactional
    public Map<String, Object> logout() {
        long uid = V1Context.getUserId();
        jdbc.update("UPDATE sys_user SET token_version = token_version + 1, updated_at = NOW() WHERE id=?", uid);
        return V1Resp.ok(Map.of("loggedOut", true), "已安全退出登录");
    }

    // 3 change password
    @PutMapping("/auth/password")
    @Transactional
    public Map<String, Object> changePassword(@RequestBody Map<String, Object> body) {
        long uid = V1Context.getUserId();
        Map<String, Object> user = common.userRow(uid);
        if (user == null) throw new V1Exception(40102, "登录状态已失效，请重新登录");
        String oldPwd = body.get("oldPassword") == null ? "" : String.valueOf(body.get("oldPassword"));
        String newPwd = body.get("newPassword") == null ? "" : String.valueOf(body.get("newPassword"));
        String confirm = body.get("confirmPassword") == null ? newPwd : String.valueOf(body.get("confirmPassword"));
        if (oldPwd.isEmpty()) throw new V1Exception(400, "请输入原密码");
        validateStrongPassword(newPwd);
        if (!newPwd.equals(confirm)) throw new V1Exception(400, "两次输入的新密码不一致");
        if (newPwd.equals(oldPwd)) throw new V1Exception(400, "新密码不能与原密码相同");
        if (!passwordEncoder.matches(oldPwd, V1Common.str(user.get("password_hash")))) {
            throw new V1Exception(400, "原密码不正确");
        }
        jdbc.update("UPDATE sys_user SET password_hash=?, must_change_pwd=0, token_version = token_version + 1, updated_at=NOW() WHERE id=?",
                passwordEncoder.encode(newPwd), uid);
        Map<String, Object> fresh = common.userRow(uid);
        int nextTv = ((Number) fresh.get("token_version")).intValue();
        Map<String, Object> pair = jwtService.issuePair(uid, nextTv, V1Common.str(fresh.get("role")));
        Map<String, Object> data = new LinkedHashMap<>(pair);
        data.put("mustChangePwd", false);
        data.put("user", common.toUserDto(fresh, true));
        return V1Resp.ok(data, "密码已更新");
    }

    // 4 update profile
    @PutMapping("/users/me")
    @Transactional
    public Map<String, Object> updateProfile(@RequestBody Map<String, Object> body) {
        long uid = V1Context.getUserId();
        Map<String, Object> user = common.userRow(uid);
        if (user == null) throw new V1Exception(40102, "登录状态已失效，请重新登录");

        String nickname = body.containsKey("nickname") ? V1Common.str(body.get("nickname")) : V1Common.str(user.get("nickname"));
        String bio = body.containsKey("bio") ? V1Common.str(body.get("bio")) : V1Common.str(user.get("bio"));
        String className = body.containsKey("className") ? V1Common.str(body.get("className")) : V1Common.str(user.get("class_name"));
        if (nickname.isEmpty() || nickname.length() > 20) throw new V1Exception(400, "昵称长度需为 1–20 个字符");
        if (bio.length() > 120) throw new V1Exception(400, "个人简介不能超过 120 个字符");
        if (className.length() > 40) throw new V1Exception(400, "院系/班级名称不能超过 40 个字符");
        if ("BLOCK".equals(common.checkDfa(nickname + " " + bio).level())) {
            throw new V1Exception(42201, "资料包含违规敏感词，请修改后再保存");
        }

        String avatar = V1Common.str(user.get("avatar_url"));
        if (body.containsKey("avatarUrl")) {
            String rawAvatar = V1Common.str(body.get("avatarUrl"));
            String cleanAvatar = UrlSanitizer.normalizeAvatarUrl(rawAvatar);
            if (cleanAvatar == null) {
                throw new V1Exception(400, "头像地址不合法，请通过头像上传接口上传");
            }
            avatar = cleanAvatar;
        }
        jdbc.update("UPDATE sys_user SET nickname=?, bio=?, class_name=?, avatar_url=?, updated_at=NOW() WHERE id=?",
                nickname, bio, className.isEmpty() ? V1Common.DEFAULT_CLASS_NAME : className,
                avatar.isEmpty() ? null : avatar, uid);
        return V1Resp.ok(common.toUserDto(common.userRow(uid), true), "个人资料已更新");
    }

    // 4.5 public user profile & community circle
    @GetMapping("/users/{id}/profile")
    public Map<String, Object> userProfile(@PathVariable String id) {
        Long viewerId = V1Context.getUserIdOrNull();
        long targetId = "me".equalsIgnoreCase(id) && viewerId != null ? viewerId : V1Common.lng(id);
        Map<String, Object> target = targetId > 0 ? common.userRow(targetId) : null;
        if (target == null || !"1".equals(String.valueOf(target.get("status")))) {
            throw new V1Exception(404, "用户不存在");
        }
        Map<String, Object> dto = common.toUserDto(target, viewerId != null && viewerId == targetId);
        Long postCount = jdbc.queryForObject(
                "SELECT COUNT(*) FROM post WHERE user_id=? AND deleted_at IS NULL AND status='PUBLISHED' AND visibility='PUBLIC'",
                Long.class, targetId);
        Long followersCount = jdbc.queryForObject("SELECT COUNT(*) FROM user_follow WHERE followee_id=?", Long.class, targetId);
        Long followingCount = jdbc.queryForObject("SELECT COUNT(*) FROM user_follow WHERE follower_id=?", Long.class, targetId);
        boolean isFollowing = viewerId != null && viewerId != targetId && Long.valueOf(1).compareTo(
                jdbc.queryForObject("SELECT COUNT(*) FROM user_follow WHERE follower_id=? AND followee_id=?",
                        Long.class, viewerId, targetId)) <= 0;
        boolean followsMe = viewerId != null && viewerId != targetId && Long.valueOf(1).compareTo(
                jdbc.queryForObject("SELECT COUNT(*) FROM user_follow WHERE follower_id=? AND followee_id=?",
                        Long.class, targetId, viewerId)) <= 0;
        dto.put("postCount", postCount == null ? 0 : postCount);
        dto.put("followersCount", followersCount == null ? 0 : followersCount);
        dto.put("followingCount", followingCount == null ? 0 : followingCount);
        dto.put("isFollowing", isFollowing);
        dto.put("followsMe", followsMe);
        return V1Resp.ok(dto);
    }

    @GetMapping("/users/circle")
    public Map<String, Object> circle(@RequestParam(defaultValue = "1") int page,
                                      @RequestParam(defaultValue = "24") int size) {
        Long viewerId = V1Context.getUserIdOrNull();
        int safePage = Math.max(1, page);
        int safeSize = Math.min(Math.max(1, size), 50);
        Long total = jdbc.queryForObject("SELECT COUNT(*) FROM sys_user WHERE status=1", Long.class);
        List<Map<String, Object>> users = jdbc.query(
                "SELECT * FROM sys_user WHERE status=1 ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?",
                (rs, i) -> common.userMap(rs), safeSize, (safePage - 1) * safeSize);

        List<Long> ids = users.stream().map(u -> V1Common.lng(u.get("id"))).toList();
        Map<Long, Long> postCounts = new LinkedHashMap<>();
        Map<Long, Long> followerCounts = new LinkedHashMap<>();
        Set<Long> myFollowing = new LinkedHashSet<>();
        if (!ids.isEmpty()) {
            String inClause = String.join(",", java.util.Collections.nCopies(ids.size(), "?"));
            jdbc.query("SELECT user_id, COUNT(*) AS cnt FROM post WHERE user_id IN (" + inClause + ") AND deleted_at IS NULL AND status='PUBLISHED' AND visibility='PUBLIC' GROUP BY user_id",
                    (rs, i) -> { postCounts.put(rs.getLong("user_id"), rs.getLong("cnt")); return null; }, ids.toArray());
            jdbc.query("SELECT followee_id, COUNT(*) AS cnt FROM user_follow WHERE followee_id IN (" + inClause + ") GROUP BY followee_id",
                    (rs, i) -> { followerCounts.put(rs.getLong("followee_id"), rs.getLong("cnt")); return null; }, ids.toArray());
            if (viewerId != null) {
                List<Object> args = new ArrayList<>();
                args.add(viewerId);
                args.addAll(ids);
                jdbc.query("SELECT followee_id FROM user_follow WHERE follower_id=? AND followee_id IN (" + inClause + ")",
                        (rs, i) -> { myFollowing.add(rs.getLong("followee_id")); return null; }, args.toArray());
            }
        }
        List<Map<String, Object>> list = new ArrayList<>();
        for (Map<String, Object> u : users) {
            long uid = V1Common.lng(u.get("id"));
            Map<String, Object> dto = common.toUserDto(u, false);
            dto.put("postCount", postCounts.getOrDefault(uid, 0L));
            dto.put("followersCount", followerCounts.getOrDefault(uid, 0L));
            dto.put("isFollowing", myFollowing.contains(uid));
            list.add(dto);
        }
        return V1Resp.ok(common.page(list, total == null ? 0 : total, safePage, safeSize));
    }

    // 4.6 hot tags
    @GetMapping("/tags/hot")
    public Map<String, Object> hotTags(@RequestParam(defaultValue = "16") int limit) {
        List<Tag> tags = tagService.hot(limit);
        List<Map<String, Object>> list = new ArrayList<>();
        for (Tag t : tags) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", t.getId());
            m.put("name", "#" + t.getName());
            m.put("rawName", t.getName());
            m.put("useCount", t.getUseCount());
            list.add(m);
        }
        return V1Resp.ok(Map.of("list", list));
    }

    // 5 avatar upload
    @PostMapping(value = "/users/me/avatar", consumes = "multipart/form-data")
    @Transactional
    public Map<String, Object> uploadAvatar(@RequestPart("file") MultipartFile file) {
        long uid = V1Context.getUserId();
        if (file == null || file.isEmpty()) throw new V1Exception(400, "请选择要上传的头像");
        if (file.getSize() > 5L * 1024 * 1024) throw new V1Exception(400, "头像大小不能超过 5MB");
        String name = file.getOriginalFilename() == null ? "" : file.getOriginalFilename().toLowerCase();
        if (!(name.endsWith(".jpg") || name.endsWith(".jpeg") || name.endsWith(".png") || name.endsWith(".webp"))) {
            throw new V1Exception(400, "头像仅支持 JPG/PNG/WEBP 格式");
        }
        FileStorageService.StoredFile stored = fileStorageService.store(file, "image");
        jdbc.update("UPDATE sys_user SET avatar_url=?, updated_at=NOW() WHERE id=?", stored.url(), uid);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("avatarUrl", common.absUrl(stored.url()));
        data.put("user", common.toUserDto(common.userRow(uid), true));
        return V1Resp.ok(data, "头像上传成功");
    }

    // 6 media upload
    @PostMapping(value = "/media/upload", consumes = "multipart/form-data")
    @Transactional
    public Map<String, Object> uploadMedia(@RequestPart("file") MultipartFile file,
                                           @RequestParam(value = "kind", required = false) String kind,
                                           @RequestParam(value = "aspectRatio", required = false) String aspectRatio,
                                           @RequestParam(value = "durationSec", required = false) String durationSec,
                                           @RequestParam(value = "title", required = false) String title) {
        long uid = V1Context.getUserId();
        if (file == null || file.isEmpty()) throw new V1Exception(400, "请选择要上传的文件");
        String k = "VIDEO".equalsIgnoreCase(V1Common.str(kind)) ? "VIDEO" : "IMAGE";
        String name = file.getOriginalFilename() == null ? "" : file.getOriginalFilename().toLowerCase();
        int duration = 0;
        try { duration = Integer.parseInt(V1Common.str(durationSec)); } catch (Exception ignore) {}
        if ("VIDEO".equals(k)) {
            if (!(name.endsWith(".mp4") || name.endsWith(".mov"))) throw new V1Exception(400, "视频仅支持 .mp4 或 .mov 格式");
            if (file.getSize() > 50L * 1024 * 1024) throw new V1Exception(400, "视频大小不能超过 50MB");
            if (duration > 120) throw new V1Exception(400, "视频时长不能超过 120 秒");
            if (duration < 0) duration = 0;
        } else {
            if (!(name.endsWith(".jpg") || name.endsWith(".jpeg") || name.endsWith(".png") || name.endsWith(".webp"))) {
                throw new V1Exception(400, "仅支持 JPG/PNG/WEBP 图片格式");
            }
            if (file.getSize() > 10L * 1024 * 1024) throw new V1Exception(400, "单张图片大小不能超过 10MB");
        }
        FileStorageService.StoredFile stored = fileStorageService.store(file, "VIDEO".equals(k) ? "video" : "image");
        String ratio = V1Common.str(aspectRatio);
        if (ratio.isEmpty()) ratio = "VIDEO".equals(k) ? "16:9" : "3:4";
        String thumbUrl = "VIDEO".equals(k) ? "" : stored.url();
        KeyHolder kh = new GeneratedKeyHolder();
        final String fk = k, furl = stored.url(), fthumb = thumbUrl, fratio = ratio;
        final int fdur = "VIDEO".equals(k) ? duration : 0;
        final long fsize = stored.sizeBytes();
        jdbc.update(con -> {
            PreparedStatement ps = con.prepareStatement(
                    "INSERT INTO media_asset(uploader_id, kind, url, thumb_url, transcode_status, duration_sec, size_bytes, aspect_ratio, created_at) VALUES(?,?,?,?,?,?,?,?,NOW())",
                    Statement.RETURN_GENERATED_KEYS);
            ps.setLong(1, uid);
            ps.setString(2, fk);
            ps.setString(3, furl);
            ps.setString(4, fthumb);
            ps.setString(5, "READY");
            ps.setInt(6, fdur);
            ps.setLong(7, fsize);
            ps.setString(8, fratio);
            return ps;
        }, kh);
        long mediaId = V1Common.keyId(kh);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("mediaId", "m" + mediaId);
        data.put("kind", k);
        data.put("url", common.absUrl(stored.url()));
        data.put("thumbUrl", "VIDEO".equals(k) ? "" : common.absUrl(stored.url()));
        data.put("transcodeStatus", "READY");
        data.put("durationSec", fdur);
        data.put("sizeBytes", fsize);
        data.put("aspectRatio", ratio);
        if ("VIDEO".equals(k)) data.put("title", V1Common.str(title).isEmpty() ? "校园视频动态" : V1Common.str(title));
        return V1Resp.ok(data);
    }

    // 7 AI polish (wired to real AiService with honest fallback metadata)
    @PostMapping("/ai/polish")
    public Map<String, Object> polish(@RequestBody Map<String, Object> body) {
        String draft = V1Common.str(body.get("draft"));
        if (draft.isEmpty()) throw new V1Exception(400, "请先输入动态草稿内容");
        if (draft.length() > 1000) throw new V1Exception(400, "待润色正文不能超过 1000 字");
        String toneRaw = V1Common.str(body.get("tone")).toLowerCase();
        boolean minimal = "minimal".equals(toneRaw) || "simple".equals(toneRaw) || "简约".equals(toneRaw);
        String outTone = minimal ? "minimal" : "lively";

        AiRewriteRequest req = new AiRewriteRequest();
        req.setText(draft);
        req.setTone(minimal ? "简约" : "活泼");
        AiRewriteResponse resp = aiService.rewrite(req);

        String polished = resp.text();
        boolean fallback = resp.degraded();
        if (fallback) {
            polished = minimal
                    ? ("【校园纪实】" + draft + (draft.endsWith("。") ? "" : "。"))
                    : (draft + " 记录此刻校园日常，欢迎评论区交流～");
        }
        String msg = fallback
                ? "AI 服务未配置或超时，已使用本地规则完成润色"
                : (minimal ? "已由 AI 按「简约」风格润色" : "已由 AI 按「轻松」风格润色");
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("polished", polished);
        data.put("fallbackUsed", fallback);
        data.put("source", fallback ? "LOCAL_FALLBACK" : "LLM");
        data.put("tone", outTone);
        data.put("message", msg);
        return V1Resp.ok(data, msg);
    }

    // 8 AI tags (wired to real AiService with honest fallback metadata)
    @PostMapping("/ai/tags")
    public Map<String, Object> suggestTags(@RequestBody Map<String, Object> body) {
        long uid = V1Context.getUserId();
        String content = V1Common.str(body.get("content"));
        String mediaDesc = V1Common.str(body.get("mediaDesc"));
        if (content.isEmpty() && (mediaDesc.isEmpty() || "TEXT".equalsIgnoreCase(mediaDesc))) {
            throw new V1Exception(400, "请先填写正文或添加媒体");
        }
        AiTagsRequest req = new AiTagsRequest();
        req.setContent(content);
        req.setImageDesc(mediaDesc);
        AiTagsResponse resp = aiService.suggestTags(uid, req);

        boolean fallback = resp.degraded();
        List<String> tags = new ArrayList<>();
        if (!fallback && resp.tags() != null && !resp.tags().isEmpty()) {
            for (String t : resp.tags()) {
                addTag(tags, common.normalizeTag(t));
            }
        } else {
            fallback = true;
            if (content.matches(".*(图书馆|自习|复习|高数|软件工程|学习|笔记|代码|课程).*")) addTag(tags, "#学习打卡");
            if (content.matches(".*(食堂|美食|面|火锅|烤肉|吃|奶茶|饭).*")) addTag(tags, "#校园美食");
            if (content.matches(".*(跑步|夜跑|操场|运动|健身|田径).*")) addTag(tags, "#运动健身");
            if (content.matches(".*(歌手|合唱|团建|聚餐|招新|社团|班级|音乐).*")) addTag(tags, "#班级活动");
            if (content.matches(".*(摄影|晚霞|银杏|拍照|风景).*") || mediaDesc.toUpperCase().startsWith("IMAGE")) addTag(tags, "#摄影打卡");
            if ("VIDEO".equalsIgnoreCase(mediaDesc)) addTag(tags, "#社团日常");
            addTag(tags, "#校园生活");
        }
        List<String> picked = tags.size() > 4 ? new ArrayList<>(tags.subList(0, 4)) : tags;
        String msg = fallback
                ? ("已按本地关键词推荐 " + picked.size() + " 个话题标签")
                : ("已由 AI 智能推荐 " + picked.size() + " 个话题标签");
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("tags", picked);
        data.put("fallback", fallback);
        data.put("fallbackUsed", fallback);
        data.put("source", fallback ? "LOCAL_FALLBACK" : "LLM");
        data.put("message", msg);
        return V1Resp.ok(data, msg);
    }

    private void addTag(List<String> list, String t) {
        if (!t.isEmpty() && !list.contains(t) && list.size() < 5) list.add(t);
    }

    private void validateStrongPassword(String pwd) {
        if (pwd == null || pwd.length() < 8 || pwd.length() > 32
                || !pwd.matches(".*[A-Za-z].*") || !pwd.matches(".*\\d.*")) {
            throw new V1Exception(400, "密码需为 8–32 位，且同时包含字母和数字");
        }
    }
}
