<%@ page contentType="text/html;charset=UTF-8" pageEncoding="UTF-8" %>
<%@ taglib prefix="fmt" uri="jakarta.tags.fmt" %>
<%@ include file="common/header.jsp" %>

<div class="page-head">
  <div>
    <h1 class="page-title">审核日志</h1>
    <div class="page-desc">所有审核动作写入 audit_log，作为唯一事实源</div>
  </div>
  <span class="badge-soft">共 ${pageData.total} 条</span>
</div>

<section class="panel">
  <table class="table">
    <thead>
      <tr>
        <th>时间</th>
        <th>操作人</th>
        <th>动作</th>
        <th>对象</th>
        <th>状态变化</th>
        <th>原因</th>
      </tr>
    </thead>
    <tbody>
      <c:forEach items="${pageData.list}" var="a">
        <tr>
          <td><fmt:formatDate value="${a.createdAt}" pattern="MM-dd HH:mm" /></td>
          <td>${a.adminName}</td>
          <td><span class="tag ${a.action eq 'APPROVE' ? 'success' : a.action eq 'REJECT' ? 'danger' : 'info'}">${a.actionText}</span></td>
          <td>${a.targetText}</td>
          <td class="audit-meta">${a.beforeStatus} → ${a.afterStatus}</td>
          <td><c:out value="${a.reason}" /></td>
        </tr>
      </c:forEach>
      <c:if test="${empty pageData.list}">
        <tr><td colspan="6" class="empty">暂无审核记录</td></tr>
      </c:if>
    </tbody>
  </table>

  <div class="pagination">
    <span>共 ${pageData.total} 条 · 第 ${pageData.page}/${pageData.totalPages} 页</span>
    <c:url var="prevUrl" value="/audit"><c:param name="page" value="${pageData.prevPage}" /></c:url>
    <c:url var="nextUrl" value="/audit"><c:param name="page" value="${pageData.nextPage}" /></c:url>
    <a class="${pageData.hasPrev ? '' : 'disabled'}" href="${prevUrl}">上一页</a>
    <span class="cur">${pageData.page}</span>
    <a class="${pageData.hasNext ? '' : 'disabled'}" href="${nextUrl}">下一页</a>
  </div>
</section>

<%@ include file="common/footer.jsp" %>
