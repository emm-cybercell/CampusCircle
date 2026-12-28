package com.campuscircle.v1;

public class V1Exception extends RuntimeException {
    private final int code;
    private final Object data;

    public V1Exception(int code, String message) {
        this(code, message, null);
    }

    public V1Exception(int code, String message, Object data) {
        super(message);
        this.code = code;
        this.data = data;
    }

    public int getCode() { return code; }
    public Object getData() { return data; }
}
