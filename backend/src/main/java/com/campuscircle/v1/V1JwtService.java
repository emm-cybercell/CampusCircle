package com.campuscircle.v1;

import com.campuscircle.config.JwtProperties;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

@Service
public class V1JwtService {
    public record TokenClaims(Long userId, String typ, int tv, String role) {}

    private final SecretKey key;

    public V1JwtService(JwtProperties properties) {
        this.key = Keys.hmacShaKeyFor(properties.secret().getBytes(StandardCharsets.UTF_8));
    }

    public Map<String, Object> issuePair(long userId, int tokenVersion, String role) {
        long now = System.currentTimeMillis();
        String safeRole = "ADMIN".equalsIgnoreCase(role) ? "ADMIN" : "USER";
        String access = Jwts.builder()
                .subject(String.valueOf(userId))
                .claim("typ", "access")
                .claim("tv", tokenVersion)
                .claim("role", safeRole)
                .claim("jti", "at_" + UUID.randomUUID().toString().substring(0, 8))
                .issuedAt(new Date(now))
                .expiration(new Date(now + 7200L * 1000L))
                .signWith(key).compact();
        String refresh = Jwts.builder()
                .subject(String.valueOf(userId))
                .claim("typ", "refresh")
                .claim("tv", tokenVersion)
                .claim("role", safeRole)
                .claim("jti", "rt_" + UUID.randomUUID().toString().substring(0, 8))
                .issuedAt(new Date(now))
                .expiration(new Date(now + 7L * 86400L * 1000L))
                .signWith(key).compact();
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("accessToken", access);
        m.put("refreshToken", refresh);
        return m;
    }

    public TokenClaims parse(String token, String expectedType, int failCode) {
        try {
            Claims c = Jwts.parser().verifyWith(key).build().parseSignedClaims(token).getPayload();
            String typ = c.get("typ", String.class);
            if (!expectedType.equals(typ)) {
                throw new V1Exception(failCode, expectedType.equals("refresh") ? "刷新令牌已过期或无效，请重新登录" : "访问令牌无效");
            }
            Number tv = c.get("tv", Number.class);
            String role = c.get("role", String.class);
            return new TokenClaims(Long.valueOf(c.getSubject()), typ, tv == null ? 1 : tv.intValue(), role == null ? "USER" : role);
        } catch (V1Exception e) {
            throw e;
        } catch (JwtException | IllegalArgumentException e) {
            throw new V1Exception(failCode, expectedType.equals("refresh")
                    ? "刷新令牌已过期或无效，请重新登录" : "访问令牌已过期或无效");
        }
    }
}
