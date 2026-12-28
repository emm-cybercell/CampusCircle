package com.campuscircle.common;

/**
 * 请求级用户上下文，由 AuthInterceptor 写入、afterCompletion 清理。
 */
public final class UserContext {

    public record CurrentUser(Long id, String role) {
    }

    private static final ThreadLocal<CurrentUser> HOLDER = new ThreadLocal<>();

    private UserContext() {
    }

    public static void set(CurrentUser user) {
        HOLDER.set(user);
    }

    public static CurrentUser get() {
        return HOLDER.get();
    }

    public static Long id() {
        CurrentUser user = HOLDER.get();
        if (user == null) {
            throw BizException.unauthorized("未登录或登录已过期");
        }
        return user.id();
    }

    public static boolean isAdmin() {
        CurrentUser user = HOLDER.get();
        return user != null && "ADMIN".equals(user.role());
    }

    public static void clear() {
        HOLDER.remove();
    }
}
