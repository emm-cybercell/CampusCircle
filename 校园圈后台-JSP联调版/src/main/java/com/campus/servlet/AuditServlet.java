package com.campus.servlet;

import com.campus.dao.AuditDao;
import jakarta.servlet.ServletException;
import jakarta.servlet.annotation.WebServlet;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import java.io.IOException;

@WebServlet("/audit")
public class AuditServlet extends HttpServlet {

    private final AuditDao auditDao = new AuditDao();

    @Override
    protected void doGet(HttpServletRequest req, HttpServletResponse resp)
            throws ServletException, IOException {
        try {
            int page = 1;
            try {
                page = Integer.parseInt(req.getParameter("page"));
            } catch (Exception ignored) {
            }
            req.setAttribute("pageData", auditDao.page(page, 15));
            req.setAttribute("pageTitle", "审核日志");
            req.setAttribute("activeMenu", "audit");
            req.getRequestDispatcher("/WEB-INF/views/audit.jsp").forward(req, resp);
        } catch (Exception e) {
            throw new ServletException(e);
        }
    }
}
