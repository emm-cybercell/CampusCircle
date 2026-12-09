package com.campus.dao;

import com.campus.entity.Comment;
import com.campus.util.DBUtil;
import com.campus.util.Page;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;

public class CommentDao {

    private static final String BASE =
            "SELECT c.*, u.nickname, p.content AS post_content "
            + "FROM comment c JOIN sys_user u ON u.id = c.user_id "
            + "JOIN post p ON p.id = c.post_id ";

    public Page<Comment> page(String status, String keyword, int page, int pageSize) throws SQLException {
        StringBuilder where = new StringBuilder(" WHERE c.deleted_at IS NULL");
        List<Object> params = new ArrayList<>();
        if (status != null && !status.isBlank()) {
            where.append(" AND c.status = ?");
            params.add(Integer.parseInt(status));
        }
        if (keyword != null && !keyword.isBlank()) {
            where.append(" AND (c.content LIKE ? OR u.nickname LIKE ? OR p.content LIKE ?)");
            String like = "%" + keyword.trim() + "%";
            params.add(like);
            params.add(like);
            params.add(like);
        }

        int total;
        String countSql = "SELECT COUNT(*) FROM comment c JOIN sys_user u ON u.id = c.user_id"
                + " JOIN post p ON p.id = c.post_id" + where;
        try (Connection c = DBUtil.getConnection();
             PreparedStatement ps = c.prepareStatement(countSql)) {
            bind(ps, params);
            try (ResultSet rs = ps.executeQuery()) {
                rs.next();
                total = rs.getInt(1);
            }
        }

        List<Comment> list = new ArrayList<>();
        String sql = BASE + where + " ORDER BY c.created_at DESC LIMIT ?, ?";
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

    public List<Comment> findByPost(long postId, int limit) throws SQLException {
        String sql = BASE + " WHERE c.post_id = ? AND c.deleted_at IS NULL ORDER BY c.created_at ASC LIMIT ?";
        List<Comment> list = new ArrayList<>();
        try (Connection c = DBUtil.getConnection();
             PreparedStatement ps = c.prepareStatement(sql)) {
            ps.setLong(1, postId);
            ps.setInt(2, limit);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    list.add(map(rs));
                }
            }
        }
        return list;
    }

    /** 隐藏/恢复评论，同时写审计日志 */
    public void setStatus(long id, int status, long adminId) throws SQLException {
        String action = status == 1 ? "SHOW_COMMENT" : "HIDE_COMMENT";
        String after = status == 1 ? "VISIBLE" : "HIDDEN";
        try (Connection c = DBUtil.getConnection()) {
            c.setAutoCommit(false);
            try {
                String before;
                try (PreparedStatement ps = c.prepareStatement(
                        "SELECT status FROM comment WHERE id = ? AND deleted_at IS NULL FOR UPDATE")) {
                    ps.setLong(1, id);
                    try (ResultSet rs = ps.executeQuery()) {
                        if (!rs.next()) {
                            throw new SQLException("评论不存在");
                        }
                        before = rs.getInt(1) == 1 ? "VISIBLE" : "HIDDEN";
                    }
                }
                try (PreparedStatement ps = c.prepareStatement("UPDATE comment SET status = ? WHERE id = ?")) {
                    ps.setInt(1, status);
                    ps.setLong(2, id);
                    ps.executeUpdate();
                }
                try (PreparedStatement ps = c.prepareStatement(
                        "INSERT INTO audit_log(admin_id, target_type, target_id, action, reason, before_status, after_status)"
                        + " VALUES (?, 'COMMENT', ?, ?, NULL, ?, ?)")) {
                    ps.setLong(1, adminId);
                    ps.setLong(2, id);
                    ps.setString(3, action);
                    ps.setString(4, before);
                    ps.setString(5, after);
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
        try (Connection c = DBUtil.getConnection();
             PreparedStatement ps = c.prepareStatement("SELECT COUNT(*) FROM comment WHERE deleted_at IS NULL");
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

    private Comment map(ResultSet rs) throws SQLException {
        Comment c = new Comment();
        c.setId(rs.getLong("id"));
        c.setPostId(rs.getLong("post_id"));
        c.setPostContent(rs.getString("post_content"));
        c.setUserId(rs.getLong("user_id"));
        c.setUserName(rs.getString("nickname"));
        c.setContent(rs.getString("content"));
        c.setStatus(rs.getInt("status"));
        c.setCreatedAt(rs.getTimestamp("created_at"));
        return c;
    }
}
