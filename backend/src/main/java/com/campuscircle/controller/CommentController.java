package com.campuscircle.controller;

import com.campuscircle.common.Result;
import com.campuscircle.common.UserContext;
import com.campuscircle.dto.comment.CommentCreateRequest;
import com.campuscircle.dto.comment.CommentVO;
import com.campuscircle.service.InteractionService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class CommentController {

    private final InteractionService interactionService;

    @GetMapping("/posts/{postId}/comments")
    public Result<List<CommentVO>> list(@PathVariable Long postId) {
        return Result.ok(interactionService.comments(postId));
    }

    @PostMapping("/posts/{postId}/comments")
    public Result<CommentVO> create(@PathVariable Long postId,
                                    @Valid @RequestBody CommentCreateRequest request) {
        return Result.ok(interactionService.comment(postId, UserContext.id(), request));
    }

    @DeleteMapping("/comments/{id}")
    public Result<Void> delete(@PathVariable Long id) {
        interactionService.deleteComment(id, UserContext.id());
        return Result.ok();
    }
}
