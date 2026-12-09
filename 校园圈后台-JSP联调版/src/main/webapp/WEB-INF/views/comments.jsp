<%@ page contentType="text/html;charset=UTF-8" pageEncoding="UTF-8" %>
<%@ taglib prefix="fmt" uri="jakarta.tags.fmt" %>
<%@ include file="common/header.jsp" %>

<c:if test="${not empty param.msg}">
  <div class="flash ok">${param.msg}</div>
</c:if>

<div class="page-head">
  <div>
    <h1 class="page-title">评论管理</h1>
    <div class="page-desc">查看班级动态下的评论，隐藏或恢复</div>
  </div>
  <span class="badge-soft">共 ${pageData.total} 条</span>
</div>

<section class="panel">
  <form class="filters" method="get" action="${ctx}/comments">
    <input class="input" type="text" name="keyword" value="${keyword}" placeholder="评论 / 用户 / 动态" style="width:250px;" />
    <select class="select" name="status">
      <option value="">全部状态</option>
      <option value="1" ${status eq '1' ? 'selected' : ''}>显示中</option>
      <option value="0" ${status eq '0' ? 'selected' : ''}>已隐藏</option>
    </select>
    <button class="btn btn-primary" type="submit">查询</button>
    <a class="btn" href="${ctx}/comments">重置</a>
  </form>

  <table class="table">
    <thead>
      <tr>
        <th>评论内容</th>
        <th>所属动态</th>
        <th>用户</th>
        <th>时间</th>
        <th>状态</th>
        <th style="text-align:right;">操作</th>
      </tr>
    </thead>
    <tbody>
      <c:forEach items="${pageData.list}" var="m">
        <tr>
          <td><c:out value="${m.content}" /></td>
          <td>
            <a class="btn-link" href="${ctx}/posts/detail?id=${m.postId}" style="margin-left:0;">
              <c:out value="${m.postContent}" />
            </a>
          </td>
          <td>${m.userName}</td>
          <td><fmt:formatDate value="${m.createdAt}" pattern="MM-dd HH:mm" /></td>
          <td><span class="tag ${m.status == 1 ? 'success' : 'info'}">${m.statusText}</span></td>
          <td style="text-align:right;">
            <form class="inline" method="post" action="${ctx}/comments"
                  onsubmit="return confirm('确定${m.status == 1 ? '隐藏' : '恢复'}这条评论吗？');">
              <input type="hidden" name="id" value="${m.id}" />
              <input type="hidden" name="status" value="${m.status == 1 ? 0 : 1}" />
              <button class="btn-link ${m.status == 1 ? 'danger' : ''}" type="submit">
                ${m.status == 1 ? '隐藏' : '恢复'}
              </button>
            </form>
          </td>
        </tr>
      </c:forEach>
      <c:if test="${empty pageData.list}">
        <tr><td colspan="6" class="empty">没有符合条件的评论</td></tr>
      </c:if>
    </tbody>
  </table>

  <div class="pagination">
    <span>共 ${pageData.total} 条 · 第 ${pageData.page}/${pageData.totalPages} 页</span>
    <c:url var="prevUrl" value="/comments">
      <c:param name="page" value="${pageData.prevPage}" />
      <c:param name="keyword" value="${keyword}" />
      <c:param name="status" value="${status}" />
    </c:url>
    <c:url var="nextUrl" value="/comments">
      <c:param name="page" value="${pageData.nextPage}" />
      <c:param name="keyword" value="${keyword}" />
      <c:param name="status" value="${status}" />
    </c:url>
    <a class="${pageData.hasPrev ? '' : 'disabled'}" href="${prevUrl}">上一页</a>
    <span class="cur">${pageData.page}</span>
    <a class="${pageData.hasNext ? '' : 'disabled'}" href="${nextUrl}">下一页</a>
  </div>
</section>

<%@ include file="common/footer.jsp" %>
