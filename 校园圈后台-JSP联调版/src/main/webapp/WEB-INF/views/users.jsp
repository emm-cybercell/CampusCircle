<%@ page contentType="text/html;charset=UTF-8" pageEncoding="UTF-8" %>
<%@ taglib prefix="fmt" uri="jakarta.tags.fmt" %>
<%@ include file="common/header.jsp" %>

<c:if test="${not empty param.msg}">
  <div class="flash ok">${param.msg}</div>
</c:if>

<div class="page-head">
  <div>
    <h1 class="page-title">用户管理</h1>
    <div class="page-desc">班级成员与管理员 · 禁用后该用户无法登录小程序</div>
  </div>
  <span class="badge-soft">共 ${pageData.total} 人</span>
</div>

<section class="panel">
  <form class="filters" method="get" action="${ctx}/users">
    <input class="input" type="text" name="keyword" value="${keyword}" placeholder="昵称 / 登录名" />
    <select class="select" name="status">
      <option value="">全部状态</option>
      <option value="1" ${status eq '1' ? 'selected' : ''}>正常</option>
      <option value="0" ${status eq '0' ? 'selected' : ''}>已禁用</option>
    </select>
    <button class="btn btn-primary" type="submit">查询</button>
    <a class="btn" href="${ctx}/users">重置</a>
  </form>

  <table class="table">
    <thead>
      <tr>
        <th>用户</th>
        <th>角色</th>
        <th>状态</th>
        <th>加入时间</th>
        <th style="text-align:right;">操作</th>
      </tr>
    </thead>
    <tbody>
      <c:forEach items="${pageData.list}" var="u">
        <tr>
          <td>
            <div class="cell-user">
              <span class="avatar avatar-md">${u.initial}</span>
              <div>
                <div class="user-name">${u.nickname}</div>
                <div class="user-no">@${u.username}</div>
              </div>
            </div>
          </td>
          <td><span class="tag ${u.role eq 'ADMIN' ? 'warning' : 'info'}">${u.roleText}</span></td>
          <td><span class="tag ${u.status == 1 ? 'success' : 'danger'}">${u.statusText}</span></td>
          <td><fmt:formatDate value="${u.createdAt}" pattern="yyyy-MM-dd" /></td>
          <td style="text-align:right;">
            <c:if test="${u.role ne 'ADMIN'}">
              <form class="inline" method="post" action="${ctx}/users"
                    onsubmit="return confirm('确定${u.status == 1 ? '禁用' : '启用'}「${u.nickname}」吗？');">
                <input type="hidden" name="id" value="${u.id}" />
                <input type="hidden" name="status" value="${u.status == 1 ? 0 : 1}" />
                <button class="btn-link ${u.status == 1 ? 'danger' : ''}" type="submit">
                  ${u.status == 1 ? '禁用' : '启用'}
                </button>
              </form>
            </c:if>
            <c:if test="${u.role eq 'ADMIN'}">
              <span class="audit-meta">当前管理员</span>
            </c:if>
          </td>
        </tr>
      </c:forEach>
      <c:if test="${empty pageData.list}">
        <tr><td colspan="5" class="empty">没有符合条件的用户</td></tr>
      </c:if>
    </tbody>
  </table>

  <div class="pagination">
    <span>共 ${pageData.total} 条 · 第 ${pageData.page}/${pageData.totalPages} 页</span>
    <c:url var="prevUrl" value="/users">
      <c:param name="page" value="${pageData.prevPage}" />
      <c:param name="keyword" value="${keyword}" />
      <c:param name="status" value="${status}" />
    </c:url>
    <c:url var="nextUrl" value="/users">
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
