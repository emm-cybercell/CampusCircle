package com.campus.servlet;

import com.campus.dao.CommentDao;
import com.campus.entity.User;
import jakarta.servlet.ServletException;
import jakarta.servlet.annotation.WebServlet;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import java.io.IOException;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

@WebServlet("/comments")
public class CommentServlet extends HttpServlet {

    private final CommentDao commentDao = new CommentDao();

    @Override
    protected void doGet(HttpServletRequest req, HttpServletResponse resp)
            throws ServletException, IOException {
        try {
            int page = parseInt(req.getParameter("page"), 1);
            String status = req.getParameter("status");
            String keyword = req.getParameter("keyword");
            req.setAttribute("pageData", commentDao.page(status, keyword, page, 10));
            req.setAttribute("status", status);
            req.setAttribute("keyword", keyword);
            req.setAttribute("pageTitle", "评论管理");
            req.setAttribute("activeMenu", "comments");
            req.getRequestDispatcher("/WEB-INF/views/comments.jsp").forward(req, resp);
        } catch (Exception e) {
            throw new ServletException(e);
        }
    }

    @Override
    protected void doPost(HttpServletRequest req, HttpServletResponse resp)
            throws ServletException, IOException {
        req.setCharacterEncoding("UTF-8");
        User admin = (User) req.getSession().getAttribute("admin");
        try {
            long id = Long.parseLong(req.getParameter("id"));
            int status = Integer.parseInt(req.getParameter("status"));
            commentDao.setStatus(id, status, admin.getId());
            String msg = status == 1 ? "评论已恢复显示" : "评论已隐藏";
            resp.sendRedirect(req.getContextPath() + "/comments?msg=" + encode(msg));
        } catch (Exception e) {
            throw new ServletException(e);
        }
    }

    private static int parseInt(String s, int def) {
        try {
            return Integer.parseInt(s);
        } catch (Exception e) {
            return def;
        }
    }

    private static String encode(String s) {
        return URLEncoder.encode(s, StandardCharsets.UTF_8);
    }
}
