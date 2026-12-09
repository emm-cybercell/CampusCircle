<%@ page contentType="text/html;charset=UTF-8" pageEncoding="UTF-8" %>
<%@ taglib prefix="fmt" uri="jakarta.tags.fmt" %>
<%@ include file="common/header.jsp" %>

<c:if test="${not empty param.msg}">
  <div class="flash ok">${param.msg}</div>
</c:if>

<div class="page-head">
  <div>
    <h1 class="page-title">内容管理</h1>
    <div class="page-desc">审核班级动态 · 待审核按 AI 风险分从高到低排序</div>
  </div>
  <span class="badge-soft">待审核 ${statusCounts.PENDING} 条</span>
</div>

<section class="panel">
  <div class="tabs">
    <c:url var="allUrl" value="/posts" />
    <c:url var="pendingUrl" value="/posts"><c:param name="status" value="PENDING" /></c:url>
    <c:url var="publishedUrl" value="/posts"><c:param name="status" value="PUBLISHED" /></c:url>
    <c:url var="rejectedUrl" value="/posts"><c:param name="status" value="REJECTED" /></c:url>
    <a class="${empty status ? 'active' : ''}" href="${allUrl}">全部 <span class="count">${statusCounts.PENDING + statusCounts.PUBLISHED + statusCounts.REJECTED}</span></a>
    <a class="${status eq 'PENDING' ? 'active' : ''}" href="${pendingUrl}">待审核 <span class="count">${statusCounts.PENDING}</span></a>
    <a class="${status eq 'PUBLISHED' ? 'active' : ''}" href="${publishedUrl}">已发布 <span class="count">${statusCounts.PUBLISHED}</span></a>
    <a class="${status eq 'REJECTED' ? 'active' : ''}" href="${rejectedUrl}">已驳回 <span class="count">${statusCounts.REJECTED}</span></a>
  </div>

  <form class="filters" method="get" action="${ctx}/posts">
    <input type="hidden" name="status" value="${status}" />
    <input class="input" type="text" name="keyword" value="${keyword}" placeholder="正文 / 作者昵称" />
    <button class="btn btn-primary" type="submit">查询</button>
    <a class="btn" href="${ctx}/posts">重置</a>
  </form>

  <table class="table">
    <thead>
      <tr>
        <th>内容</th>
        <th>作者</th>
        <th>AI 风险</th>
        <th>状态</th>
        <th>发布时间</th>
        <th style="text-align:right;">操作</th>
      </tr>
    </thead>
    <tbody>
      <c:forEach items="${pageData.list}" var="p">
        <tr>
          <td>
            <div class="cell-content">
              <div class="cover type-image">🖼</div>
              <div>
                <div class="content-title"><c:out value="${p.excerpt}" /></div>
                <div class="content-summary">#${p.id} · ${p.mediaCount} 个媒体 · 赞 ${p.likeCount} / 评 ${p.commentCount}</div>
              </div>
            </div>
          </td>
          <td>${p.authorName}</td>
          <td>
            <span class="risk-chip ${p.riskLevel}"><i class="risk-dot"></i>
              <fmt:formatNumber value="${p.riskScore}" pattern="0.00" />
            </span>
          </td>
          <td><span class="tag ${p.status eq 'PUBLISHED' ? 'success' : p.status eq 'PENDING' ? 'warning' : 'danger'}">${p.statusText}</span></td>
          <td><fmt:formatDate value="${p.createdAt}" pattern="MM-dd HH:mm" /></td>
          <td style="text-align:right;">
            <a class="btn-link" href="${ctx}/posts/detail?id=${p.id}">查看</a>
            <c:if test="${p.status eq 'PENDING'}">
              <form class="inline" method="post" action="${ctx}/posts/audit"
                    onsubmit="return confirm('确定通过这条内容吗？');">
                <input type="hidden" name="id" value="${p.id}" />
                <input type="hidden" name="action" value="APPROVE" />
                <button class="btn-link" type="submit" style="color:#1f9d7a;">通过</button>
              </form>
            </c:if>
          </td>
        </tr>
      </c:forEach>
      <c:if test="${empty pageData.list}">
        <tr><td colspan="6" class="empty">没有符合条件的内容</td></tr>
      </c:if>
    </tbody>
  </table>

  <div class="pagination">
    <span>共 ${pageData.total} 条 · 第 ${pageData.page}/${pageData.totalPages} 页</span>
    <c:url var="prevUrl" value="/posts">
      <c:param name="page" value="${pageData.prevPage}" />
      <c:param name="status" value="${status}" />
      <c:param name="keyword" value="${keyword}" />
    </c:url>
    <c:url var="nextUrl" value="/posts">
      <c:param name="page" value="${pageData.nextPage}" />
      <c:param name="status" value="${status}" />
      <c:param name="keyword" value="${keyword}" />
    </c:url>
    <a class="${pageData.hasPrev ? '' : 'disabled'}" href="${prevUrl}">上一页</a>
    <span class="cur">${pageData.page}</span>
    <a class="${pageData.hasNext ? '' : 'disabled'}" href="${nextUrl}">下一页</a>
  </div>
</section>

<%@ include file="common/footer.jsp" %>
