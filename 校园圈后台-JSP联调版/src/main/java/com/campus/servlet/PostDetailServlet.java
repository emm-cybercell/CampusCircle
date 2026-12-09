package com.campus.servlet;

import com.campus.dao.AuditDao;
import com.campus.dao.CommentDao;
import com.campus.dao.PostDao;
import jakarta.servlet.ServletException;
import jakarta.servlet.annotation.WebServlet;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import java.io.IOException;

@WebServlet("/posts/detail")
public class PostDetailServlet extends HttpServlet {

    private final PostDao postDao = new PostDao();
    private final CommentDao commentDao = new CommentDao();
    private final AuditDao auditDao = new AuditDao();

    @Override
    protected void doGet(HttpServletRequest req, HttpServletResponse resp)
            throws ServletException, IOException {
        try {
            long id = Long.parseLong(req.getParameter("id"));
            req.setAttribute("post", postDao.findById(id));
            req.setAttribute("comments", commentDao.findByPost(id, 50));
            req.setAttribute("trail", auditDao.findByTarget("POST", id));
            req.setAttribute("pageTitle", "内容详情");
            req.setAttribute("activeMenu", "posts");
            req.getRequestDispatcher("/WEB-INF/views/post-detail.jsp").forward(req, resp);
        } catch (Exception e) {
            throw new ServletException(e);
        }
    }
}
