package com.campuscircle.controller;

import com.campuscircle.common.Result;
import com.campuscircle.common.UserContext;
import com.campuscircle.dto.ai.AiRewriteRequest;
import com.campuscircle.dto.ai.AiRewriteResponse;
import com.campuscircle.dto.ai.AiTagsRequest;
import com.campuscircle.dto.ai.AiTagsResponse;
import com.campuscircle.service.AiService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/ai")
@RequiredArgsConstructor
public class AiController {

    private final AiService aiService;

    @PostMapping("/rewrite")
    public Result<AiRewriteResponse> rewrite(@Valid @RequestBody AiRewriteRequest request) {
        return Result.ok(aiService.rewrite(request));
    }

    @PostMapping("/tags/suggest")
    public Result<AiTagsResponse> suggestTags(@Valid @RequestBody AiTagsRequest request) {
        return Result.ok(aiService.suggestTags(UserContext.id(), request));
    }
}
