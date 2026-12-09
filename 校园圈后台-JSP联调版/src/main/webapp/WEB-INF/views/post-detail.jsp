<%@ page contentType="text/html;charset=UTF-8" pageEncoding="UTF-8" %>
<%@ taglib prefix="fmt" uri="jakarta.tags.fmt" %>
<%@ taglib prefix="fn" uri="jakarta.tags.functions" %>
<%@ include file="common/header.jsp" %>

<c:if test="${not empty param.msg}">
  <div class="flash ok">${param.msg}</div>
</c:if>

<div class="page-head">
  <div>
    <h1 class="page-title">内容详情</h1>
    <div class="page-desc">
      <a class="btn-link" href="${ctx}/posts">← 返回内容列表</a>
    </div>
  </div>
  <span class="tag ${post.status eq 'PUBLISHED' ? 'success' : post.status eq 'PENDING' ? 'warning' : 'danger'}">${post.statusText}</span>
</div>

<c:if test="${empty post}">
  <section class="panel empty">内容不存在或已删除</section>
</c:if>

<c:if test="${not empty post}">
  <div class="detail-grid">
    <section class="panel detail-card">
      <h2 class="detail-title"><c:out value="${post.content}" /></h2>
      <div class="detail-meta">
        ${post.authorName}（@${post.authorUsername}） ·
        <fmt:formatDate value="${post.createdAt}" pattern="yyyy-MM-dd HH:mm" /> ·
        赞 ${post.likeCount} · 评 ${post.commentCount} ·
        评分 ${post.avgRating}（${post.ratingCount} 人）
      </div>

      <div>
        <c:forEach items="${post.tags}" var="t">
          <span class="tag info"># ${t}</span>
        </c:forEach>
      </div>

      <c:if test="${not empty post.mediaList}">
        <div class="media-grid">
          <c:forEach items="${post.mediaList}" var="m">
            <div class="media-box">
              <b>${m.mediaType eq 'VIDEO' ? '▶' : '🖼'}</b>
              <span>${m.mediaType eq 'VIDEO' ? '视频' : '图片'}占位</span>
            </div>
          </c:forEach>
        </div>
        <div class="audit-meta">媒体文件由小程序端上传，后台按 URL 预览</div>
      </c:if>

      <div class="ai-card ${post.riskLevel}">
        <div class="ai-head">
          <span>AI 预审</span>
          <span>风险 <fmt:formatNumber value="${post.riskScore}" pattern="0.00" /> · ${post.riskText}</span>
        </div>
        <p class="ai-reason">
          <c:choose>
            <c:when test="${not empty post.reviewNote}"><c:out value="${post.reviewNote}" /></c:when>
            <c:otherwise>未命中敏感词，语义未发现明显风险。</c:otherwise>
          </c:choose>
        </p>
      </div>
    </section>

    <aside>
      <section class="panel detail-card" style="margin-bottom:16px;">
        <div class="panel-title" style="margin-bottom:10px;">审核</div>

        <c:if test="${post.status eq 'PENDING'}">
          <form class="review-form" method="post" action="${ctx}/posts/audit">
            <input type="hidden" name="id" value="${post.id}" />
            <textarea name="reason" placeholder="驳回时填写原因，通过可留空"></textarea>
            <div class="review-actions">
              <button class="btn btn-primary" type="submit" name="action" value="APPROVE">通过审核</button>
              <button class="btn btn-danger" type="submit" name="action" value="REJECT"
                      onclick="return confirm('确定驳回这条内容吗？');">驳回</button>
            </div>
          </form>
        </c:if>

        <c:if test="${post.status ne 'PENDING'}">
          <div class="audit-meta">该内容已处理，状态：${post.statusText}</div>
          <c:if test="${not empty post.reviewNote}">
            <p class="ai-reason"><c:out value="${post.reviewNote}" /></p>
          </c:if>
        </c:if>

        <c:if test="${not empty trail}">
          <div class="panel-title" style="margin:18px 0 6px;">审核记录</div>
          <ul class="audit-list">
            <c:forEach items="${trail}" var="a">
              <li>
                <span class="audit-dot"></span>
                <div class="audit-main">
                  <div>${a.adminName} · ${a.actionText}</div>
                  <div class="audit-meta">
                    <fmt:formatDate value="${a.createdAt}" pattern="yyyy-MM-dd HH:mm" />
                    <c:if test="${not empty a.reason}"> · <c:out value="${a.reason}" /></c:if>
                  </div>
                </div>
              </li>
            </c:forEach>
          </ul>
        </c:if>
      </section>

      <section class="panel detail-card">
        <div class="panel-title" style="margin-bottom:10px;">评论（${fn:length(comments)}）</div>
        <c:forEach items="${comments}" var="m">
          <div class="comment-item">
            <span class="avatar avatar-sm">${fn:substring(m.userName, 0, 1)}</span>
            <div style="flex:1;">
              <div>
                <span class="comment-user">${m.userName}</span>
                <span class="comment-time"><fmt:formatDate value="${m.createdAt}" pattern="MM-dd HH:mm" /></span>
                <c:if test="${m.status == 0}"><span class="tag info" style="margin-left:6px;">已隐藏</span></c:if>
              </div>
              <div class="comment-text"><c:out value="${m.content}" /></div>
            </div>
          </div>
        </c:forEach>
        <c:if test="${empty comments}">
          <div class="empty">暂无评论</div>
        </c:if>
      </section>
    </aside>
  </div>
</c:if>

<%@ include file="common/footer.jsp" %>
