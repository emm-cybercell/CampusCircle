package com.campuscircle.dto.post;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

/**
 * 媒体项在“上传返回”和“发布提交”两处复用：前端先调 /api/files 拿 url，再随动态提交。
 */
@Data
public class MediaItem {

    @NotBlank(message = "媒体类型不能为空")
    @Pattern(regexp = "IMAGE|VIDEO", message = "媒体类型只能是 IMAGE 或 VIDEO")
    private String mediaType;

    @NotBlank(message = "媒体地址不能为空")
    @Size(max = 255)
    private String url;

    @Size(max = 255)
    private String coverUrl;

    private Integer durationS;
    private Integer width;
    private Integer height;
    private Long sizeBytes;
}
