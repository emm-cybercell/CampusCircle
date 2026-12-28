package com.campuscircle.service;

import com.campuscircle.entity.AuditLog;
import com.campuscircle.mapper.AuditLogMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;

/**
 * 审核审计：管理员每一个裁决动作都留痕，作为“唯一事实源”。
 */
@Service
@RequiredArgsConstructor
public class AuditService {

    private final AuditLogMapper auditLogMapper;

    public void record(Long adminId, String targetType, Long targetId, String action,
                       String reason, String beforeStatus, String afterStatus) {
        AuditLog log = new AuditLog();
        log.setAdminId(adminId);
        log.setTargetType(targetType);
        log.setTargetId(targetId);
        log.setAction(action);
        log.setReason(reason);
        log.setBeforeStatus(beforeStatus);
        log.setAfterStatus(afterStatus);
        log.setCreatedAt(LocalDateTime.now());
        auditLogMapper.insert(log);
    }
}
