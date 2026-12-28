package com.campuscircle.security;

import java.util.regex.Pattern;

/**
 * 统一校验用户可控 URL，阻断 javascript:/data:/外链注入与路径穿越。
 */
public final class UrlSanitizer {

    private static final Pattern SAFE_UPLOAD_PATH = Pattern.compile("^/uploads/[0-9]{4}/[0-9]{2}/[a-fA-F0-9]{16,64}\\.(jpg|jpeg|png|gif|webp|mp4|mov|m4v|webm)$");
    private static final Pattern SAFE_PRESET_AVATAR = Pattern.compile("^/assets/avatars/[a-zA-Z0-9_-]+\\.(png|jpg|jpeg|webp)$");

    private UrlSanitizer() {
    }

    /**
     * 规范化并校验站内媒体路径：若传入同源绝对 URL（包含 /uploads/...）则提取相对路径。
     */
    public static String normalizeUploadUrl(String raw) {
        if (raw == null) {
            return null;
        }
        String trimmed = raw.trim();
        if (trimmed.isEmpty()) {
            return null;
        }
        if (trimmed.contains("..") || trimmed.contains("\\")) {
            return null;
        }
        String path = trimmed;
        int idx = trimmed.indexOf("/uploads/");
        if (idx > 0 && (trimmed.startsWith("http://") || trimmed.startsWith("https://"))) {
            path = trimmed.substring(idx);
        }
        if (SAFE_UPLOAD_PATH.matcher(path).matches()) {
            return path;
        }
        return null;
    }

    /**
     * 校验用户头像地址：允许为空、允许已上传的 /uploads/...、或站内预设静态头像。
     */
    public static String normalizeAvatarUrl(String raw) {
        if (raw == null || raw.trim().isEmpty()) {
            return "";
        }
        String trimmed = raw.trim();
        if (trimmed.contains("..") || trimmed.contains("\\")) {
            return null;
        }
        String upload = normalizeUploadUrl(trimmed);
        if (upload != null) {
            return upload;
        }
        if (SAFE_PRESET_AVATAR.matcher(trimmed).matches()) {
            return trimmed;
        }
        return null;
    }

    public static String escapeLike(String keyword) {
        if (keyword == null) {
            return null;
        }
        return keyword.replace("\\", "\\\\")
                .replace("%", "\\%")
                .replace("_", "\\_");
    }
}
