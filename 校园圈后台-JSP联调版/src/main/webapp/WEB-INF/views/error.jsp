<%@ page contentType="text/html;charset=UTF-8" pageEncoding="UTF-8" %>
<%@ taglib prefix="c" uri="jakarta.tags.core" %>
<c:set var="ctx" value="${pageContext.request.contextPath}" />
<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <title>出错了 · 校园圈管理后台</title>
  <link rel="stylesheet" href="${ctx}/css/style.css" />
</head>
<body>
<div style="max-width:560px;margin:100px auto;padding:32px;background:#fff;border-radius:14px;box-shadow:var(--shadow);text-align:center;">
  <div style="font-size:40px;">😵</div>
  <h2 style="margin:12px 0 8px;">页面出了点问题</h2>
  <p style="color:#8a93a8;font-size:13px;">
    请稍后重试，或返回<a href="${ctx}/dashboard">数据概览</a>。
  </p>
  <p style="color:#c0c6d4;font-size:12px;">${pageContext.exception != null ? pageContext.exception.message : ''}</p>
</div>
</body>
</html>
