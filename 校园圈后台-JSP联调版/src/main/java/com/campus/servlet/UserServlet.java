package com.campus.servlet;

import com.campus.dao.UserDao;
import com.campus.entity.User;
import jakarta.servlet.ServletException;
import jakarta.servlet.annotation.WebServlet;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import java.io.IOException;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

@WebServlet("/users")
public class UserServlet extends HttpServlet {

    private final UserDao userDao = new UserDao();

    @Override
    protected void doGet(HttpServletRequest req, HttpServletResponse resp)
            throws ServletException, IOException {
        try {
            int page = parseInt(req.getParameter("page"), 1);
            String keyword = req.getParameter("keyword");
            String status = req.getParameter("status");
            req.setAttribute("pageData", userDao.page(keyword, status, page, 10));
            req.setAttribute("keyword", keyword);
            req.setAttribute("status", status);
            req.setAttribute("pageTitle", "用户管理");
            req.setAttribute("activeMenu", "users");
            req.getRequestDispatcher("/WEB-INF/views/users.jsp").forward(req, resp);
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
            userDao.updateStatusWithAudit(id, status, admin.getId());
            String msg = status == 1 ? "已启用该用户" : "已禁用该用户";
            resp.sendRedirect(req.getContextPath() + "/users?msg=" + encode(msg));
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
