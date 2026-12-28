package com.campuscircle.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.campuscircle.common.BizException;
import com.campuscircle.dto.auth.LoginRequest;
import com.campuscircle.dto.auth.LoginResponse;
import com.campuscircle.dto.auth.PasswordChangeRequest;
import com.campuscircle.dto.user.UserVO;
import com.campuscircle.entity.User;
import com.campuscircle.mapper.UserMapper;
import com.campuscircle.security.JwtUtil;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;

@Service
@RequiredArgsConstructor
public class AuthService {

    private final UserMapper userMapper;
    private final PasswordEncoder passwordEncoder;
    private final JwtUtil jwtUtil;

    public LoginResponse login(LoginRequest request, boolean adminOnly) {
        String uname = request.getUsername() == null ? "" : request.getUsername().trim();
        User user = userMapper.selectOne(new LambdaQueryWrapper<User>()
                .eq(User::getUsername, uname)
                .or()
                .eq(User::getStudentNo, uname));
        if (user == null || !passwordEncoder.matches(request.getPassword(), user.getPasswordHash())) {
            throw BizException.unauthorized("账号或密码错误");
        }
        if (user.getStatus() == null || user.getStatus() != 1) {
            throw BizException.forbidden("账号已被禁用，请联系管理员");
        }
        if (adminOnly && !"ADMIN".equals(user.getRole())) {
            throw BizException.forbidden("该账号没有后台权限");
        }
        userMapper.update(null, new LambdaUpdateWrapper<User>()
                .eq(User::getId, user.getId())
                .set(User::getLastLoginAt, LocalDateTime.now()));
        int tv = user.getTokenVersion() == null ? 1 : user.getTokenVersion();
        String token = jwtUtil.createToken(user.getId(), user.getRole(), tv);
        return new LoginResponse(token, UserVO.from(user));
    }

    @Transactional
    public LoginResponse changePassword(Long userId, PasswordChangeRequest request) {
        User user = load(userId);
        if (!passwordEncoder.matches(request.getOldPassword(), user.getPasswordHash())) {
            throw new BizException("原密码不正确");
        }
        String newPwd = request.getNewPassword();
        if (newPwd == null || newPwd.length() < 8 || newPwd.length() > 32
                || !newPwd.matches(".*[A-Za-z].*") || !newPwd.matches(".*\\d.*")) {
            throw new BizException("新密码需为 8–32 位，且同时包含字母和数字");
        }
        if (request.getOldPassword().equals(newPwd)) {
            throw new BizException("新密码不能与原密码相同");
        }
        userMapper.update(null, new LambdaUpdateWrapper<User>()
                .eq(User::getId, userId)
                .set(User::getPasswordHash, passwordEncoder.encode(newPwd))
                .set(User::getMustChangePwd, 0)
                .setSql("token_version = token_version + 1")
                .set(User::getUpdatedAt, LocalDateTime.now()));
        User fresh = load(userId);
        int tv = fresh.getTokenVersion() == null ? 1 : fresh.getTokenVersion();
        String token = jwtUtil.createToken(fresh.getId(), fresh.getRole(), tv);
        return new LoginResponse(token, UserVO.from(fresh));
    }

    @Transactional
    public void logout(Long userId) {
        userMapper.update(null, new LambdaUpdateWrapper<User>()
                .eq(User::getId, userId)
                .setSql("token_version = token_version + 1")
                .set(User::getUpdatedAt, LocalDateTime.now()));
    }

    public User load(Long userId) {
        User user = userMapper.selectById(userId);
        if (user == null) {
            throw BizException.notFound("用户不存在");
        }
        return user;
    }
}
