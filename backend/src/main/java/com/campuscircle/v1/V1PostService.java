package com.campuscircle.v1;

import com.campuscircle.security.UrlSanitizer;
import com.campuscircle.service.AiService;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.sql.PreparedStatement;
import java.sql.Statement;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class V1PostService {

    private final JdbcTemplate jdbc;
    private final V1Common common;
    private final AiService aiService;

    // ---------------- feed / mine / detail ----------------
    public Map<String, Object> listPosts(Long uid, Map<String, Object> query) {
        String q = V1Common.str(query.get("q"));
        String authorId = V1Common.str(query.get("authorId"));
        String tagIdRaw = V1Common.str(query.get("tagId"));
        String tagNameRaw = V1Common.str(query.get("tags"));
        if (tagNameRaw.isEmpty()) tagNameRaw = V1Common.str(query.get("tag"));
        String datePreset = V1Common.str(query.get("datePreset")).toLowerCase();
        LocalDate fromDate = parseIsoDate(V1Common.str(query.get("dateFrom")));
        LocalDate toDate = parseIsoDate(V1Common.str(query.get("dateTo")));
        if (fromDate != null && toDate != null && fromDate.isAfter(toDate)) {
            LocalDate tmp = fromDate; fromDate = toDate; toDate = tmp;
        }
        int page = Math.max(1, (int) V1Common.lng(query.get("page") == null ? 1 : query.get("page")));
        int size = V1Common.lng(query.get("size")) == 0 ? 10 : (int) Math.min(50, Math.max(1, V1Common.lng(query.get("size"))));

        StringBuilder where = new StringBuilder(" WHERE p.deleted_at IS NULL AND p.status='PUBLISHED' AND p.visibility='PUBLIC' AND u.status=1");
        List<Object> args = new ArrayList<>();
        if (!authorId.isEmpty()) {
            long aid = V1Common.lng(authorId);
            if (aid > 0) {
                where.append(" AND p.user_id=?");
                args.add(aid);
            }
        }
        if (!tagIdRaw.isEmpty()) {
            long tid = V1Common.lng(tagIdRaw);
            if (tid > 0) {
                where.append(" AND EXISTS (SELECT 1 FROM post_tag pt WHERE pt.post_id=p.id AND pt.tag_id=?)");
                args.add(tid);
            } else {
                tagNameRaw = tagIdRaw;
            }
        }
        if (!tagNameRaw.isEmpty()) {
            for (String raw : tagNameRaw.split(",")) {
                String name = common.cleanTagName(raw);
                if (name.isEmpty()) continue;
                where.append(" AND EXISTS (SELECT 1 FROM post_tag pt JOIN tag t ON t.id=pt.tag_id WHERE pt.post_id=p.id AND t.name=?)");
                args.add(name);
            }
        }
        if (!q.isEmpty()) {
            List<String> terms = expandQuery(q);
            if (!terms.isEmpty()) {
                where.append(" AND (");
                for (int i = 0; i < terms.size(); i++) {
                    if (i > 0) where.append(" OR ");
                    String like = "%" + UrlSanitizer.escapeLike(terms.get(i)) + "%";
                    where.append("(p.title LIKE ? OR p.content LIKE ? OR u.nickname LIKE ? OR EXISTS (SELECT 1 FROM post_tag pt JOIN tag t ON t.id=pt.tag_id WHERE pt.post_id=p.id AND t.name LIKE ?))");
                    args.add(like); args.add(like); args.add(like); args.add(like);
                }
                where.append(")");
            }
        }
        if ("today".equals(datePreset)) {
            where.append(" AND p.created_at >= ?");
            args.add(LocalDate.now().atStartOfDay());
        } else if ("week".equals(datePreset) || "7d".equals(datePreset)) {
            where.append(" AND p.created_at >= ?");
            args.add(LocalDate.now().minusDays(6).atStartOfDay());
        } else if ("month".equals(datePreset)) {
            where.append(" AND p.created_at >= ?");
            args.add(LocalDate.now().withDayOfMonth(1).atStartOfDay());
        }
        if (fromDate != null) {
            where.append(" AND p.created_at >= ?");
            args.add(fromDate.atStartOfDay());
        }
        if (toDate != null) {
            where.append(" AND p.created_at < ?");
            args.add(toDate.plusDays(1).atStartOfDay());
        }

        String base = " FROM post p JOIN sys_user u ON u.id=p.user_id" + where;
        Long total = jdbc.queryForObject("SELECT COUNT(*)" + base, Long.class, args.toArray());
        List<Object> pageArgs = new ArrayList<>(args);
        pageArgs.add(size);
        pageArgs.add((page - 1) * size);
        List<Map<String, Object>> rows = jdbc.query(
                "SELECT p.*" + base + " ORDER BY p.created_at DESC, p.id DESC LIMIT ? OFFSET ?",
                (rs, i) -> common.postMap(rs), pageArgs.toArray());
        List<Map<String, Object>> list = common.buildPostList(rows, uid, false);
        Map<String, Object> data = common.page(list, total == null ? 0 : total, page, size);
        data.put("searchMode", q.isEmpty() ? "" : "语义匹配");
        return data;
    }

    private LocalDate parseIsoDate(String raw) {
        if (raw == null || raw.isEmpty()) return null;
        try {
            return LocalDate.parse(raw);
        } catch (DateTimeParseException e) {
            return null;
        }
    }

    private List<String> expandQuery(String q) {
        String query = q.trim().toLowerCase();
        if (query.length() > 50) query = query.substring(0, 50);
        Set<String> terms = new LinkedHashSet<>();
        terms.add(query);
        List<List<String>> groups = List.of(
                List.of("图书馆", "自习", "复习", "高数", "期末", "学习", "笔记", "软件工程", "资料"),
                List.of("聚餐", "团建", "合照", "烤肉", "火锅", "食堂", "美食", "面", "吃饭", "午餐"),
                List.of("夜跑", "操场", "跑步", "田径场", "运动", "健身"),
                List.of("十佳歌手", "合唱", "排练", "舞台", "社团", "vlog", "音乐"));
        for (List<String> g : groups) {
            boolean hit = false;
            for (String w : g) if (query.contains(w)) { hit = true; break; }
            if (hit) terms.addAll(g);
        }
        return new ArrayList<>(terms);
    }

    public Map<String, Object> listMine(Long uid, Map<String, Object> query) {
        String statusFilter = V1Common.str(query.get("status")).toUpperCase();
        if (statusFilter.isEmpty()) statusFilter = "ALL";
        int page = Math.max(1, (int) V1Common.lng(query.get("page") == null ? 1 : query.get("page")));
        int size = V1Common.lng(query.get("size")) == 0 ? 10 : (int) Math.min(50, Math.max(1, V1Common.lng(query.get("size"))));
        if ("DRAFT".equals(statusFilter)) {
            return common.page(List.of(), 0, page, size);
        }

        StringBuilder where = new StringBuilder(" WHERE user_id=?");
        List<Object> args = new ArrayList<>();
        args.add(uid);
        switch (statusFilter) {
            case "ALL" -> where.append(" AND deleted_at IS NULL");
            case "DELETED", "SOFT_DELETED" -> where.append(" AND deleted_at IS NOT NULL");
            case "PRIVATE" -> where.append(" AND deleted_at IS NULL AND visibility='PRIVATE'");
            case "APPEAL_PENDING", "APPEALING" -> where.append(" AND deleted_at IS NULL AND appeal_status='PENDING'");
            case "AUTO_PASS", "PUBLISHED" -> where.append(" AND deleted_at IS NULL AND status='PUBLISHED'");
            case "PENDING_REVIEW", "PENDING" -> where.append(" AND deleted_at IS NULL AND status='PENDING'");
            case "REJECTED" -> where.append(" AND deleted_at IS NULL AND status='REJECTED'");
            default -> where.append(" AND 1=0");
        }
        Long total = jdbc.queryForObject("SELECT COUNT(*) FROM post" + where, Long.class, args.toArray());
        List<Object> pageArgs = new ArrayList<>(args);
        pageArgs.add(size);
        pageArgs.add((page - 1) * size);
        List<Map<String, Object>> rows = jdbc.query(
                "SELECT * FROM post" + where + " ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?",
                (rs, i) -> common.postMap(rs), pageArgs.toArray());
        List<Map<String, Object>> dtos = common.buildPostList(rows, uid, false);
        dtos.forEach(common::enrichMyPostFlags);
        return common.page(dtos, total == null ? 0 : total, page, size);
    }

    public Map<String, Object> getDetail(Long uid, long postId) {
        Map<String, Object> post = common.postRow(postId);
        if (post == null) throw new V1Exception(404, "动态不存在或无权查看");
        boolean deleted = V1Common.ldt(post.get("deleted_at")) != null;
        boolean pub = "PUBLISHED".equals(common.statusOf(post));
        boolean priv = "PRIVATE".equals(V1Common.str(post.get("visibility")));
        long authorId = V1Common.lng(post.get("user_id"));
        boolean isOwner = uid != null && authorId == uid;
        if ((deleted || !pub || priv) && !isOwner) {
            throw new V1Exception(404, "动态不存在或无权查看");
        }
        if (!isOwner) {
            Map<String, Object> author = common.userRow(authorId);
            if (author == null || !"1".equals(String.valueOf(author.get("status")))) {
                throw new V1Exception(404, "动态不存在或无权查看");
            }
        }
        Map<String, Object> dto = common.buildPostDetail(post, uid, true);
        if (isOwner) common.enrichMyPostFlags(dto);
        return dto;
    }

    // ---------------- media resolution (strict ownership + URL allowlist) ----------------
    private Map<String, Object> resolveMediaId(String rawId, long uid, Long ownerPostId) {
        String id = V1Common.str(rawId);
        if (id.isEmpty()) throw new V1Exception(400, "包含无效或不存在的媒体 ID");
        if (id.startsWith("pm_")) {
            long pmId = V1Common.lng(id.substring(3));
            if (ownerPostId == null || pmId <= 0) {
                throw new V1Exception(400, "包含无效或不存在的媒体 ID");
            }
            List<Map<String, Object>> l = jdbc.query(
                    "SELECT pm.* FROM post_media pm JOIN post p ON p.id=pm.post_id WHERE pm.id=? AND pm.post_id=? AND p.user_id=?",
                    (rs, i) -> {
                        Map<String, Object> m = new LinkedHashMap<>();
                        m.put("kind", rs.getString("media_type"));
                        m.put("url", rs.getString("url"));
                        m.put("thumb_url", rs.getString("cover_url"));
                        m.put("duration_sec", rs.getInt("duration_s"));
                        m.put("size_bytes", rs.getLong("size_bytes"));
                        return m;
                    }, pmId, ownerPostId, uid);
            if (l.isEmpty()) throw new V1Exception(400, "包含无效或无权使用的媒体 ID");
            return l.get(0);
        }
        long assetId = V1Common.lng(id.startsWith("m") ? id.substring(1) : id);
        Map<String, Object> asset = assetId > 0 ? common.mediaAssetRow(assetId) : null;
        if (asset == null) throw new V1Exception(400, "包含无效或不存在的媒体 ID");
        // 严格校验上传者归属，彻底阻断 media_asset IDOR
        if (V1Common.lng(asset.get("uploader_id")) != uid) {
            throw new V1Exception(40301, "无权引用他人上传的媒体文件");
        }
        String safeUrl = UrlSanitizer.normalizeUploadUrl(V1Common.str(asset.get("url")));
        if (safeUrl == null) throw new V1Exception(400, "媒体地址不合法");
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("kind", V1Common.str(asset.get("kind")));
        m.put("url", safeUrl);
        String thumb = UrlSanitizer.normalizeUploadUrl(V1Common.str(asset.get("thumb_url")));
        m.put("thumb_url", thumb == null ? "" : thumb);
        m.put("duration_sec", asset.get("duration_sec"));
        m.put("size_bytes", asset.get("size_bytes"));
        return m;
    }

    private List<Map<String, Object>> resolveMediaIds(List<?> ids, long uid, Long ownerPostId) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Object o : ids) {
            String id = V1Common.str(o);
            if (id.isEmpty()) continue;
            Map<String, Object> m = resolveMediaId(id, uid, ownerPostId);
            if (m != null) out.add(m);
        }
        return out;
    }

    private void validateMedia(List<Map<String, Object>> media) {
        int imgs = 0, vids = 0;
        for (Map<String, Object> m : media) {
            if ("VIDEO".equalsIgnoreCase(V1Common.str(m.get("kind")))) vids++; else imgs++;
        }
        if (vids > 1) throw new V1Exception(400, "每条动态最多上传 1 个视频");
        if (vids > 0 && imgs > 0) throw new V1Exception(400, "视频和图片不能同时上传");
        if (imgs > 9) throw new V1Exception(400, "最多上传 9 张图片");
    }

    private void insertPostMedia(long postId, List<Map<String, Object>> media) {
        jdbc.update("DELETE FROM post_media WHERE post_id=?", postId);
        int sort = 0;
        for (Map<String, Object> m : media) {
            String kind = "VIDEO".equalsIgnoreCase(V1Common.str(m.get("kind"))) ? "VIDEO" : "IMAGE";
            String url = UrlSanitizer.normalizeUploadUrl(V1Common.str(m.get("url")));
            if (url == null) throw new V1Exception(400, "媒体地址不合法");
            String cover = "IMAGE".equals(kind) ? null : UrlSanitizer.normalizeUploadUrl(V1Common.str(m.get("thumb_url")));
            jdbc.update("INSERT INTO post_media(post_id, media_type, url, cover_url, duration_s, size_bytes, sort_no, created_at) VALUES(?,?,?,?,?,?,?,NOW())",
                    postId, kind, url, cover, (int) V1Common.lng(m.get("duration_sec")), V1Common.lng(m.get("size_bytes")), sort++);
        }
    }

    private List<String> normalizeTags(Object raw) {
        List<String> out = new ArrayList<>();
        for (Object o : V1Common.asList(raw)) {
            String t = common.normalizeTag(V1Common.str(o));
            if (t.isEmpty()) continue;
            if (t.substring(1).length() > 16) throw new V1Exception(400, "单个标签不能超过 16 个字符");
            if (!out.contains(t)) out.add(t);
        }
        if (out.size() > 5) throw new V1Exception(400, "单条动态最多添加 5 个标签");
        return out;
    }

    private void checkBlockOrThrow(V1Common.Dfa dfa) {
        if ("BLOCK".equals(dfa.level())) {
            Map<String, Object> data = new LinkedHashMap<>();
            data.put("dfaLevel", "BLOCK");
            data.put("hits", dfa.blockHits());
            throw new V1Exception(42201, "内容包含违规敏感词（" + String.join("、", dfa.blockHits()) + "），已被拦截", data);
        }
    }

    private void triggerAiModerationAfterCommit(long postId, String text) {
        if (text == null || text.isBlank()) return;
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    aiService.moderateAsync(postId, text);
                }
            });
        } else {
            aiService.moderateAsync(postId, text);
        }
    }

    // ---------------- create / update / delete / restore / visibility / appeal ----------------
    @Transactional
    public Map<String, Object> createPost(Long uid, Map<String, Object> body) {
        String title = V1Common.str(body.get("title"));
        String content = V1Common.str(body.get("content"));
        if (title.length() > 40) throw new V1Exception(400, "动态标题不能超过 40 个字符");
        if (content.length() > 1000) throw new V1Exception(400, "动态正文不能超过 1000 个字符");
        List<String> tags = normalizeTags(body.get("tags"));
        if (body.get("mediaIds") != null && !(body.get("mediaIds") instanceof List)) {
            throw new V1Exception(400, "mediaIds 参数必须为数组");
        }
        List<Map<String, Object>> media = resolveMediaIds(V1Common.asList(body.get("mediaIds")), uid, null);
        validateMedia(media);
        if (content.isEmpty() && media.isEmpty()) throw new V1Exception(400, "请填写正文或添加图片/视频");

        String full = (title + " " + content + " " + String.join(" ", tags)).trim();
        V1Common.Dfa dfa = common.checkDfa(full);
        checkBlockOrThrow(dfa);
        V1Common.Moderation mod;
        if ("DOWNGRADE".equals(dfa.level())) {
            mod = new V1Common.Moderation("PENDING", "DOWNGRADE", 0.58,
                    "包含待核查词汇「" + String.join("、", dfa.downgradeHits()) + "」，发布后将进入人工复核");
        } else if ("HINT".equals(dfa.level())) {
            mod = new V1Common.Moderation("PUBLISHED", "HINT", 0.24, "内容基本合规，可直接发布");
        } else {
            mod = new V1Common.Moderation("PUBLISHED", "NONE", 0.08, "内容符合社区规范，可直接发布");
        }
        String visibility = "PRIVATE".equalsIgnoreCase(V1Common.str(body.get("visibility"))) ? "PRIVATE" : "PUBLIC";
        final String fTitle = title, fContent = content, fStatus = mod.status(), fNote = mod.riskReason(), fDfa = mod.dfaLevel(), fVis = visibility;
        final double fRisk = mod.riskScore();
        KeyHolder kh = new GeneratedKeyHolder();
        jdbc.update(con -> {
            PreparedStatement ps = con.prepareStatement(
                    "INSERT INTO post(user_id,title,content,status,risk_score,review_note,like_count,comment_count,rating_sum,rating_count,visibility,dfa_level,appeal_status,appeal_count,deleted_by_admin,created_at,updated_at) "
                            + "VALUES(?,?,?,?,?,?,0,0,0,0,?,?,'NONE',0,0,NOW(),NOW())", Statement.RETURN_GENERATED_KEYS);
            ps.setLong(1, uid); ps.setString(2, fTitle); ps.setString(3, fContent); ps.setString(4, fStatus);
            ps.setBigDecimal(5, java.math.BigDecimal.valueOf(fRisk)); ps.setString(6, fNote);
            ps.setString(7, fVis); ps.setString(8, fDfa);
            return ps;
        }, kh);
        long postId = V1Common.keyId(kh);
        insertPostMedia(postId, media);
        common.savePostTags(postId, tags);
        if (body.get("draftId") != null) {
            long draftId = V1Common.lng(body.get("draftId"));
            if (draftId > 0) jdbc.update("DELETE FROM draft WHERE id=? AND user_id=?", draftId, uid);
        }
        if ("PUBLISHED".equals(mod.status())) {
            triggerAiModerationAfterCommit(postId, full);
        }
        Map<String, Object> post = common.postRow(postId);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("postId", postId);
        data.put("moderationStatus", common.moderationStatusOf(post));
        data.put("dfaLevel", mod.dfaLevel());
        data.put("riskScore", mod.riskScore());
        data.put("transcodeStatus", "READY");
        data.put("post", common.toMyPostDto(post, uid));
        return V1Resp.ok(data, "PENDING".equals(mod.status()) ? "动态已提交，正在人工审核" : "动态发布成功");
    }

    @Transactional
    public Map<String, Object> updatePost(Long uid, long postId, Map<String, Object> body) {
        Map<String, Object> post = common.postRow(postId);
        if (post == null) throw new V1Exception(404, "动态不存在");
        if (V1Common.lng(post.get("user_id")) != uid) throw new V1Exception(40301, "仅作者本人可编辑此动态");
        boolean deleted = V1Common.ldt(post.get("deleted_at")) != null;
        if (deleted || "REJECTED".equals(common.statusOf(post)) || "PENDING".equals(V1Common.str(post.get("appeal_status")))) {
            throw new V1Exception(400, "未通过、申诉中或已删除动态不可编辑");
        }
        String nextTitle = body.containsKey("title") ? V1Common.str(body.get("title")) : V1Common.str(post.get("title"));
        String nextContent = body.containsKey("content") ? V1Common.str(body.get("content")) : V1Common.str(post.get("content"));
        if (nextTitle.length() > 40) throw new V1Exception(400, "动态标题不能超过 40 个字符");
        if (nextContent.length() > 1000) throw new V1Exception(400, "动态正文不能超过 1000 个字符");
        List<String> nextTags = body.containsKey("tags") && body.get("tags") != null
                ? normalizeTags(body.get("tags")) : common.postTags(postId);
        boolean replaceMedia = body.get("mediaIds") instanceof List;
        List<Map<String, Object>> media = null;
        if (replaceMedia) {
            media = resolveMediaIds(V1Common.asList(body.get("mediaIds")), uid, postId);
            validateMedia(media);
        }
        if (nextContent.isEmpty() && (replaceMedia ? media.isEmpty() : common.postMediaRows(postId).isEmpty())) {
            throw new V1Exception(400, "正文和媒体不能同时为空");
        }
        String full = (nextTitle + " " + nextContent + " " + String.join(" ", nextTags)).trim();
        V1Common.Dfa dfa = common.checkDfa(full);
        checkBlockOrThrow(dfa);
        V1Common.Moderation mod;
        if ("DOWNGRADE".equals(dfa.level()) || "PENDING".equals(common.statusOf(post))) {
            mod = new V1Common.Moderation("PENDING", "DOWNGRADE".equals(dfa.level()) ? "DOWNGRADE" : V1Common.str(post.get("dfa_level")),
                    0.58, "DOWNGRADE".equals(dfa.level())
                            ? "包含待核查词汇「" + String.join("、", dfa.downgradeHits()) + "」，编辑后进入人工复核"
                            : "编辑后保持人工复核状态");
        } else if ("HINT".equals(dfa.level())) {
            mod = new V1Common.Moderation("PUBLISHED", "HINT", 0.24, "内容基本合规，可直接发布");
        } else {
            mod = new V1Common.Moderation("PUBLISHED", "NONE", 0.08, "内容符合社区规范，可直接发布");
        }
        String visibility = V1Common.str(post.get("visibility"));
        if ("PRIVATE".equalsIgnoreCase(V1Common.str(body.get("visibility"))) || "PUBLIC".equalsIgnoreCase(V1Common.str(body.get("visibility")))) {
            visibility = V1Common.str(body.get("visibility")).toUpperCase();
        }
        jdbc.update("UPDATE post SET title=?, content=?, status=?, risk_score=?, review_note=?, visibility=?, dfa_level=?, updated_at=NOW() WHERE id=?",
                nextTitle, nextContent, mod.status(), java.math.BigDecimal.valueOf(mod.riskScore()), mod.riskReason(),
                visibility, mod.dfaLevel(), postId);
        if (replaceMedia) insertPostMedia(postId, media);
        common.savePostTags(postId, nextTags);
        if ("PUBLISHED".equals(mod.status())) {
            triggerAiModerationAfterCommit(postId, full);
        }
        return V1Resp.ok(common.toMyPostDto(common.postRow(postId), uid), "修改已保存");
    }

    @Transactional
    public Map<String, Object> deletePost(Long uid, long postId) {
        Map<String, Object> post = common.postRow(postId);
        if (post == null) throw new V1Exception(404, "动态不存在");
        if (V1Common.lng(post.get("user_id")) != uid) throw new V1Exception(40301, "仅作者本人可删除此动态");
        if (V1Common.ldt(post.get("deleted_at")) != null) throw new V1Exception(400, "该动态已删除");

        List<Map<String, Object>> postMedia = common.postMediaRows(postId);
        List<Map<String, Object>> draftMedia = new ArrayList<>();
        String mediaType = "TEXT";
        for (Map<String, Object> pm : postMedia) {
            String rawUrl = UrlSanitizer.normalizeUploadUrl(V1Common.str(pm.get("url")));
            if (rawUrl == null) continue;
            String kind = "VIDEO".equalsIgnoreCase(V1Common.str(pm.get("media_type"))) ? "VIDEO" : "IMAGE";
            String thumb = "VIDEO".equals(kind) ? UrlSanitizer.normalizeUploadUrl(V1Common.str(pm.get("cover_url"))) : rawUrl;
            long dur = V1Common.lng(pm.get("duration_s"));
            long sizeBytes = V1Common.lng(pm.get("size_bytes"));
            String ratio = "VIDEO".equals(kind) ? "16:9" : "3:4";
            long assetId = ensureUserMediaAsset(uid, kind, rawUrl, thumb, dur, sizeBytes, ratio);

            Map<String, Object> dm = new LinkedHashMap<>();
            dm.put("mediaId", "m" + assetId);
            dm.put("kind", kind);
            dm.put("url", rawUrl);
            dm.put("thumbUrl", thumb == null ? "" : thumb);
            dm.put("transcodeStatus", "READY");
            dm.put("durationSec", dur);
            dm.put("sizeBytes", sizeBytes);
            dm.put("aspectRatio", ratio);
            draftMedia.add(dm);
            if ("VIDEO".equals(kind)) {
                mediaType = "VIDEO";
            } else if (!"VIDEO".equals(mediaType)) {
                mediaType = "IMAGE";
            }
        }
        List<String> tags = common.postTags(postId);
        String fTitle = V1Common.str(post.get("title"));
        String fContent = V1Common.str(post.get("content"));
        String fMediaType = mediaType;
        String fMediaJson = common.json(draftMedia);
        String fRatio = "VIDEO".equals(fMediaType) ? "16:9" : "3:4";
        String fTagsJson = common.json(tags);

        KeyHolder kh = new GeneratedKeyHolder();
        jdbc.update(con -> {
            PreparedStatement ps = con.prepareStatement(
                    "INSERT INTO draft(user_id,title,content,media_type,media_json,aspect_ratio,tags_json,created_at,updated_at) VALUES(?,?,?,?,?,?,?,NOW(),NOW())",
                    Statement.RETURN_GENERATED_KEYS);
            ps.setLong(1, uid);
            ps.setString(2, fTitle);
            ps.setString(3, fContent);
            ps.setString(4, fMediaType);
            ps.setString(5, fMediaJson);
            ps.setString(6, fRatio);
            ps.setString(7, fTagsJson);
            return ps;
        }, kh);
        long draftId = V1Common.keyId(kh);

        jdbc.update("UPDATE post SET deleted_at=NOW(), deleted_by_admin=0 WHERE id=?", postId);
        common.refreshTagCounts();
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("postId", postId);
        data.put("isDeleted", true);
        data.put("movedToDraft", true);
        data.put("draftId", draftId);
        return V1Resp.ok(data, "已删除并移回草稿箱，可在草稿箱继续编辑或彻底删除");
    }

    private long ensureUserMediaAsset(long uid, String kind, String url, String thumbUrl, long durationSec, long sizeBytes, String ratio) {
        List<Long> existing = jdbc.query(
                "SELECT id FROM media_asset WHERE uploader_id=? AND url=? ORDER BY id DESC LIMIT 1",
                (rs, i) -> rs.getLong("id"), uid, url);
        if (!existing.isEmpty()) {
            return existing.get(0);
        }
        KeyHolder kh = new GeneratedKeyHolder();
        jdbc.update(con -> {
            PreparedStatement ps = con.prepareStatement(
                    "INSERT INTO media_asset(uploader_id,kind,url,thumb_url,transcode_status,duration_sec,size_bytes,aspect_ratio,created_at) VALUES(?,?,?,?,'READY',?,?,?,NOW())",
                    Statement.RETURN_GENERATED_KEYS);
            ps.setLong(1, uid);
            ps.setString(2, kind);
            ps.setString(3, url);
            ps.setString(4, thumbUrl);
            ps.setInt(5, (int) durationSec);
            ps.setLong(6, sizeBytes);
            ps.setString(7, ratio);
            return ps;
        }, kh);
        return V1Common.keyId(kh);
    }

    @Transactional
    public Map<String, Object> restorePost(Long uid, long postId) {
        Map<String, Object> post = common.postRow(postId);
        if (post == null) throw new V1Exception(404, "动态不存在");
        if (V1Common.lng(post.get("user_id")) != uid) throw new V1Exception(40301, "仅作者本人可恢复此动态");
        if (V1Common.ldt(post.get("deleted_at")) == null) throw new V1Exception(400, "该动态未被删除，无需恢复");
        if (V1Common.bool(post.get("deleted_by_admin"))) {
            throw new V1Exception(40301, "该动态已被管理员违规删除，无法自行恢复");
        }
        jdbc.update("UPDATE post SET deleted_at=NULL WHERE id=?", postId);
        common.refreshTagCounts();
        return V1Resp.ok(common.toMyPostDto(common.postRow(postId), uid), "已恢复动态");
    }

    @Transactional
    public Map<String, Object> setVisibility(Long uid, long postId, Map<String, Object> body) {
        Map<String, Object> post = common.postRow(postId);
        if (post == null) throw new V1Exception(404, "动态不存在");
        if (V1Common.lng(post.get("user_id")) != uid) throw new V1Exception(40301, "仅作者本人可修改可见状态");
        if (V1Common.ldt(post.get("deleted_at")) != null) throw new V1Exception(400, "已删除动态不可修改可见状态");
        String nextVis = V1Common.str(body.get("visibility")).toUpperCase();
        if (!"PUBLIC".equals(nextVis) && !"PRIVATE".equals(nextVis)) throw new V1Exception(400, "visibility 必须为 PUBLIC 或 PRIVATE");
        if ("PUBLIC".equals(nextVis) && !"PUBLISHED".equals(common.statusOf(post))) {
            throw new V1Exception(400, "仅已通过审核的动态可设为公开");
        }
        jdbc.update("UPDATE post SET visibility=? WHERE id=?", nextVis, postId);
        common.refreshTagCounts();
        return V1Resp.ok(common.toMyPostDto(common.postRow(postId), uid), "PRIVATE".equals(nextVis) ? "已设为仅自己可见" : "已设为公开可见");
    }

    @Transactional
    public Map<String, Object> appeal(Long uid, long postId, Map<String, Object> body) {
        Map<String, Object> post = common.postRow(postId);
        if (post == null) throw new V1Exception(404, "动态不存在");
        if (V1Common.lng(post.get("user_id")) != uid) throw new V1Exception(40301, "仅作者本人可发起申诉");
        String reason = V1Common.str(body.get("reason"));
        if (reason.length() < 10 || reason.length() > 300) throw new V1Exception(400, "申诉理由需为 10–300 个字");
        if (V1Common.ldt(post.get("deleted_at")) != null) throw new V1Exception(400, "已删除动态无法申诉");
        String mod = common.moderationStatusOf(post);
        if (!"REJECTED".equals(mod) && !"PENDING_REVIEW".equals(mod)) throw new V1Exception(400, "仅未通过或待人工复核的动态可发起申诉");

        int updated = jdbc.update(
                "UPDATE post SET appeal_status='PENDING', appeal_reason=?, appealed_at=NOW(), appeal_count = appeal_count + 1 " +
                        "WHERE id=? AND user_id=? AND deleted_at IS NULL AND appeal_status != 'PENDING' AND appeal_count < 2",
                reason, postId, uid);
        if (updated == 0) {
            throw new V1Exception(400, "该动态正在申诉复核中或已达到最多 2 次申诉上限");
        }
        Map<String, Object> fresh = common.postRow(postId);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("appealStatus", "PENDING");
        data.put("appealedAt", V1Common.fmt(V1Common.ldt(fresh.get("appealed_at"))));
        data.put("appealCount", V1Common.lng(fresh.get("appeal_count")));
        return V1Resp.ok(data, "申诉已提交，等待管理员复核");
    }

    // ---------------- interactions ----------------
    private Map<String, Object> requireVisiblePost(Long uid, long postId, String actionName) {
        Map<String, Object> post = common.postRow(postId);
        boolean ok = post != null
                && V1Common.ldt(post.get("deleted_at")) == null
                && "PUBLISHED".equals(common.statusOf(post))
                && (!"PRIVATE".equals(V1Common.str(post.get("visibility"))) || V1Common.lng(post.get("user_id")) == uid);
        if (!ok) throw new V1Exception(404, "动态不存在或暂不可" + actionName);
        if (V1Common.lng(post.get("user_id")) != uid) {
            Map<String, Object> author = common.userRow(V1Common.lng(post.get("user_id")));
            if (author == null || !"1".equals(String.valueOf(author.get("status")))) {
                throw new V1Exception(404, "动态不存在或暂不可" + actionName);
            }
        }
        return post;
    }

    @Transactional
    public Map<String, Object> like(Long uid, long postId, boolean on) {
        Map<String, Object> post = requireVisiblePost(uid, postId, "点赞");
        if (on) {
            int changed = jdbc.update("INSERT IGNORE INTO like_record(post_id, user_id, created_at) VALUES(?,?,NOW())", postId, uid);
            if (changed > 0) {
                jdbc.update("UPDATE post SET like_count = like_count + 1 WHERE id=?", postId);
                common.notifyUser(uid, V1Common.lng(post.get("user_id")), "LIKE", postId,
                        V1Common.str(post.get("title")), "赞了你的动态");
            }
        } else {
            int deleted = jdbc.update("DELETE FROM like_record WHERE post_id=? AND user_id=?", postId, uid);
            if (deleted > 0) {
                jdbc.update("UPDATE post SET like_count = GREATEST(like_count - 1, 0) WHERE id=?", postId);
            }
        }
        Long cnt = jdbc.queryForObject("SELECT COUNT(*) FROM like_record WHERE post_id=?", Long.class, postId);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("likeCount", cnt == null ? 0 : cnt.intValue());
        data.put("isLiked", on);
        return V1Resp.ok(data);
    }

    @Transactional
    public Map<String, Object> favorite(Long uid, long postId, boolean on) {
        Map<String, Object> post = requireVisiblePost(uid, postId, "收藏");
        if (on) {
            int changed = jdbc.update("INSERT IGNORE INTO post_favorite(post_id, user_id, created_at) VALUES(?,?,NOW())", postId, uid);
            if (changed > 0) {
                common.notifyUser(uid, V1Common.lng(post.get("user_id")), "FAVORITE", postId,
                        V1Common.str(post.get("title")), "收藏了你的动态");
            }
        } else {
            jdbc.update("DELETE FROM post_favorite WHERE post_id=? AND user_id=?", postId, uid);
        }
        Long cnt = jdbc.queryForObject("SELECT COUNT(*) FROM post_favorite WHERE post_id=?", Long.class, postId);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("favoriteCount", cnt == null ? 0 : cnt.intValue());
        data.put("isFavorited", on);
        return V1Resp.ok(data);
    }

    @Transactional
    public Map<String, Object> rate(Long uid, long postId, Map<String, Object> body) {
        requireVisiblePost(uid, postId, "评分");
        Object raw = body.get("score");
        int score;
        try {
            double d = Double.parseDouble(String.valueOf(raw));
            if (d != Math.floor(d)) throw new NumberFormatException();
            score = (int) d;
        } catch (Exception e) { throw new V1Exception(400, "评分必须为 1 到 5 的整数"); }
        if (score < 1 || score > 5) throw new V1Exception(400, "评分必须为 1 到 5 的整数");
        jdbc.update("INSERT INTO rating(post_id, user_id, score, created_at, updated_at) VALUES(?,?,?,NOW(),NOW()) ON DUPLICATE KEY UPDATE score=VALUES(score), updated_at=NOW()",
                postId, uid, score);
        int[] dist = new int[5];
        int sum = 0; int count = 0;
        List<Map<String, Object>> rows = jdbc.query("SELECT score FROM rating WHERE post_id=?",
                (rs, i) -> Map.of("score", rs.getInt("score")), postId);
        for (Map<String, Object> r : rows) {
            int sc = ((Number) r.get("score")).intValue();
            if (sc >= 1 && sc <= 5) { dist[sc - 1]++; sum += sc; count++; }
        }
        jdbc.update("UPDATE post SET rating_sum=?, rating_count=? WHERE id=?", sum, count, postId);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("avgRating", count > 0 ? Math.round((sum * 10.0) / count) / 10.0 : 0.0);
        data.put("ratingCount", count);
        data.put("myScore", score);
        data.put("ratingDist", Arrays.asList(dist[0], dist[1], dist[2], dist[3], dist[4]));
        return V1Resp.ok(data, "评分已记录");
    }

    @Transactional
    public Map<String, Object> addComment(Long uid, long postId, Map<String, Object> body) {
        Map<String, Object> post = requireVisiblePost(uid, postId, "评论");
        String content = V1Common.str(body.get("content"));
        if (content.isEmpty()) throw new V1Exception(400, "请输入评论内容");
        if (content.length() > 500) throw new V1Exception(400, "评论内容不能超过 500 字");
        V1Common.Dfa dfa = common.checkDfa(content);
        if ("BLOCK".equals(dfa.level()) || "DOWNGRADE".equals(dfa.level())) {
            Map<String, Object> data = new LinkedHashMap<>();
            data.put("dfaLevel", dfa.level());
            data.put("hits", dfa.hits());
            throw new V1Exception(42201, "评论包含敏感词汇（" + String.join("、", dfa.hits()) + "），已被拦截", data);
        }
        Long parentIdRaw = V1Common.lngOrNull(body.get("parentId"));
        long parentId = parentIdRaw == null ? 0L : parentIdRaw;
        long rootId = 0;
        Long replyToUser = null;
        if (parentId > 0) {
            List<Map<String, Object>> pl = jdbc.query("SELECT id, user_id, parent_id FROM comment WHERE id=? AND post_id=? AND deleted_at IS NULL",
                    (rs, i) -> Map.of("id", rs.getLong("id"), "user_id", rs.getLong("user_id"), "parent_id", rs.getLong("parent_id")),
                    parentId, postId);
            if (pl.isEmpty()) throw new V1Exception(404, "要回复的评论不存在");
            Map<String, Object> parent = pl.get(0);
            replyToUser = ((Number) parent.get("user_id")).longValue();
            long pp = ((Number) parent.get("parent_id")).longValue();
            rootId = pp == 0 ? parentId : pp;
        }
        final long fParent = rootId;
        final Long fReplyTo = replyToUser;
        KeyHolder kh = new GeneratedKeyHolder();
        jdbc.update(con -> {
            PreparedStatement ps = con.prepareStatement(
                    "INSERT INTO comment(post_id, user_id, parent_id, reply_to_user_id, content, status, created_at) VALUES(?,?,?,?,?,1,NOW())",
                    Statement.RETURN_GENERATED_KEYS);
            ps.setLong(1, postId);
            ps.setLong(2, uid);
            ps.setLong(3, fParent);
            if (fReplyTo == null) ps.setNull(4, java.sql.Types.BIGINT); else ps.setLong(4, fReplyTo);
            ps.setString(5, content);
            return ps;
        }, kh);
        long newId = V1Common.keyId(kh);
        // 注意：不修改 post.updated_at，避免误判为“动态已编辑”
        jdbc.update("UPDATE post SET comment_count = comment_count + 1 WHERE id=?", postId);
        Long cnt = jdbc.queryForObject("SELECT COUNT(*) FROM comment WHERE post_id=? AND deleted_at IS NULL AND status=1", Long.class, postId);

        String postTitle = V1Common.str(post.get("title"));
        long postAuthor = V1Common.lng(post.get("user_id"));
        if (parentId > 0 && replyToUser != null) {
            common.notifyUser(uid, replyToUser, "REPLY", postId, postTitle, content);
            if (postAuthor != uid && postAuthor != replyToUser) {
                common.notifyUser(uid, postAuthor, "COMMENT", postId, postTitle, content);
            }
        } else {
            common.notifyUser(uid, postAuthor, "COMMENT", postId, postTitle, content);
        }

        Map<String, Object> commentDto = new LinkedHashMap<>();
        List<Map<String, Object>> tops = common.commentsForPost(postId);
        if (parentId > 0) {
            for (Map<String, Object> t : tops) {
                @SuppressWarnings("unchecked")
                List<Map<String, Object>> replies = (List<Map<String, Object>>) t.get("replies");
                for (Map<String, Object> r : replies) {
                    if (V1Common.lng(r.get("id")) == newId) commentDto = r;
                }
            }
        } else {
            for (Map<String, Object> t : tops) {
                if (V1Common.lng(t.get("id")) == newId) commentDto = t;
            }
        }
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("comment", commentDto);
        data.put("commentCount", cnt == null ? 0 : cnt.intValue());
        return V1Resp.ok(data, "评论已发布");
    }

    @Transactional
    public Map<String, Object> deleteComment(Long uid, long commentId) {
        List<Map<String, Object>> rows = jdbc.query(
                "SELECT id, post_id, user_id, parent_id FROM comment WHERE id=? AND deleted_at IS NULL",
                (rs, i) -> Map.of("id", rs.getLong("id"), "post_id", rs.getLong("post_id"),
                        "user_id", rs.getLong("user_id"), "parent_id", rs.getLong("parent_id")),
                commentId);
        if (rows.isEmpty()) throw new V1Exception(404, "评论不存在或已删除");
        Map<String, Object> c = rows.get(0);
        if (V1Common.lng(c.get("user_id")) != uid) throw new V1Exception(40301, "只能删除自己的评论");
        long postId = V1Common.lng(c.get("post_id"));
        int updated = jdbc.update("UPDATE comment SET status=0, deleted_at=NOW() WHERE id=? AND deleted_at IS NULL", commentId);
        int childUpdated = 0;
        if (updated > 0 && V1Common.lng(c.get("parent_id")) == 0) {
            childUpdated = jdbc.update("UPDATE comment SET status=0, deleted_at=NOW() WHERE parent_id=? AND deleted_at IS NULL", commentId);
        }
        if (updated > 0) {
            jdbc.update("UPDATE post SET comment_count = GREATEST(comment_count - ?, 0) WHERE id=?", updated + childUpdated, postId);
        }
        return V1Resp.ok(Map.of("commentId", commentId), "评论已删除");
    }
}
