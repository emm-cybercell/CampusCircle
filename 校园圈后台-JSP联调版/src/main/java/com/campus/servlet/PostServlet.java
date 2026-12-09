package com.campus.servlet;

import com.campus.dao.PostDao;
import jakarta.servlet.ServletException;
import jakarta.servlet.annotation.WebServlet;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import java.io.IOException;

@WebServlet("/posts")
public class PostServlet extends HttpServlet {

    private final PostDao postDao = new PostDao();

    @Override
    protected void doGet(HttpServletRequest req, HttpServletResponse resp)
            throws ServletException, IOException {
        try {
            int page = parseInt(req.getParameter("page"), 1);
            String status = req.getParameter("status");
            String keyword = req.getParameter("keyword");
            req.setAttribute("pageData", postDao.page(status, keyword, page, 10));
            req.setAttribute("statusCounts", postDao.statusCounts());
            req.setAttribute("status", status == null ? "" : status);
            req.setAttribute("keyword", keyword);
            req.setAttribute("pageTitle", "内容管理");
            req.setAttribute("activeMenu", "posts");
            req.getRequestDispatcher("/WEB-INF/views/posts.jsp").forward(req, resp);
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
}
