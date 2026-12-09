package com.campus.servlet;

import com.campus.dao.AuditDao;
import com.campus.dao.CommentDao;
import com.campus.dao.PostDao;
import com.campus.dao.UserDao;
import jakarta.servlet.ServletException;
import jakarta.servlet.annotation.WebServlet;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import java.io.IOException;

@WebServlet("/dashboard")
public class DashboardServlet extends HttpServlet {

    private final UserDao userDao = new UserDao();
    private final PostDao postDao = new PostDao();
    private final CommentDao commentDao = new CommentDao();
    private final AuditDao auditDao = new AuditDao();

    @Override
    protected void doGet(HttpServletRequest req, HttpServletResponse resp)
            throws ServletException, IOException {
        try {
            req.setAttribute("totalUsers", userDao.countAll());
            req.setAttribute("activeUsers", userDao.countActive());
            req.setAttribute("totalPosts", postDao.countAll());
            req.setAttribute("pendingPosts", postDao.countByStatus("PENDING"));
            req.setAttribute("todayPosts", postDao.countToday());
            req.setAttribute("totalComments", commentDao.countAll());
            req.setAttribute("pendingList", postDao.pendingTop(5));
            req.setAttribute("recentAudits", auditDao.recent(6));
            java.util.List<com.campus.entity.DayCount> days = postDao.last7Days();
            req.setAttribute("days", days);
            req.setAttribute("maxDay", Math.max(1, days.stream().mapToInt(com.campus.entity.DayCount::getCount).max().orElse(1)));
            req.setAttribute("pageTitle", "数据概览");
            req.setAttribute("activeMenu", "dashboard");
            req.getRequestDispatcher("/WEB-INF/views/dashboard.jsp").forward(req, resp);
        } catch (Exception e) {
            throw new ServletException(e);
        }
    }
}
