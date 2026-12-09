package com.campus.util;

import java.io.InputStream;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.Properties;

/** 数据库连接工具：读取 db.properties，支持 -D 覆盖 */
public final class DBUtil {

    private static final Properties PROPS = new Properties();

    static {
        try (InputStream in = DBUtil.class.getClassLoader().getResourceAsStream("db.properties")) {
            if (in == null) {
                throw new IllegalStateException("找不到 db.properties");
            }
            PROPS.load(in);
            Class.forName("com.mysql.cj.jdbc.Driver");
        } catch (Exception e) {
            throw new ExceptionInInitializerError(e);
        }
    }

    private DBUtil() {
    }

    public static Connection getConnection() throws SQLException {
        String url = System.getProperty("db.url", PROPS.getProperty("db.url"));
        String user = System.getProperty("db.username", PROPS.getProperty("db.username"));
        String pwd = System.getProperty("db.password", PROPS.getProperty("db.password", ""));
        return DriverManager.getConnection(url, user, pwd);
    }
}
