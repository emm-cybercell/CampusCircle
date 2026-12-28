package com.campuscircle.v1;

public final class V1Context {
    private static final ThreadLocal<Long> USER = new ThreadLocal<>();
    private V1Context() {}
    public static void setUserId(Long id) { USER.set(id); }
    public static Long getUserIdOrNull() { return USER.get(); }
    public static Long getUserId() {
        Long id = USER.get();
        if (id == null) throw new V1Exception(40101, "未登录或访问令牌缺失");
        return id;
    }
    public static void clear() { USER.remove(); }
}
