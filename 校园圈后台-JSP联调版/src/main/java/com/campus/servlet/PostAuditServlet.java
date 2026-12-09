package com.campus.servlet;

import com.campus.dao.PostDao;
import com.campus.entity.User;
import jakarta.servlet.ServletException;
import jakarta.servlet.annotation.WebServlet;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import java.io.IOException;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

@WebServlet("/posts/audit")
public class PostAuditServlet extends HttpServlet {

    private final PostDao postDao = new PostDao();

    @Override
    protected void doPost(HttpServletRequest req, HttpServletResponse resp)
            throws ServletException, IOException {
        req.setCharacterEncoding("UTF-8");
        User admin = (User) req.getSession().getAttribute("admin");
        try {
            long id = Long.parseLong(req.getParameter("id"));
            String action = req.getParameter("action");
            String reason = req.getParameter("reason");
            if (!"APPROVE".equals(action) && !"REJECT".equals(action)) {
                throw new IllegalArgumentException("未知的审核动作");
            }
            if ("REJECT".equals(action) && (reason == null || reason.isBlank())) {
                reason = "人工驳回";
            }
            postDao.audit(id, action, reason, admin.getId());
            String msg = "APPROVE".equals(action) ? "已通过审核" : "已驳回该内容";
            resp.sendRedirect(req.getContextPath() + "/posts/detail?id=" + id + "&msg=" + encode(msg));
        } catch (Exception e) {
            throw new ServletException(e);
        }
    }

    private static String encode(String s) {
        return URLEncoder.encode(s, StandardCharsets.UTF_8);
    }
}
