package com.campuscircle.v1;

import com.campuscircle.service.SensitiveWordService;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Component
@RequiredArgsConstructor
public class V1Common {

    public static final DateTimeFormatter FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");
    public static final DateTimeFormatter FMT_SHORT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");
    public static final DateTimeFormatter FMT_DATE = DateTimeFormatter.ofPattern("yyyy-MM-dd");
    public static final String DEFAULT_CLASS_NAME = "校园社区";

    private final JdbcTemplate jdbc;
    private final ObjectMapper objectMapper;
    private final SensitiveWordService sensitiveWordService;

    @Value("${app.v1.public-base:}")
    private String publicBase;

    public record Dfa(String level, List<String> blockHits, List<String> downgradeHits, List<String> hintHits, List<String> hits) {}
    public record Moderation(String status, String dfaLevel, double riskScore, String riskReason) {}

    // ---------- generic helpers ----------
    public static long keyId(org.springframework.jdbc.support.KeyHolder kh) {
        if (kh == null) return 0L;
        Map<String, Object> keys = kh.getKeys();
        if (keys != null && !keys.isEmpty()) {
            Object id = keys.get("id");
            if (id == null) id = keys.get("ID");
            if (id == null) id = keys.get("GENERATED_KEY");
            if (id == null) id = keys.values().iterator().next();
            return lng(id);
        }
        Number n = kh.getKey();
        return n == null ? 0L : n.longValue();
    }

    public static String str(Object o) { return o == null ? "" : String.valueOf(o).trim(); }
    public static long lng(Object o) {
        if (o == null) return 0L;
        if (o instanceof Number n) return n.longValue();
        try { return Long.parseLong(String.valueOf(o).trim()); } catch (Exception e) { return 0L; }
    }
    public static Long lngOrNull(Object o) {
        if (o == null || str(o).isEmpty()) return null;
        long v = lng(o);
        return v <= 0 ? null : v;
    }
    public static boolean bool(Object o) {
        if (o == null) return false;
        if (o instanceof Boolean b) return b;
        if (o instanceof Number n) return n.intValue() != 0;
        return "true".equalsIgnoreCase(String.valueOf(o)) || "1".equals(String.valueOf(o));
    }
    @SuppressWarnings("unchecked")
    public static Map<String, Object> asMap(Object o) {
        return o instanceof Map ? (Map<String, Object>) o : new LinkedHashMap<>();
    }
    public static List<Object> asList(Object o) {
        if (o instanceof List<?> l) return new ArrayList<>(l);
        return new ArrayList<>();
    }
    public static LocalDateTime ldt(Object o) {
        if (o == null) return null;
        if (o instanceof LocalDateTime t) return t;
        if (o instanceof Timestamp t) return t.toLocalDateTime();
        return null;
    }
    public static String fmt(LocalDateTime t) { return t == null ? "" : t.format(FMT); }
    public static String fmtShort(LocalDateTime t) { return t == null ? "" : t.format(FMT_SHORT); }

    public String absUrl(String url) {
        if (url == null || url.isEmpty()) return "";
        if (url.startsWith("/uploads/")) {
            String base = publicBase == null ? "" : publicBase.trim().replaceAll("/+$", "");
            return base.isEmpty() ? url : base + url;
        }
        return url;
    }

    // ---------- users ----------
    public Map<String, Object> userRow(long id) {
        List<Map<String, Object>> list = jdbc.query("SELECT * FROM sys_user WHERE id=?", (rs, i) -> userMap(rs), id);
        return list.isEmpty() ? null : list.get(0);
    }

    public Map<String, Object> userRowByAccount(String account) {
        List<Map<String, Object>> list = jdbc.query(
                "SELECT * FROM sys_user WHERE student_no=? OR username=? LIMIT 1",
                (rs, i) -> userMap(rs), account, account);
        return list.isEmpty() ? null : list.get(0);
    }

    public Map<Long, Map<String, Object>> userRowsBatch(Collection<Long> ids) {
        if (ids == null || ids.isEmpty()) return Collections.emptyMap();
        List<Long> unique = new ArrayList<>(new LinkedHashSet<>(ids));
        String placeholders = String.join(",", Collections.nCopies(unique.size(), "?"));
        Map<Long, Map<String, Object>> out = new LinkedHashMap<>();
        jdbc.query("SELECT * FROM sys_user WHERE id IN (" + placeholders + ")", (rs, i) -> {
            Map<String, Object> u = userMap(rs);
            out.put(lng(u.get("id")), u);
            return u;
        }, unique.toArray());
        return out;
    }

    public Map<String, Object> userMap(ResultSet rs) throws SQLException {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", rs.getLong("id"));
        m.put("username", rs.getString("username"));
        m.put("student_no", rs.getString("student_no"));
        m.put("password_hash", rs.getString("password_hash"));
        m.put("nickname", rs.getString("nickname"));
        m.put("avatar_url", rs.getString("avatar_url"));
        m.put("bio", rs.getString("bio"));
        m.put("class_name", rs.getString("class_name"));
        m.put("role", rs.getString("role"));
        m.put("status", rs.getInt("status"));
        m.put("must_change_pwd", rs.getInt("must_change_pwd"));
        m.put("token_version", rs.getInt("token_version"));
        Timestamp ct = rs.getTimestamp("created_at");
        m.put("created_at", ct == null ? null : ct.toLocalDateTime());
        return m;
    }

    public Map<String, Object> toUserDto(Map<String, Object> u) {
        return toUserDto(u, false);
    }

    public Map<String, Object> toUserDto(Map<String, Object> u, boolean includePrivate) {
        if (u == null) return null;
        String nick = str(u.get("nickname"));
        if (nick.isEmpty()) nick = "同学";
        String avatar = absUrl(str(u.get("avatar_url")));
        String role = "ADMIN".equalsIgnoreCase(str(u.get("role"))) ? "ADMIN" : "STUDENT";
        String className = str(u.get("class_name"));
        Map<String, Object> dto = new LinkedHashMap<>();
        dto.put("id", lng(u.get("id")));
        dto.put("nickname", nick);
        dto.put("name", nick);
        dto.put("className", className.isEmpty() ? DEFAULT_CLASS_NAME : className);
        dto.put("avatarUrl", avatar);
        dto.put("avatar", avatar);
        dto.put("bio", str(u.get("bio")));
        dto.put("role", role);
        if (includePrivate) {
            String account = str(u.get("student_no"));
            if (account.isEmpty()) account = str(u.get("username"));
            dto.put("studentNo", account);
            dto.put("username", str(u.get("username")));
            dto.put("mustChangePwd", bool(u.get("must_change_pwd")));
        }
        return dto;
    }

    // ---------- tags & unified DFA ----------
    public String normalizeTag(String raw) {
        String clean = raw == null ? "" : raw.trim();
        while (clean.startsWith("#")) clean = clean.substring(1).trim();
        return clean.isEmpty() ? "" : "#" + clean;
    }

    public String cleanTagName(String raw) {
        String t = normalizeTag(raw);
        return t.isEmpty() ? "" : t.substring(1);
    }

    public Dfa checkDfa(String text) {
        SensitiveWordService.Scan scan = sensitiveWordService.scan(text);
        List<String> b = new ArrayList<>();
        List<String> d = new ArrayList<>();
        List<String> h = new ArrayList<>();
        for (SensitiveWordService.Hit hit : scan.hits()) {
            switch (hit.level()) {
                case BLOCK -> b.add(hit.word());
                case REVIEW -> d.add(hit.word());
                case TIP -> h.add(hit.word());
            }
        }
        if (!b.isEmpty()) return new Dfa("BLOCK", b, d, h, b);
        if (!d.isEmpty()) return new Dfa("DOWNGRADE", b, d, h, d);
        if (!h.isEmpty()) return new Dfa("HINT", b, d, h, h);
        return new Dfa("NONE", b, d, h, List.of());
    }

    public long ensureTag(String name) {
        jdbc.update("INSERT IGNORE INTO tag(name, use_count) VALUES(?, 0)", name);
        Long id = jdbc.queryForObject("SELECT id FROM tag WHERE name=?", Long.class, name);
        return id == null ? 0L : id;
    }

    public void savePostTags(long postId, List<String> tags) {
        jdbc.update("DELETE FROM post_tag WHERE post_id=?", postId);
        Set<String> seen = new LinkedHashSet<>();
        if (tags != null) {
            for (String raw : tags) {
                String name = cleanTagName(raw);
                if (name.isEmpty() || seen.contains(name)) continue;
                seen.add(name);
                long tagId = ensureTag(name);
                if (tagId > 0) jdbc.update("INSERT IGNORE INTO post_tag(post_id, tag_id) VALUES(?, ?)", postId, tagId);
            }
        }
        refreshTagCounts();
    }

    public void refreshTagCounts() {
        jdbc.update("UPDATE tag t SET use_count=(SELECT COUNT(*) FROM post_tag pt JOIN post p ON p.id=pt.post_id WHERE pt.tag_id=t.id AND p.deleted_at IS NULL AND p.status='PUBLISHED' AND p.visibility='PUBLIC')");
    }

    public List<String> postTags(long postId) {
        return jdbc.query("SELECT t.name FROM post_tag pt JOIN tag t ON t.id=pt.tag_id WHERE pt.post_id=? ORDER BY pt.id",
                (rs, i) -> "#" + rs.getString("name"), postId);
    }

    // ---------- posts ----------
    public Map<String, Object> postRow(long id) {
        List<Map<String, Object>> list = jdbc.query("SELECT * FROM post WHERE id=?", (rs, i) -> postMap(rs), id);
        return list.isEmpty() ? null : list.get(0);
    }

    public List<Map<String, Object>> postRows(String sql, Object... args) {
        return jdbc.query(sql, (rs, i) -> postMap(rs), args);
    }

    public Map<String, Object> postMap(ResultSet rs) throws SQLException {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", rs.getLong("id"));
        m.put("user_id", rs.getLong("user_id"));
        m.put("title", rs.getString("title"));
        m.put("content", rs.getString("content"));
        m.put("status", rs.getString("status"));
        m.put("risk_score", rs.getBigDecimal("risk_score"));
        m.put("review_note", rs.getString("review_note"));
        m.put("like_count", rs.getInt("like_count"));
        m.put("comment_count", rs.getInt("comment_count"));
        m.put("rating_sum", rs.getInt("rating_sum"));
        m.put("rating_count", rs.getInt("rating_count"));
        m.put("visibility", rs.getString("visibility"));
        m.put("dfa_level", rs.getString("dfa_level"));
        m.put("appeal_status", rs.getString("appeal_status"));
        m.put("appeal_reason", rs.getString("appeal_reason"));
        Timestamp ap = rs.getTimestamp("appealed_at");
        m.put("appealed_at", ap == null ? null : ap.toLocalDateTime());
        m.put("appeal_reply", rs.getString("appeal_reply"));
        m.put("appeal_count", rs.getInt("appeal_count"));
        try {
            m.put("deleted_by_admin", rs.getInt("deleted_by_admin"));
        } catch (SQLException ignore) {
            m.put("deleted_by_admin", 0);
        }
        Timestamp ct = rs.getTimestamp("created_at");
        m.put("created_at", ct == null ? null : ct.toLocalDateTime());
        Timestamp ut = rs.getTimestamp("updated_at");
        m.put("updated_at", ut == null ? null : ut.toLocalDateTime());
        Timestamp dt = rs.getTimestamp("deleted_at");
        m.put("deleted_at", dt == null ? null : dt.toLocalDateTime());
        return m;
    }

    public List<Map<String, Object>> postMediaRows(long postId) {
        return jdbc.query("SELECT * FROM post_media WHERE post_id=? ORDER BY sort_no, id", (rs, i) -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", rs.getLong("id"));
            m.put("post_id", rs.getLong("post_id"));
            m.put("media_type", rs.getString("media_type"));
            m.put("url", rs.getString("url"));
            m.put("cover_url", rs.getString("cover_url"));
            m.put("duration_s", rs.getInt("duration_s"));
            m.put("width", rs.getInt("width"));
            m.put("height", rs.getInt("height"));
            m.put("size_bytes", rs.getLong("size_bytes"));
            return m;
        }, postId);
    }

    public Map<String, Object> mediaAssetRow(long id) {
        List<Map<String, Object>> l = jdbc.query("SELECT * FROM media_asset WHERE id=?", (rs, i) -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", rs.getLong("id"));
            m.put("uploader_id", rs.getLong("uploader_id"));
            m.put("kind", rs.getString("kind"));
            m.put("url", rs.getString("url"));
            m.put("thumb_url", rs.getString("thumb_url"));
            m.put("transcode_status", rs.getString("transcode_status"));
            m.put("duration_sec", rs.getInt("duration_sec"));
            m.put("size_bytes", rs.getLong("size_bytes"));
            m.put("aspect_ratio", rs.getString("aspect_ratio"));
            return m;
        }, id);
        return l.isEmpty() ? null : l.get(0);
    }

    public String statusOf(Map<String, Object> post) {
        return str(post.get("status"));
    }

    public String moderationStatusOf(Map<String, Object> post) {
        String st = statusOf(post);
        if ("PUBLISHED".equals(st)) return "AUTO_PASS";
        if ("PENDING".equals(st)) return "PENDING_REVIEW";
        return "REJECTED";
    }

    public String buildAiSummary(String content, int imageCount) {
        String text = content == null ? "" : content.trim();
        if (imageCount < 2 && text.length() < 80) return "";
        String snippet = text.replaceAll("\\s+", " ");
        if (snippet.length() > 34) snippet = snippet.substring(0, 34) + "…";
        String prefix = imageCount >= 2 ? ("多图(" + imageCount + "张)精选：") : "长文要点：";
        return prefix + snippet;
    }

    /**
     * 批量构建动态列表 DTO（常数次 SQL，彻底消除 N+1）。
     */
    public List<Map<String, Object>> buildPostList(List<Map<String, Object>> posts, Long viewerId, boolean withComments) {
        if (posts == null || posts.isEmpty()) return List.of();

        List<Long> postIds = new ArrayList<>(posts.size());
        Set<Long> authorIds = new LinkedHashSet<>();
        for (Map<String, Object> p : posts) {
            postIds.add(lng(p.get("id")));
            authorIds.add(lng(p.get("user_id")));
        }
        String inClause = String.join(",", Collections.nCopies(postIds.size(), "?"));
        Object[] idArgs = postIds.toArray();

        Map<Long, Map<String, Object>> authors = userRowsBatch(authorIds);

        // 1. Batch media
        Map<Long, List<Map<String, Object>>> mediaByPost = new LinkedHashMap<>();
        jdbc.query("SELECT * FROM post_media WHERE post_id IN (" + inClause + ") ORDER BY post_id, sort_no, id", (rs, i) -> {
            long pid = rs.getLong("post_id");
            String kind = str(rs.getString("media_type")).toUpperCase();
            String url = absUrl(str(rs.getString("url")));
            String cover = absUrl(str(rs.getString("cover_url")));
            Map<String, Object> d = new LinkedHashMap<>();
            d.put("mediaId", "pm_" + rs.getLong("id"));
            d.put("kind", "VIDEO".equals(kind) ? "VIDEO" : "IMAGE");
            d.put("url", url);
            d.put("thumbUrl", "VIDEO".equals(kind) ? cover : url);
            d.put("transcodeStatus", "READY");
            d.put("durationSec", rs.getInt("duration_s"));
            d.put("sizeBytes", rs.getLong("size_bytes"));
            d.put("aspectRatio", "VIDEO".equals(kind) ? "16:9" : "3:4");
            mediaByPost.computeIfAbsent(pid, k -> new ArrayList<>()).add(d);
            return null;
        }, idArgs);

        // 2. Batch tags
        Map<Long, List<String>> tagsByPost = new LinkedHashMap<>();
        jdbc.query("SELECT pt.post_id, t.name FROM post_tag pt JOIN tag t ON t.id=pt.tag_id WHERE pt.post_id IN (" + inClause + ") ORDER BY pt.id", (rs, i) -> {
            tagsByPost.computeIfAbsent(rs.getLong("post_id"), k -> new ArrayList<>()).add("#" + rs.getString("name"));
            return null;
        }, idArgs);

        // 3. Batch likes
        Map<Long, Integer> likeCountByPost = new LinkedHashMap<>();
        Set<Long> myLiked = new LinkedHashSet<>();
        jdbc.query("SELECT post_id, COUNT(*) AS cnt FROM like_record WHERE post_id IN (" + inClause + ") GROUP BY post_id", (rs, i) -> {
            likeCountByPost.put(rs.getLong("post_id"), rs.getInt("cnt"));
            return null;
        }, idArgs);
        if (viewerId != null) {
            List<Object> likeArgs = new ArrayList<>(postIds);
            likeArgs.add(viewerId);
            jdbc.query("SELECT post_id FROM like_record WHERE post_id IN (" + inClause + ") AND user_id=?", (rs, i) -> {
                myLiked.add(rs.getLong("post_id"));
                return null;
            }, likeArgs.toArray());
        }

        // 4. Batch favorites
        Map<Long, Integer> favCountByPost = new LinkedHashMap<>();
        Set<Long> myFav = new LinkedHashSet<>();
        jdbc.query("SELECT post_id, COUNT(*) AS cnt FROM post_favorite WHERE post_id IN (" + inClause + ") GROUP BY post_id", (rs, i) -> {
            favCountByPost.put(rs.getLong("post_id"), rs.getInt("cnt"));
            return null;
        }, idArgs);
        if (viewerId != null) {
            List<Object> favArgs = new ArrayList<>(postIds);
            favArgs.add(viewerId);
            jdbc.query("SELECT post_id FROM post_favorite WHERE post_id IN (" + inClause + ") AND user_id=?", (rs, i) -> {
                myFav.add(rs.getLong("post_id"));
                return null;
            }, favArgs.toArray());
        }

        // 5. Batch comment counts
        Map<Long, Integer> commentCountByPost = new LinkedHashMap<>();
        jdbc.query("SELECT post_id, COUNT(*) AS cnt FROM comment WHERE post_id IN (" + inClause + ") AND deleted_at IS NULL AND status=1 GROUP BY post_id", (rs, i) -> {
            commentCountByPost.put(rs.getLong("post_id"), rs.getInt("cnt"));
            return null;
        }, idArgs);

        // 6. Batch ratings
        Map<Long, int[]> distByPost = new LinkedHashMap<>();
        Map<Long, Integer> ratingSumByPost = new LinkedHashMap<>();
        Map<Long, Integer> ratingCntByPost = new LinkedHashMap<>();
        Map<Long, Integer> myScoreByPost = new LinkedHashMap<>();
        jdbc.query("SELECT post_id, user_id, score FROM rating WHERE post_id IN (" + inClause + ")", (rs, i) -> {
            long pid = rs.getLong("post_id");
            long ruid = rs.getLong("user_id");
            int sc = rs.getInt("score");
            if (sc >= 1 && sc <= 5) {
                distByPost.computeIfAbsent(pid, k -> new int[5])[sc - 1]++;
                ratingSumByPost.merge(pid, sc, Integer::sum);
                ratingCntByPost.merge(pid, 1, Integer::sum);
                if (viewerId != null && ruid == viewerId) {
                    myScoreByPost.put(pid, sc);
                }
            }
            return null;
        }, idArgs);

        // 7. Assemble
        List<Map<String, Object>> result = new ArrayList<>(posts.size());
        for (Map<String, Object> post : posts) {
            long postId = lng(post.get("id"));
            long authorId = lng(post.get("user_id"));
            Map<String, Object> author = authors.get(authorId);
            String authorNick = author == null ? "同学" : str(author.get("nickname"));
            if (authorNick.isEmpty()) authorNick = "同学";
            String authorAvatar = author == null ? "" : absUrl(str(author.get("avatar_url")));

            List<Map<String, Object>> media = mediaByPost.getOrDefault(postId, List.of());
            List<String> images = new ArrayList<>();
            Map<String, Object> video = null;
            for (Map<String, Object> m : media) {
                if ("VIDEO".equals(m.get("kind"))) {
                    if (video == null) {
                        Map<String, Object> v = new LinkedHashMap<>();
                        v.put("title", "校园视频动态");
                        v.put("duration", lng(m.get("durationSec")));
                        v.put("durationSec", lng(m.get("durationSec")));
                        v.put("status", "ready");
                        v.put("transcodeStatus", "READY");
                        v.put("posterUri", m.get("thumbUrl"));
                        v.put("url", m.get("url"));
                        video = v;
                    }
                } else {
                    images.add(str(m.get("url")));
                }
            }
            String mediaType = video != null ? "VIDEO" : (images.isEmpty() ? "TEXT" : "IMAGE");
            String coverUrl = video != null ? str(video.get("posterUri")) : (images.isEmpty() ? "" : images.get(0));

            int[] dist = distByPost.getOrDefault(postId, new int[5]);
            int ratingCount = ratingCntByPost.getOrDefault(postId, 0);
            int ratingSum = ratingSumByPost.getOrDefault(postId, 0);
            double avgRating = ratingCount > 0 ? Math.round((ratingSum * 10.0) / ratingCount) / 10.0 : 0.0;

            LocalDateTime created = ldt(post.get("created_at"));
            LocalDateTime updated = ldt(post.get("updated_at"));
            String editedAt = (created != null && updated != null && updated.isAfter(created.plusSeconds(2)))
                    ? fmtShort(updated) : null;

            String content = str(post.get("content"));
            String title = str(post.get("title"));
            if (title.isEmpty()) {
                String flat = content.replaceAll("\\s+", " ").trim();
                title = flat.length() > 22 ? flat.substring(0, 22) : (flat.isEmpty() ? "校园动态" : flat);
            }
            String visibility = "PRIVATE".equals(str(post.get("visibility"))) ? "PRIVATE" : "PUBLIC";
            String status = moderationStatusOf(post);
            Object riskObj = post.get("risk_score");
            double riskScore = riskObj instanceof Number n ? n.doubleValue() : 0.0;
            LocalDateTime deletedAt = ldt(post.get("deleted_at"));
            LocalDateTime appealedAt = ldt(post.get("appealed_at"));
            boolean isOwner = viewerId != null && viewerId == authorId;

            Map<String, Object> dto = new LinkedHashMap<>();
            dto.put("id", postId);
            dto.put("authorId", authorId);
            dto.put("authorNickname", authorNick);
            dto.put("authorName", authorNick);
            dto.put("authorAvatarUrl", authorAvatar);
            dto.put("authorAvatar", authorAvatar);
            dto.put("createdDate", created == null ? "" : created.format(FMT_DATE));
            dto.put("createdTime", created == null ? "" : String.format("%02d:%02d", created.getHour(), created.getMinute()));
            dto.put("editedAt", editedAt);
            dto.put("mediaType", mediaType);
            dto.put("aspectRatio", video != null ? "16:9" : "3:4");
            dto.put("images", images);
            dto.put("coverUrl", coverUrl);
            dto.put("imagesCount", images.size());
            dto.put("video", video);
            dto.put("media", media);
            dto.put("transcodeStatus", "READY");
            dto.put("content", content);
            dto.put("title", title);
            dto.put("aiSummary", buildAiSummary(content, images.size()));
            dto.put("tags", tagsByPost.getOrDefault(postId, List.of()));
            dto.put("editorialTheme", postId % 3);
            dto.put("visibility", visibility);
            dto.put("isPrivate", "PRIVATE".equals(visibility));
            dto.put("likeCount", likeCountByPost.getOrDefault(postId, 0));
            dto.put("isLiked", myLiked.contains(postId));
            dto.put("favoriteCount", favCountByPost.getOrDefault(postId, 0));
            dto.put("isFavorited", myFav.contains(postId));
            dto.put("commentCount", commentCountByPost.getOrDefault(postId, 0));
            dto.put("avgRating", avgRating);
            dto.put("ratingCount", ratingCount);
            dto.put("myScore", myScoreByPost.getOrDefault(postId, 0));
            dto.put("ratingDist", Arrays.asList(dist[0], dist[1], dist[2], dist[3], dist[4]));
            dto.put("comments", withComments ? commentsForPost(postId) : new ArrayList<>());
            dto.put("moderationStatus", status);
            dto.put("dfaLevel", str(post.get("dfa_level")).isEmpty() ? "NONE" : str(post.get("dfa_level")));
            dto.put("riskScore", isOwner ? riskScore : 0.0);
            dto.put("riskReason", isOwner ? str(post.get("review_note")) : "");
            dto.put("appealStatus", str(post.get("appeal_status")).isEmpty() ? "NONE" : str(post.get("appeal_status")));
            dto.put("appealReason", isOwner ? str(post.get("appeal_reason")) : "");
            dto.put("appealedAt", isOwner && appealedAt != null ? fmt(appealedAt) : null);
            dto.put("appealReply", isOwner ? str(post.get("appeal_reply")) : "");
            dto.put("appealCount", lng(post.get("appeal_count")));
            dto.put("isDeleted", deletedAt != null);
            dto.put("deletedByAdmin", bool(post.get("deleted_by_admin")));
            dto.put("deletedAt", deletedAt == null ? null : fmt(deletedAt));
            result.add(dto);
        }
        return result;
    }

    public Map<String, Object> buildPostDetail(Map<String, Object> post, Long viewerId, boolean withComments) {
        return buildPostList(List.of(post), viewerId, withComments).get(0);
    }

    public Map<String, Object> enrichMyPostFlags(Map<String, Object> d) {
        boolean deleted = Boolean.TRUE.equals(d.get("isDeleted"));
        boolean deletedByAdmin = Boolean.TRUE.equals(d.get("deletedByAdmin"));
        String mod = str(d.get("moderationStatus"));
        String appeal = str(d.get("appealStatus"));
        long appealCount = lng(d.get("appealCount"));
        d.put("canEdit", !deleted && !"REJECTED".equals(mod) && !"PENDING".equals(appeal));
        d.put("canAppeal", !deleted && ("REJECTED".equals(mod) || "PENDING_REVIEW".equals(mod))
                && ("NONE".equals(appeal) || "REJECTED".equals(appeal)) && appealCount < 2);
        d.put("canRestore", deleted && !deletedByAdmin);
        d.put("canToggleVisibility", !deleted && "AUTO_PASS".equals(mod));
        return d;
    }

    public Map<String, Object> toMyPostDto(Map<String, Object> post, Long viewerId) {
        return enrichMyPostFlags(buildPostDetail(post, viewerId, false));
    }

    public List<Map<String, Object>> commentsForPost(long postId) {
        List<Map<String, Object>> rows = jdbc.query(
                "SELECT * FROM comment WHERE post_id=? AND deleted_at IS NULL AND status=1 ORDER BY created_at, id",
                (rs, i) -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", rs.getLong("id"));
                    m.put("post_id", rs.getLong("post_id"));
                    m.put("user_id", rs.getLong("user_id"));
                    m.put("parent_id", rs.getLong("parent_id"));
                    long rtu = rs.getLong("reply_to_user_id");
                    m.put("reply_to_user_id", rs.wasNull() ? null : rtu);
                    m.put("content", rs.getString("content"));
                    Timestamp ct = rs.getTimestamp("created_at");
                    m.put("created_at", ct == null ? null : ct.toLocalDateTime());
                    return m;
                }, postId);
        if (rows.isEmpty()) return new ArrayList<>();

        Set<Long> userIds = new LinkedHashSet<>();
        Map<Long, Map<String, Object>> byId = new LinkedHashMap<>();
        for (Map<String, Object> r : rows) {
            byId.put(lng(r.get("id")), r);
            userIds.add(lng(r.get("user_id")));
            if (r.get("reply_to_user_id") != null) userIds.add(lng(r.get("reply_to_user_id")));
        }
        Map<Long, Map<String, Object>> users = userRowsBatch(userIds);

        List<Map<String, Object>> tops = new ArrayList<>();
        Map<Long, Map<String, Object>> topIndex = new LinkedHashMap<>();
        for (Map<String, Object> r : rows) {
            if (lng(r.get("parent_id")) == 0) {
                Map<String, Object> dto = commentDto(r, null, null, users);
                dto.put("replies", new ArrayList<Map<String, Object>>());
                tops.add(dto);
                topIndex.put(lng(r.get("id")), dto);
            }
        }
        for (Map<String, Object> r : rows) {
            long parentId = lng(r.get("parent_id"));
            if (parentId == 0) continue;
            Map<String, Object> parent = byId.get(parentId);
            long rootId = parentId;
            if (parent != null && lng(parent.get("parent_id")) != 0) {
                rootId = lng(parent.get("parent_id"));
            }
            Long explicitReplyTo = r.get("reply_to_user_id") == null ? null : lng(r.get("reply_to_user_id"));
            Long replyToUserId = explicitReplyTo != null ? explicitReplyTo
                    : (parent == null ? null : lng(parent.get("user_id")));
            Map<String, Object> rootDto = topIndex.get(rootId);
            if (rootDto == null) continue;
            Map<String, Object> reply = commentDto(r, rootId, replyToUserId, users);
            @SuppressWarnings("unchecked")
            List<Map<String, Object>> replies = (List<Map<String, Object>>) rootDto.get("replies");
            replies.add(reply);
        }
        return tops;
    }

    private Map<String, Object> commentDto(Map<String, Object> row, Long rootId, Long replyToUserId,
                                           Map<Long, Map<String, Object>> users) {
        long uid = lng(row.get("user_id"));
        Map<String, Object> u = users.get(uid);
        String nick = u == null ? "同学" : str(u.get("nickname"));
        if (nick.isEmpty()) nick = "同学";
        String avatar = u == null ? "" : absUrl(str(u.get("avatar_url")));
        String replyToNick = "";
        if (replyToUserId != null) {
            Map<String, Object> ru = users.get(replyToUserId);
            replyToNick = ru == null ? "" : str(ru.get("nickname"));
        }
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", lng(row.get("id")));
        m.put("authorId", uid);
        m.put("authorNickname", nick);
        m.put("authorName", nick);
        m.put("authorAvatarUrl", avatar);
        m.put("parentId", rootId);
        m.put("replyToUserId", replyToUserId);
        m.put("replyToNickname", replyToNick);
        m.put("content", str(row.get("content")));
        m.put("createdAt", fmt(ldt(row.get("created_at"))));
        return m;
    }

    public void notifyUser(long actorId, long targetUserId, String type, Long postId, String postTitle, String snippet) {
        if (actorId == targetUserId || targetUserId <= 0) return;
        String pt = postTitle == null ? "" : postTitle;
        if (pt.length() > 120) pt = pt.substring(0, 120);
        String sn = snippet == null ? "" : snippet;
        if (sn.length() > 250) sn = sn.substring(0, 250);
        jdbc.update("INSERT INTO notification(type, actor_id, target_user_id, post_id, post_title, snippet, is_read, created_at) VALUES(?,?,?,?,?,?,0,NOW())",
                type, actorId, targetUserId, postId, pt, sn);
    }

    public Map<String, Object> page(List<Map<String, Object>> list, long total, int page, int size) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("list", list);
        m.put("total", total);
        m.put("page", page);
        m.put("size", size);
        m.put("hasMore", (long) page * size < total);
        return m;
    }

    public String json(Object o) {
        try { return objectMapper.writeValueAsString(o); } catch (Exception e) { return "[]"; }
    }

    public <T> T parseJson(String s, TypeReference<T> ref, T fallback) {
        if (s == null || s.trim().isEmpty()) return fallback;
        try { return objectMapper.readValue(s, ref); } catch (Exception e) { return fallback; }
    }
}
