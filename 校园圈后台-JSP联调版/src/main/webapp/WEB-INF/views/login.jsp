<%@ page contentType="text/html;charset=UTF-8" pageEncoding="UTF-8" %>
<%@ taglib prefix="c" uri="jakarta.tags.core" %>
<c:set var="ctx" value="${pageContext.request.contextPath}" />
<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>登录 · 校园圈管理后台</title>
  <link rel="stylesheet" href="${ctx}/css/style.css" />
</head>
<body>
<div class="login">
  <section class="brand-side">
    <div class="brand-row">
      <div class="brand-mark">圈</div>
      <div class="brand-name">校园圈</div>
    </div>
    <div class="slogan">
      <h1>一个班级<br />一个内容圈</h1>
      <p>面向封闭熟人圈的多媒体社交小程序。<br />管理端已接入 MySQL，数据实时生效。</p>
    </div>
    <div class="brand-foot">软件工程课程项目 · 校园圈 · W2</div>
    <span class="glow glow-a"></span>
    <span class="glow glow-b"></span>
  </section>

  <section class="form-side">
    <div class="form-wrap">
      <div class="form-head">
        <h2>欢迎回来</h2>
        <p>登录管理后台，查看班级内容</p>
      </div>

      <c:if test="${not empty error}">
        <div class="error show">${error}</div>
      </c:if>

      <form action="${ctx}/login" method="post" autocomplete="off">
        <div class="field">
          <label for="username">管理员账号</label>
          <input class="input" id="username" name="username" type="text"
                 value="${empty username ? 'admin' : username}" placeholder="请输入管理员账号" />
        </div>
        <div class="field">
          <label for="password">登录密码</label>
          <input class="input" id="password" name="password" type="password" placeholder="请输入登录密码" />
        </div>
        <div class="form-row">
          <label><input type="checkbox" checked /> 记住账号</label>
          <span class="muted-link">忘记密码？</span>
        </div>
        <button class="submit" type="submit">登 录</button>
      </form>

      <div class="demo-tip">
        <div class="demo-title">演示账号</div>
        <div class="demo-body">
          <span>admin</span><span class="slash">/</span><span>admin123</span>
        </div>
      </div>

      <div class="form-foot">© 2025 校园圈 · 软件工程课程项目</div>
    </div>
  </section>
</div>
</body>
</html>
