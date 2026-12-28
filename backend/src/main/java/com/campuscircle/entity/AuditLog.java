package com.campuscircle.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

@Data
@TableName("audit_log")
public class AuditLog {

    @TableId(type = IdType.AUTO)
    private Long id;
    private Long adminId;
    private String targetType;
    private Long targetId;
    private String action;
    private String reason;
    private String beforeStatus;
    private String afterStatus;
    private LocalDateTime createdAt;
}
