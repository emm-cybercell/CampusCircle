package com.campuscircle.controller;

import com.campuscircle.common.PageResult;
import com.campuscircle.common.Result;
import com.campuscircle.common.UserContext;
import com.campuscircle.dto.admin.AuditLogVO;
import com.campuscircle.dto.admin.ReviewRequest;
import com.campuscircle.dto.admin.TrendPointVO;
import com.campuscircle.dto.admin.UserStatusRequest;
import com.campuscircle.dto.auth.LoginRequest;
import com.campuscircle.dto.auth.LoginResponse;
import com.campuscircle.dto.auth.PasswordChangeRequest;
import com.campuscircle.dto.post.PostVO;
import com.campuscircle.dto.user.UserVO;
import com.campuscircle.entity.Tag;
import com.campuscircle.service.AdminService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/admin")
@RequiredArgsConstructor
public class AdminController {

    private final AdminService adminService;

    @PostMapping("/auth/login")
    public Result<LoginResponse> login(@Valid @RequestBody LoginRequest request) {
        return Result.ok(adminService.login(request));
    }

    @GetMapping("/auth/me")
    public Result<UserVO> me() {
        return Result.ok(adminService.me(UserContext.id()));
    }

    @PostMapping("/auth/password")
    public Result<LoginResponse> changePassword(@Valid @RequestBody PasswordChangeRequest request) {
        return Result.ok(adminService.changePassword(UserContext.id(), request));
    }

    @PostMapping("/auth/logout")
    public Result<Void> logout() {
        adminService.logout(UserContext.id());
        return Result.ok();
    }

    // ---- Users ----
    @GetMapping("/users")
    public Result<PageResult<Map<String, Object>>> users(@RequestParam(defaultValue = "1") int page,
                                                         @RequestParam(defaultValue = "12") int size,
                                                         @RequestParam(required = false) String keyword,
                                                         @RequestParam(required = false) Integer status) {
        return Result.ok(adminService.users(page, size, keyword, status));
    }

    @PostMapping("/users")
    public Result<Map<String, Object>> createUser(@RequestBody Map<String, Object> body) {
        return Result.ok(adminService.createUser(UserContext.id(), body));
    }

    @PutMapping("/users/{id}/status")
    public Result<Map<String, Object>> updateUserStatus(@PathVariable Long id,
                                                        @Valid @RequestBody UserStatusRequest request) {
        return Result.ok(adminService.updateUserStatus(UserContext.id(), id, request.getStatus()));
    }

    @PostMapping("/users/{id}/reset-password")
    public Result<Map<String, Object>> resetUserPassword(@PathVariable Long id) {
        return Result.ok(adminService.resetUserPassword(UserContext.id(), id));
    }

    // ---- Posts & Moderation ----
    @GetMapping("/posts")
    public Result<PageResult<Map<String, Object>>> posts(@RequestParam(defaultValue = "1") int page,
                                                         @RequestParam(defaultValue = "12") int size,
                                                         @RequestParam(required = false) String status,
                                                         @RequestParam(required = false) String keyword) {
        return Result.ok(adminService.adminPosts(page, size, status, keyword));
    }

    @GetMapping("/posts/{id}")
    public Result<Map<String, Object>> postDetail(@PathVariable Long id) {
        return Result.ok(adminService.adminPostDetail(id));
    }

    @PostMapping({"/posts/{postId}/review", "/review/{postId}"})
    public Result<Map<String, Object>> review(@PathVariable Long postId, @Valid @RequestBody ReviewRequest request) {
        return Result.ok(adminService.review(UserContext.id(), postId, request));
    }

    @DeleteMapping("/posts/{id}")
    public Result<Void> deletePost(@PathVariable Long id,
                                   @RequestParam(required = false) String reason) {
        adminService.deletePost(UserContext.id(), id, reason);
        return Result.ok();
    }

    @GetMapping("/review/queue")
    public Result<List<PostVO>> reviewQueue() {
        return Result.ok(adminService.reviewQueue(UserContext.id()));
    }

    // ---- Appeals ----
    @GetMapping("/appeals")
    public Result<PageResult<Map<String, Object>>> appeals(@RequestParam(defaultValue = "1") int page,
                                                           @RequestParam(defaultValue = "12") int size,
                                                           @RequestParam(required = false, defaultValue = "PENDING") String status) {
        return Result.ok(adminService.appeals(page, size, status));
    }

    @PostMapping("/appeals/{postId}/resolve")
    public Result<Map<String, Object>> resolveAppeal(@PathVariable Long postId,
                                                     @Valid @RequestBody ReviewRequest request) {
        return Result.ok(adminService.resolveAppeal(UserContext.id(), postId, request));
    }

    // ---- Comments ----
    @GetMapping("/comments")
    public Result<PageResult<Map<String, Object>>> comments(@RequestParam(defaultValue = "1") int page,
                                                            @RequestParam(defaultValue = "15") int size,
                                                            @RequestParam(required = false) String keyword) {
        return Result.ok(adminService.comments(page, size, keyword));
    }

    @DeleteMapping("/comments/{id}")
    public Result<Void> deleteComment(@PathVariable Long id,
                                      @RequestParam(required = false) String reason) {
        adminService.deleteComment(UserContext.id(), id, reason);
        return Result.ok();
    }

    // ---- Tags ----
    @GetMapping("/tags")
    public Result<List<Tag>> tags() {
        return Result.ok(adminService.tags());
    }

    @PostMapping("/tags")
    public Result<Tag> createTag(@RequestBody Map<String, Object> body) {
        String name = body.get("name") == null ? "" : String.valueOf(body.get("name"));
        return Result.ok(adminService.createTag(UserContext.id(), name));
    }

    @PutMapping("/tags/{id}")
    public Result<Tag> renameTag(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        String name = body.get("name") == null ? "" : String.valueOf(body.get("name"));
        return Result.ok(adminService.renameTag(UserContext.id(), id, name));
    }

    @DeleteMapping("/tags/{id}")
    public Result<Void> deleteTag(@PathVariable Long id) {
        adminService.deleteTag(UserContext.id(), id);
        return Result.ok();
    }

    // ---- Stats & Audit Logs ----
    @GetMapping("/stats/overview")
    public Result<Map<String, Object>> overview() {
        return Result.ok(adminService.overview());
    }

    @GetMapping("/stats/trend")
    public Result<List<TrendPointVO>> trend(@RequestParam(defaultValue = "14") int days) {
        return Result.ok(adminService.trend(days));
    }

    @GetMapping("/audit-logs")
    public Result<PageResult<AuditLogVO>> auditLogs(@RequestParam(defaultValue = "1") int page,
                                                    @RequestParam(defaultValue = "20") int size,
                                                    @RequestParam(required = false) String targetType,
                                                    @RequestParam(required = false) String action,
                                                    @RequestParam(required = false) String keyword) {
        return Result.ok(adminService.auditLogs(page, size, targetType, action, keyword));
    }
}
