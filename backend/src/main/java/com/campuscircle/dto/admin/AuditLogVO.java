package com.campuscircle.dto.admin;

import java.time.LocalDateTime;

public record AuditLogVO(Long id,
                         Long adminId,
                         String adminName,
                         String targetType,
                         Long targetId,
                         String action,
                         String reason,
                         String beforeStatus,
                         String afterStatus,
                         LocalDateTime createdAt) {
}
