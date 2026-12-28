package com.campuscircle.dto.user;

import com.campuscircle.entity.User;

import java.time.LocalDateTime;

public record UserVO(Long id,
                     String username,
                     String nickname,
                     String avatarUrl,
                     String bio,
                     String role,
                     Integer status,
                     boolean mustChangePwd,
                     LocalDateTime createdAt) {

    public static UserVO from(User user) {
        if (user == null) {
            return null;
        }
        return new UserVO(
                user.getId(),
                user.getUsername(),
                user.getNickname(),
                user.getAvatarUrl(),
                user.getBio(),
                user.getRole(),
                user.getStatus(),
                user.getMustChangePwd() != null && user.getMustChangePwd() == 1,
                user.getCreatedAt());
    }
}
