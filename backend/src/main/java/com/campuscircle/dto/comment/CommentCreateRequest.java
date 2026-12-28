package com.campuscircle.dto.comment;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class CommentCreateRequest {

    @NotBlank(message = "评论内容不能为空")
    @Size(max = 500, message = "评论不超过 500 字")
    private String content;

    /** 0 或 null 表示一级评论；否则为被回复的一级评论 ID（只支持两级）。 */
    private Long parentId;
}
