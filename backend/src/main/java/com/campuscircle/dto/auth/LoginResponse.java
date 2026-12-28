package com.campuscircle.dto.auth;

import com.campuscircle.dto.user.UserVO;

public record LoginResponse(String token, UserVO user) {
}
