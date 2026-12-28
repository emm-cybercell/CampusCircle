package com.campuscircle.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.campuscircle.entity.User;
import com.campuscircle.mapper.UserMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

import java.security.SecureRandom;
import java.time.LocalDateTime;

/**
 * 干净的生产初始化器：零演示内容、零演示学生账号，仅在系统无管理员时创建唯一管理员账号。
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class DataInitializer implements CommandLineRunner {

    private static final String PWD_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%";
    private static final SecureRandom RANDOM = new SecureRandom();

    private final UserMapper userMapper;
    private final PasswordEncoder passwordEncoder;

    @Value("${app.admin.username:admin}")
    private String adminUsername;

    @Value("${app.admin.init-password:}")
    private String adminInitPassword;

    @Override
    public void run(String... args) {
        Long adminCount = userMapper.selectCount(new LambdaQueryWrapper<User>().eq(User::getRole, "ADMIN"));
        if (adminCount != null && adminCount > 0) {
            return;
        }
        String username = StringUtils.hasText(adminUsername) ? adminUsername.trim() : "admin";
        boolean generated = !StringUtils.hasText(adminInitPassword);
        String rawPassword = generated ? generateStrongPassword(16) : adminInitPassword.trim();
        if (rawPassword.length() < 8) {
            throw new IllegalStateException("ADMIN_INIT_PASSWORD 长度至少需要 8 位");
        }

        User admin = new User();
        admin.setUsername(username);
        admin.setStudentNo(username);
        admin.setPasswordHash(passwordEncoder.encode(rawPassword));
        admin.setNickname("系统管理员");
        admin.setBio("负责平台内容审核、申诉处理与用户管理");
        admin.setClassName("平台管理组");
        admin.setRole("ADMIN");
        admin.setStatus(1);
        admin.setMustChangePwd(generated ? 1 : 0);
        admin.setTokenVersion(1);
        admin.setCreatedAt(LocalDateTime.now());
        admin.setUpdatedAt(LocalDateTime.now());
        userMapper.insert(admin);

        if (generated) {
            log.warn("================================================================");
            log.warn("首次启动已自动创建管理员账号：username={}", username);
            log.warn("一次性初始密码（首次登录将强制修改）：{}", rawPassword);
            log.warn("================================================================");
        } else {
            log.info("已根据环境变量初始化管理员账号：username={}", username);
        }
    }

    private String generateStrongPassword(int length) {
        StringBuilder sb = new StringBuilder(length);
        // 保证至少含大写、小写、数字
        sb.append("ABCDEFGHJKLMNPQRSTUVWXYZ".charAt(RANDOM.nextInt(24)));
        sb.append("abcdefghijkmnpqrstuvwxyz".charAt(RANDOM.nextInt(24)));
        sb.append("23456789".charAt(RANDOM.nextInt(8)));
        for (int i = 3; i < length; i++) {
            sb.append(PWD_CHARS.charAt(RANDOM.nextInt(PWD_CHARS.length())));
        }
        return sb.toString();
    }
}
