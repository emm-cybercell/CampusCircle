<%@ page contentType="text/html;charset=UTF-8" pageEncoding="UTF-8" %>
<%@ taglib prefix="fmt" uri="jakarta.tags.fmt" %>
<%@ include file="common/header.jsp" %>

<c:if test="${not empty param.msg}">
  <div class="flash ok">${param.msg}</div>
</c:if>

<div class="page-head">
  <div>
    <h1 class="page-title">数据概览</h1>
    <div class="page-desc">数据来自 MySQL · 审核结果实时生效</div>
  </div>
  <span class="badge-soft">实时数据</span>
</div>

<section class="summary">
  <div class="panel stat">
    <div class="stat-label">班级成员</div>
    <div class="stat-value">${totalUsers}</div>
    <div class="stat-note">正常 ${activeUsers} 人</div>
  </div>
  <div class="panel stat">
    <div class="stat-label">动态总数</div>
    <div class="stat-value">${totalPosts}</div>
    <div class="stat-note">今日新增 ${todayPosts} 条</div>
  </div>
  <div class="panel stat">
    <div class="stat-label">待审核</div>
    <div class="stat-value">${pendingPosts}</div>
    <div class="stat-note">按风险分排序</div>
  </div>
  <div class="panel stat">
    <div class="stat-label">评论总数</div>
    <div class="stat-value">${totalComments}</div>
    <div class="stat-note">含已隐藏</div>
  </div>
</section>

<section class="charts">
  <div class="panel chart-panel">
    <div class="panel-head">
      <div>
        <div class="panel-title">近 7 天动态发布</div>
        <div class="panel-sub">按创建时间统计</div>
      </div>
      <span class="week">MySQL</span>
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

  <div class="panel pending-panel">
    <div class="panel-head">
      <div class="panel-title">待审核内容</div>
      <a class="btn-link" href="${ctx}/posts?status=PENDING">全部 →</a>
    </div>
    <c:forEach items="${pendingList}" var="p">
      <div class="pending-item">
        <div class="pending-cover type-image">🖼</div>
        <div class="pending-info">
          <div class="pending-title">${p.excerpt}</div>
          <div class="pending-meta">${p.authorName} ·
            <fmt:formatDate value="${p.createdAt}" pattern="MM-dd HH:mm" /></div>
        </div>
        <span class="risk-chip ${p.riskLevel}"><i class="risk-dot"></i>
          <fmt:formatNumber value="${p.riskScore}" pattern="0.00" /></span>
      </div>
    </c:forEach>
    <c:if test="${empty pendingList}">
      <div class="empty">暂无待审核内容</div>
    </c:if>
    <div class="pending-foot">审核操作在内容详情页完成</div>
  </div>
</section>

<section class="panel" style="padding: 18px 20px;">
  <div class="panel-head" style="margin-bottom: 8px;">
    <div class="panel-title">最近审核记录</div>
    <a class="btn-link" href="${ctx}/audit">查看全部 →</a>
  </div>
  <ul class="audit-list">
    <c:forEach items="${recentAudits}" var="a">
      <li>
        <span class="audit-dot"></span>
        <div class="audit-main">
          <div>${a.adminName} ${a.actionText} ${a.targetText}
            <span class="tag ${a.action eq 'APPROVE' ? 'success' : 'danger'}">${a.actionText}</span>
          </div>
          <div class="audit-meta">
            <fmt:formatDate value="${a.createdAt}" pattern="yyyy-MM-dd HH:mm" />
            <c:if test="${not empty a.reason}"> · ${a.reason}</c:if>
          </div>
        </div>
      </li>
    </c:forEach>
    <c:if test="${empty recentAudits}">
      <li class="empty">暂无审核记录</li>
    </c:if>
  </ul>
</section>

<%@ include file="common/footer.jsp" %>
