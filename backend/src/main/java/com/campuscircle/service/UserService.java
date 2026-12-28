package com.campuscircle.service;

import com.campuscircle.common.BizException;
import com.campuscircle.dto.auth.PasswordChangeRequest;
import com.campuscircle.dto.user.UserUpdateRequest;
import com.campuscircle.dto.user.UserVO;
import com.campuscircle.entity.User;
import com.campuscircle.mapper.UserMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

@Service
@RequiredArgsConstructor
public class UserService {

    private final UserMapper userMapper;
    private final AuthService authService;

    public UserVO me(Long userId) {
        return UserVO.from(authService.load(userId));
    }

    @Transactional
    public UserVO update(Long userId, UserUpdateRequest request) {
        User user = authService.load(userId);
        if (request.getNickname() != null) {
            if (!StringUtils.hasText(request.getNickname())) {
                throw new BizException("昵称不能为空");
            }
            user.setNickname(request.getNickname().trim());
        }
        if (request.getBio() != null) {
            user.setBio(request.getBio().trim());
        }
        userMapper.updateById(user);
        return UserVO.from(user);
    }

    @Transactional
    public UserVO updateAvatar(Long userId, String avatarUrl) {
        User user = authService.load(userId);
        user.setAvatarUrl(avatarUrl);
        userMapper.updateById(user);
        return UserVO.from(user);
    }

    public UserVO profile(Long userId) {
        User user = userMapper.selectById(userId);
        if (user == null || user.getStatus() == null || user.getStatus() != 1) {
            throw BizException.notFound("用户不存在");
        }
        return UserVO.from(user);
    }

    /**
     * 控制器按“用户”维度暴露改密接口，实际校验与哈希交给 AuthService。
     */
    public void changePassword(Long userId, PasswordChangeRequest request) {
        authService.changePassword(userId, request);
    }
}
