package com.campus.dao;

import com.campus.entity.DayCount;
import com.campus.entity.Media;
import com.campus.entity.Post;
import com.campus.util.DBUtil;
import com.campus.util.Page;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

public class PostDao {

    private static final String BASE_SELECT =
            "SELECT p.*, u.nickname, u.username, "
            + " (SELECT COUNT(*) FROM post_media m WHERE m.post_id = p.id) AS media_count, "
            + " (SELECT m.url FROM post_media m WHERE m.post_id = p.id ORDER BY m.sort_no LIMIT 1) AS cover_url "
            + "FROM post p JOIN sys_user u ON u.id = p.user_id ";

    public Page<Post> page(String status, String keyword, int page, int pageSize) throws SQLException {
        StringBuilder where = new StringBuilder(" WHERE p.deleted_at IS NULL");
        List<Object> params = new ArrayList<>();
        if (status != null && !status.isBlank()) {
            where.append(" AND p.status = ?");
            params.add(status);
        }
        if (keyword != null && !keyword.isBlank()) {
            where.append(" AND (p.content LIKE ? OR u.nickname LIKE ?)");
            String like = "%" + keyword.trim() + "%";
            params.add(like);
            params.add(like);
        }

        int total;
        String countSql = "SELECT COUNT(*) FROM post p JOIN sys_user u ON u.id = p.user_id" + where;
        try (Connection c = DBUtil.getConnection();
             PreparedStatement ps = c.prepareStatement(countSql)) {
            bind(ps, params);
            try (ResultSet rs = ps.executeQuery()) {
                rs.next();
                total = rs.getInt(1);
            }
        }

        List<Post> list = new ArrayList<>();
        String sql = BASE_SELECT + where
                + " ORDER BY CASE WHEN p.status = 'PENDING' THEN p.risk_score END DESC, p.created_at DESC"
                + " LIMIT ?, ?";
        try (Connection c = DBUtil.getConnection();
             PreparedStatement ps = c.prepareStatement(sql)) {
            int idx = bind(ps, params);
            ps.setInt(idx++, (page - 1) * pageSize);
            ps.setInt(idx, pageSize);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    list.add(map(rs));
                }
            }
        }
        return new Page<>(list, page, pageSize, total);
    }

    public Post findById(long id) throws SQLException {
        String sql = BASE_SELECT + " WHERE p.id = ? AND p.deleted_at IS NULL";
        try (Connection c = DBUtil.getConnection();
             PreparedStatement ps = c.prepareStatement(sql)) {
            ps.setLong(1, id);
            try (ResultSet rs = ps.executeQuery()) {
                if (!rs.next()) {
                    return null;
                }
                Post post = map(rs);
                post.setMediaList(findMedia(id));
                post.setTags(findTags(id));
                return post;
            }
        }
    }

    public List<Post> pendingTop(int limit) throws SQLException {
        String sql = BASE_SELECT
                + " WHERE p.deleted_at IS NULL AND p.status = 'PENDING'"
                + " ORDER BY p.risk_score DESC, p.created_at DESC LIMIT ?";
        List<Post> list = new ArrayList<>();
        try (Connection c = DBUtil.getConnection();
             PreparedStatement ps = c.prepareStatement(sql)) {
            ps.setInt(1, limit);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    list.add(map(rs));
                }
            }
        }
        return list;
    }

    public List<Media> findMedia(long postId) throws SQLException {
        String sql = "SELECT * FROM post_media WHERE post_id = ? ORDER BY sort_no, id";
        List<Media> list = new ArrayList<>();
        try (Connection c = DBUtil.getConnection();
             PreparedStatement ps = c.prepareStatement(sql)) {
            ps.setLong(1, postId);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    Media m = new Media();
                    m.setId(rs.getLong("id"));
                    m.setPostId(rs.getLong("post_id"));
                    m.setMediaType(rs.getString("media_type"));
                    m.setUrl(rs.getString("url"));
                    m.setCoverUrl(rs.getString("cover_url"));
                    list.add(m);
                }
            }
        }
        return list;
    }

    public List<String> findTags(long postId) throws SQLException {
        String sql = "SELECT t.name FROM post_tag pt JOIN tag t ON t.id = pt.tag_id WHERE pt.post_id = ? ORDER BY t.name";
        List<String> list = new ArrayList<>();
        try (Connection c = DBUtil.getConnection();
             PreparedStatement ps = c.prepareStatement(sql)) {
            ps.setLong(1, postId);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    list.add(rs.getString(1));
                }
            }
        }
        return list;
    }

    /** 审核：更新状态 + 写审计日志，同一事务 */
    public void audit(long postId, String action, String reason, long adminId) throws SQLException {
        String after = "APPROVE".equals(action) ? "PUBLISHED" : "REJECTED";
        try (Connection c = DBUtil.getConnection()) {
            c.setAutoCommit(false);
            try {
                String before;
                try (PreparedStatement ps = c.prepareStatement(
                        "SELECT status FROM post WHERE id = ? AND deleted_at IS NULL FOR UPDATE")) {
                    ps.setLong(1, postId);
                    try (ResultSet rs = ps.executeQuery()) {
                        if (!rs.next()) {
                            throw new SQLException("动态不存在");
                        }
                        before = rs.getString(1);
                    }
                }
                if (!"PENDING".equals(before)) {
                    throw new SQLException("该内容已处理，请刷新后重试");
                }

                try (PreparedStatement ps = c.prepareStatement(
                        "UPDATE post SET status = ?, review_note = ? WHERE id = ?")) {
                    ps.setString(1, after);
                    ps.setString(2, "APPROVE".equals(action) ? null : reason);
                    ps.setLong(3, postId);
                    ps.executeUpdate();
                }

                try (PreparedStatement ps = c.prepareStatement(
                        "INSERT INTO audit_log(admin_id, target_type, target_id, action, reason, before_status, after_status)"
                        + " VALUES (?, 'POST', ?, ?, ?, ?, ?)")) {
                    ps.setLong(1, adminId);
                    ps.setLong(2, postId);
                    ps.setString(3, action);
                    ps.setString(4, reason);
                    ps.setString(5, before);
                    ps.setString(6, after);
                    ps.executeUpdate();
                }
                c.commit();
            } catch (Exception e) {
                c.rollback();
                if (e instanceof SQLException) {
                    throw (SQLException) e;
                }
                throw new SQLException(e);
            } finally {
                c.setAutoCommit(true);
            }
        }
    }

    public int countAll() throws SQLException {
        return count("SELECT COUNT(*) FROM post WHERE deleted_at IS NULL");
    }

    public int countByStatus(String status) throws SQLException {
        try (Connection c = DBUtil.getConnection();
             PreparedStatement ps = c.prepareStatement(
                     "SELECT COUNT(*) FROM post WHERE deleted_at IS NULL AND status = ?")) {
            ps.setString(1, status);
            try (ResultSet rs = ps.executeQuery()) {
                rs.next();
                return rs.getInt(1);
            }
        }
    }

    public int countToday() throws SQLException {
        return count("SELECT COUNT(*) FROM post WHERE deleted_at IS NULL AND DATE(created_at) = CURDATE()");
    }

    public Map<String, Integer> statusCounts() throws SQLException {
        Map<String, Integer> map = new LinkedHashMap<>();
        map.put("PENDING", 0);
        map.put("PUBLISHED", 0);
        map.put("REJECTED", 0);
        try (Connection c = DBUtil.getConnection();
             PreparedStatement ps = c.prepareStatement(
                     "SELECT status, COUNT(*) FROM post WHERE deleted_at IS NULL GROUP BY status");
             ResultSet rs = ps.executeQuery()) {
            while (rs.next()) {
                map.put(rs.getString(1), rs.getInt(2));
            }
        }
        return map;
    }

    public List<DayCount> last7Days() throws SQLException {
        Map<String, Integer> counts = new HashMap<>();
        String sql = "SELECT DATE(created_at) d, COUNT(*) c FROM post"
                + " WHERE deleted_at IS NULL AND created_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)"
                + " GROUP BY DATE(created_at)";
        try (Connection c = DBUtil.getConnection();
             PreparedStatement ps = c.prepareStatement(sql);
             ResultSet rs = ps.executeQuery()) {
            while (rs.next()) {
                counts.put(rs.getString(1), rs.getInt(2));
            }
        }
        List<DayCount> list = new ArrayList<>();
        LocalDate today = LocalDate.now();
        for (int i = 6; i >= 0; i--) {
            LocalDate d = today.minusDays(i);
            list.add(new DayCount(String.format("%02d-%02d", d.getMonthValue(), d.getDayOfMonth()),
                    counts.getOrDefault(d.toString(), 0)));
        }
        return list;
    }

    private int count(String sql) throws SQLException {
        try (Connection c = DBUtil.getConnection();
             PreparedStatement ps = c.prepareStatement(sql);
             ResultSet rs = ps.executeQuery()) {
            rs.next();
            return rs.getInt(1);
        }
    }

    private int bind(PreparedStatement ps, List<Object> params) throws SQLException {
        int idx = 1;
        for (Object p : params) {
            if (p instanceof Integer) {
                ps.setInt(idx++, (Integer) p);
            } else {
                ps.setString(idx++, String.valueOf(p));
            }
        }
        return idx;
    }

    private Post map(ResultSet rs) throws SQLException {
        Post p = new Post();
        p.setId(rs.getLong("id"));
        p.setUserId(rs.getLong("user_id"));
        p.setContent(rs.getString("content"));
        p.setStatus(rs.getString("status"));
        p.setRiskScore(rs.getDouble("risk_score"));
        p.setReviewNote(rs.getString("review_note"));
        p.setLikeCount(rs.getInt("like_count"));
        p.setCommentCount(rs.getInt("comment_count"));
        p.setRatingSum(rs.getInt("rating_sum"));
        p.setRatingCount(rs.getInt("rating_count"));
        p.setCreatedAt(rs.getTimestamp("created_at"));
        p.setAuthorName(rs.getString("nickname"));
        p.setAuthorUsername(rs.getString("username"));
        p.setMediaCount(rs.getInt("media_count"));
        p.setCoverUrl(rs.getString("cover_url"));
        return p;
    }
}
