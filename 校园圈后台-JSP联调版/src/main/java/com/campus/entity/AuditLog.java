package com.campus.entity;

import java.sql.Timestamp;

public class AuditLog {

    private long id;
    private long adminId;
    private String adminName;
    private String targetType;
    private long targetId;
    private String action;
    private String reason;
    private String beforeStatus;
    private String afterStatus;
    private Timestamp createdAt;

    public long getId() {
        return id;
    }

    public void setId(long id) {
        this.id = id;
    }

    public long getAdminId() {
        return adminId;
    }

    public void setAdminId(long adminId) {
        this.adminId = adminId;
    }

    public String getAdminName() {
        return adminName;
    }

    public void setAdminName(String adminName) {
        this.adminName = adminName;
    }

    public String getTargetType() {
        return targetType;
    }

    public void setTargetType(String targetType) {
        this.targetType = targetType;
    }

    public long getTargetId() {
        return targetId;
    }

    public void setTargetId(long targetId) {
        this.targetId = targetId;
    }

    public String getAction() {
        return action;
    }

    public void setAction(String action) {
        this.action = action;
    }

    public String getReason() {
        return reason;
    }

    public void setReason(String reason) {
        this.reason = reason;
    }

    public String getBeforeStatus() {
        return beforeStatus;
    }

    public void setBeforeStatus(String beforeStatus) {
        this.beforeStatus = beforeStatus;
    }

    public String getAfterStatus() {
        return afterStatus;
    }

    public void setAfterStatus(String afterStatus) {
        this.afterStatus = afterStatus;
    }

    public Timestamp getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(Timestamp createdAt) {
        this.createdAt = createdAt;
    }

    public String getActionText() {
        if (action == null) {
            return "";
        }
        switch (action) {
            case "APPROVE":
                return "通过";
            case "REJECT":
                return "驳回";
            case "DISABLE_USER":
                return "禁用用户";
            case "ENABLE_USER":
                return "启用用户";
            case "HIDE_COMMENT":
                return "隐藏评论";
            case "SHOW_COMMENT":
                return "恢复评论";
            case "DELETE":
                return "删除";
            default:
                return action;
        }
    }

    public String getTargetText() {
        if (targetType == null) {
            return "";
        }
        switch (targetType) {
            case "POST":
                return "动态 #" + targetId;
            case "USER":
                return "用户 #" + targetId;
            case "COMMENT":
                return "评论 #" + targetId;
            default:
                return targetType + " #" + targetId;
        }
    }
}
