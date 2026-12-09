<%@ page contentType="text/html;charset=UTF-8" pageEncoding="UTF-8" %>
<%@ taglib prefix="c" uri="jakarta.tags.core" %>
<c:set var="ctx" value="${pageContext.request.contextPath}" />
<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${pageTitle} · 校园圈管理后台</title>
  <link rel="stylesheet" href="${ctx}/css/style.css" />
</head>
<body>
<div class="app">
  <aside class="sidebar">
    <div class="brand">
      <div class="brand-mark">圈</div>
      <div>
        <div class="brand-name">校园圈</div>
        <div class="brand-sub">班级内容管理后台</div>
      </div>
    </div>

    <nav class="menu">
      <a href="${ctx}/dashboard" class="${activeMenu eq 'dashboard' ? 'active' : ''}">
        <svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>
        <span>数据概览</span>
      </a>
      <a href="${ctx}/users" class="${activeMenu eq 'users' ? 'active' : ''}">
        <svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-6 8-6s8 2 8 6"/></svg>
        <span>用户管理</span>
      </a>
      <a href="${ctx}/posts" class="${activeMenu eq 'posts' ? 'active' : ''}">
        <svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M21 15l-5-5L5 20"/></svg>
        <span>内容管理</span>
      </a>
      <a href="${ctx}/comments" class="${activeMenu eq 'comments' ? 'active' : ''}">
        <svg viewBox="0 0 24 24"><path d="M21 12a8 8 0 0 1-8 8H5l-2 2V12a8 8 0 0 1 8-8h2a8 8 0 0 1 8 8z"/></svg>
        <span>评论管理</span>
      </a>
      <a href="${ctx}/tags" class="${activeMenu eq 'tags' ? 'active' : ''}">
        <svg viewBox="0 0 24 24"><path d="M20 13l-7 7-9-9V4h7l9 9z"/><circle cx="7.5" cy="7.5" r="1.2"/></svg>
        <span>标签管理</span>
      </a>
      <a href="${ctx}/audit" class="${activeMenu eq 'audit' ? 'active' : ''}">
        <svg viewBox="0 0 24 24"><path d="M4 5h16M4 12h16M4 19h10"/></svg>
        <span>审核日志</span>
      </a>
      <a href="${ctx}/stats" class="${activeMenu eq 'stats' ? 'active' : ''}">
        <svg viewBox="0 0 24 24"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>
        <span>统计分析</span>
      </a>
    </nav>

    <div class="side-foot"><span class="dot"></span>W2 · 已接 MySQL</div>
  </aside>

  <div class="main">
    <header class="topbar">
      <div>
        <div class="crumb-title">${pageTitle}</div>
        <div class="crumb-sub">校园圈 · 班级内容管理后台</div>
      </div>
      <div class="top-actions">
        <span class="badge-soft">W2 联调版</span>
        <span class="avatar avatar-sm">${sessionScope.admin.initial}</span>
        <span class="top-name">${sessionScope.admin.nickname}</span>
        <a class="logout" href="${ctx}/logout">退出</a>
      </div>
    </header>

    <main class="content">
