package com.campus.dao;

import com.campus.entity.User;
import com.campus.util.DBUtil;
import com.campus.util.Page;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;

public class UserDao {

    public User findByUsername(String username) throws SQLException {
        String sql = "SELECT * FROM sys_user WHERE username = ?";
        try (Connection c = DBUtil.getConnection();
             PreparedStatement ps = c.prepareStatement(sql)) {
            ps.setString(1, username);
            try (ResultSet rs = ps.executeQuery()) {
                return rs.next() ? map(rs) : null;
            }
        }
    }

    public Page<User> page(String keyword, String status, int page, int pageSize) throws SQLException {
        StringBuilder where = new StringBuilder(" WHERE 1=1");
        List<Object> params = new ArrayList<>();
        if (keyword != null && !keyword.isBlank()) {
            where.append(" AND (nickname LIKE ? OR username LIKE ?)");
            String like = "%" + keyword.trim() + "%";
            params.add(like);
            params.add(like);
        }
        if (status != null && !status.isBlank()) {
            where.append(" AND status = ?");
            params.add(Integer.parseInt(status));
        }

        int total;
        try (Connection c = DBUtil.getConnection();
             PreparedStatement ps = c.prepareStatement("SELECT COUNT(*) FROM sys_user" + where)) {
            bind(ps, params);
            try (ResultSet rs = ps.executeQuery()) {
                rs.next();
                total = rs.getInt(1);
            }
        }

        List<User> list = new ArrayList<>();
        String sql = "SELECT * FROM sys_user" + where + " ORDER BY id DESC LIMIT ?, ?";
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

    public void updateStatus(long id, int status) throws SQLException {
        try (Connection c = DBUtil.getConnection();
             PreparedStatement ps = c.prepareStatement("UPDATE sys_user SET status = ? WHERE id = ?")) {
            ps.setInt(1, status);
            ps.setLong(2, id);
            ps.executeUpdate();
        }
    }

    /** 启用/禁用用户，同时写审计日志 */
    public void updateStatusWithAudit(long id, int status, long adminId) throws SQLException {
        String action = status == 1 ? "ENABLE_USER" : "DISABLE_USER";
        String after = status == 1 ? "NORMAL" : "DISABLED";
        try (Connection c = DBUtil.getConnection()) {
            c.setAutoCommit(false);
            try {
                String before;
                try (PreparedStatement ps = c.prepareStatement(
                        "SELECT status FROM sys_user WHERE id = ? FOR UPDATE")) {
                    ps.setLong(1, id);
                    try (ResultSet rs = ps.executeQuery()) {
                        if (!rs.next()) {
                            throw new SQLException("用户不存在");
                        }
                        before = rs.getInt(1) == 1 ? "NORMAL" : "DISABLED";
                    }
                }
                try (PreparedStatement ps = c.prepareStatement("UPDATE sys_user SET status = ? WHERE id = ?")) {
                    ps.setInt(1, status);
                    ps.setLong(2, id);
                    ps.executeUpdate();
                }
                try (PreparedStatement ps = c.prepareStatement(
                        "INSERT INTO audit_log(admin_id, target_type, target_id, action, reason, before_status, after_status)"
                        + " VALUES (?, 'USER', ?, ?, NULL, ?, ?)")) {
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
        return count("SELECT COUNT(*) FROM sys_user");
    }

    public int countActive() throws SQLException {
        return count("SELECT COUNT(*) FROM sys_user WHERE status = 1");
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

    private User map(ResultSet rs) throws SQLException {
        User u = new User();
        u.setId(rs.getLong("id"));
        u.setUsername(rs.getString("username"));
        u.setPasswordHash(rs.getString("password_hash"));
        u.setNickname(rs.getString("nickname"));
        u.setAvatarUrl(rs.getString("avatar_url"));
        u.setBio(rs.getString("bio"));
        u.setRole(rs.getString("role"));
        u.setStatus(rs.getInt("status"));
        u.setCreatedAt(rs.getTimestamp("created_at"));
        return u;
    }
}
