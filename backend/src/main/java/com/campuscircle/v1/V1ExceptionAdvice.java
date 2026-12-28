package com.campuscircle.v1;

import com.campuscircle.common.BizException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.support.MissingServletRequestPartException;

import java.util.Map;

@Slf4j
@Order(Ordered.HIGHEST_PRECEDENCE)
@RestControllerAdvice(basePackages = "com.campuscircle.v1")
public class V1ExceptionAdvice {

    @ExceptionHandler(V1Exception.class)
    public Map<String, Object> handleV1(V1Exception e) {
        return V1Resp.fail(e.getCode(), e.getMessage(), e.getData());
    }

    @ExceptionHandler(BizException.class)
    public Map<String, Object> handleBiz(BizException e) {
        return V1Resp.fail(e.getCode(), e.getMessage(), null);
    }

    @ExceptionHandler({MissingServletRequestPartException.class, MissingServletRequestParameterException.class})
    public Map<String, Object> handleMissing(Exception e) {
        return V1Resp.fail(400, "缺少必要的请求参数或文件", null);
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public Map<String, Object> handleUnreadable(Exception e) {
        return V1Resp.fail(400, "请求体格式不正确", null);
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public Map<String, Object> handleType(Exception e) {
        return V1Resp.fail(400, "参数格式不正确", null);
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public Map<String, Object> handleSize(Exception e) {
        return V1Resp.fail(413, "文件过大", null);
    }

    @ExceptionHandler(Exception.class)
    public Map<String, Object> handleOther(Exception e) {
        log.error("v1 unexpected error", e);
        return V1Resp.fail(500, "服务器开小差了，请稍后重试", null);
    }
}
