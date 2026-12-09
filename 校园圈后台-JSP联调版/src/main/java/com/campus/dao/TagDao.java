package com.campus.dao;

import com.campus.entity.Tag;
import com.campus.util.DBUtil;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;

public class TagDao {

    public List<Tag> list() throws SQLException {
        String sql = "SELECT t.*, (SELECT COUNT(*) FROM post_tag pt WHERE pt.tag_id = t.id) AS real_count"
                + " FROM tag t ORDER BY real_count DESC, t.id";
        List<Tag> list = new ArrayList<>();
        try (Connection c = DBUtil.getConnection();
             PreparedStatement ps = c.prepareStatement(sql);
             ResultSet rs = ps.executeQuery()) {
            while (rs.next()) {
                Tag t = new Tag();
                t.setId(rs.getLong("id"));
                t.setName(rs.getString("name"));
                t.setUseCount(rs.getInt("real_count"));
                t.setCreatedAt(rs.getTimestamp("created_at"));
                list.add(t);
            }
        }
        return list;
    }

    public void add(String name) throws SQLException {
        try (Connection c = DBUtil.getConnection();
             PreparedStatement ps = c.prepareStatement("INSERT INTO tag(name) VALUES (?)")) {
            ps.setString(1, name);
            ps.executeUpdate();
        }
    }

    public void delete(long id) throws SQLException {
        try (Connection c = DBUtil.getConnection()) {
            int used;
            try (PreparedStatement ps = c.prepareStatement(
                    "SELECT COUNT(*) FROM post_tag WHERE tag_id = ?")) {
                ps.setLong(1, id);
                try (ResultSet rs = ps.executeQuery()) {
                    rs.next();
                    used = rs.getInt(1);
                }
            }
            if (used > 0) {
                throw new SQLException("该标签下还有 " + used + " 条动态，不能删除");
            }
            try (PreparedStatement ps = c.prepareStatement("DELETE FROM tag WHERE id = ?")) {
                ps.setLong(1, id);
                ps.executeUpdate();
            }
        }
    }
}
