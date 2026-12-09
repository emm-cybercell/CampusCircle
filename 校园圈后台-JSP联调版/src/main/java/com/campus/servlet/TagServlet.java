package com.campus.servlet;

import com.campus.dao.TagDao;
import jakarta.servlet.ServletException;
import jakarta.servlet.annotation.WebServlet;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import java.io.IOException;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

@WebServlet("/tags")
public class TagServlet extends HttpServlet {

    private final TagDao tagDao = new TagDao();

    @Override
    protected void doGet(HttpServletRequest req, HttpServletResponse resp)
            throws ServletException, IOException {
        try {
            req.setAttribute("tags", tagDao.list());
            req.setAttribute("pageTitle", "标签管理");
            req.setAttribute("activeMenu", "tags");
            req.getRequestDispatcher("/WEB-INF/views/tags.jsp").forward(req, resp);
        } catch (Exception e) {
            throw new ServletException(e);
        }
    }

    @Override
    protected void doPost(HttpServletRequest req, HttpServletResponse resp)
            throws ServletException, IOException {
        req.setCharacterEncoding("UTF-8");
        String action = req.getParameter("action");
        String msg;
        try {
            if ("add".equals(action)) {
                String name = req.getParameter("name");
                if (name == null || name.isBlank()) {
                    throw new IllegalArgumentException("标签名不能为空");
                }
                tagDao.add(name.trim());
                msg = "标签已添加";
            } else if ("delete".equals(action)) {
                tagDao.delete(Long.parseLong(req.getParameter("id")));
                msg = "标签已删除";
            } else {
                throw new IllegalArgumentException("未知操作");
            }
            resp.sendRedirect(req.getContextPath() + "/tags?msg=" + encode(msg));
        } catch (Exception e) {
            resp.sendRedirect(req.getContextPath() + "/tags?err=" + encode(e.getMessage()));
        }
    }

    private static String encode(String s) {
        return URLEncoder.encode(s == null ? "" : s, StandardCharsets.UTF_8);
    }
}
