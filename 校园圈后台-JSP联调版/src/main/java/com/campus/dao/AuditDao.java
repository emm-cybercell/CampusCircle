package com.campus.dao;

import com.campus.entity.AuditLog;
import com.campus.util.DBUtil;
import com.campus.util.Page;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;

public class AuditDao {

    private static final String BASE =
            "SELECT a.*, u.nickname FROM audit_log a JOIN sys_user u ON u.id = a.admin_id ";

    public Page<AuditLog> page(int page, int pageSize) throws SQLException {
        int total;
        try (Connection c = DBUtil.getConnection();
             PreparedStatement ps = c.prepareStatement("SELECT COUNT(*) FROM audit_log");
             ResultSet rs = ps.executeQuery()) {
            rs.next();
            total = rs.getInt(1);
        }

        List<AuditLog> list = new ArrayList<>();
        String sql = BASE + " ORDER BY a.created_at DESC, a.id DESC LIMIT ?, ?";
        try (Connection c = DBUtil.getConnection();
             PreparedStatement ps = c.prepareStatement(sql)) {
            ps.setInt(1, (page - 1) * pageSize);
            ps.setInt(2, pageSize);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    list.add(map(rs));
                }
            }
        }
        return new Page<>(list, page, pageSize, total);
    }

    public List<AuditLog> recent(int limit) throws SQLException {
        List<AuditLog> list = new ArrayList<>();
        String sql = BASE + " ORDER BY a.created_at DESC, a.id DESC LIMIT ?";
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

    public List<AuditLog> findByTarget(String targetType, long targetId) throws SQLException {
        List<AuditLog> list = new ArrayList<>();
        String sql = BASE + " WHERE a.target_type = ? AND a.target_id = ? ORDER BY a.created_at DESC";
        try (Connection c = DBUtil.getConnection();
             PreparedStatement ps = c.prepareStatement(sql)) {
            ps.setString(1, targetType);
            ps.setLong(2, targetId);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    list.add(map(rs));
                }
            }
        }
        return list;
    }

    public int countAll() throws SQLException {
        try (Connection c = DBUtil.getConnection();
             PreparedStatement ps = c.prepareStatement("SELECT COUNT(*) FROM audit_log");
             ResultSet rs = ps.executeQuery()) {
            rs.next();
            return rs.getInt(1);
        }
    }

    private AuditLog map(ResultSet rs) throws SQLException {
        AuditLog a = new AuditLog();
        a.setId(rs.getLong("id"));
        a.setAdminId(rs.getLong("admin_id"));
        a.setAdminName(rs.getString("nickname"));
        a.setTargetType(rs.getString("target_type"));
        a.setTargetId(rs.getLong("target_id"));
        a.setAction(rs.getString("action"));
        a.setReason(rs.getString("reason"));
        a.setBeforeStatus(rs.getString("before_status"));
        a.setAfterStatus(rs.getString("after_status"));
        a.setCreatedAt(rs.getTimestamp("created_at"));
        return a;
    }
}
