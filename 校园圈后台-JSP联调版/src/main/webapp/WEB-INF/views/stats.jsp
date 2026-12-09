<%@ page contentType="text/html;charset=UTF-8" pageEncoding="UTF-8" %>
<%@ taglib prefix="fmt" uri="jakarta.tags.fmt" %>
<%@ include file="common/header.jsp" %>

<div class="page-head">
  <div>
    <h1 class="page-title">统计分析</h1>
    <div class="page-desc">内容发布、审核状态与标签分布，全部来自 MySQL 聚合查询</div>
  </div>
  <span class="badge-soft">近 7 天</span>
</div>

<section class="summary">
  <div class="panel stat">
    <div class="stat-label">用户总数</div>
    <div class="stat-value">${userCount}</div>
    <div class="stat-note">含管理员</div>
  </div>
  <div class="panel stat">
    <div class="stat-label">动态总数</div>
    <div class="stat-value">${postCount}</div>
    <div class="stat-note">未删除</div>
  </div>
  <div class="panel stat">
    <div class="stat-label">评论总数</div>
    <div class="stat-value">${commentCount}</div>
    <div class="stat-note">含已隐藏</div>
  </div>
  <div class="panel stat">
    <div class="stat-label">待审核</div>
    <div class="stat-value">${statusCounts.PENDING}</div>
    <div class="stat-note">需人工处理</div>
  </div>
</section>

<section class="charts" style="margin-bottom:16px;">
  <div class="panel chart-panel">
    <div class="panel-head">
      <div>
        <div class="panel-title">近 7 天发布量</div>
        <div class="panel-sub">按天聚合 post.created_at</div>
      </div>
    </div>
    <div class="bars">
      <c:forEach items="${days}" var="d">
        <div class="bar">
          <div class="bar-value">${d.count}</div>
          <div class="bar-track">
            <div class="bar-fill" style="height:${d.count * 100 / maxDay}%"></div>
          </div>
          <div class="bar-label">${d.label}</div>
        </div>
      </c:forEach>
    </div>
  </div>

  <div class="panel detail-card">
    <div class="panel-title" style="margin-bottom:14px;">审核状态分布</div>
    <c:set var="total" value="${postCount == 0 ? 1 : postCount}" />
    <div style="margin-bottom:14px;">
      <div style="display:flex;justify-content:space-between;font-size:12.5px;">
        <span>已发布</span><span>${statusCounts.PUBLISHED}</span>
      </div>
      <div class="progress"><div class="progress-fill" style="width:${statusCounts.PUBLISHED * 100 / total}%;"></div></div>
    </div>
    <div style="margin-bottom:14px;">
      <div style="display:flex;justify-content:space-between;font-size:12.5px;">
        <span>待审核</span><span>${statusCounts.PENDING}</span>
      </div>
      <div class="progress"><div class="progress-fill" style="width:${statusCounts.PENDING * 100 / total}%;background:linear-gradient(90deg,#f6a35b,#e2762f);"></div></div>
    </div>
    <div>
      <div style="display:flex;justify-content:space-between;font-size:12.5px;">
        <span>已驳回</span><span>${statusCounts.REJECTED}</span>
      </div>
      <div class="progress"><div class="progress-fill" style="width:${statusCounts.REJECTED * 100 / total}%;background:linear-gradient(90deg,#ef7da3,#d94f7d);"></div></div>
    </div>
  </div>
</section>

<section class="panel detail-card">
  <div class="panel-title" style="margin-bottom:14px;">标签使用情况（Top 8）</div>
  <c:forEach items="${tags}" var="t" end="7">
    <div style="display:flex;align-items:center;gap:12px;padding:8px 0;border-bottom:1px dashed #f0f2f8;">
      <span class="tag info" style="min-width:90px;"># ${t.name}</span>
      <div style="flex:1;height:8px;background:#f1f4fb;border-radius:6px;overflow:hidden;">
        <div style="height:8px;width:${t.useCount * 10}%;background:linear-gradient(90deg,#4c6ef5,#7c5cff);"></div>
      </div>
      <span class="audit-meta">${t.useCount} 条</span>
    </div>
  </c:forEach>
</section>

<%@ include file="common/footer.jsp" %>
