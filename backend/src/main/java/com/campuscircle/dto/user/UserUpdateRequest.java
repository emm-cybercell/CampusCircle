package com.campuscircle.dto.user;

import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class UserUpdateRequest {

    @Size(max = 32, message = "昵称不超过 32 个字符")
    private String nickname;

    @Size(max = 200, message = "简介不超过 200 个字符")
    private String bio;
}
