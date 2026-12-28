package com.campuscircle.security;

import com.campuscircle.config.JwtProperties;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;

/**
 * 生产安全启动守卫：prod profile 下禁止使用默认/弱 JWT 密钥与默认数据库密码。
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class ProdSecurityGuard {

    private static final String DEV_DEFAULT_SECRET = "campus-circle-dev-secret-key-please-change-2026";

    private final Environment environment;
    private final JwtProperties jwtProperties;

    @Value("${spring.datasource.password:}")
    private String dbPassword;

    @PostConstruct
    public void verify() {
        boolean isProd = Arrays.asList(environment.getActiveProfiles()).contains("prod");
        String secret = jwtProperties.secret() == null ? "" : jwtProperties.secret().trim();
        if (secret.getBytes(StandardCharsets.UTF_8).length < 32) {
            throw new IllegalStateException("app.jwt.secret 至少需要 32 字节");
        }
        if (isProd) {
            if (DEV_DEFAULT_SECRET.equals(secret) || secret.toLowerCase().contains("please-change")) {
                throw new IllegalStateException("生产环境禁止使用默认 JWT_SECRET，请通过环境变量注入至少 32 字节的随机密钥");
            }
            if (dbPassword == null || dbPassword.isBlank() || "root".equals(dbPassword) || "123456".equals(dbPassword)) {
                throw new IllegalStateException("生产环境禁止使用空密码或弱默认 DB_PASSWORD");
            }
            log.info("生产安全启动校验通过（JWT 密钥与数据库凭据符合要求）");
        } else if (DEV_DEFAULT_SECRET.equals(secret)) {
            log.warn("当前为非生产模式，正在使用默认开发 JWT_SECRET；上线部署时请开启 SPRING_PROFILES_ACTIVE=prod 并设置强密钥");
        }
    }
}
