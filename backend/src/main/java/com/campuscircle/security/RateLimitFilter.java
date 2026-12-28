package com.campuscircle.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 轻量内存滑动窗口限流器：防护登录爆破、恶意注册、上传打满磁盘与 AI 额度滥用。
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 1)
@RequiredArgsConstructor
public class RateLimitFilter extends OncePerRequestFilter {

    private final ObjectMapper objectMapper;
    private final ConcurrentHashMap<String, Deque<Long>> buckets = new ConcurrentHashMap<>();

    @Value("${app.ratelimit.enabled:true}")
    private boolean enabled;

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {
        if (!enabled || "OPTIONS".equalsIgnoreCase(request.getMethod())) {
            filterChain.doFilter(request, response);
            return;
        }
        String uri = request.getRequestURI();
        String method = request.getMethod().toUpperCase();
        Rule rule = matchRule(uri, method);
        if (rule != null) {
            String ip = clientIp(request);
            String key = rule.bucket + ":" + ip;
            if (!allow(key, rule.limit, rule.windowMs)) {
                response.setStatus(429);
                response.setCharacterEncoding(StandardCharsets.UTF_8.name());
                response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                Map<String, Object> body = new LinkedHashMap<>();
                body.put("code", 429);
                body.put("message", "请求过于频繁，请稍后再试");
                body.put("data", null);
                response.getWriter().write(objectMapper.writeValueAsString(body));
                return;
            }
        }
        filterChain.doFilter(request, response);
    }

    private Rule matchRule(String uri, String method) {
        if ("POST".equals(method) && (uri.equals("/api/v1/auth/login") || uri.equals("/api/auth/login")
                || uri.equals("/api/admin/auth/login"))) {
            return new Rule("login", 20, 60_000L);
        }
        if ("POST".equals(method) && uri.equals("/api/v1/auth/register")) {
            return new Rule("register", 10, 600_000L);
        }
        if ("POST".equals(method) && (uri.equals("/api/v1/media/upload") || uri.equals("/api/files")
                || uri.equals("/api/v1/users/me/avatar"))) {
            return new Rule("upload", 30, 60_000L);
        }
        if ("POST".equals(method) && (uri.startsWith("/api/v1/ai/") || uri.startsWith("/api/ai/"))) {
            return new Rule("ai", 20, 60_000L);
        }
        return null;
    }

    private boolean allow(String key, int limit, long windowMs) {
        long now = System.currentTimeMillis();
        if (buckets.size() > 10_000) {
            buckets.clear();
        }
        Deque<Long> q = buckets.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (q) {
            while (!q.isEmpty() && now - q.peekFirst() > windowMs) {
                q.pollFirst();
            }
            if (q.size() >= limit) {
                return false;
            }
            q.addLast(now);
            return true;
        }
    }

    private String clientIp(HttpServletRequest req) {
        String xff = req.getHeader("X-Forwarded-For");
        if (xff != null && !xff.isBlank()) {
            return xff.split(",")[0].trim();
        }
        String real = req.getHeader("X-Real-IP");
        if (real != null && !real.isBlank()) {
            return real.trim();
        }
        return req.getRemoteAddr() == null ? "unknown" : req.getRemoteAddr();
    }

    private record Rule(String bucket, int limit, long windowMs) {
    }
}
