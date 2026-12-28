package com.campuscircle.v1;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.regex.Pattern;

@Component
@RequiredArgsConstructor
public class V1AuthInterceptor implements HandlerInterceptor {

    private static final Pattern PUBLIC_POST_DETAIL = Pattern.compile("^/api/v1/posts/\\d+$");
    private static final Pattern PUBLIC_USER_PROFILE = Pattern.compile("^/api/v1/users/\\d+/profile$");

    private final V1JwtService jwtService;
    private final V1Common common;
    private final ObjectMapper objectMapper;

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) throws Exception {
        if ("OPTIONS".equalsIgnoreCase(request.getMethod())) {
            return true;
        }
        boolean publicGet = isPublicGet(request);
        String header = request.getHeader(HttpHeaders.AUTHORIZATION);
        if (header == null || !header.startsWith("Bearer ")) {
            if (publicGet) {
                V1Context.setUserId(null);
                return true;
            }
            return write(response, V1Resp.fail(40101, "未登录或访问令牌缺失", null));
        }
        String token = header.substring(7).trim();
        if (token.isEmpty()) {
            if (publicGet) {
                V1Context.setUserId(null);
                return true;
            }
            return write(response, V1Resp.fail(40101, "未登录或访问令牌缺失", null));
        }
        try {
            V1JwtService.TokenClaims claims = jwtService.parse(token, "access", 40101);
            Map<String, Object> user = common.userRow(claims.userId());
            if (user == null || !"1".equals(String.valueOf(user.get("status")))
                    || lngInt(user.get("token_version")) != claims.tv()) {
                return write(response, V1Resp.fail(40102, "登录状态已失效，请重新登录", null));
            }
            String uri = request.getRequestURI();
            boolean allowWhenMustChangePwd = "/api/v1/auth/password".equals(uri)
                    || "/api/v1/auth/logout".equals(uri)
                    || "/api/v1/auth/me".equals(uri);
            if ("1".equals(String.valueOf(user.get("must_change_pwd"))) && !allowWhenMustChangePwd) {
                Map<String, Object> data = new LinkedHashMap<>();
                data.put("mustChangePwd", true);
                return write(response, V1Resp.fail(40302, "PWD_CHANGE_REQUIRED：首次登录或密码被重置，请先修改密码", data));
            }
            V1Context.setUserId(claims.userId());
            return true;
        } catch (V1Exception e) {
            return write(response, V1Resp.fail(e.getCode(), e.getMessage(), e.getData()));
        }
    }

    private boolean isPublicGet(HttpServletRequest request) {
        if (!"GET".equalsIgnoreCase(request.getMethod())) {
            return false;
        }
        String uri = request.getRequestURI();
        return "/api/v1/posts".equals(uri)
                || "/api/v1/tags/hot".equals(uri)
                || "/api/v1/users/circle".equals(uri)
                || PUBLIC_POST_DETAIL.matcher(uri).matches()
                || PUBLIC_USER_PROFILE.matcher(uri).matches();
    }

    private int lngInt(Object o) {
        if (o instanceof Number n) return n.intValue();
        try { return Integer.parseInt(String.valueOf(o)); } catch (Exception e) { return 1; }
    }

    private boolean write(HttpServletResponse response, Map<String, Object> body) throws Exception {
        response.setStatus(HttpServletResponse.SC_OK);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.setContentType("application/json;charset=UTF-8");
        response.getWriter().write(objectMapper.writeValueAsString(body));
        return false;
    }

    @Override
    public void afterCompletion(HttpServletRequest request, HttpServletResponse response, Object handler, Exception ex) {
        V1Context.clear();
    }
}
