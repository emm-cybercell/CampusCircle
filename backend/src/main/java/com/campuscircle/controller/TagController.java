package com.campuscircle.controller;

import com.campuscircle.common.Result;
import com.campuscircle.entity.Tag;
import com.campuscircle.service.TagService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/tags")
@RequiredArgsConstructor
public class TagController {

    private final TagService tagService;

    @GetMapping
    public Result<List<Tag>> hot(@RequestParam(defaultValue = "10") int limit) {
        return Result.ok(tagService.hot(limit));
    }
}
