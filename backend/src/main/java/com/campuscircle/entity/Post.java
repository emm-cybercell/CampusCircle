package com.campuscircle.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
@TableName("post")
public class Post {

    @TableId(type = IdType.AUTO)
    private Long id;
    private Long userId;
    private String title;
    private String content;
    private String status;
    private BigDecimal riskScore;
    private String reviewNote;
    private Integer likeCount;
    private Integer commentCount;
    private Integer ratingSum;
    private Integer ratingCount;
    private String visibility;
    private String dfaLevel;
    private String appealStatus;
    private String appealReason;
    private LocalDateTime appealedAt;
    private String appealReply;
    private Integer appealCount;
    private Integer deletedByAdmin;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
    private LocalDateTime deletedAt;
}
