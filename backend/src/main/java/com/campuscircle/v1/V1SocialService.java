package com.campuscircle.v1;

import com.campuscircle.security.UrlSanitizer;
import com.fasterxml.jackson.core.type.TypeReference;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.PreparedStatement;
import java.sql.Statement;
import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class V1SocialService {

    private final JdbcTemplate jdbc;
    private final V1Common common;

    // ---------------- drafts ----------------
    private Map<String, Object> draftRow(long id) {
        List<Map<String, Object>> l = jdbc.query("SELECT * FROM draft WHERE id=?", (rs, i) -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", rs.getLong("id"));
            m.put("user_id", rs.getLong("user_id"));
            m.put("title", rs.getString("title"));
            m.put("content", rs.getString("content"));
            m.put("media_type", rs.getString("media_type"));
            m.put("media_json", rs.getString("media_json"));
            m.put("aspect_ratio", rs.getString("aspect_ratio"));
            m.put("tags_json", rs.getString("tags_json"));
            Timestamp ut = rs.getTimestamp("updated_at");
            m.put("updated_at", ut == null ? null : ut.toLocalDateTime());
            return m;
        }, id);
        return l.isEmpty() ? null : l.get(0);
    }

    private Map<String, Object> toDraftDto(Map<String, Object> d) {
        List<Map<String, Object>> media = common.parseJson(V1Common.str(d.get("media_json")),
                new TypeReference<List<Map<String, Object>>>() {}, new ArrayList<>());
        List<String> tags = common.parseJson(V1Common.str(d.get("tags_json")),
                new TypeReference<List<String>>() {}, new ArrayList<>());
        List<String> images = new ArrayList<>();
        Map<String, Object> video = null;
        for (Map<String, Object> m : media) {
            String abs = common.absUrl(V1Common.str(m.get("url")));
            m.put("url", abs);
            if ("VIDEO".equalsIgnoreCase(V1Common.str(m.get("kind"))) && video == null) {
                Map<String, Object> v = new LinkedHashMap<>();
                v.put("title", V1Common.str(m.get("title")).isEmpty() ? "校园视频动态" : V1Common.str(m.get("title")));
                long dur = V1Common.lng(m.get("durationSec"));
                v.put("duration", dur); v.put("durationSec", dur);
                v.put("status", "ready"); v.put("transcodeStatus", "READY");
                v.put("posterUri", common.absUrl(V1Common.str(m.get("thumbUrl"))));
                v.put("url", abs);
                video = v;
            } else if (!"VIDEO".equalsIgnoreCase(V1Common.str(m.get("kind")))) {
                m.put("thumbUrl", abs);
                images.add(abs);
            }
        }
        String mediaType = V1Common.str(d.get("media_type")).toUpperCase();
        if (!"VIDEO".equals(mediaType) && !"IMAGE".equals(mediaType)) {
            mediaType = video != null ? "VIDEO" : (images.isEmpty() ? "TEXT" : "IMAGE");
        }
        String coverUrl = !images.isEmpty() ? images.get(0) : (video != null ? V1Common.str(video.get("posterUri")) : "");
        Map<String, Object> dto = new LinkedHashMap<>();
        dto.put("id", V1Common.lng(d.get("id")));
        dto.put("authorId", V1Common.lng(d.get("user_id")));
        dto.put("title", V1Common.str(d.get("title")));
        dto.put("content", V1Common.str(d.get("content")));
        dto.put("mediaType", mediaType);
        dto.put("images", images);
        dto.put("coverUrl", coverUrl);
        dto.put("video", video);
        dto.put("media", media);
        dto.put("aspectRatio", V1Common.str(d.get("aspect_ratio")).isEmpty() ? ("VIDEO".equals(mediaType) ? "16:9" : "3:4") : V1Common.str(d.get("aspect_ratio")));
        dto.put("tags", tags);
        dto.put("updatedAt", V1Common.fmtShort(V1Common.ldt(d.get("updated_at"))));
        return dto;
    }

    private List<String> normalizeDraftTags(Object raw) {
        List<String> out = new ArrayList<>();
        for (Object o : V1Common.asList(raw)) {
            String t = common.normalizeTag(V1Common.str(o));
            if (t.isEmpty() || t.substring(1).length() > 16) continue;
            if (!out.contains(t) && out.size() < 5) out.add(t);
        }
        return out;
    }

    private Map<String, Object> assetToDraftMedia(String rawId, long uid) {
        String id = V1Common.str(rawId);
        long assetId = V1Common.lng(id.startsWith("m") ? id.substring(1) : id);
        Map<String, Object> asset = assetId > 0 ? common.mediaAssetRow(assetId) : null;
        if (asset == null || V1Common.lng(asset.get("uploader_id")) != uid) return null;
        String safeUrl = UrlSanitizer.normalizeUploadUrl(V1Common.str(asset.get("url")));
        if (safeUrl == null) return null;
        String kind = V1Common.str(asset.get("kind"));
        String thumb = UrlSanitizer.normalizeUploadUrl(V1Common.str(asset.get("thumb_url")));
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("mediaId", "m" + assetId);
        m.put("kind", "VIDEO".equalsIgnoreCase(kind) ? "VIDEO" : "IMAGE");
        m.put("url", safeUrl);
        m.put("thumbUrl", thumb == null ? "" : thumb);
        m.put("transcodeStatus", "READY");
        m.put("durationSec", V1Common.lng(asset.get("duration_sec")));
        m.put("sizeBytes", V1Common.lng(asset.get("size_bytes")));
        m.put("aspectRatio", V1Common.str(asset.get("aspect_ratio")).isEmpty() ? "3:4" : V1Common.str(asset.get("aspect_ratio")));
        return m;
    }

    private List<Map<String, Object>> extractSafeDraftMedia(long uid, Map<String, Object> body) {
        List<Map<String, Object>> media = new ArrayList<>();
        if (body.get("mediaIds") instanceof List<?> ids) {
            for (Object id : ids) {
                Map<String, Object> m = assetToDraftMedia(V1Common.str(id), uid);
                if (m != null) media.add(m);
            }
        }
        if (media.isEmpty() && body.get("media") instanceof List<?> rawList) {
            for (Object o : rawList) {
                if (!(o instanceof Map<?, ?> mp)) continue;
                Map<String, Object> item = V1Common.asMap(mp);
                String mid = V1Common.str(item.get("mediaId"));
                if (mid.startsWith("m")) {
                    Map<String, Object> fromAsset = assetToDraftMedia(mid, uid);
                    if (fromAsset != null) {
                        media.add(fromAsset);
                        continue;
                    }
                }
                String safeUrl = UrlSanitizer.normalizeUploadUrl(V1Common.str(item.get("url")));
                if (safeUrl == null) continue;
                String kind = "VIDEO".equalsIgnoreCase(V1Common.str(item.get("kind"))) ? "VIDEO" : "IMAGE";
                Map<String, Object> clean = new LinkedHashMap<>();
                clean.put("mediaId", mid);
                clean.put("kind", kind);
                clean.put("url", safeUrl);
                clean.put("thumbUrl", "IMAGE".equals(kind) ? safeUrl : "");
                clean.put("transcodeStatus", "READY");
                clean.put("durationSec", V1Common.lng(item.get("durationSec")));
                clean.put("aspectRatio", "VIDEO".equals(kind) ? "16:9" : "3:4");
                media.add(clean);
            }
        }
        return media;
    }

    public Map<String, Object> listDrafts(Long uid) {
        List<Map<String, Object>> rows = jdbc.query(
                "SELECT * FROM draft WHERE user_id=? ORDER BY updated_at DESC, id DESC LIMIT 50",
                (rs, i) -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", rs.getLong("id"));
                    m.put("user_id", rs.getLong("user_id"));
                    m.put("title", rs.getString("title"));
                    m.put("content", rs.getString("content"));
                    m.put("media_type", rs.getString("media_type"));
                    m.put("media_json", rs.getString("media_json"));
                    m.put("aspect_ratio", rs.getString("aspect_ratio"));
                    m.put("tags_json", rs.getString("tags_json"));
                    Timestamp ut = rs.getTimestamp("updated_at");
                    m.put("updated_at", ut == null ? null : ut.toLocalDateTime());
                    return m;
                }, uid);
        List<Map<String, Object>> list = new ArrayList<>();
        for (Map<String, Object> r : rows) list.add(toDraftDto(r));
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("list", list);
        data.put("total", list.size());
        return V1Resp.ok(data);
    }

    @Transactional
    public Map<String, Object> saveDraft(Long uid, Map<String, Object> body) {
        String title = V1Common.str(body.get("title"));
        String content = V1Common.str(body.get("content"));
        if (title.length() > 40) throw new V1Exception(400, "草稿标题不能超过 40 个字符");
        if (content.length() > 1000) throw new V1Exception(400, "草稿正文不能超过 1000 个字符");
        List<String> tags = normalizeDraftTags(body.get("tags"));
        List<Map<String, Object>> media = extractSafeDraftMedia(uid, body);
        boolean hasImage = false, hasVideo = false;
        for (Map<String, Object> m : media) {
            if ("VIDEO".equalsIgnoreCase(V1Common.str(m.get("kind")))) hasVideo = true; else hasImage = true;
        }
        if (title.isEmpty() && content.isEmpty() && !hasImage && !hasVideo) {
            throw new V1Exception(400, "请至少填写标题、正文或添加媒体后再保存草稿");
        }
        String mediaType = hasVideo ? "VIDEO" : (hasImage ? "IMAGE" : "TEXT");
        String ratio = V1Common.str(body.get("aspectRatio"));
        if (ratio.isEmpty()) ratio = "VIDEO".equals(mediaType) ? "16:9" : "3:4";
        long draftId = V1Common.lng(body.get("draftId"));
        Map<String, Object> existing = draftId > 0 ? draftRow(draftId) : null;
        String mediaJson = common.json(media);
        String tagsJson = common.json(tags);
        final String fTitle = title, fContent = content, fType = mediaType, fRatio = ratio;
        if (existing != null && V1Common.lng(existing.get("user_id")) == uid) {
            jdbc.update("UPDATE draft SET title=?, content=?, media_type=?, media_json=?, aspect_ratio=?, tags_json=?, updated_at=NOW() WHERE id=?",
                    fTitle, fContent, fType, mediaJson, fRatio, tagsJson, draftId);
            return V1Resp.ok(Map.of("draft", toDraftDto(draftRow(draftId))), "草稿已更新");
        }
        KeyHolder kh = new GeneratedKeyHolder();
        jdbc.update(con -> {
            PreparedStatement ps = con.prepareStatement(
                    "INSERT INTO draft(user_id,title,content,media_type,media_json,aspect_ratio,tags_json,created_at,updated_at) VALUES(?,?,?,?,?,?,?,NOW(),NOW())",
                    Statement.RETURN_GENERATED_KEYS);
            ps.setLong(1, uid); ps.setString(2, fTitle); ps.setString(3, fContent); ps.setString(4, fType);
            ps.setString(5, mediaJson); ps.setString(6, fRatio); ps.setString(7, tagsJson);
            return ps;
        }, kh);
        long newId = V1Common.keyId(kh);
        return V1Resp.ok(Map.of("draft", toDraftDto(draftRow(newId))), "草稿已保存");
    }

    @Transactional
    public Map<String, Object> updateDraft(Long uid, long draftId, Map<String, Object> body) {
        Map<String, Object> d = draftRow(draftId);
        if (d == null) throw new V1Exception(404, "草稿不存在");
        if (V1Common.lng(d.get("user_id")) != uid) throw new V1Exception(40301, "仅作者本人可操作该草稿");
        String title = body.containsKey("title") ? V1Common.str(body.get("title")) : V1Common.str(d.get("title"));
        String content = body.containsKey("content") ? V1Common.str(body.get("content")) : V1Common.str(d.get("content"));
        if (title.length() > 40) throw new V1Exception(400, "草稿标题不能超过 40 个字符");
        if (content.length() > 1000) throw new V1Exception(400, "草稿正文不能超过 1000 个字符");
        List<String> tags = body.containsKey("tags") ? normalizeDraftTags(body.get("tags"))
                : common.parseJson(V1Common.str(d.get("tags_json")), new TypeReference<List<String>>() {}, new ArrayList<>());
        List<Map<String, Object>> media;
        if (body.containsKey("mediaIds") || body.containsKey("media")) {
            media = extractSafeDraftMedia(uid, body);
        } else {
            media = common.parseJson(V1Common.str(d.get("media_json")),
                    new TypeReference<List<Map<String, Object>>>() {}, new ArrayList<>());
        }
        boolean hasImage = false, hasVideo = false;
        for (Map<String, Object> m : media) {
            if ("VIDEO".equalsIgnoreCase(V1Common.str(m.get("kind")))) hasVideo = true; else hasImage = true;
        }
        if (title.isEmpty() && content.isEmpty() && !hasImage && !hasVideo) {
            throw new V1Exception(400, "草稿内容不能为空");
        }
        String mediaType = hasVideo ? "VIDEO" : (hasImage ? "IMAGE" : "TEXT");
        String ratio = V1Common.str(body.get("aspectRatio"));
        if (ratio.isEmpty()) ratio = V1Common.str(d.get("aspect_ratio"));
        jdbc.update("UPDATE draft SET title=?, content=?, media_type=?, media_json=?, aspect_ratio=?, tags_json=?, updated_at=NOW() WHERE id=?",
                title, content, mediaType, common.json(media), ratio, common.json(tags), draftId);
        return V1Resp.ok(Map.of("draft", toDraftDto(draftRow(draftId))), "草稿已更新");
    }

    @Transactional
    public Map<String, Object> deleteDraft(Long uid, long draftId) {
        Map<String, Object> d = draftRow(draftId);
        if (d == null) throw new V1Exception(404, "草稿不存在");
        if (V1Common.lng(d.get("user_id")) != uid) throw new V1Exception(40301, "仅作者本人可操作该草稿");
        jdbc.update("DELETE FROM draft WHERE id=?", draftId);
        return V1Resp.ok(Map.of("draftId", draftId), "草稿已删除");
    }

    // ---------------- interactions (single-tab + batched) ----------------
    public Map<String, Object> myInteractions(Long uid, String typeRaw) {
        String type = typeRaw == null || typeRaw.isEmpty() ? "liked" : typeRaw.toLowerCase();
        String visCond = "p.deleted_at IS NULL AND p.status='PUBLISHED' AND u.status=1 AND (p.visibility='PUBLIC' OR p.user_id=?)";

        Long likedCnt = jdbc.queryForObject(
                "SELECT COUNT(*) FROM like_record lr JOIN post p ON p.id=lr.post_id JOIN sys_user u ON u.id=p.user_id WHERE lr.user_id=? AND " + visCond,
                Long.class, uid, uid);
        Long favCnt = jdbc.queryForObject(
                "SELECT COUNT(*) FROM post_favorite pf JOIN post p ON p.id=pf.post_id JOIN sys_user u ON u.id=p.user_id WHERE pf.user_id=? AND " + visCond,
                Long.class, uid, uid);
        Long commCnt = jdbc.queryForObject(
                "SELECT COUNT(DISTINCT c.post_id) FROM comment c JOIN post p ON p.id=c.post_id JOIN sys_user u ON u.id=p.user_id WHERE c.user_id=? AND c.deleted_at IS NULL AND c.status=1 AND " + visCond,
                Long.class, uid, uid);

        List<Map<String, Object>> active;
        if ("favorited".equals(type)) {
            List<Map<String, Object>> rows = jdbc.query(
                    "SELECT p.* FROM post_favorite pf JOIN post p ON p.id=pf.post_id JOIN sys_user u ON u.id=p.user_id " +
                            "WHERE pf.user_id=? AND " + visCond + " ORDER BY pf.created_at DESC, pf.id DESC LIMIT 50",
                    (rs, i) -> common.postMap(rs), uid, uid);
            active = common.buildPostList(rows, uid, false);
        } else if ("commented".equals(type)) {
            List<Map<String, Object>> comments = jdbc.query(
                    "SELECT c.post_id, c.content, c.created_at FROM comment c JOIN post p ON p.id=c.post_id JOIN sys_user u ON u.id=p.user_id " +
                            "WHERE c.user_id=? AND c.deleted_at IS NULL AND c.status=1 AND " + visCond + " ORDER BY c.created_at DESC, c.id DESC LIMIT 200",
                    (rs, i) -> {
                        Map<String, Object> m = new LinkedHashMap<>();
                        m.put("post_id", rs.getLong("post_id"));
                        m.put("content", rs.getString("content"));
                        Timestamp ct = rs.getTimestamp("created_at");
                        m.put("created_at", ct == null ? null : ct.toLocalDateTime());
                        return m;
                    }, uid, uid);
            Map<Long, Map<String, Object>> latest = new LinkedHashMap<>();
            for (Map<String, Object> c : comments) {
                if (latest.size() >= 50) break;
                latest.putIfAbsent(V1Common.lng(c.get("post_id")), c);
            }
            if (latest.isEmpty()) {
                active = List.of();
            } else {
                List<Long> pids = new ArrayList<>(latest.keySet());
                String in = String.join(",", Collections.nCopies(pids.size(), "?"));
                Map<Long, Map<String, Object>> postMap = new LinkedHashMap<>();
                jdbc.query("SELECT * FROM post WHERE id IN (" + in + ")", (rs, i) -> {
                    Map<String, Object> p = common.postMap(rs);
                    postMap.put(V1Common.lng(p.get("id")), p);
                    return p;
                }, pids.toArray());
                List<Map<String, Object>> ordered = new ArrayList<>();
                for (Long pid : pids) {
                    if (postMap.containsKey(pid)) ordered.add(postMap.get(pid));
                }
                active = common.buildPostList(ordered, uid, false);
                for (Map<String, Object> card : active) {
                    Map<String, Object> c = latest.get(V1Common.lng(card.get("id")));
                    if (c != null) {
                        card.put("myLatestComment", V1Common.str(c.get("content")));
                        card.put("myCommentedAt", V1Common.fmt(V1Common.ldt(c.get("created_at"))));
                    }
                }
            }
        } else {
            type = "liked";
            List<Map<String, Object>> rows = jdbc.query(
                    "SELECT p.* FROM like_record lr JOIN post p ON p.id=lr.post_id JOIN sys_user u ON u.id=p.user_id " +
                            "WHERE lr.user_id=? AND " + visCond + " ORDER BY lr.created_at DESC, lr.id DESC LIMIT 50",
                    (rs, i) -> common.postMap(rs), uid, uid);
            active = common.buildPostList(rows, uid, false);
        }

        Map<String, Object> counts = new LinkedHashMap<>();
        counts.put("liked", likedCnt == null ? 0 : likedCnt);
        counts.put("favorited", favCnt == null ? 0 : favCnt);
        counts.put("commented", commCnt == null ? 0 : commCnt);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("type", type);
        data.put("list", active);
        data.put("total", active.size());
        data.put("counts", counts);
        return V1Resp.ok(data);
    }

    // ---------------- follows ----------------
    private long countFollowers(long uid) {
        Long c = jdbc.queryForObject("SELECT COUNT(*) FROM user_follow WHERE followee_id=?", Long.class, uid);
        return c == null ? 0 : c;
    }

    private long countFollowing(long uid) {
        Long c = jdbc.queryForObject("SELECT COUNT(*) FROM user_follow WHERE follower_id=?", Long.class, uid);
        return c == null ? 0 : c;
    }

    @Transactional
    public Map<String, Object> follow(Long uid, String targetRaw, boolean on) {
        long target = "me".equalsIgnoreCase(targetRaw) ? uid : V1Common.lng(targetRaw);
        Map<String, Object> targetUser = target > 0 ? common.userRow(target) : null;
        if (targetUser == null || !"1".equals(String.valueOf(targetUser.get("status")))) {
            throw new V1Exception(404, "用户不存在");
        }
        if (target == uid) throw new V1Exception(400, "不能关注自己");
        if (on) {
            int changed = jdbc.update("INSERT IGNORE INTO user_follow(follower_id, followee_id, created_at) VALUES(?,?,NOW())", uid, target);
            if (changed > 0) common.notifyUser(uid, target, "FOLLOW", null, null, "开始关注你");
        } else {
            jdbc.update("DELETE FROM user_follow WHERE follower_id=? AND followee_id=?", uid, target);
        }
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("isFollowing", on);
        data.put("followersCount", countFollowers(target));
        data.put("followingCount", countFollowing(target));
        return V1Resp.ok(data, on ? "已关注" : "已取消关注");
    }

    public Map<String, Object> followList(Long uid, String targetRaw, String typeRaw) {
        long target = "me".equalsIgnoreCase(targetRaw) ? uid : V1Common.lng(targetRaw);
        Map<String, Object> targetUser = target > 0 ? common.userRow(target) : null;
        if (targetUser == null || !"1".equals(String.valueOf(targetUser.get("status")))) {
            throw new V1Exception(404, "用户不存在");
        }
        String type = "following".equalsIgnoreCase(V1Common.str(typeRaw)) ? "following" : "followers";
        String sql = "following".equals(type)
                ? "SELECT u.*, uf.created_at AS followed_at FROM user_follow uf JOIN sys_user u ON u.id=uf.followee_id WHERE uf.follower_id=? AND u.status=1 ORDER BY uf.created_at DESC LIMIT 100"
                : "SELECT u.*, uf.created_at AS followed_at FROM user_follow uf JOIN sys_user u ON u.id=uf.follower_id WHERE uf.followee_id=? AND u.status=1 ORDER BY uf.created_at DESC LIMIT 100";
        List<Map<String, Object>> users = jdbc.query(sql, (rs, i) -> {
            Map<String, Object> m = common.userMap(rs);
            Timestamp fa = rs.getTimestamp("followed_at");
            m.put("followed_at", fa == null ? null : fa.toLocalDateTime());
            return m;
        }, target);

        Set<Long> itemIds = new LinkedHashSet<>();
        for (Map<String, Object> u : users) itemIds.add(V1Common.lng(u.get("id")));
        Set<Long> myFollowing = new LinkedHashSet<>();
        Set<Long> followsMe = new LinkedHashSet<>();
        if (!itemIds.isEmpty()) {
            String in = String.join(",", Collections.nCopies(itemIds.size(), "?"));
            List<Object> a1 = new ArrayList<>(); a1.add(uid); a1.addAll(itemIds);
            jdbc.query("SELECT followee_id FROM user_follow WHERE follower_id=? AND followee_id IN (" + in + ")",
                    (rs, i) -> { myFollowing.add(rs.getLong("followee_id")); return null; }, a1.toArray());
            List<Object> a2 = new ArrayList<>(); a2.add(uid); a2.addAll(itemIds);
            jdbc.query("SELECT follower_id FROM user_follow WHERE followee_id=? AND follower_id IN (" + in + ")",
                    (rs, i) -> { followsMe.add(rs.getLong("follower_id")); return null; }, a2.toArray());
        }

        List<Map<String, Object>> list = new ArrayList<>();
        for (Map<String, Object> u : users) {
            long itemId = V1Common.lng(u.get("id"));
            Map<String, Object> dto = common.toUserDto(u, false);
            dto.put("isFollowing", myFollowing.contains(itemId));
            dto.put("followsMe", followsMe.contains(itemId));
            dto.put("followedAt", V1Common.fmt(V1Common.ldt(u.get("followed_at"))));
            list.add(dto);
        }
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("type", type);
        data.put("list", list);
        data.put("total", list.size());
        data.put("followersCount", countFollowers(target));
        data.put("followingCount", countFollowing(target));
        return V1Resp.ok(data);
    }

    // ---------------- notifications & direct messages ----------------
    private Map<String, Object> unreadSummary(long uid) {
        Long un = jdbc.queryForObject("SELECT COUNT(*) FROM notification WHERE target_user_id=? AND is_read=0", Long.class, uid);
        Long um = jdbc.queryForObject("SELECT COUNT(*) FROM direct_message WHERE receiver_id=? AND is_read=0", Long.class, uid);
        long a = un == null ? 0 : un, b = um == null ? 0 : um;
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("unreadNotifications", a);
        m.put("unreadMessages", b);
        m.put("totalUnread", a + b);
        return m;
    }

    private String actionText(String type) {
        if ("FOLLOW".equals(type)) return "关注了你";
        if ("LIKE".equals(type)) return "赞了你的动态";
        if ("FAVORITE".equals(type)) return "收藏了你的动态";
        if ("REPLY".equals(type)) return "回复了你的评论";
        if ("AUDIT".equals(type)) return "审核通知";
        return "评论了你的动态";
    }

    public Map<String, Object> unread(Long uid) {
        return V1Resp.ok(unreadSummary(uid));
    }

    public Map<String, Object> notifications(Long uid, String typeRaw) {
        String filter = V1Common.str(typeRaw).toUpperCase();
        if (filter.isEmpty()) filter = "ALL";
        List<Map<String, Object>> rows = jdbc.query(
                "SELECT * FROM notification WHERE target_user_id=? ORDER BY created_at DESC, id DESC LIMIT 100",
                (rs, i) -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", rs.getLong("id"));
                    m.put("type", rs.getString("type"));
                    m.put("actor_id", rs.getLong("actor_id"));
                    m.put("target_user_id", rs.getLong("target_user_id"));
                    long pid = rs.getLong("post_id");
                    m.put("post_id", rs.wasNull() ? null : pid);
                    m.put("post_title", rs.getString("post_title"));
                    m.put("snippet", rs.getString("snippet"));
                    m.put("is_read", rs.getInt("is_read"));
                    Timestamp ct = rs.getTimestamp("created_at");
                    m.put("created_at", ct == null ? null : ct.toLocalDateTime());
                    return m;
                }, uid);

        Set<Long> actorIds = new LinkedHashSet<>();
        for (Map<String, Object> n : rows) actorIds.add(V1Common.lng(n.get("actor_id")));
        Map<Long, Map<String, Object>> actors = common.userRowsBatch(actorIds);

        List<Map<String, Object>> list = new ArrayList<>();
        for (Map<String, Object> n : rows) {
            String type = V1Common.str(n.get("type"));
            if ("FOLLOW".equals(filter) && !"FOLLOW".equals(type)) continue;
            if ("INTERACT".equals(filter) && !Arrays.asList("LIKE", "FAVORITE", "COMMENT", "REPLY", "AUDIT").contains(type)) continue;
            Map<String, Object> actor = actors.get(V1Common.lng(n.get("actor_id")));
            String nick = actor == null ? "系统通知" : V1Common.str(actor.get("nickname"));
            if (nick.isEmpty()) nick = "同学";
            String avatar = actor == null ? "" : common.absUrl(V1Common.str(actor.get("avatar_url")));
            Map<String, Object> dto = new LinkedHashMap<>();
            dto.put("id", n.get("id"));
            dto.put("type", type);
            dto.put("actionText", actionText(type));
            dto.put("actorId", n.get("actor_id"));
            dto.put("actorNickname", nick);
            dto.put("actorAvatarUrl", avatar);
            dto.put("targetUserId", n.get("target_user_id"));
            dto.put("postId", n.get("post_id"));
            dto.put("postTitle", V1Common.str(n.get("post_title")));
            dto.put("snippet", V1Common.str(n.get("snippet")));
            dto.put("isRead", V1Common.bool(n.get("is_read")));
            dto.put("createdAt", V1Common.fmt(V1Common.ldt(n.get("created_at"))));
            list.add(dto);
        }
        Map<String, Object> summary = unreadSummary(uid);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("list", list);
        data.put("total", list.size());
        data.put("unreadCount", summary.get("unreadNotifications"));
        return V1Resp.ok(data);
    }

    @Transactional
    public Map<String, Object> markNotificationsRead(Long uid, Map<String, Object> body) {
        List<?> rawIds = body != null && body.get("ids") instanceof List<?> l ? l : null;
        int updated;
        if (rawIds == null || rawIds.isEmpty()) {
            updated = jdbc.update("UPDATE notification SET is_read=1 WHERE target_user_id=? AND is_read=0", uid);
        } else {
            List<Long> ids = new ArrayList<>();
            for (Object o : rawIds) { long id = V1Common.lng(o); if (id > 0) ids.add(id); }
            if (ids.isEmpty()) {
                updated = 0;
            } else {
                String in = String.join(",", Collections.nCopies(ids.size(), "?"));
                List<Object> args = new ArrayList<>();
                args.add(uid);
                args.addAll(ids);
                updated = jdbc.update("UPDATE notification SET is_read=1 WHERE target_user_id=? AND is_read=0 AND id IN (" + in + ")", args.toArray());
            }
        }
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("updatedCount", updated);
        data.put("unread", unreadSummary(uid));
        return V1Resp.ok(data);
    }

    private String threadId(long a, long b) {
        long lo = Math.min(a, b), hi = Math.max(a, b);
        return "dm_" + lo + "_" + hi;
    }

    private Map<String, Object> conversationMap(long uid, long peerId, Map<String, Object> peer,
                                                String lastMessage, long lastSenderId, LocalDateTime updatedAt, long unreadCount) {
        String nick = peer == null ? "同学" : V1Common.str(peer.get("nickname"));
        if (nick.isEmpty()) nick = "同学";
        String avatar = peer == null ? "" : common.absUrl(V1Common.str(peer.get("avatar_url")));
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("threadId", threadId(uid, peerId));
        m.put("peerId", peerId);
        m.put("peerNickname", nick);
        m.put("peerAvatarUrl", avatar);
        m.put("peerCircle", peer == null || V1Common.str(peer.get("class_name")).isEmpty() ? V1Common.DEFAULT_CLASS_NAME : V1Common.str(peer.get("class_name")));
        m.put("lastMessage", lastMessage == null ? "" : lastMessage);
        m.put("lastSenderId", lastSenderId);
        m.put("updatedAt", V1Common.fmt(updatedAt));
        m.put("unreadCount", unreadCount);
        return m;
    }

    public Map<String, Object> conversations(Long uid) {
        List<Map<String, Object>> rows = jdbc.query(
                "SELECT * FROM direct_message WHERE sender_id=? OR receiver_id=? ORDER BY created_at DESC, id DESC LIMIT 500",
                (rs, i) -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", rs.getLong("id"));
                    m.put("sender_id", rs.getLong("sender_id"));
                    m.put("receiver_id", rs.getLong("receiver_id"));
                    m.put("content", rs.getString("content"));
                    m.put("is_read", rs.getInt("is_read"));
                    Timestamp ct = rs.getTimestamp("created_at");
                    m.put("created_at", ct == null ? null : ct.toLocalDateTime());
                    return m;
                }, uid, uid);

        Map<Long, Map<String, Object>> latestByPeer = new LinkedHashMap<>();
        Map<Long, Long> unreadByPeer = new LinkedHashMap<>();
        for (Map<String, Object> r : rows) {
            long sender = V1Common.lng(r.get("sender_id"));
            long receiver = V1Common.lng(r.get("receiver_id"));
            long peer = sender == uid ? receiver : sender;
            latestByPeer.putIfAbsent(peer, r);
            if (receiver == uid && !V1Common.bool(r.get("is_read"))) {
                unreadByPeer.merge(peer, 1L, Long::sum);
            }
        }
        Map<Long, Map<String, Object>> peers = common.userRowsBatch(latestByPeer.keySet());
        List<Map<String, Object>> list = new ArrayList<>();
        for (Map.Entry<Long, Map<String, Object>> e : latestByPeer.entrySet()) {
            long peerId = e.getKey();
            Map<String, Object> r = e.getValue();
            list.add(conversationMap(uid, peerId, peers.get(peerId),
                    V1Common.str(r.get("content")), V1Common.lng(r.get("sender_id")),
                    V1Common.ldt(r.get("created_at")), unreadByPeer.getOrDefault(peerId, 0L)));
        }
        Map<String, Object> summary = unreadSummary(uid);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("list", list);
        data.put("total", list.size());
        data.put("unreadMessages", summary.get("unreadMessages"));
        return V1Resp.ok(data);
    }

    private Map<String, Object> messageDto(Map<String, Object> r) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", r.get("id"));
        m.put("threadId", threadId(V1Common.lng(r.get("sender_id")), V1Common.lng(r.get("receiver_id"))));
        m.put("senderId", r.get("sender_id"));
        m.put("receiverId", r.get("receiver_id"));
        m.put("content", r.get("content"));
        m.put("createdAt", V1Common.fmt(V1Common.ldt(r.get("created_at"))));
        m.put("isRead", V1Common.bool(r.get("is_read")));
        return m;
    }

    @Transactional
    public Map<String, Object> conversation(Long uid, long peerId) {
        if (peerId == uid) throw new V1Exception(400, "不能给自己发送私信");
        Map<String, Object> peer = peerId > 0 ? common.userRow(peerId) : null;
        if (peer == null || !"1".equals(String.valueOf(peer.get("status")))) throw new V1Exception(404, "目标用户不存在");
        String tid = threadId(uid, peerId);
        jdbc.update("UPDATE direct_message SET is_read=1 WHERE receiver_id=? AND sender_id=? AND is_read=0", uid, peerId);
        List<Map<String, Object>> rows = jdbc.query(
                "SELECT * FROM direct_message WHERE thread_id=? ORDER BY created_at ASC, id ASC LIMIT 200",
                (rs, i) -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", rs.getLong("id"));
                    m.put("sender_id", rs.getLong("sender_id"));
                    m.put("receiver_id", rs.getLong("receiver_id"));
                    m.put("content", rs.getString("content"));
                    m.put("is_read", rs.getInt("is_read"));
                    Timestamp ct = rs.getTimestamp("created_at");
                    m.put("created_at", ct == null ? null : ct.toLocalDateTime());
                    return m;
                }, tid);
        List<Map<String, Object>> list = new ArrayList<>();
        for (Map<String, Object> r : rows) list.add(messageDto(r));
        Map<String, Object> last = rows.isEmpty() ? null : rows.get(rows.size() - 1);
        Map<String, Object> thread = conversationMap(uid, peerId, peer,
                last == null ? "" : V1Common.str(last.get("content")),
                last == null ? 0L : V1Common.lng(last.get("sender_id")),
                last == null ? null : V1Common.ldt(last.get("created_at")),
                0L);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("thread", thread);
        data.put("peer", common.toUserDto(peer, false));
        data.put("list", list);
        data.put("unread", unreadSummary(uid));
        return V1Resp.ok(data);
    }

    @Transactional
    public Map<String, Object> sendMessage(Long uid, long peerId, Map<String, Object> body) {
        if (peerId == uid) throw new V1Exception(400, "不能给自己发送私信");
        Map<String, Object> peer = peerId > 0 ? common.userRow(peerId) : null;
        if (peer == null || !"1".equals(String.valueOf(peer.get("status")))) throw new V1Exception(404, "目标用户不存在");
        String content = V1Common.str(body.get("content"));
        if (content.isEmpty()) throw new V1Exception(400, "请输入私信内容");
        if (content.length() > 500) throw new V1Exception(400, "私信内容不能超过 500 字");
        V1Common.Dfa dfa = common.checkDfa(content);
        if ("BLOCK".equals(dfa.level())) {
            Map<String, Object> data = new LinkedHashMap<>();
            data.put("dfaLevel", "BLOCK");
            data.put("hits", dfa.blockHits());
            throw new V1Exception(42201, "私信包含违规敏感词（" + String.join("、", dfa.blockHits()) + "），已被拦截", data);
        }
        String tid = threadId(uid, peerId);
        KeyHolder kh = new GeneratedKeyHolder();
        jdbc.update(con -> {
            PreparedStatement ps = con.prepareStatement(
                    "INSERT INTO direct_message(thread_id, sender_id, receiver_id, content, is_read, created_at) VALUES(?,?,?,?,0,NOW())",
                    Statement.RETURN_GENERATED_KEYS);
            ps.setString(1, tid); ps.setLong(2, uid); ps.setLong(3, peerId); ps.setString(4, content);
            return ps;
        }, kh);
        long newId = V1Common.keyId(kh);
        Map<String, Object> row = jdbc.queryForObject("SELECT * FROM direct_message WHERE id=?", (rs, i) -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", rs.getLong("id"));
            m.put("sender_id", rs.getLong("sender_id"));
            m.put("receiver_id", rs.getLong("receiver_id"));
            m.put("content", rs.getString("content"));
            m.put("is_read", rs.getInt("is_read"));
            Timestamp ct = rs.getTimestamp("created_at");
            m.put("created_at", ct == null ? null : ct.toLocalDateTime());
            return m;
        }, newId);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("message", messageDto(row));
        data.put("thread", conversationMap(uid, peerId, peer, content, uid, V1Common.ldt(row.get("created_at")), 0));
        data.put("unread", unreadSummary(uid));
        return V1Resp.ok(data, "发送成功");
    }
}
