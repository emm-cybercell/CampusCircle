'use strict';

(function () {
  var TOKEN_KEY = 'cc_admin_session_v1';
  var state = {
    page: 'dashboard',
    trendDays: 14,
    postsFilter: { status: '', keyword: '', page: 1 },
    appealsFilter: { status: 'PENDING', page: 1 },
    commentsFilter: { keyword: '', page: 1 },
    usersFilter: { keyword: '', status: '', page: 1 },
    auditFilter: { targetType: 'ALL', keyword: '', page: 1 }
  };

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  var toastTimer = null;
  function toast(msg) {
    var el = $('adminToast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 2600);
  }

  function loadSession() {
    try {
      var raw = localStorage.getItem(TOKEN_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }
  function saveSession(data) {
    try { localStorage.setItem(TOKEN_KEY, JSON.stringify(data)); } catch (e) {}
  }
  function clearSession() {
    try { localStorage.removeItem(TOKEN_KEY); } catch (e) {}
  }

  function api(method, path, body) {
    var s = loadSession();
    var headers = {};
    if (s && s.token) headers['Authorization'] = 'Bearer ' + s.token;
    var opts = { method: method, headers: headers };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    return fetch(path, opts).then(function (resp) {
      return resp.text().then(function (txt) {
        var json = null;
        try { json = txt ? JSON.parse(txt) : null; } catch (e) {}
        if (resp.status === 401) {
          clearSession();
          showLogin();
          throw new Error((json && json.message) || '登录已失效，请重新登录');
        }
        if (json && json.code === 40302) {
          openChangePwdModal(true);
          throw new Error(json.message || '请先修改初始密码');
        }
        if (!resp.ok || !json || json.code !== 0) {
          throw new Error((json && json.message) || ('请求失败 (' + resp.status + ')'));
        }
        return json.data;
      });
    });
  }

  function showLogin() {
    $('loginView').hidden = false;
    $('appShell').hidden = true;
  }
  function showApp() {
    var s = loadSession();
    $('loginView').hidden = true;
    $('appShell').hidden = false;
    $('adminMeLabel').textContent = '管理员：' + ((s && s.user && (s.user.nickname || s.user.username)) || 'admin');
  }

  function openModal(html) {
    $('modalCard').innerHTML = html;
    $('modalBackdrop').hidden = false;
  }
  function closeModal() {
    $('modalBackdrop').hidden = true;
    $('modalCard').innerHTML = '';
  }

  function openChangePwdModal(forced) {
    openModal(
      '<div class="modal-head"><h3>' + (forced ? '首次登录必须修改密码' : '修改管理员密码') + '</h3>' +
      (forced ? '' : '<button type="button" class="btn btn-ghost btn-sm" id="closeModalBtn">关闭</button>') + '</div>' +
      (forced ? '<div class="alert alert-warn">为保障后台安全，请先将随机初始密码修改为您自己的强密码（8–32 位，需同时包含字母和数字）。</div>' : '') +
      '<div id="pwdModalErr" class="alert alert-err" hidden></div>' +
      '<form id="adminPwdForm">' +
        '<label class="field"><span>当前密码</span><input type="password" id="apOld" required></label>' +
        '<label class="field"><span>新密码（8–32 位含字母和数字）</span><input type="password" id="apNew" required></label>' +
        '<label class="field"><span>确认新密码</span><input type="password" id="apConfirm" required></label>' +
        '<div class="modal-foot">' +
          (forced ? '' : '<button type="button" class="btn btn-ghost" id="cancelModalBtn">取消</button>') +
          '<button type="submit" class="btn btn-primary">确认修改</button>' +
        '</div>' +
      '</form>'
    );
    var closeBtn = $('closeModalBtn') || $('cancelModalBtn');
    if (closeBtn) closeBtn.addEventListener('click', closeModal);
    if ($('cancelModalBtn')) $('cancelModalBtn').addEventListener('click', closeModal);
    $('adminPwdForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var oldPassword = $('apOld').value;
      var newPassword = $('apNew').value;
      var confirm = $('apConfirm').value;
      if (newPassword !== confirm) {
        $('pwdModalErr').textContent = '两次输入的新密码不一致';
        $('pwdModalErr').hidden = false;
        return;
      }
      api('POST', '/api/admin/auth/password', { oldPassword: oldPassword, newPassword: newPassword }).then(function (data) {
        saveSession(data);
        closeModal();
        toast('管理员密码已更新');
        loadPage(state.page);
      }).catch(function (err) {
        $('pwdModalErr').textContent = err.message;
        $('pwdModalErr').hidden = false;
      });
    });
  }

  function updateBadges(overview) {
    if (!overview) return;
    var p = Number(overview.pendingPosts) || 0;
    var a = Number(overview.pendingAppeals) || 0;
    $('navPendingBadge').textContent = String(p);
    $('navPendingBadge').hidden = p <= 0;
    $('navAppealBadge').textContent = String(a);
    $('navAppealBadge').hidden = a <= 0;
  }

  var TITLES = {
    dashboard: '数据概览', posts: '内容审核与管理', appeals: '申诉处理中心',
    comments: '评论管理', tags: '话题标签管理', users: '用户管理', audit: '审核审计日志'
  };

  function loadPage(page) {
    state.page = page;
    $('pageHeading').textContent = TITLES[page] || '管理后台';
    document.querySelectorAll('#adminNav .nav-item').forEach(function (b) {
      b.classList.toggle('is-active', b.dataset.page === page);
    });
    $('pageBody').innerHTML = '<div class="empty-box">正在加载…</div>';

    if (page === 'dashboard') renderDashboard();
    else if (page === 'posts') renderPosts();
    else if (page === 'appeals') renderAppeals();
    else if (page === 'comments') renderComments();
    else if (page === 'tags') renderTags();
    else if (page === 'users') renderUsers();
    else if (page === 'audit') renderAudit();
  }

  // ---------------- 1. Dashboard ----------------
  function renderDashboard() {
    Promise.all([
      api('GET', '/api/admin/stats/overview'),
      api('GET', '/api/admin/stats/trend?days=' + state.trendDays)
    ]).then(function (res) {
      var o = res[0] || {};
      var pts = res[1] || [];
      updateBadges(o);
      $('pageBody').innerHTML =
        '<div class="kpi-grid">' +
          kpi('总用户数', o.totalUsers, '今日新增 ' + (o.todayUsers || 0) + ' · 禁用 ' + (o.disabledUsers || 0)) +
          kpi('有效动态', o.totalPosts, '今日发布 ' + (o.todayPosts || 0)) +
          kpi('待审核动态', o.pendingPosts, '高风险优先队列') +
          kpi('待处理申诉', o.pendingAppeals, '需人工复核回复') +
          kpi('有效评论', o.totalComments, '今日新增 ' + (o.todayComments || 0)) +
        '</div>' +
        '<div class="panel">' +
          '<div class="panel-head"><h3>社区活跃趋势</h3>' +
            '<div class="toolbar">' +
              '<button type="button" class="btn btn-sm ' + (state.trendDays === 7 ? 'btn-primary' : 'btn-ghost') + '" data-days="7">近 7 天</button>' +
              '<button type="button" class="btn btn-sm ' + (state.trendDays === 14 ? 'btn-primary' : 'btn-ghost') + '" data-days="14">近 14 天</button>' +
              '<button type="button" class="btn btn-sm ' + (state.trendDays === 30 ? 'btn-primary' : 'btn-ghost') + '" data-days="30">近 30 天</button>' +
            '</div>' +
          '</div>' +
          '<div class="chart-box">' + buildTrendSvg(pts) + '</div>' +
        '</div>';
      document.querySelectorAll('[data-days]').forEach(function (b) {
        b.addEventListener('click', function () {
          state.trendDays = Number(b.dataset.days);
          renderDashboard();
        });
      });
    }).catch(function (err) { $('pageBody').innerHTML = '<div class="empty-box">' + esc(err.message) + '</div>'; });
  }

  function kpi(label, val, sub) {
    return '<div class="kpi-card"><div class="kpi-label">' + esc(label) + '</div><div class="kpi-val">' + esc(val == null ? 0 : val) + '</div><div class="kpi-sub">' + esc(sub) + '</div></div>';
  }

  function buildTrendSvg(pts) {
    if (!pts.length) return '<div class="empty-box">暂无趋势数据</div>';
    var w = 860, h = 220, padL = 36, padR = 16, padT = 16, padB = 30;
    var maxV = 1;
    pts.forEach(function (p) { maxV = Math.max(maxV, p.posts || 0, p.comments || 0, p.users || 0); });
    function xOf(i) { return padL + (pts.length === 1 ? 0 : (i * (w - padL - padR) / (pts.length - 1))); }
    function yOf(v) { return padT + (h - padT - padB) * (1 - (v || 0) / maxV); }
    function poly(field) {
      return pts.map(function (p, i) { return xOf(i).toFixed(1) + ',' + yOf(p[field]).toFixed(1); }).join(' ');
    }
    var labels = pts.map(function (p, i) {
      if (pts.length > 14 && i % 3 !== 0 && i !== pts.length - 1) return '';
      return '<text x="' + xOf(i).toFixed(1) + '" y="' + (h - 8) + '" text-anchor="middle" font-size="11" fill="#6e6e73">' + esc(p.day) + '</text>';
    }).join('');
    return '<div class="chart-legend">' +
      '<span><i class="dot" style="background:#0071e3"></i>发帖</span>' +
      '<span><i class="dot" style="background:#34c759"></i>评论</span>' +
      '<span><i class="dot" style="background:#ff9500"></i>新用户</span>' +
    '</div>' +
    '<svg viewBox="0 0 ' + w + ' ' + h + '" style="width:100%;height:auto;display:block;">' +
      '<line x1="' + padL + '" y1="' + (h - padB) + '" x2="' + (w - padR) + '" y2="' + (h - padB) + '" stroke="#e5e5ea"/>' +
      '<polyline fill="none" stroke="#0071e3" stroke-width="2.5" points="' + poly('posts') + '"/>' +
      '<polyline fill="none" stroke="#34c759" stroke-width="2.2" points="' + poly('comments') + '"/>' +
      '<polyline fill="none" stroke="#ff9500" stroke-width="2.2" points="' + poly('users') + '"/>' +
      labels +
    '</svg>';
  }

  // ---------------- 2. Posts ----------------
  function postStatusPill(st) {
    if (st === 'PUBLISHED') return '<span class="pill pill-ok">已发布</span>';
    if (st === 'PENDING') return '<span class="pill pill-warn">待审核</span>';
    return '<span class="pill pill-danger">已驳回</span>';
  }

  function renderPosts() {
    var f = state.postsFilter;
    var qs = '?page=' + f.page + '&size=12' + (f.status ? '&status=' + encodeURIComponent(f.status) : '') + (f.keyword ? '&keyword=' + encodeURIComponent(f.keyword) : '');
    api('GET', '/api/admin/posts' + qs).then(function (data) {
      var list = data.list || [];
      var rows = list.length === 0
        ? '<tr><td colspan="7" class="empty-box">暂无匹配的动态</td></tr>'
        : list.map(function (p) {
          var mediaCell = (p.media || []).length === 0 ? '<span class="pill pill-neutral">纯文</span>'
            : '<div class="thumb-strip">' + (p.media || []).slice(0, 2).map(function (m) {
              return m.mediaType === 'VIDEO'
                ? '<span class="pill pill-neutral">▶ 视频</span>'
                : '<img class="thumb-mini" src="' + esc(m.url) + '" alt="图">';
            }).join('') + ((p.media || []).length > 2 ? '<span class="cell-sub">+' + (p.media.length - 2) + '</span>' : '') + '</div>';
          return '<tr>' +
            '<td>#' + p.id + '</td>' +
            '<td><div class="cell-title">' + esc(p.title || '(无标题)') + '</div><div class="cell-sub">' + esc(p.content) + '</div></td>' +
            '<td>' + mediaCell + '</td>' +
            '<td>' + esc((p.author && p.author.nickname) || '-') + '<div class="cell-sub">@' + esc((p.author && p.author.username) || '') + '</div></td>' +
            '<td>' + postStatusPill(p.status) + (p.visibility === 'PRIVATE' ? ' <span class="pill pill-neutral">私密</span>' : '') +
              '<div class="cell-sub">风险 ' + Number(p.riskScore || 0).toFixed(2) + '</div></td>' +
            '<td><div class="cell-sub">' + esc(p.createdAt) + '</div></td>' +
            '<td><div class="toolbar">' +
              '<button type="button" class="btn btn-ghost btn-sm" data-view-post="' + p.id + '">详情 / 审核</button>' +
              '<button type="button" class="btn btn-danger-ghost btn-sm" data-del-post="' + p.id + '">删除</button>' +
            '</div></td>' +
          '</tr>';
        }).join('');

      $('pageBody').innerHTML =
        '<div class="panel">' +
          '<div class="panel-head">' +
            '<div class="toolbar">' +
              ['', 'PENDING', 'PUBLISHED', 'REJECTED'].map(function (st) {
                var lbl = st === '' ? '全部' : (st === 'PENDING' ? '待审核' : (st === 'PUBLISHED' ? '已发布' : '已驳回'));
                return '<button type="button" class="btn btn-sm ' + (f.status === st ? 'btn-primary' : 'btn-ghost') + '" data-pstatus="' + st + '">' + lbl + '</button>';
              }).join('') +
            '</div>' +
            '<form id="postSearchForm" class="toolbar">' +
              '<input type="search" id="postKw" class="input" value="' + esc(f.keyword) + '" placeholder="搜索标题或正文…">' +
              '<button type="submit" class="btn btn-primary btn-sm">搜索</button>' +
            '</form>' +
          '</div>' +
          '<div class="table-wrap"><table><thead><tr><th>ID</th><th>内容</th><th>媒体</th><th>作者</th><th>状态/风险</th><th>发布时间</th><th>操作</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
          pagerHtml(data.page, data.size, data.total, 'postPage') +
        '</div>';

      document.querySelectorAll('[data-pstatus]').forEach(function (b) {
        b.addEventListener('click', function () { f.status = b.dataset.pstatus; f.page = 1; renderPosts(); });
      });
      $('postSearchForm').addEventListener('submit', function (e) {
        e.preventDefault(); f.keyword = $('postKw').value.trim(); f.page = 1; renderPosts();
      });
      bindPager('postPage', function (next) { f.page = next; renderPosts(); });
      document.querySelectorAll('[data-view-post]').forEach(function (b) {
        b.addEventListener('click', function () { openPostReviewModal(Number(b.dataset.viewPost)); });
      });
      document.querySelectorAll('[data-del-post]').forEach(function (b) {
        b.addEventListener('click', function () {
          var reason = window.prompt('请输入删除理由（会通知作者并写入审计日志）：', '违反社区规范');
          if (reason === null) return;
          api('DELETE', '/api/admin/posts/' + b.dataset.delPost + '?reason=' + encodeURIComponent(reason)).then(function () {
            toast('动态已删除');
            renderPosts();
            refreshOverviewBadges();
          }).catch(function (err) { toast(err.message); });
        });
      });
    }).catch(function (err) { $('pageBody').innerHTML = '<div class="empty-box">' + esc(err.message) + '</div>'; });
  }

  function openPostReviewModal(postId) {
    api('GET', '/api/admin/posts/' + postId).then(function (p) {
      var mediaHtml = (p.media || []).length === 0 ? '' : '<div class="media-preview-grid">' + p.media.map(function (m) {
        if (m.mediaType === 'VIDEO') {
          return '<video src="' + esc(m.url) + '" controls playsinline></video>';
        }
        return '<a href="' + esc(m.url) + '" target="_blank" rel="noopener"><img src="' + esc(m.url) + '" alt="动态图片"></a>';
      }).join('') + '</div>';

      openModal(
        '<div class="modal-head"><h3>动态 #' + p.id + ' 审核详情</h3><button type="button" class="btn btn-ghost btn-sm" id="closeModalBtn">关闭</button></div>' +
        '<div style="display:flex;gap:8px;align-items:center;margin-bottom:10px;flex-wrap:wrap;">' +
          postStatusPill(p.status) +
          '<span class="pill pill-neutral">风险分 ' + Number(p.riskScore || 0).toFixed(2) + '</span>' +
          (p.appealStatus && p.appealStatus !== 'NONE' ? '<span class="pill pill-warn">申诉：' + esc(p.appealStatus) + '</span>' : '') +
          '<span class="cell-sub">作者：' + esc((p.author && p.author.nickname) || '-') + ' · ' + esc(p.createdAt) + '</span>' +
        '</div>' +
        '<h4 style="margin:6px 0;">' + esc(p.title || '(无标题)') + '</h4>' +
        '<p style="white-space:pre-wrap;margin:8px 0;">' + esc(p.content) + '</p>' +
        mediaHtml +
        (p.reviewNote ? '<div class="alert alert-warn">审核/风控备注：' + esc(p.reviewNote) + '</div>' : '') +
        (p.appealReason ? '<div class="alert alert-ok">用户申诉理由：' + esc(p.appealReason) + '</div>' : '') +
        '<label class="field"><span>审核说明 / 驳回理由</span><input type="text" id="reviewReasonInput" placeholder="例如：核查无误予以放行 / 含站外引流广告"></label>' +
        '<div class="modal-foot">' +
          '<button type="button" class="btn btn-danger" id="rejectPostBtn">驳回</button>' +
          '<button type="button" class="btn btn-ok" id="approvePostBtn">通过审核</button>' +
        '</div>'
      );
      $('closeModalBtn').addEventListener('click', closeModal);
      function submitReview(action) {
        var reason = $('reviewReasonInput').value.trim();
        api('POST', '/api/admin/posts/' + p.id + '/review', { action: action, reason: reason }).then(function () {
          closeModal();
          toast(action === 'APPROVE' ? '已通过审核' : '已驳回该动态');
          loadPage(state.page);
          refreshOverviewBadges();
        }).catch(function (err) { toast(err.message); });
      }
      $('approvePostBtn').addEventListener('click', function () { submitReview('APPROVE'); });
      $('rejectPostBtn').addEventListener('click', function () { submitReview('REJECT'); });
    }).catch(function (err) { toast(err.message); });
  }

  // ---------------- 3. Appeals ----------------
  function renderAppeals() {
    var f = state.appealsFilter;
    api('GET', '/api/admin/appeals?page=' + f.page + '&size=12&status=' + encodeURIComponent(f.status)).then(function (data) {
      var list = data.list || [];
      var rows = list.length === 0
        ? '<tr><td colspan="6" class="empty-box">暂无申诉记录</td></tr>'
        : list.map(function (p) {
          var badge = p.appealStatus === 'PENDING' ? '<span class="pill pill-warn">待复核</span>'
            : (p.appealStatus === 'APPROVED' ? '<span class="pill pill-ok">申诉通过</span>' : '<span class="pill pill-danger">申诉驳回</span>');
          return '<tr>' +
            '<td>#' + p.id + '</td>' +
            '<td><div class="cell-title">' + esc(p.title || '(无标题)') + '</div><div class="cell-sub">' + esc(p.content) + '</div></td>' +
            '<td><div class="cell-sub">原备注：' + esc(p.reviewNote || '-') + '</div><div><strong>申诉：</strong>' + esc(p.appealReason || '-') + '</div></td>' +
            '<td>' + badge + '<div class="cell-sub">第 ' + (p.appealCount || 1) + ' 次</div></td>' +
            '<td><div class="cell-sub">' + esc(p.appealedAt || '-') + '</div>' + (p.appealReply ? '<div class="cell-sub">回复：' + esc(p.appealReply) + '</div>' : '') + '</td>' +
            '<td>' + (p.appealStatus === 'PENDING'
              ? '<button type="button" class="btn btn-primary btn-sm" data-resolve-appeal="' + p.id + '">处理申诉</button>'
              : '<button type="button" class="btn btn-ghost btn-sm" data-view-post="' + p.id + '">查看</button>') + '</td>' +
          '</tr>';
        }).join('');

      $('pageBody').innerHTML =
        '<div class="panel">' +
          '<div class="panel-head"><div class="toolbar">' +
            ['PENDING', 'APPROVED', 'REJECTED', 'ALL'].map(function (st) {
              var lbl = st === 'PENDING' ? '待处理' : (st === 'APPROVED' ? '已通过' : (st === 'REJECTED' ? '已驳回' : '全部'));
              return '<button type="button" class="btn btn-sm ' + (f.status === st ? 'btn-primary' : 'btn-ghost') + '" data-astatus="' + st + '">' + lbl + '</button>';
            }).join('') +
          '</div></div>' +
          '<div class="table-wrap"><table><thead><tr><th>帖子</th><th>内容</th><th>申诉说明</th><th>状态</th><th>时间/回复</th><th>操作</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
          pagerHtml(data.page, data.size, data.total, 'appealPage') +
        '</div>';

      document.querySelectorAll('[data-astatus]').forEach(function (b) {
        b.addEventListener('click', function () { f.status = b.dataset.astatus; f.page = 1; renderAppeals(); });
      });
      bindPager('appealPage', function (next) { f.page = next; renderAppeals(); });
      document.querySelectorAll('[data-view-post]').forEach(function (b) {
        b.addEventListener('click', function () { openPostReviewModal(Number(b.dataset.viewPost)); });
      });
      document.querySelectorAll('[data-resolve-appeal]').forEach(function (b) {
        b.addEventListener('click', function () { openAppealModal(Number(b.dataset.resolveAppeal)); });
      });
    }).catch(function (err) { $('pageBody').innerHTML = '<div class="empty-box">' + esc(err.message) + '</div>'; });
  }

  function openAppealModal(postId) {
    api('GET', '/api/admin/posts/' + postId).then(function (p) {
      openModal(
        '<div class="modal-head"><h3>处理申诉 · 动态 #' + p.id + '</h3><button type="button" class="btn btn-ghost btn-sm" id="closeModalBtn">关闭</button></div>' +
        '<h4 style="margin:6px 0;">' + esc(p.title) + '</h4>' +
        '<p style="white-space:pre-wrap;">' + esc(p.content) + '</p>' +
        '<div class="alert alert-warn">原审核备注：' + esc(p.reviewNote || '无') + '</div>' +
        '<div class="alert alert-ok">作者申诉理由：' + esc(p.appealReason || '无') + '</div>' +
        '<label class="field"><span>复核回复（将发送站内通知给作者）</span><input type="text" id="appealReplyInput" placeholder="请输入复核结论说明"></label>' +
        '<div class="modal-foot">' +
          '<button type="button" class="btn btn-danger" id="appealRejectBtn">驳回申诉</button>' +
          '<button type="button" class="btn btn-ok" id="appealApproveBtn">通过申诉并恢复发布</button>' +
        '</div>'
      );
      $('closeModalBtn').addEventListener('click', closeModal);
      function submit(action) {
        api('POST', '/api/admin/appeals/' + p.id + '/resolve', { action: action, reason: $('appealReplyInput').value.trim() }).then(function () {
          closeModal();
          toast(action === 'APPROVE' ? '申诉已通过，动态已发布' : '已驳回该申诉');
          renderAppeals();
          refreshOverviewBadges();
        }).catch(function (err) { toast(err.message); });
      }
      $('appealApproveBtn').addEventListener('click', function () { submit('APPROVE'); });
      $('appealRejectBtn').addEventListener('click', function () { submit('REJECT'); });
    }).catch(function (err) { toast(err.message); });
  }

  // ---------------- 4. Comments ----------------
  function renderComments() {
    var f = state.commentsFilter;
    api('GET', '/api/admin/comments?page=' + f.page + '&size=15' + (f.keyword ? '&keyword=' + encodeURIComponent(f.keyword) : '')).then(function (data) {
      var list = data.list || [];
      var rows = list.length === 0 ? '<tr><td colspan="5" class="empty-box">暂无评论</td></tr>' : list.map(function (c) {
        return '<tr>' +
          '<td>#' + c.id + '</td>' +
          '<td><div>' + esc(c.content) + '</div><div class="cell-sub">所属动态 #' + c.postId + '：' + esc(c.postTitle) + '</div></td>' +
          '<td>' + esc(c.authorName) + '<div class="cell-sub">@' + esc(c.authorUsername) + '</div></td>' +
          '<td class="cell-sub">' + esc(c.createdAt) + '</td>' +
          '<td><button type="button" class="btn btn-danger-ghost btn-sm" data-del-c="' + c.id + '">删除</button></td>' +
        '</tr>';
      }).join('');
      $('pageBody').innerHTML =
        '<div class="panel">' +
          '<div class="panel-head"><h3>全站评论列表</h3>' +
            '<form id="cSearchForm" class="toolbar"><input type="search" id="cKw" class="input" value="' + esc(f.keyword) + '" placeholder="搜索评论/作者…"><button type="submit" class="btn btn-primary btn-sm">搜索</button></form>' +
          '</div>' +
          '<div class="table-wrap"><table><thead><tr><th>ID</th><th>评论内容</th><th>作者</th><th>时间</th><th>操作</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
          pagerHtml(data.page, data.size, data.total, 'commPage') +
        '</div>';
      $('cSearchForm').addEventListener('submit', function (e) { e.preventDefault(); f.keyword = $('cKw').value.trim(); f.page = 1; renderComments(); });
      bindPager('commPage', function (next) { f.page = next; renderComments(); });
      document.querySelectorAll('[data-del-c]').forEach(function (b) {
        b.addEventListener('click', function () {
          var reason = window.prompt('删除该评论的理由：', '违规评论');
          if (reason === null) return;
          api('DELETE', '/api/admin/comments/' + b.dataset.delC + '?reason=' + encodeURIComponent(reason)).then(function () {
            toast('评论已删除');
            renderComments();
          }).catch(function (err) { toast(err.message); });
        });
      });
    }).catch(function (err) { $('pageBody').innerHTML = '<div class="empty-box">' + esc(err.message) + '</div>'; });
  }

  // ---------------- 5. Tags ----------------
  function renderTags() {
    api('GET', '/api/admin/tags').then(function (list) {
      list = list || [];
      var rows = list.length === 0 ? '<tr><td colspan="4" class="empty-box">暂无标签</td></tr>' : list.map(function (t) {
        return '<tr>' +
          '<td>#' + t.id + '</td>' +
          '<td><strong>#' + esc(t.name) + '</strong></td>' +
          '<td>' + (t.useCount || 0) + '</td>' +
          '<td><div class="toolbar">' +
            '<button type="button" class="btn btn-ghost btn-sm" data-rename-tag="' + t.id + '" data-old-name="' + esc(t.name) + '">重命名</button>' +
            '<button type="button" class="btn btn-danger-ghost btn-sm" data-del-tag="' + t.id + '">删除</button>' +
          '</div></td>' +
        '</tr>';
      }).join('');
      $('pageBody').innerHTML =
        '<div class="panel">' +
          '<div class="panel-head"><h3>话题标签字典</h3>' +
            '<form id="newTagForm" class="toolbar"><input type="text" id="newTagInput" class="input" maxlength="16" placeholder="输入新标签名…"><button type="submit" class="btn btn-primary btn-sm">+ 新建标签</button></form>' +
          '</div>' +
          '<div class="table-wrap"><table><thead><tr><th>ID</th><th>标签名</th><th>引用次数</th><th>操作</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
        '</div>';
      $('newTagForm').addEventListener('submit', function (e) {
        e.preventDefault();
        var name = $('newTagInput').value.trim();
        if (!name) return;
        api('POST', '/api/admin/tags', { name: name }).then(function () {
          toast('标签已创建');
          renderTags();
        }).catch(function (err) { toast(err.message); });
      });
      document.querySelectorAll('[data-rename-tag]').forEach(function (b) {
        b.addEventListener('click', function () {
          var next = window.prompt('输入新的标签名称：', b.dataset.oldName);
          if (!next || next.trim() === b.dataset.oldName) return;
          api('PUT', '/api/admin/tags/' + b.dataset.renameTag, { name: next.trim() }).then(function () {
            toast('标签已重命名');
            renderTags();
          }).catch(function (err) { toast(err.message); });
        });
      });
      document.querySelectorAll('[data-del-tag]').forEach(function (b) {
        b.addEventListener('click', function () {
          if (!window.confirm('确认删除该标签及其关联吗？')) return;
          api('DELETE', '/api/admin/tags/' + b.dataset.delTag).then(function () {
            toast('标签已删除');
            renderTags();
          }).catch(function (err) { toast(err.message); });
        });
      });
    }).catch(function (err) { $('pageBody').innerHTML = '<div class="empty-box">' + esc(err.message) + '</div>'; });
  }

  // ---------------- 6. Users ----------------
  function renderUsers() {
    var f = state.usersFilter;
    var qs = '?page=' + f.page + '&size=12' + (f.keyword ? '&keyword=' + encodeURIComponent(f.keyword) : '') + (f.status !== '' ? '&status=' + f.status : '');
    api('GET', '/api/admin/users' + qs).then(function (data) {
      var list = data.list || [];
      var rows = list.length === 0 ? '<tr><td colspan="6" class="empty-box">暂无用户</td></tr>' : list.map(function (u) {
        var isAdmin = u.role === 'ADMIN';
        return '<tr>' +
          '<td>#' + u.id + '</td>' +
          '<td><strong>' + esc(u.nickname) + '</strong><div class="cell-sub">@' + esc(u.username) + ' · ' + esc(u.className || '校园社区') + '</div></td>' +
          '<td>' + (isAdmin ? '<span class="pill pill-warn">管理员</span>' : '<span class="pill pill-neutral">普通用户</span>') + '</td>' +
          '<td>' + (u.status === 1 ? '<span class="pill pill-ok">正常</span>' : '<span class="pill pill-danger">已禁用</span>') +
            (u.mustChangePwd ? ' <span class="pill pill-warn">待改密</span>' : '') + '</td>' +
          '<td class="cell-sub">' + esc(u.createdAt || '-') + '<br>最近登录：' + esc(u.lastLoginAt || '从未') + '</td>' +
          '<td>' + (isAdmin ? '<span class="cell-sub">受保护</span>' : '<div class="toolbar">' +
            '<button type="button" class="btn btn-sm ' + (u.status === 1 ? 'btn-danger-ghost' : 'btn-ok') + '" data-ustatus="' + u.id + '" data-next="' + (u.status === 1 ? 0 : 1) + '">' + (u.status === 1 ? '禁用' : '启用') + '</button>' +
            '<button type="button" class="btn btn-ghost btn-sm" data-reset-pwd="' + u.id + '">重置密码</button>' +
          '</div>') + '</td>' +
        '</tr>';
      }).join('');

      $('pageBody').innerHTML =
        '<div class="panel">' +
          '<div class="panel-head">' +
            '<form id="uSearchForm" class="toolbar">' +
              '<input type="search" id="uKw" class="input" value="' + esc(f.keyword) + '" placeholder="搜索账号或昵称…">' +
              '<select id="uSt" class="input" style="min-width:110px;"><option value="">全部状态</option><option value="1"' + (f.status === '1' ? ' selected' : '') + '>正常</option><option value="0"' + (f.status === '0' ? ' selected' : '') + '>已禁用</option></select>' +
              '<button type="submit" class="btn btn-primary btn-sm">筛选</button>' +
            '</form>' +
            '<button type="button" class="btn btn-primary btn-sm" id="createUserBtn">+ 新建用户</button>' +
          '</div>' +
          '<div class="table-wrap"><table><thead><tr><th>ID</th><th>账号 / 昵称</th><th>角色</th><th>状态</th><th>注册 / 登录</th><th>操作</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
          pagerHtml(data.page, data.size, data.total, 'userPage') +
        '</div>';

      $('uSearchForm').addEventListener('submit', function (e) {
        e.preventDefault(); f.keyword = $('uKw').value.trim(); f.status = $('uSt').value; f.page = 1; renderUsers();
      });
      bindPager('userPage', function (next) { f.page = next; renderUsers(); });
      $('createUserBtn').addEventListener('click', openCreateUserModal);
      document.querySelectorAll('[data-ustatus]').forEach(function (b) {
        b.addEventListener('click', function () {
          var next = Number(b.dataset.next);
          api('PUT', '/api/admin/users/' + b.dataset.ustatus + '/status', { status: next }).then(function () {
            toast(next === 0 ? '已禁用该用户并立即失效其登录态' : '已恢复启用');
            renderUsers();
          }).catch(function (err) { toast(err.message); });
        });
      });
      document.querySelectorAll('[data-reset-pwd]').forEach(function (b) {
        b.addEventListener('click', function () {
          if (!window.confirm('确认重置该用户的密码？旧登录态将立即失效，并生成一次性临时密码。')) return;
          api('POST', '/api/admin/users/' + b.dataset.resetPwd + '/reset-password').then(function (r) {
            openModal(
              '<div class="modal-head"><h3>密码重置成功</h3><button type="button" class="btn btn-ghost btn-sm" id="closeModalBtn">关闭</button></div>' +
              '<p>账号 <strong>' + esc(r.username) + '</strong> 的一次性临时密码（仅显示一次，用户首次登录后将强制修改）：</p>' +
              '<div class="code-box">' + esc(r.tempPassword) + '</div>'
            );
            $('closeModalBtn').addEventListener('click', closeModal);
            renderUsers();
          }).catch(function (err) { toast(err.message); });
        });
      });
    }).catch(function (err) { $('pageBody').innerHTML = '<div class="empty-box">' + esc(err.message) + '</div>'; });
  }

  function openCreateUserModal() {
    openModal(
      '<div class="modal-head"><h3>管理员新建用户</h3><button type="button" class="btn btn-ghost btn-sm" id="closeModalBtn">关闭</button></div>' +
      '<div id="cuErr" class="alert alert-err" hidden></div>' +
      '<form id="cuForm">' +
        '<label class="field"><span>账号 / 学号（4–32 位）</span><input type="text" id="cuUser" required></label>' +
        '<label class="field"><span>昵称</span><input type="text" id="cuNick" required></label>' +
        '<label class="field"><span>院系 / 班级（选填）</span><input type="text" id="cuClass" placeholder="例如：计算机 2024 级"></label>' +
        '<label class="field"><span>初始密码（留空则自动生成 12 位随机密码）</span><input type="text" id="cuPwd" placeholder="留空自动生成"></label>' +
        '<div class="modal-foot"><button type="button" class="btn btn-ghost" id="cancelModalBtn">取消</button><button type="submit" class="btn btn-primary">创建账号</button></div>' +
      '</form>'
    );
    $('closeModalBtn').addEventListener('click', closeModal);
    $('cancelModalBtn').addEventListener('click', closeModal);
    $('cuForm').addEventListener('submit', function (e) {
      e.preventDefault();
      api('POST', '/api/admin/users', {
        username: $('cuUser').value.trim(),
        nickname: $('cuNick').value.trim(),
        className: $('cuClass').value.trim(),
        password: $('cuPwd').value.trim()
      }).then(function (r) {
        openModal(
          '<div class="modal-head"><h3>用户创建成功</h3><button type="button" class="btn btn-ghost btn-sm" id="closeModalBtn">关闭</button></div>' +
          '<p>账号 <strong>' + esc(r.user.username) + '</strong> 已创建，首次登录需修改密码。初始密码：</p>' +
          '<div class="code-box">' + esc(r.tempPassword) + '</div>'
        );
        $('closeModalBtn').addEventListener('click', closeModal);
        renderUsers();
      }).catch(function (err) {
        $('cuErr').textContent = err.message;
        $('cuErr').hidden = false;
      });
    });
  }

  // ---------------- 7. Audit Logs ----------------
  function renderAudit() {
    var f = state.auditFilter;
    var qs = '?page=' + f.page + '&size=20&targetType=' + encodeURIComponent(f.targetType) + (f.keyword ? '&keyword=' + encodeURIComponent(f.keyword) : '');
    api('GET', '/api/admin/audit-logs' + qs).then(function (data) {
      var list = data.list || [];
      var rows = list.length === 0 ? '<tr><td colspan="6" class="empty-box">暂无审核日志</td></tr>' : list.map(function (l) {
        return '<tr>' +
          '<td class="cell-sub">' + esc(l.createdAt || '') + '</td>' +
          '<td>' + esc(l.adminName || ('#' + l.adminId)) + '</td>' +
          '<td><span class="pill pill-neutral">' + esc(l.targetType) + ' #' + l.targetId + '</span></td>' +
          '<td><strong>' + esc(l.action) + '</strong></td>' +
          '<td class="cell-sub">' + (l.beforeStatus || l.afterStatus ? (esc(l.beforeStatus || '-') + ' → ' + esc(l.afterStatus || '-')) : '-') + '</td>' +
          '<td>' + esc(l.reason || '-') + '</td>' +
        '</tr>';
      }).join('');
      $('pageBody').innerHTML =
        '<div class="panel">' +
          '<div class="panel-head">' +
            '<div class="toolbar">' +
              ['ALL', 'POST', 'APPEAL', 'COMMENT', 'USER', 'TAG'].map(function (t) {
                return '<button type="button" class="btn btn-sm ' + (f.targetType === t ? 'btn-primary' : 'btn-ghost') + '" data-atype="' + t + '">' + (t === 'ALL' ? '全部' : t) + '</button>';
              }).join('') +
            '</div>' +
            '<form id="aSearchForm" class="toolbar"><input type="search" id="aKw" class="input" value="' + esc(f.keyword) + '" placeholder="搜索操作备注…"><button type="submit" class="btn btn-primary btn-sm">搜索</button></form>' +
          '</div>' +
          '<div class="table-wrap"><table><thead><tr><th>时间</th><th>操作人</th><th>对象</th><th>动作</th><th>状态变更</th><th>备注</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
          pagerHtml(data.page, data.size, data.total, 'auditPage') +
        '</div>';
      document.querySelectorAll('[data-atype]').forEach(function (b) {
        b.addEventListener('click', function () { f.targetType = b.dataset.atype; f.page = 1; renderAudit(); });
      });
      $('aSearchForm').addEventListener('submit', function (e) { e.preventDefault(); f.keyword = $('aKw').value.trim(); f.page = 1; renderAudit(); });
      bindPager('auditPage', function (next) { f.page = next; renderAudit(); });
    }).catch(function (err) { $('pageBody').innerHTML = '<div class="empty-box">' + esc(err.message) + '</div>'; });
  }

  function pagerHtml(page, size, total, prefix) {
    var pages = Math.max(1, Math.ceil((total || 0) / (size || 10)));
    return '<div class="pager"><span>共 ' + (total || 0) + ' 条 · 第 ' + page + ' / ' + pages + ' 页</span>' +
      '<div class="toolbar">' +
        '<button type="button" class="btn btn-ghost btn-sm" data-' + prefix + '="' + (page - 1) + '"' + (page <= 1 ? ' disabled' : '') + '>上一页</button>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-' + prefix + '="' + (page + 1) + '"' + (page >= pages ? ' disabled' : '') + '>下一页</button>' +
      '</div></div>';
  }
  function bindPager(prefix, cb) {
    document.querySelectorAll('[data-' + prefix + ']').forEach(function (b) {
      b.addEventListener('click', function () { if (!b.disabled) cb(Number(b.getAttribute('data-' + prefix))); });
    });
  }
  function refreshOverviewBadges() {
    api('GET', '/api/admin/stats/overview').then(updateBadges).catch(function () {});
  }

  // ---------------- Boot ----------------
  $('adminLoginForm').addEventListener('submit', function (e) {
    e.preventDefault();
    $('loginErr').hidden = true;
    $('loginBtn').disabled = true;
    fetch('/api/admin/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: $('loginUser').value.trim(), password: $('loginPass').value })
    }).then(function (r) { return r.json(); }).then(function (json) {
      if (!json || json.code !== 0) throw new Error((json && json.message) || '登录失败');
      saveSession(json.data);
      showApp();
      if (json.data && json.data.user && json.data.user.mustChangePwd) {
        openChangePwdModal(true);
      } else {
        loadPage('dashboard');
      }
    }).catch(function (err) {
      $('loginErr').textContent = err.message;
      $('loginErr').hidden = false;
    }).finally(function () { $('loginBtn').disabled = false; });
  });

  document.querySelectorAll('#adminNav .nav-item').forEach(function (b) {
    b.addEventListener('click', function () { loadPage(b.dataset.page); });
  });
  $('refreshPageBtn').addEventListener('click', function () { loadPage(state.page); });
  $('adminChangePwdBtn').addEventListener('click', function () { openChangePwdModal(false); });
  $('adminLogoutBtn').addEventListener('click', function () {
    api('POST', '/api/admin/auth/logout').catch(function () {}).finally(function () {
      clearSession();
      showLogin();
      toast('已安全退出管理后台');
    });
  });

  var existing = loadSession();
  if (existing && existing.token) {
    showApp();
    api('GET', '/api/admin/auth/me').then(function (u) {
      saveSession({ token: existing.token, user: u });
      showApp();
      if (u && u.mustChangePwd) openChangePwdModal(true);
      else loadPage('dashboard');
    }).catch(function () {});
  } else {
    showLogin();
  }
})();
