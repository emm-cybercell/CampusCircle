package com.campuscircle.v1;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

public final class V1Resp {
    private V1Resp() {}

    public static Map<String, Object> ok(Object data, String message) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("code", 0);
        m.put("message", message == null ? "ok" : message);
        m.put("data", data == null ? new LinkedHashMap<>() : data);
        m.put("traceId", "v1-" + UUID.randomUUID().toString().substring(0, 8));
        m.put("timestamp", System.currentTimeMillis() / 1000);
        return m;
    }

    public static Map<String, Object> ok(Object data) {
        return ok(data, "ok");
    }

    public static Map<String, Object> fail(int code, String message, Object data) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("code", code);
        m.put("message", message == null ? "请求失败" : message);
        m.put("data", data);
        m.put("traceId", "v1-" + UUID.randomUUID().toString().substring(0, 8));
        m.put("timestamp", System.currentTimeMillis() / 1000);
        return m;
    }
}
