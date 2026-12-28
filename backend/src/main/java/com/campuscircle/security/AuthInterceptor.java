package com.campuscircle.security;

import com.campuscircle.common.BizException;
import com.campuscircle.common.Result;
import com.campuscircle.common.UserContext;
import com.campuscircle.entity.User;
import com.campuscircle.mapper.UserMapper;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

import java.nio.charset.StandardCharsets;

@Component
@RequiredArgsConstructor
public class AuthInterceptor implements HandlerInterceptor {

    private final JwtUtil jwtUtil;
    private final UserMapper userMapper;
    private final ObjectMapper objectMapper;

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) throws Exception {
        if ("OPTIONS".equalsIgnoreCase(request.getMethod())) {
            return true;
        }
        String header = request.getHeader(HttpHeaders.AUTHORIZATION);
        if (header == null || !header.startsWith("Bearer ")) {
            writeJson(response, HttpServletResponse.SC_UNAUTHORIZED, 401, "请先登录");
            return false;
        }
        try {
            JwtUtil.ParsedUser parsed = jwtUtil.parse(header.substring(7).trim());
            User dbUser = userMapper.selectById(parsed.userId());
            int dbTv = dbUser == null || dbUser.getTokenVersion() == null ? -1 : dbUser.getTokenVersion();
            if (dbUser == null || dbUser.getStatus() == null || dbUser.getStatus() != 1 || dbTv != parsed.tokenVersion()) {
                writeJson(response, HttpServletResponse.SC_UNAUTHORIZED, 401, "登录状态已失效，请重新登录");
                return false;
            }
            String uri = request.getRequestURI();
            boolean allowWhenMustChangePwd = "/api/auth/password".equals(uri)
                    || "/api/admin/auth/password".equals(uri)
                    || "/api/admin/auth/logout".equals(uri);
            if (dbUser.getMustChangePwd() != null && dbUser.getMustChangePwd() == 1 && !allowWhenMustChangePwd) {
                writeJson(response, HttpServletResponse.SC_FORBIDDEN, 40302, "首次登录或密码被重置，请先修改密码");
                return false;
            }
            UserContext.set(new UserContext.CurrentUser(dbUser.getId(), dbUser.getRole()));
            return true;
        } catch (BizException e) {
            writeJson(response, HttpServletResponse.SC_UNAUTHORIZED, 401, e.getMessage());
            return false;
        }
    }

    @Override
    public void afterCompletion(HttpServletRequest request, HttpServletResponse response,
                                Object handler, Exception ex) {
        UserContext.clear();
    }

    private void writeJson(HttpServletResponse response, int httpStatus, int code, String message) throws Exception {
        response.setStatus(httpStatus);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.getWriter().write(objectMapper.writeValueAsString(Result.fail(code, message)));
    }
}
