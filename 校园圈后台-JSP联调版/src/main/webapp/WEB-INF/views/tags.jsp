<%@ page contentType="text/html;charset=UTF-8" pageEncoding="UTF-8" %>
<%@ taglib prefix="fmt" uri="jakarta.tags.fmt" %>
<%@ include file="common/header.jsp" %>

<c:if test="${not empty param.msg}">
  <div class="flash ok">${param.msg}</div>
</c:if>
<c:if test="${not empty param.err}">
  <div class="flash err">${param.err}</div>
</c:if>

<div class="page-head">
  <div>
    <h1 class="page-title">标签管理</h1>
    <div class="page-desc">标签用于小程序端检索；有关联动态的标签不能删除</div>
  </div>
  <span class="badge-soft">共 ${tags.size()} 个</span>
</div>

<section class="panel">
  <form class="tag-form" method="post" action="${ctx}/tags">
    <input type="hidden" name="action" value="add" />
    <input class="input" type="text" name="name" maxlength="24" placeholder="新标签名称，例如：期末周" />
    <button class="btn btn-primary" type="submit">添加标签</button>
  </form>

  <table class="table">
    <thead>
      <tr>
        <th>标签</th>
        <th>关联动态</th>
        <th>创建时间</th>
        <th style="text-align:right;">操作</th>
      </tr>
    </thead>
    <tbody>
      <c:forEach items="${tags}" var="t">
        <tr>
          <td><span class="tag info"># ${t.name}</span></td>
          <td>${t.useCount}</td>
          <td><fmt:formatDate value="${t.createdAt}" pattern="yyyy-MM-dd" /></td>
          <td style="text-align:right;">
            <c:choose>
              <c:when test="${t.useCount == 0}">
                <form class="inline" method="post" action="${ctx}/tags"
                      onsubmit="return confirm('确定删除标签「${t.name}」吗？');">
                  <input type="hidden" name="action" value="delete" />
                  <input type="hidden" name="id" value="${t.id}" />
                  <button class="btn-link danger" type="submit">删除</button>
                </form>
              </c:when>
              <c:otherwise>
                <span class="audit-meta">使用中，不可删除</span>
              </c:otherwise>
            </c:choose>
          </td>
        </tr>
      </c:forEach>
      <c:if test="${empty tags}">
        <tr><td colspan="4" class="empty">还没有标签</td></tr>
      </c:if>
    </tbody>
  </table>
</section>

<%@ include file="common/footer.jsp" %>
