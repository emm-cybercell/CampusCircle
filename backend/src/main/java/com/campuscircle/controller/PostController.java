package com.campuscircle.controller;

import com.campuscircle.common.PageResult;
import com.campuscircle.common.Result;
import com.campuscircle.common.UserContext;
import com.campuscircle.dto.post.FeedQuery;
import com.campuscircle.dto.post.PostCreateRequest;
import com.campuscircle.dto.post.PostUpdateRequest;
import com.campuscircle.dto.post.PostVO;
import com.campuscircle.service.PostService;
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

@RestController
@RequestMapping("/api/posts")
@RequiredArgsConstructor
public class PostController {

    private final PostService postService;

    @PostMapping
    public Result<PostVO> create(@Valid @RequestBody PostCreateRequest request) {
        return Result.ok(postService.create(UserContext.id(), request));
    }

    @GetMapping
    public Result<PageResult<PostVO>> feed(FeedQuery query) {
        return Result.ok(postService.feed(query, UserContext.id()));
    }

    @GetMapping("/mine")
    public Result<PageResult<PostVO>> mine(@RequestParam(defaultValue = "1") int page,
                                           @RequestParam(defaultValue = "10") int size) {
        return Result.ok(postService.myPosts(UserContext.id(), page, size));
    }

    @GetMapping("/{id}")
    public Result<PostVO> detail(@PathVariable Long id) {
        return Result.ok(postService.detail(id, UserContext.id()));
    }

    @PutMapping("/{id}")
    public Result<PostVO> update(@PathVariable Long id, @Valid @RequestBody PostUpdateRequest request) {
        return Result.ok(postService.update(id, UserContext.id(), request));
    }

    @DeleteMapping("/{id}")
    public Result<Void> delete(@PathVariable Long id) {
        postService.delete(id, UserContext.id());
        return Result.ok();
    }
}
