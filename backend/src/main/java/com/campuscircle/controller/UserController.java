package com.campuscircle.controller;

import com.campuscircle.common.Result;
import com.campuscircle.common.UserContext;
import com.campuscircle.dto.auth.PasswordChangeRequest;
import com.campuscircle.dto.user.UserUpdateRequest;
import com.campuscircle.dto.user.UserVO;
import com.campuscircle.service.FileStorageService;
import com.campuscircle.service.UserService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/users")
@RequiredArgsConstructor
public class UserController {

    private final UserService userService;
    private final FileStorageService fileStorageService;

    @GetMapping("/me")
    public Result<UserVO> me() {
        return Result.ok(userService.me(UserContext.id()));
    }

    @PutMapping("/me")
    public Result<UserVO> update(@Valid @RequestBody UserUpdateRequest request) {
        return Result.ok(userService.update(UserContext.id(), request));
    }

    @PutMapping("/me/password")
    public Result<Void> changePassword(@Valid @RequestBody PasswordChangeRequest request) {
        userService.changePassword(UserContext.id(), request);
        return Result.ok();
    }

    @PostMapping(value = "/me/avatar", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public Result<UserVO> avatar(@RequestPart("file") MultipartFile file) {
        FileStorageService.StoredFile stored = fileStorageService.store(file, "image");
        return Result.ok(userService.updateAvatar(UserContext.id(), stored.url()));
    }

    @GetMapping("/{id}")
    public Result<UserVO> profile(@PathVariable Long id) {
        return Result.ok(userService.profile(id));
    }
}
