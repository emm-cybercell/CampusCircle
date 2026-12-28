package com.campuscircle.dto.post;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.util.List;

/**
 * 编辑语义：字段为 null 表示“不修改”；传空数组表示“清空”。
 */
@Data
public class PostUpdateRequest {

    @Size(max = 1000, message = "正文不超过 1000 字")
    private String content;

    @Valid
    @Size(max = 9, message = "最多 9 个媒体项")
    private List<MediaItem> media;

    @Size(max = 5, message = "最多 5 个标签")
    private List<String> tags;
}
