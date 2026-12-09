package com.campus.servlet;

import com.campus.dao.CommentDao;
import com.campus.dao.PostDao;
import com.campus.dao.TagDao;
import com.campus.dao.UserDao;
import jakarta.servlet.ServletException;
import jakarta.servlet.annotation.WebServlet;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import java.io.IOException;

@WebServlet("/stats")
public class StatsServlet extends HttpServlet {

    private final UserDao userDao = new UserDao();
    private final PostDao postDao = new PostDao();
    private final CommentDao commentDao = new CommentDao();
    private final TagDao tagDao = new TagDao();

    @Override
    protected void doGet(HttpServletRequest req, HttpServletResponse resp)
            throws ServletException, IOException {
        try {
            req.setAttribute("userCount", userDao.countAll());
            req.setAttribute("postCount", postDao.countAll());
            req.setAttribute("commentCount", commentDao.countAll());
            req.setAttribute("statusCounts", postDao.statusCounts());
            java.util.List<com.campus.entity.DayCount> days = postDao.last7Days();
            req.setAttribute("days", days);
            req.setAttribute("maxDay", Math.max(1, days.stream().mapToInt(com.campus.entity.DayCount::getCount).max().orElse(1)));
            req.setAttribute("tags", tagDao.list());
            req.setAttribute("pageTitle", "统计分析");
            req.setAttribute("activeMenu", "stats");
            req.getRequestDispatcher("/WEB-INF/views/stats.jsp").forward(req, resp);
        } catch (Exception e) {
            throw new ServletException(e);
        }
    }
}
