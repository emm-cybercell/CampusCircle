package com.campuscircle.security;

import com.campuscircle.common.BizException;
import com.campuscircle.config.JwtProperties;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Date;

@Component
public class JwtUtil {

    public record ParsedUser(Long userId, String role, int tokenVersion) {
    }

    private final SecretKey key;
    private final Duration ttl;

    public JwtUtil(JwtProperties properties) {
        byte[] bytes = properties.secret().getBytes(StandardCharsets.UTF_8);
        if (bytes.length < 32) {
            throw new IllegalStateException("app.jwt.secret 至少需要 32 字节");
        }
        this.key = Keys.hmacShaKeyFor(bytes);
        this.ttl = Duration.ofDays(properties.expireDays());
    }

    public String createToken(Long userId, String role, int tokenVersion) {
        Date now = new Date();
        return Jwts.builder()
                .subject(String.valueOf(userId))
                .claim("typ", "access")
                .claim("role", role)
                .claim("tv", tokenVersion)
                .issuedAt(now)
                .expiration(new Date(now.getTime() + ttl.toMillis()))
                .signWith(key)
                .compact();
    }

    public ParsedUser parse(String token) {
        try {
            Claims claims = Jwts.parser().verifyWith(key).build()
                    .parseSignedClaims(token).getPayload();
            String typ = claims.get("typ", String.class);
            if (!"access".equals(typ)) {
                throw BizException.unauthorized("登录凭证类型无效");
            }
            Number tv = claims.get("tv", Number.class);
            return new ParsedUser(Long.valueOf(claims.getSubject()),
                    claims.get("role", String.class),
                    tv == null ? 1 : tv.intValue());
        } catch (BizException e) {
            throw e;
        } catch (JwtException | IllegalArgumentException e) {
            throw BizException.unauthorized("登录凭证无效或已过期");
        }
    }
}
