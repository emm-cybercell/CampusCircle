package com.campuscircle.controller;

import com.campuscircle.common.Result;
import com.campuscircle.dto.interaction.LikeResult;
import com.campuscircle.dto.interaction.RatingRequest;
import com.campuscircle.dto.interaction.RatingResult;
import com.campuscircle.common.UserContext;
import com.campuscircle.service.InteractionService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/posts/{postId}")
@RequiredArgsConstructor
public class InteractionController {

    private final InteractionService interactionService;

    @PostMapping("/like")
    public Result<LikeResult> like(@PathVariable Long postId) {
        return Result.ok(interactionService.toggleLike(postId, UserContext.id()));
    }

    @PostMapping("/ratings")
    public Result<RatingResult> rate(@PathVariable Long postId, @Valid @RequestBody RatingRequest request) {
        return Result.ok(interactionService.rate(postId, UserContext.id(), request.getScore()));
    }
}
