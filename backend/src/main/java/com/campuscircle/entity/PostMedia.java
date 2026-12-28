package com.campuscircle.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

@Data
@TableName("post_media")
public class PostMedia {

    @TableId(type = IdType.AUTO)
    private Long id;
    private Long postId;
    private String mediaType;
    private String url;
    private String coverUrl;
    private Integer durationS;
    private Integer width;
    private Integer height;
    private Long sizeBytes;
    private Integer sortNo;
    private LocalDateTime createdAt;
}
