'use strict';

(function () {
  var API = window.CCApi;
  var esc = API.escapeHtml;

  var state = {
    view: 'feed',
    prevView: 'feed',
    hotTags: [],
    feed: {
      list: [],
      page: 1,
      size: 12,
      hasMore: false,
      loading: false,
      reqId: 0,
      q: '',
      tag: '',
      datePreset: 'all',
      dateFrom: '',
      dateTo: ''
    },
    mine: { status: 'ALL', list: [], drafts: [] },
    messages: { tab: 'NOTIFY', notifications: [], conversations: [], activePeerId: null, activeChat: null, followsType: 'followers', follows: [] },
    circle: { list: [] },
    classmate: { id: null, profile: null, posts: [] },
    profile: { tab: 'liked', interactions: null },
    detail: { post: null, imgIdx: 0, replyParentId: null, replyToName: '' },
    compose: {
      editPostId: null,
      draftId: null,
      mediaMode: 'IMAGE',
      visibility: 'PUBLIC',
      tone: 'lively',
      uploading: false,
      images: [], // [{mediaId, url}]
      video: null, // {mediaId, url, durationSec}
      tags: []
    },
    appealPostId: null,
    authMode: 'login',
    forcePwd: false
  };

  var toastTimer = null;
  function toast(msg) {
    var el = document.getElementById('toastBanner');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 2600);
  }

  function $(id) { return document.getElementById(id); }

  function initTheme() {
    var dark = document.documentElement.dataset.theme === 'dark';
    syncThemeBtns(dark);
    function toggle() {
      var next = document.documentElement.dataset.theme !== 'dark';
      document.documentElement.dataset.theme = next ? 'dark' : '';
      try { localStorage.setItem('campuscircle_theme', next ? 'dark' : 'light'); } catch (e) {}
      syncThemeBtns(next);
    }
    $('themeToggleBtn').addEventListener('click', toggle);
    $('mobileThemeToggleBtn').addEventListener('click', toggle);
  }

  function syncThemeBtns(dark) {
    $('themeToggleBtn').setAttribute('aria-pressed', String(dark));
    $('mobileThemeToggleBtn').setAttribute('aria-pressed', String(dark));
    $('themeToggleLabel').textContent = dark ? '浅色模式' : '夜间模式';
  }

  function syncUserChrome() {
    var user = API.getUser();
    var logged = API.isLoggedIn() && user;
    $('topUserBtn').hidden = !logged;
    $('topLoginBtn').hidden = Boolean(logged);
    $('sideAdminLink').hidden = !(logged && user.role === 'ADMIN');
    if (logged) {
      $('topUserAvatarWrap').innerHTML = API.renderAvatar(user.avatarUrl, user.nickname, 'avatar-sm');
      $('topUserName').textContent = user.nickname || '同学';
      refreshUnread();
    } else {
      setUnreadBadges(0);
    }
  }

  function setUnreadBadges(n) {
    var num = Number(n) || 0;
    var text = num > 99 ? '99+' : String(num);
    [$('sideMsgBadge'), $('mobMsgBadge')].forEach(function (el) {
      if (!el) return;
      el.textContent = text;
      el.hidden = num <= 0;
    });
  }

  function refreshUnread() {
    if (!API.isLoggedIn()) return;
    API.getUnread().then(function (r) {
      if (r && r.data) setUnreadBadges(r.data.totalUnread || 0);
    }).catch(function () {});
  }

  function requireAuth(action) {
    if (API.isLoggedIn()) {
      var s = API.getSession();
      if (s && s.mustChangePwd) {
        openPwdModal(true);
        return false;
      }
      if (action) action();
      return true;
    }
    openAuthModal('login');
    return false;
  }

  function switchView(view) {
    if ((view === 'messages' || view === 'mine' || view === 'profile') && !requireAuth()) {
      return;
    }
    if (state.view !== view) state.prevView = state.view;
    state.view = view;
    var map = { feed: 'viewFeed', messages: 'viewMessages', circle: 'viewCircle', classmate: 'viewClassmate', mine: 'viewMine', profile: 'viewProfile' };
    Object.keys(map).forEach(function (k) {
      var el = $(map[k]);
      if (el) el.hidden = k !== view;
    });
    document.querySelectorAll('.side-nav-item[data-view]').forEach(function (btn) {
      var active = btn.dataset.view === view || (view === 'classmate' && btn.dataset.view === 'circle');
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-current', active ? 'page' : 'false');
    });
    document.querySelectorAll('#mobileTabBar .tab-item[data-tab]').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.dataset.tab === view);
    });
    window.scrollTo({ top: 0, behavior: 'instant' });

    if (view === 'feed') loadFeed(true);
    else if (view === 'messages') loadMessages();
    else if (view === 'circle') loadCircle();
    else if (view === 'mine') loadMine();
    else if (view === 'profile') loadProfile();
  }

  // ---------------- Hot Tags & Feed ----------------
  function loadHotTags() {
    return API.getHotTags().then(function (r) {
      state.hotTags = (r && r.data && r.data.list) ? r.data.list : [];
      renderTopicBar();
      renderFilterTags();
      renderComposeHotTags();
    }).catch(function () {});
  }

  function renderTopicBar() {
    var bar = $('topicBar');
    var html = '<button type="button" class="topic-pill' + (!state.feed.tag ? ' is-active' : '') + '" data-topic="">全部</button>';
    state.hotTags.slice(0, 12).forEach(function (t) {
      var active = state.feed.tag === t.rawName;
      html += '<button type="button" class="topic-pill' + (active ? ' is-active' : '') + '" data-topic="' + esc(t.rawName) + '">' + esc(t.name) + '</button>';
    });
    bar.innerHTML = html;
  }

  function renderFilterTags() {
    var box = $('filterTagsGrid');
    var html = '';
    state.hotTags.forEach(function (t) {
      var active = state.feed.tag === t.rawName;
      html += '<button type="button" class="chip-pill' + (active ? ' is-active' : '') + '" data-ftag="' + esc(t.rawName) + '">' + esc(t.name) + '</button>';
    });
    box.innerHTML = html || '<span class="muted-note">暂无热门标签</span>';
  }

  function updateFilterStrip() {
    var parts = [];
    if (state.feed.q) parts.push('关键词：「' + state.feed.q + '」');
    if (state.feed.tag) parts.push('话题：#' + state.feed.tag);
    if (state.feed.datePreset && state.feed.datePreset !== 'all') {
      var labels = { today: '今天', week: '近 7 天', month: '本月' };
      parts.push('时间：' + (labels[state.feed.datePreset] || state.feed.datePreset));
    }
    if (state.feed.dateFrom || state.feed.dateTo) {
      parts.push('日期：' + (state.feed.dateFrom || '不限') + ' ~ ' + (state.feed.dateTo || '不限'));
    }
    $('activeFilterStrip').hidden = parts.length === 0;
    $('activeFilterSummary').textContent = parts.join(' · ');
    $('filterBadgeDot').textContent = String(parts.length);
    $('filterBadgeDot').hidden = parts.length === 0;
    $('emptyClearBtn').hidden = parts.length === 0;
  }

  function loadFeed(reset) {
    if (reset) {
      state.feed.page = 1;
      state.feed.list = [];
    }
    var reqId = ++state.feed.reqId;
    state.feed.loading = true;
    updateFilterStrip();
    var q = {
      page: state.feed.page,
      size: state.feed.size
    };
    if (state.feed.q) q.q = state.feed.q;
    if (state.feed.tag) q.tags = state.feed.tag;
    if (state.feed.datePreset && state.feed.datePreset !== 'all') q.datePreset = state.feed.datePreset;
    if (state.feed.dateFrom) q.dateFrom = state.feed.dateFrom;
    if (state.feed.dateTo) q.dateTo = state.feed.dateTo;

    API.listPosts(q).then(function (r) {
      if (reqId !== state.feed.reqId) return;
      var data = r.data || {};
      var items = data.list || [];
      state.feed.list = reset ? items : state.feed.list.concat(items);
      state.feed.hasMore = Boolean(data.hasMore);
      renderFeedGrid($('masonryGrid'), state.feed.list);
      $('feedEmpty').hidden = state.feed.list.length > 0;
      $('feedLoadMoreWrap').hidden = !state.feed.hasMore;
    }).catch(function (err) {
      toast(err.message || '加载动态失败');
    }).finally(function () {
      state.feed.loading = false;
    });
  }

  function cardHtml(post) {
    var mediaHtml = '';
    if (post.mediaType === 'VIDEO' && post.video) {
      mediaHtml = '<div class="card-media card-media-video">' +
        '<video class="card-video-thumb" src="' + esc(post.video.url) + '" muted preload="metadata" playsinline></video>' +
        '<span class="video-badge">▶ 视频' + (post.video.durationSec ? ' ' + post.video.durationSec + 's' : '') + '</span>' +
        '</div>';
    } else if (post.coverUrl) {
      mediaHtml = '<div class="card-media">' +
        '<img src="' + esc(post.coverUrl) + '" alt="' + esc(post.title) + '" loading="lazy">' +
        (post.imagesCount > 1 ? '<span class="media-count-pill">' + post.imagesCount + ' 图</span>' : '') +
        '</div>';
    } else {
      mediaHtml = '<div class="card-editorial theme-' + (post.editorialTheme || 0) + '">' +
        '<div class="editorial-kicker">' + esc((post.tags && post.tags[0]) || '#校园生活') + '</div>' +
        '<p class="editorial-excerpt">' + esc((post.content || '').slice(0, 96)) + '</p>' +
        '</div>';
    }
    var tagsHtml = (post.tags || []).slice(0, 2).map(function (t) {
      return '<span class="card-tag">' + esc(t) + '</span>';
    }).join('');
    return '<article class="feed-card" data-post-id="' + post.id + '">' +
      '<div class="card-click-area" data-open-post="' + post.id + '">' +
        mediaHtml +
        '<div class="card-body">' +
          '<h3 class="card-title">' + esc(post.title || '校园动态') + '</h3>' +
          (tagsHtml ? '<div class="card-tags">' + tagsHtml + '</div>' : '') +
        '</div>' +
      '</div>' +
      '<div class="card-footer">' +
        '<button type="button" class="card-author" data-open-user="' + post.authorId + '">' +
          API.renderAvatar(post.authorAvatarUrl, post.authorNickname, 'avatar-xs') +
          '<span class="card-author-name">' + esc(post.authorNickname) + '</span>' +
        '</button>' +
        '<div class="card-stats">' +
          '<button type="button" class="card-like-btn' + (post.isLiked ? ' is-liked' : '') + '" data-card-like="' + post.id + '" aria-label="点赞">' +
            '<span>' + (post.isLiked ? '♥' : '♡') + '</span> <span class="tabular-nums">' + (post.likeCount || 0) + '</span>' +
          '</button>' +
        '</div>' +
      '</div>' +
    '</article>';
  }

  function renderFeedGrid(container, list) {
    container.innerHTML = list.map(cardHtml).join('');
  }

  // ---------------- Post Detail Modal ----------------
  function openPostDetail(postId) {
    $('detailDialog').innerHTML = '<div class="detail-loading">正在加载动态详情…</div>';
    $('detailModal').hidden = false;
    state.detail.imgIdx = 0;
    state.detail.replyParentId = null;
    state.detail.replyToName = '';

    API.getPost(postId).then(function (r) {
      state.detail.post = r.data;
      renderDetailModal(false);
    }).catch(function (err) {
      $('detailModal').hidden = true;
      toast(err.message || '动态加载失败');
    });
  }

  function refreshPostDetailPreserveScroll(postId) {
    var scrollEl = $('detailDialog').querySelector('.detail-scroll');
    var prevTop = scrollEl ? scrollEl.scrollTop : 0;
    API.getPost(postId).then(function (r) {
      state.detail.post = r.data;
      renderDetailModal(false);
      var nextScroll = $('detailDialog').querySelector('.detail-scroll');
      if (nextScroll) nextScroll.scrollTop = prevTop;
    }).catch(function (err) {
      toast(err.message || '刷新动态详情失败');
    });
  }

  function updateDetailActionsInPlace() {
    var p = state.detail.post;
    if (!p) return;
    var likeBtn = $('detailLikeBtn');
    if (likeBtn) {
      likeBtn.classList.toggle('is-active', Boolean(p.isLiked));
      likeBtn.textContent = (p.isLiked ? '♥ 已赞' : '♡ 点赞') + ' (' + (p.likeCount || 0) + ')';
    }
    var favBtn = $('detailFavBtn');
    if (favBtn) {
      favBtn.classList.toggle('is-active', Boolean(p.isFavorited));
      favBtn.textContent = (p.isFavorited ? '★ 已收藏' : '☆ 收藏') + ' (' + (p.favoriteCount || 0) + ')';
    }
    var ratingWrap = $('detailDialog').querySelector('.rating-inline');
    if (ratingWrap) {
      var note = ratingWrap.querySelector('.muted-note');
      if (note) note.textContent = '评分 ' + (p.avgRating || 0) + ' (' + (p.ratingCount || 0) + ')';
      ratingWrap.querySelectorAll('.star-btn').forEach(function (btn) {
        var s = Number(btn.dataset.rateScore);
        btn.classList.toggle('is-active', (p.myScore || 0) >= s);
      });
    }
    // Sync matching feed card like state without resetting feed scroll
    var cardLike = document.querySelector('[data-card-like="' + p.id + '"]');
    if (cardLike) {
      cardLike.classList.toggle('is-liked', Boolean(p.isLiked));
      cardLike.innerHTML = '<span>' + (p.isLiked ? '♥' : '♡') + '</span> <span class="tabular-nums">' + (p.likeCount || 0) + '</span>';
    }
  }

  function updateReplyBannerInPlace() {
    var form = $('detailCommentForm');
    if (!form) return;
    var old = form.querySelector('.reply-banner');
    if (old) old.remove();
    if (state.detail.replyParentId) {
      var banner = document.createElement('div');
      banner.className = 'reply-banner';
      banner.innerHTML = '正在回复 @' + esc(state.detail.replyToName) + ' <button type="button" id="cancelReplyBtn" class="link-btn">取消</button>';
      form.insertBefore(banner, form.firstChild);
    }
  }

  function renderDetailModal(preserveScroll) {
    var p = state.detail.post;
    if (!p) return;
    var prevScrollEl = $('detailDialog').querySelector('.detail-scroll');
    var savedScrollTop = (preserveScroll !== false && prevScrollEl) ? prevScrollEl.scrollTop : 0;
    var me = API.getUser();
    var isOwner = me && Number(me.id) === Number(p.authorId);

    var mediaPane = '';
    var isTextOnly = !(p.mediaType === 'VIDEO' && p.video && p.video.url) && !(p.images && p.images.length > 0);
    if (p.mediaType === 'VIDEO' && p.video && p.video.url) {
      mediaPane = '<div class="detail-hero-stage detail-hero-video">' +
        '<video class="video-player-real" src="' + esc(p.video.url) + '" controls playsinline preload="metadata"></video>' +
        '</div>';
    } else if (p.images && p.images.length > 0) {
      var idx = Math.min(state.detail.imgIdx, p.images.length - 1);
      var prevIdx = (idx - 1 + p.images.length) % p.images.length;
      var nextIdx = (idx + 1) % p.images.length;
      var navBtns = p.images.length > 1
        ? '<button type="button" class="hero-nav-btn hero-prev" data-detail-img="' + prevIdx + '" aria-label="上一张">‹</button>' +
          '<button type="button" class="hero-nav-btn hero-next" data-detail-img="' + nextIdx + '" aria-label="下一张">›</button>' +
          '<span class="hero-counter-pill tabular-nums">' + (idx + 1) + ' / ' + p.images.length + '</span>'
        : '';
      var thumbs = p.images.length > 1 ? '<div class="detail-thumbs">' + p.images.map(function (u, i) {
        return '<button type="button" class="detail-thumb-btn' + (i === idx ? ' is-active' : '') + '" data-detail-img="' + i + '">' +
          '<img src="' + esc(u) + '" alt="图' + (i + 1) + '">' +
        '</button>';
      }).join('') + '</div>' : '';
      mediaPane = '<div class="detail-hero-stage">' +
        '<div class="detail-hero-frame">' +
          '<img class="detail-hero-img" src="' + esc(p.images[idx]) + '" alt="' + esc(p.title) + '">' +
          navBtns +
        '</div>' +
        thumbs +
        '</div>';
    }

    var stars = [1, 2, 3, 4, 5].map(function (s) {
      var active = p.myScore >= s;
      return '<button type="button" class="star-btn' + (active ? ' is-active' : '') + '" data-rate-score="' + s + '" title="' + s + '分">★</button>';
    }).join('');

    var commentsHtml = (p.comments || []).length === 0
      ? '<p class="muted-note">暂无评论，来抢第一个沙发吧</p>'
      : (p.comments || []).map(function (c) {
        var canDel = me && Number(me.id) === Number(c.authorId);
        var replies = (c.replies || []).map(function (rep) {
          var canDelRep = me && Number(me.id) === Number(rep.authorId);
          return '<div class="reply-item">' +
            '<strong>' + esc(rep.authorNickname) + '</strong>' +
            (rep.replyToNickname ? ' <span class="muted-note">回复 ' + esc(rep.replyToNickname) + '</span>' : '') +
            '：' + esc(rep.content) +
            '<div class="comment-meta"><span>' + esc(rep.createdAt) + '</span>' +
              '<button type="button" class="link-btn" data-reply-id="' + rep.id + '" data-reply-name="' + esc(rep.authorNickname) + '">回复</button>' +
              (canDelRep ? '<button type="button" class="link-btn danger-link" data-del-comment="' + rep.id + '">删除</button>' : '') +
            '</div>' +
          '</div>';
        }).join('');
        return '<div class="comment-item">' +
          '<div class="comment-head">' +
            API.renderAvatar(c.authorAvatarUrl, c.authorNickname, 'avatar-xs') +
            '<strong data-open-user="' + c.authorId + '" style="cursor:pointer;">' + esc(c.authorNickname) + '</strong>' +
            '<span class="muted-note">' + esc(c.createdAt) + '</span>' +
          '</div>' +
          '<p class="comment-text">' + esc(c.content) + '</p>' +
          '<div class="comment-meta">' +
            '<button type="button" class="link-btn" data-reply-id="' + c.id + '" data-reply-name="' + esc(c.authorNickname) + '">回复</button>' +
            (canDel ? '<button type="button" class="link-btn danger-link" data-del-comment="' + c.id + '">删除</button>' : '') +
          '</div>' +
          (replies ? '<div class="reply-list">' + replies + '</div>' : '') +
        '</div>';
      }).join('');

    $('detailDialog').innerHTML =
      '<div class="detail-vertical">' +
        '<div class="detail-top-bar">' +
          '<button type="button" class="detail-author-btn" data-open-user="' + p.authorId + '">' +
            API.renderAvatar(p.authorAvatarUrl, p.authorNickname, 'avatar-sm') +
            '<div class="detail-author-meta"><div class="detail-author-name">' + esc(p.authorNickname) + '</div>' +
            '<div class="detail-time">' + esc(p.createdDate + ' ' + p.createdTime) + (p.editedAt ? ' · 已编辑' : '') + '</div></div>' +
          '</button>' +
          '<div class="detail-top-actions">' +
            (!isOwner ? '<button type="button" class="btn-secondary btn-compact" data-detail-dm="' + p.authorId + '">私信</button>' : '') +
            '<button type="button" class="icon-close-btn" data-close-modal="detailModal" aria-label="关闭">✕</button>' +
          '</div>' +
        '</div>' +
        '<div class="detail-scroll">' +
          mediaPane +
          '<div class="detail-article' + (isTextOnly ? ' is-text-only' : '') + '">' +
            '<h2 class="detail-title">' + esc(p.title) + '</h2>' +
            '<p class="detail-content">' + esc(p.content) + '</p>' +
            ((p.tags && p.tags.length) ? '<div class="detail-tags">' + p.tags.map(function (t) { return '<span class="card-tag">' + esc(t) + '</span>'; }).join('') + '</div>' : '') +
            '<div class="detail-action-row">' +
              '<button type="button" class="btn-pill-action' + (p.isLiked ? ' is-active' : '') + '" id="detailLikeBtn">' + (p.isLiked ? '♥ 已赞' : '♡ 点赞') + ' (' + p.likeCount + ')</button>' +
              '<button type="button" class="btn-pill-action' + (p.isFavorited ? ' is-active' : '') + '" id="detailFavBtn">' + (p.isFavorited ? '★ 已收藏' : '☆ 收藏') + ' (' + p.favoriteCount + ')</button>' +
              '<div class="rating-inline"><span class="muted-note">评分 ' + (p.avgRating || 0) + ' (' + (p.ratingCount || 0) + ')</span><span class="stars-row">' + stars + '</span></div>' +
            '</div>' +
            '<div class="detail-comments-section">' +
              '<h3 class="detail-subhead">评论 (' + (p.commentCount || 0) + ')</h3>' +
              commentsHtml +
            '</div>' +
          '</div>' +
        '</div>' +
        '<form id="detailCommentForm" class="detail-comment-form">' +
          (state.detail.replyParentId ? '<div class="reply-banner">正在回复 @' + esc(state.detail.replyToName) + ' <button type="button" id="cancelReplyBtn" class="link-btn">取消</button></div>' : '') +
          '<div class="comment-input-row">' +
            '<input type="text" id="detailCommentInput" class="input-field" maxlength="500" placeholder="' + (API.isLoggedIn() ? '写下友善的评论…' : '登录后参与评论互动') + '">' +
            '<button type="submit" class="btn-primary btn-compact">发送</button>' +
          '</div>' +
        '</form>' +
      '</div>';
    if (savedScrollTop > 0) {
      var nextScrollEl = $('detailDialog').querySelector('.detail-scroll');
      if (nextScrollEl) nextScrollEl.scrollTop = savedScrollTop;
    }
  }

  // ---------------- Compose / Upload / AI ----------------
  function renderComposeHotTags() {
    var box = $('composeHotTags');
    box.innerHTML = state.hotTags.map(function (t) {
      var active = state.compose.tags.indexOf(t.name) !== -1;
      return '<button type="button" class="chip-pill' + (active ? ' is-active' : '') + '" data-ctag="' + esc(t.name) + '">' + esc(t.name) + '</button>';
    }).join('');
  }

  function renderComposeTags() {
    var sel = $('composeSelectedTags');
    $('composeTagCount').textContent = state.compose.tags.length + ' / 5';
    sel.hidden = state.compose.tags.length === 0;
    sel.innerHTML = state.compose.tags.map(function (t) {
      return '<span class="selected-tag-chip">' + esc(t) + ' <button type="button" data-rm-tag="' + esc(t) + '">×</button></span>';
    }).join('');
    renderComposeHotTags();
  }

  function renderComposeMedia() {
    $('composeMediaImagesBox').hidden = state.compose.mediaMode !== 'IMAGE';
    $('composeMediaVideoBox').hidden = state.compose.mediaMode !== 'VIDEO';
    $('composeMediaTextHint').hidden = state.compose.mediaMode !== 'TEXT';

    $('composeImagesPreview').innerHTML = state.compose.images.map(function (img, idx) {
      return '<div class="thumb-item"><img src="' + esc(img.url) + '" alt="已上传图片"><button type="button" class="thumb-rm" data-rm-img="' + idx + '">×</button></div>';
    }).join('');

    var v = state.compose.video;
    $('composeVideoPreview').hidden = !v;
    $('composeVideoLabel').hidden = Boolean(v);
    if (v) {
      $('composeVideoPreview').innerHTML =
        '<video class="video-player-real" style="max-height:180px;" src="' + esc(v.url) + '" controls playsinline></video>' +
        '<button type="button" class="btn-secondary btn-compact" id="rmComposeVideoBtn">移除视频</button>';
    }
  }

  function openComposeModal(opts) {
    if (!requireAuth()) return;
    opts = opts || {};
    state.compose.editPostId = opts.editPost ? opts.editPost.id : null;
    state.compose.draftId = opts.draft ? opts.draft.id : null;
    state.compose.uploading = false;
    $('composeError').hidden = true;
    $('aiOutputCard').hidden = true;

    var src = opts.editPost || opts.draft || null;
    $('composeHeading').textContent = opts.editPost ? '编辑动态' : (opts.draft ? '继续编辑草稿' : '发布动态');
    $('composeSubmitBtn').textContent = opts.editPost ? '保存修改' : '发布';
    $('composeSaveDraftBtn').hidden = Boolean(opts.editPost);
    $('composeTitle').value = src ? (src.title || '') : '';
    $('composeContent').value = src ? (src.content || '') : '';
    $('composeCount').textContent = $('composeContent').value.length + ' / 1000';
    state.compose.visibility = (src && src.visibility === 'PRIVATE') ? 'PRIVATE' : 'PUBLIC';
    state.compose.tags = src && Array.isArray(src.tags) ? src.tags.slice() : [];
    state.compose.images = [];
    state.compose.video = null;

    if (src && Array.isArray(src.media) && src.media.length > 0) {
      var vid = src.media.find(function (m) { return m.kind === 'VIDEO'; });
      if (vid) {
        state.compose.mediaMode = 'VIDEO';
        state.compose.video = { mediaId: vid.mediaId, url: vid.url, durationSec: vid.durationSec || 0 };
      } else {
        state.compose.mediaMode = 'IMAGE';
        state.compose.images = src.media.map(function (m) { return { mediaId: m.mediaId, url: m.url }; });
      }
    } else {
      state.compose.mediaMode = (src && src.mediaType) ? src.mediaType : 'IMAGE';
    }

    document.querySelectorAll('#composeMediaTabs .seg-btn').forEach(function (b) {
      b.classList.toggle('is-active', b.dataset.media === state.compose.mediaMode);
    });
    document.querySelectorAll('#composeVisTabs .seg-btn').forEach(function (b) {
      b.classList.toggle('is-active', b.dataset.vis === state.compose.visibility);
    });
    renderComposeMedia();
    renderComposeTags();
    $('composeModal').hidden = false;
  }

  function currentComposeMediaIds() {
    if (state.compose.mediaMode === 'VIDEO') {
      return state.compose.video ? [state.compose.video.mediaId] : [];
    }
    if (state.compose.mediaMode === 'IMAGE') {
      return state.compose.images.map(function (i) { return i.mediaId; });
    }
    return [];
  }

  // ---------------- My Content ----------------
  function loadMine() {
    if (!API.isLoggedIn()) return;
    if (state.mine.status === 'DRAFT') {
      API.listDrafts().then(function (r) {
        state.mine.drafts = (r.data && r.data.list) || [];
        renderMineList();
      }).catch(function (e) { toast(e.message); });
    } else {
      API.listMine({ status: state.mine.status, page: 1, size: 50 }).then(function (r) {
        state.mine.list = (r.data && r.data.list) || [];
        renderMineList();
      }).catch(function (e) { toast(e.message); });
    }
  }

  function statusLabel(p) {
    if (p.isDeleted) return { text: p.deletedByAdmin ? '管理员已删' : '已删除', cls: 'pill-danger' };
    if (p.appealStatus === 'PENDING') return { text: '申诉复核中', cls: 'pill-warn' };
    if (p.moderationStatus === 'PENDING_REVIEW') return { text: '人工审核中', cls: 'pill-warn' };
    if (p.moderationStatus === 'REJECTED') return { text: '未通过审核', cls: 'pill-danger' };
    if (p.isPrivate) return { text: '仅私密', cls: 'pill-neutral' };
    return { text: '已发布', cls: 'pill-ok' };
  }

  function renderMineList() {
    var panel = $('mineListPanel');
    if (state.mine.status === 'DRAFT') {
      $('mineSummaryBar').textContent = '共 ' + state.mine.drafts.length + ' 份云端草稿';
      $('mineEmpty').hidden = state.mine.drafts.length > 0;
      panel.hidden = state.mine.drafts.length === 0;
      panel.innerHTML = state.mine.drafts.map(function (d) {
        return '<div class="mine-row">' +
          '<div class="mine-row-main">' +
            '<div class="mine-row-title">' + esc(d.title || '未命名草稿') + '</div>' +
            '<div class="mine-row-desc">' + esc((d.content || '').slice(0, 80)) + '</div>' +
            '<div class="mine-row-meta">更新于 ' + esc(d.updatedAt) + '</div>' +
          '</div>' +
          '<div class="mine-row-actions">' +
            '<button type="button" class="btn-primary btn-compact" data-edit-draft="' + d.id + '">继续编辑</button>' +
            '<button type="button" class="btn-secondary btn-compact danger-link" data-del-draft="' + d.id + '">彻底删除</button>' +
          '</div>' +
        '</div>';
      }).join('');
      return;
    }

    $('mineSummaryBar').textContent = '共 ' + state.mine.list.length + ' 条动态';
    $('mineEmpty').hidden = state.mine.list.length > 0;
    panel.hidden = state.mine.list.length === 0;
    panel.innerHTML = state.mine.list.map(function (p) {
      var st = statusLabel(p);
      var note = p.appealReply ? ('申诉回复：' + p.appealReply) : (p.riskReason || '');
      return '<div class="mine-row">' +
        '<div class="mine-row-main" data-open-post="' + p.id + '" style="cursor:pointer;">' +
          '<div class="mine-row-head">' +
            '<span class="status-pill ' + st.cls + '">' + esc(st.text) + '</span>' +
            '<span class="mine-row-title">' + esc(p.title || '校园动态') + '</span>' +
          '</div>' +
          '<div class="mine-row-desc">' + esc((p.content || '').slice(0, 100)) + '</div>' +
          (note ? '<div class="mine-row-note">' + esc(note) + '</div>' : '') +
          '<div class="mine-row-meta">' + esc(p.createdDate + ' ' + p.createdTime) + ' · 赞 ' + p.likeCount + ' · 评 ' + p.commentCount + '</div>' +
        '</div>' +
        '<div class="mine-row-actions">' +
          (p.canEdit ? '<button type="button" class="btn-secondary btn-compact" data-mine-edit="' + p.id + '">编辑</button>' : '') +
          (p.canToggleVisibility ? '<button type="button" class="btn-secondary btn-compact" data-mine-vis="' + p.id + '" data-next-vis="' + (p.isPrivate ? 'PUBLIC' : 'PRIVATE') + '">' + (p.isPrivate ? '设为公开' : '设为私密') + '</button>' : '') +
          (p.canAppeal ? '<button type="button" class="btn-primary btn-compact" data-mine-appeal="' + p.id + '">发起申诉</button>' : '') +
          (!p.isDeleted ? '<button type="button" class="btn-secondary btn-compact danger-link" data-mine-del="' + p.id + '">删除</button>' : '') +
        '</div>' +
      '</div>';
    }).join('');
  }

  // ---------------- Messages ----------------
  function loadMessages() {
    if (!API.isLoggedIn()) return;
    var tab = state.messages.tab;
    if (tab === 'NOTIFY') {
      API.getNotifications('ALL').then(function (r) {
        state.messages.notifications = (r.data && r.data.list) || [];
        renderMessages();
        refreshUnread();
      }).catch(function (e) { toast(e.message); });
    } else if (tab === 'DM') {
      API.getConversations().then(function (r) {
        state.messages.conversations = (r.data && r.data.list) || [];
        if (state.messages.activePeerId) {
          return API.getConversation(state.messages.activePeerId).then(function (c) {
            state.messages.activeChat = c.data;
            renderMessages();
            refreshUnread();
          });
        }
        renderMessages();
      }).catch(function (e) { toast(e.message); });
    } else {
      API.getFollows('me', state.messages.followsType).then(function (r) {
        state.messages.follows = (r.data && r.data.list) || [];
        renderMessages();
      }).catch(function (e) { toast(e.message); });
    }
  }

  function renderMessages() {
    var box = $('messagesContainer');
    var tab = state.messages.tab;
    if (tab === 'NOTIFY') {
      if (state.messages.notifications.length === 0) {
        box.innerHTML = '<div class="empty-panel"><h2 class="empty-title">暂无通知</h2><p class="empty-desc">点赞、收藏、评论、关注与审核结果都会出现在这里</p></div>';
        return;
      }
      box.innerHTML = '<div class="unified-panel">' + state.messages.notifications.map(function (n) {
        return '<div class="msg-row' + (!n.isRead ? ' is-unread' : '') + '">' +
          API.renderAvatar(n.actorAvatarUrl, n.actorNickname, 'avatar-sm') +
          '<div class="msg-row-body">' +
            '<div><strong>' + esc(n.actorNickname) + '</strong> <span class="muted-note">' + esc(n.actionText) + '</span></div>' +
            (n.snippet ? '<div class="msg-snippet">' + esc(n.snippet) + '</div>' : '') +
            '<div class="mine-row-meta">' + esc(n.createdAt) + (n.postId ? ' · <button type="button" class="link-btn" data-open-post="' + n.postId + '">查看动态</button>' : '') + '</div>' +
          '</div>' +
        '</div>';
      }).join('') + '</div>';
      return;
    }

    if (tab === 'DM') {
      var listHtml = state.messages.conversations.length === 0
        ? '<div class="muted-note" style="padding:20px;">暂无私信会话，可以在同学主页或动态详情发起私信</div>'
        : state.messages.conversations.map(function (c) {
          var active = Number(state.messages.activePeerId) === Number(c.peerId);
          return '<button type="button" class="dm-thread-item' + (active ? ' is-active' : '') + '" data-open-chat="' + c.peerId + '">' +
            API.renderAvatar(c.peerAvatarUrl, c.peerNickname, 'avatar-sm') +
            '<div class="dm-thread-info">' +
              '<div class="dm-thread-top"><strong>' + esc(c.peerNickname) + '</strong><span class="muted-note">' + esc(c.updatedAt.slice(5, 16)) + '</span></div>' +
              '<div class="dm-thread-last">' + esc(c.lastMessage || '开始对话') + '</div>' +
            '</div>' +
            (c.unreadCount > 0 ? '<span class="nav-badge">' + c.unreadCount + '</span>' : '') +
          '</button>';
        }).join('');

      var chat = state.messages.activeChat;
      var me = API.getUser();
      var chatPane = !chat
        ? '<div class="dm-chat-empty">选择左侧对话，或前往同学主页发起 1 对 1 私信</div>'
        : '<div class="dm-chat-head">' +
            '<strong data-open-user="' + chat.peer.id + '" style="cursor:pointer;">' + esc(chat.peer.nickname) + '</strong>' +
            '<button type="button" class="btn-secondary btn-compact" id="refreshChatBtn">刷新消息</button>' +
          '</div>' +
          '<div class="dm-chat-list" id="dmChatScroll">' +
            ((chat.list || []).length === 0 ? '<p class="muted-note">打个招呼吧～</p>' : (chat.list || []).map(function (m) {
              var mine = me && Number(m.senderId) === Number(me.id);
              return '<div class="dm-bubble-row ' + (mine ? 'is-mine' : 'is-peer') + '">' +
                '<div class="dm-bubble">' + esc(m.content) + '</div>' +
                '<div class="dm-time">' + esc(m.createdAt.slice(5, 16)) + '</div>' +
              '</div>';
            }).join('')) +
          '</div>' +
          '<form id="dmSendForm" class="comment-input-row" style="padding:12px;border-top:1px solid var(--border-subtle);">' +
            '<input type="text" id="dmSendInput" class="input-field" maxlength="500" placeholder="输入私信内容…">' +
            '<button type="submit" class="btn-primary btn-compact">发送</button>' +
          '</form>';

      box.innerHTML = '<div class="dm-layout unified-panel"><div class="dm-sidebar">' + listHtml + '</div><div class="dm-main">' + chatPane + '</div></div>';
      var sc = $('dmChatScroll');
      if (sc) sc.scrollTop = sc.scrollHeight;
      return;
    }

    // FOLLOW tab
    var toggle = '<div style="margin-bottom:12px;display:flex;gap:8px;">' +
      '<button type="button" class="chip-pill' + (state.messages.followsType === 'followers' ? ' is-active' : '') + '" data-follow-kind="followers">我的粉丝</button>' +
      '<button type="button" class="chip-pill' + (state.messages.followsType === 'following' ? ' is-active' : '') + '" data-follow-kind="following">我的关注</button>' +
      '</div>';
    if (state.messages.follows.length === 0) {
      box.innerHTML = toggle + '<div class="empty-panel"><h2 class="empty-title">暂无记录</h2></div>';
      return;
    }
    box.innerHTML = toggle + '<div class="unified-panel">' + state.messages.follows.map(function (u) {
      return '<div class="circle-row">' +
        '<div class="circle-row-left" data-open-user="' + u.id + '" style="cursor:pointer;">' +
          API.renderAvatar(u.avatarUrl, u.nickname, 'avatar-md') +
          '<div><strong>' + esc(u.nickname) + '</strong><div class="muted-note">' + esc(u.className || '校园社区') + (u.bio ? ' · ' + esc(u.bio) : '') + '</div></div>' +
        '</div>' +
        '<div style="display:flex;gap:8px;">' +
          '<button type="button" class="btn-secondary btn-compact" data-detail-dm="' + u.id + '">私信</button>' +
          '<button type="button" class="' + (u.isFollowing ? 'btn-secondary' : 'btn-primary') + ' btn-compact" data-toggle-follow="' + u.id + '" data-following="' + (u.isFollowing ? '1' : '0') + '">' + (u.isFollowing ? '已关注' : '+ 关注') + '</button>' +
        '</div>' +
      '</div>';
    }).join('') + '</div>';
  }

  // ---------------- Circle & Classmate ----------------
  function loadCircle() {
    API.getCircle({ page: 1, size: 40 }).then(function (r) {
      state.circle.list = (r.data && r.data.list) || [];
      var panel = $('circleMembersPanel');
      if (state.circle.list.length === 0) {
        panel.innerHTML = '<div class="empty-panel"><h2 class="empty-title">暂无社区成员</h2></div>';
        return;
      }
      var me = API.getUser();
      panel.innerHTML = state.circle.list.map(function (u) {
        var isMe = me && Number(me.id) === Number(u.id);
        return '<div class="circle-row">' +
          '<div class="circle-row-left" data-open-user="' + u.id + '" style="cursor:pointer;">' +
            API.renderAvatar(u.avatarUrl, u.nickname, 'avatar-md') +
            '<div>' +
              '<strong>' + esc(u.nickname) + '</strong>' +
              '<div class="muted-note">' + esc(u.className || '校园社区') + ' · 动态 ' + (u.postCount || 0) + ' · 粉丝 ' + (u.followersCount || 0) + '</div>' +
              (u.bio ? '<div class="muted-note">' + esc(u.bio) + '</div>' : '') +
            '</div>' +
          '</div>' +
          (!isMe ? '<div style="display:flex;gap:8px;">' +
            '<button type="button" class="btn-secondary btn-compact" data-detail-dm="' + u.id + '">私信</button>' +
            '<button type="button" class="' + (u.isFollowing ? 'btn-secondary' : 'btn-primary') + ' btn-compact" data-toggle-follow="' + u.id + '" data-following="' + (u.isFollowing ? '1' : '0') + '">' + (u.isFollowing ? '已关注' : '+ 关注') + '</button>' +
          '</div>' : '<span class="muted-note">本人</span>') +
        '</div>';
      }).join('');
    }).catch(function (e) { toast(e.message); });
  }

  function openClassmate(userId) {
    state.classmate.id = userId;
    switchView('classmate');
    Promise.all([
      API.getUserProfile(userId),
      API.listPosts({ authorId: userId, page: 1, size: 30 })
    ]).then(function (res) {
      var u = res[0].data;
      var posts = (res[1].data && res[1].data.list) || [];
      state.classmate.profile = u;
      state.classmate.posts = posts;
      var me = API.getUser();
      var isMe = me && Number(me.id) === Number(u.id);
      $('classmateHeroPanel').innerHTML =
        '<div class="classmate-hero">' +
          API.renderAvatar(u.avatarUrl, u.nickname, 'avatar-lg') +
          '<div class="classmate-hero-info">' +
            '<h1 class="page-h1">' + esc(u.nickname) + '</h1>' +
            '<p class="page-sub">' + esc(u.className || '校园社区') + (u.bio ? ' · ' + esc(u.bio) : '') + '</p>' +
            '<div class="mine-row-meta">公开动态 ' + (u.postCount || 0) + ' · 粉丝 ' + (u.followersCount || 0) + ' · 关注 ' + (u.followingCount || 0) + '</div>' +
          '</div>' +
          (!isMe ? '<div style="display:flex;gap:8px;">' +
            '<button type="button" class="btn-secondary btn-compact" data-detail-dm="' + u.id + '">发私信</button>' +
            '<button type="button" class="' + (u.isFollowing ? 'btn-secondary' : 'btn-primary') + ' btn-compact" data-toggle-follow="' + u.id + '" data-following="' + (u.isFollowing ? '1' : '0') + '">' + (u.isFollowing ? '已关注' : '+ 关注') + '</button>' +
          '</div>' : '') +
        '</div>';
      renderFeedGrid($('classmateMasonryGrid'), posts);
      $('classmateEmpty').hidden = posts.length > 0;
    }).catch(function (e) { toast(e.message || '加载用户主页失败'); });
  }

  // ---------------- Profile ----------------
  function loadProfile() {
    if (!API.isLoggedIn()) return;
    Promise.all([
      API.me(),
      API.myInteractions(state.profile.tab)
    ]).then(function (res) {
      syncUserChrome();
      state.profile.interactions = res[1].data;
      renderProfile();
    }).catch(function (e) { toast(e.message); });
  }

  function renderProfile() {
    var u = API.getUser();
    if (!u) return;
    var inter = state.profile.interactions || { list: [], counts: { liked: 0, favorited: 0, commented: 0 } };
    var counts = inter.counts || {};
    var itemsHtml = (inter.list || []).length === 0
      ? '<div class="empty-panel"><h2 class="empty-title">暂无互动记录</h2></div>'
      : '<div class="unified-panel">' + inter.list.map(function (p) {
        return '<div class="mine-row" data-open-post="' + p.id + '" style="cursor:pointer;">' +
          '<div class="mine-row-main">' +
            '<div class="mine-row-title">' + esc(p.title) + '</div>' +
            '<div class="mine-row-desc">' + esc(p.myLatestComment ? ('我的评论：' + p.myLatestComment) : (p.content || '').slice(0, 80)) + '</div>' +
            '<div class="mine-row-meta">作者：' + esc(p.authorNickname) + ' · ' + esc(p.createdDate) + '</div>' +
          '</div>' +
        '</div>';
      }).join('') + '</div>';

    $('profileContainer').innerHTML =
      '<div class="unified-panel profile-hero-card">' +
        '<div class="classmate-hero">' +
          API.renderAvatar(u.avatarUrl, u.nickname, 'avatar-lg') +
          '<div class="classmate-hero-info">' +
            '<h2>' + esc(u.nickname) + '</h2>' +
            '<p class="page-sub">账号：' + esc(u.studentNo || u.username || '') + ' · ' + esc(u.className || '校园社区') + '</p>' +
            (u.bio ? '<p class="muted-note">' + esc(u.bio) + '</p>' : '') +
          '</div>' +
        '</div>' +
        '<div class="profile-actions-bar">' +
          '<button type="button" id="openEditProfileBtn" class="btn-secondary btn-compact">编辑资料 / 头像</button>' +
          '<button type="button" id="openChangePwdBtn" class="btn-secondary btn-compact">修改密码</button>' +
          (u.role === 'ADMIN' ? '<a href="/admin" class="btn-primary btn-compact" style="text-decoration:none;">进入管理后台</a>' : '') +
          '<button type="button" id="logoutBtn" class="btn-secondary btn-compact danger-link">退出登录</button>' +
        '</div>' +
      '</div>' +
      '<div class="seg-control" style="margin:20px 0 12px;">' +
        '<button type="button" class="seg-btn' + (state.profile.tab === 'liked' ? ' is-active' : '') + '" data-prof-tab="liked">赞过 (' + (counts.liked || 0) + ')</button>' +
        '<button type="button" class="seg-btn' + (state.profile.tab === 'favorited' ? ' is-active' : '') + '" data-prof-tab="favorited">收藏 (' + (counts.favorited || 0) + ')</button>' +
        '<button type="button" class="seg-btn' + (state.profile.tab === 'commented' ? ' is-active' : '') + '" data-prof-tab="commented">评论过 (' + (counts.commented || 0) + ')</button>' +
      '</div>' +
      itemsHtml;
  }

  // ---------------- Auth & Password Modals ----------------
  function openAuthModal(mode) {
    state.authMode = mode || 'login';
    $('loginError').hidden = true;
    $('loginForm').reset();
    syncAuthModeUI();
    $('loginModal').hidden = false;
  }

  function syncAuthModeUI() {
    var isReg = state.authMode === 'register';
    $('regExtraFields').hidden = !isReg;
    $('regConfirmField').hidden = !isReg;
    $('authSubmitBtn').textContent = isReg ? '注册并登录' : '登录';
    document.querySelectorAll('.auth-mode-tabs .seg-btn').forEach(function (b) {
      b.classList.toggle('is-active', b.dataset.authMode === state.authMode);
    });
  }

  function openPwdModal(forced) {
    state.forcePwd = Boolean(forced);
    $('pwdForm').reset();
    $('pwdError').hidden = true;
    $('pwdForceNotice').hidden = !forced;
    $('pwdCloseBtn').hidden = forced;
    $('pwdCancelBtn').hidden = forced;
    $('pwdModal').hidden = false;
  }

  // ---------------- Global Event Wiring ----------------
  function wireEvents() {
    API.setHooks({
      onForcePwdChange: function () { openPwdModal(true); },
      onSessionExpired: function () { syncUserChrome(); toast('登录状态已失效，请重新登录'); }
    });

    $('brandHomeBtn').addEventListener('click', function () { switchView('feed'); });
    $('desktopPublishBtn').addEventListener('click', function () { openComposeModal(); });
    $('minePublishBtn').addEventListener('click', function () { openComposeModal(); });
    $('mineEmptyPublishBtn').addEventListener('click', function () { openComposeModal(); });
    $('emptyPublishBtn').addEventListener('click', function () { openComposeModal(); });
    $('topUserBtn').addEventListener('click', function () { switchView('profile'); });
    $('topLoginBtn').addEventListener('click', function () { openAuthModal('login'); });
    $('classmateBackBtn').addEventListener('click', function () { switchView(state.prevView === 'classmate' ? 'circle' : state.prevView); });

    document.querySelectorAll('.side-nav-item[data-view]').forEach(function (btn) {
      btn.addEventListener('click', function () { switchView(btn.dataset.view); });
    });
    document.querySelectorAll('#mobileTabBar .tab-item[data-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (btn.dataset.tab === 'publish') openComposeModal();
        else switchView(btn.dataset.tab);
      });
    });

    // Search & Filter
    $('searchForm').addEventListener('submit', function (e) {
      e.preventDefault();
      state.feed.q = $('searchInput').value.trim();
      $('searchClearBtn').hidden = !state.feed.q;
      switchView('feed');
    });
    $('searchInput').addEventListener('input', function () {
      $('searchClearBtn').hidden = !$('searchInput').value.trim();
    });
    $('searchClearBtn').addEventListener('click', function () {
      $('searchInput').value = '';
      state.feed.q = '';
      $('searchClearBtn').hidden = true;
      loadFeed(true);
    });
    $('topicBar').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-topic]');
      if (!btn) return;
      state.feed.tag = btn.dataset.topic;
      renderTopicBar();
      renderFilterTags();
      loadFeed(true);
    });

    function closeFilter() { $('filterScrim').hidden = true; $('filterPanel').hidden = true; }
    $('filterTriggerBtn').addEventListener('click', function () {
      $('filterScrim').hidden = false;
      $('filterPanel').hidden = false;
    });
    $('filterCloseBtn').addEventListener('click', closeFilter);
    $('filterScrim').addEventListener('click', closeFilter);
    $('filterTagsGrid').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-ftag]');
      if (!btn) return;
      state.feed.tag = state.feed.tag === btn.dataset.ftag ? '' : btn.dataset.ftag;
      renderFilterTags();
      renderTopicBar();
    });
    $('filterDatePresets').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-preset]');
      if (!btn) return;
      state.feed.datePreset = btn.dataset.preset;
      document.querySelectorAll('#filterDatePresets .chip-pill').forEach(function (c) {
        c.classList.toggle('is-active', c.dataset.preset === state.feed.datePreset);
      });
    });
    $('filterResetBtn').addEventListener('click', function () {
      state.feed.tag = '';
      state.feed.datePreset = 'all';
      state.feed.dateFrom = '';
      state.feed.dateTo = '';
      $('filterStartDate').value = '';
      $('filterEndDate').value = '';
      renderFilterTags();
      renderTopicBar();
      document.querySelectorAll('#filterDatePresets .chip-pill').forEach(function (c) {
        c.classList.toggle('is-active', c.dataset.preset === 'all');
      });
    });
    $('filterApplyBtn').addEventListener('click', function () {
      state.feed.dateFrom = $('filterStartDate').value;
      state.feed.dateTo = $('filterEndDate').value;
      closeFilter();
      switchView('feed');
    });
    function clearAllFilters() {
      state.feed.q = '';
      state.feed.tag = '';
      state.feed.datePreset = 'all';
      state.feed.dateFrom = '';
      state.feed.dateTo = '';
      $('searchInput').value = '';
      $('searchClearBtn').hidden = true;
      $('filterStartDate').value = '';
      $('filterEndDate').value = '';
      renderTopicBar();
      renderFilterTags();
      loadFeed(true);
    }
    $('clearAllFiltersBtn').addEventListener('click', clearAllFilters);
    $('emptyClearBtn').addEventListener('click', clearAllFilters);
    $('feedLoadMoreBtn').addEventListener('click', function () {
      if (state.feed.loading || !state.feed.hasMore) return;
      state.feed.page += 1;
      loadFeed(false);
    });

    // Mine & Messages tabs
    $('mineStatusTabs').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-status]');
      if (!btn) return;
      state.mine.status = btn.dataset.status;
      document.querySelectorAll('#mineStatusTabs .seg-btn').forEach(function (b) {
        b.classList.toggle('is-active', b.dataset.status === state.mine.status);
      });
      loadMine();
    });
    $('messagesTabs').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-msg-tab]');
      if (!btn) return;
      state.messages.tab = btn.dataset.msgTab;
      document.querySelectorAll('#messagesTabs .seg-btn').forEach(function (b) {
        b.classList.toggle('is-active', b.dataset.msgTab === state.messages.tab);
      });
      loadMessages();
    });
    $('markAllReadBtn').addEventListener('click', function () {
      if (!requireAuth()) return;
      API.markNotificationsRead([]).then(function () {
        toast('已全部标为已读');
        loadMessages();
        refreshUnread();
      }).catch(function (e) { toast(e.message); });
    });

    // Global delegated clicks
    document.addEventListener('click', function (e) {
      var closeModalBtn = e.target.closest('[data-close-modal]');
      if (closeModalBtn) {
        var targetId = closeModalBtn.dataset.closeModal;
        if (targetId === 'pwdModal' && state.forcePwd) return;
        $(targetId).hidden = true;
        return;
      }

      var openPost = e.target.closest('[data-open-post]');
      var innerBtn = e.target.closest('button');
      if (openPost && (!innerBtn || innerBtn === openPost)) {
        openPostDetail(Number(openPost.dataset.openPost));
        return;
      }

      var openUser = e.target.closest('[data-open-user]');
      if (openUser) {
        $('detailModal').hidden = true;
        openClassmate(Number(openUser.dataset.openUser));
        return;
      }

      var cardLike = e.target.closest('[data-card-like]');
      if (cardLike) {
        e.stopPropagation();
        var pid = Number(cardLike.dataset.cardLike);
        requireAuth(function () {
          var liked = cardLike.classList.contains('is-liked');
          API.setLike(pid, !liked).then(function (r) {
            cardLike.classList.toggle('is-liked', !liked);
            cardLike.innerHTML = '<span>' + (!liked ? '♥' : '♡') + '</span> <span class="tabular-nums">' + r.data.likeCount + '</span>';
          }).catch(function (err) { toast(err.message); });
        });
        return;
      }

      var detailImg = e.target.closest('[data-detail-img]');
      if (detailImg) {
        state.detail.imgIdx = Number(detailImg.dataset.detailImg);
        renderDetailModal();
        return;
      }

      if (e.target.id === 'detailLikeBtn' && state.detail.post) {
        requireAuth(function () {
          var p = state.detail.post;
          API.setLike(p.id, !p.isLiked).then(function (r) {
            p.isLiked = r.data.isLiked;
            p.likeCount = r.data.likeCount;
            updateDetailActionsInPlace();
          }).catch(function (err) { toast(err.message); });
        });
        return;
      }

      if (e.target.id === 'detailFavBtn' && state.detail.post) {
        requireAuth(function () {
          var p = state.detail.post;
          API.setFavorite(p.id, !p.isFavorited).then(function (r) {
            p.isFavorited = r.data.isFavorited;
            p.favoriteCount = r.data.favoriteCount;
            updateDetailActionsInPlace();
          }).catch(function (err) { toast(err.message); });
        });
        return;
      }

      var rateBtn = e.target.closest('[data-rate-score]');
      if (rateBtn && state.detail.post) {
        requireAuth(function () {
          var score = Number(rateBtn.dataset.rateScore);
          API.ratePost(state.detail.post.id, score).then(function (r) {
            state.detail.post.avgRating = r.data.avgRating;
            state.detail.post.ratingCount = r.data.ratingCount;
            state.detail.post.myScore = r.data.myScore;
            updateDetailActionsInPlace();
            toast('已打 ' + score + ' 分');
          }).catch(function (err) { toast(err.message); });
        });
        return;
      }

      var replyBtn = e.target.closest('[data-reply-id]');
      if (replyBtn) {
        state.detail.replyParentId = Number(replyBtn.dataset.replyId);
        state.detail.replyToName = replyBtn.dataset.replyName;
        updateReplyBannerInPlace();
        var inp = $('detailCommentInput');
        if (inp) inp.focus();
        return;
      }
      if (e.target.id === 'cancelReplyBtn') {
        state.detail.replyParentId = null;
        state.detail.replyToName = '';
        updateReplyBannerInPlace();
        return;
      }

      var delComment = e.target.closest('[data-del-comment]');
      if (delComment && state.detail.post) {
        var cid = Number(delComment.dataset.delComment);
        API.deleteComment(cid).then(function () {
          toast('评论已删除');
          refreshPostDetailPreserveScroll(state.detail.post.id);
        }).catch(function (err) { toast(err.message); });
        return;
      }

      var dmJump = e.target.closest('[data-detail-dm]');
      if (dmJump) {
        var peerId = Number(dmJump.dataset.detailDm);
        requireAuth(function () {
          $('detailModal').hidden = true;
          state.messages.tab = 'DM';
          state.messages.activePeerId = peerId;
          document.querySelectorAll('#messagesTabs .seg-btn').forEach(function (b) {
            b.classList.toggle('is-active', b.dataset.msgTab === 'DM');
          });
          switchView('messages');
        });
        return;
      }

      var openChat = e.target.closest('[data-open-chat]');
      if (openChat) {
        state.messages.activePeerId = Number(openChat.dataset.openChat);
        API.getConversation(state.messages.activePeerId).then(function (r) {
          state.messages.activeChat = r.data;
          renderMessages();
          refreshUnread();
        }).catch(function (err) { toast(err.message); });
        return;
      }

      if (e.target.id === 'refreshChatBtn' && state.messages.activePeerId) {
        API.getConversation(state.messages.activePeerId).then(function (r) {
          state.messages.activeChat = r.data;
          renderMessages();
        }).catch(function (err) { toast(err.message); });
        return;
      }

      var followKind = e.target.closest('[data-follow-kind]');
      if (followKind) {
        state.messages.followsType = followKind.dataset.followKind;
        loadMessages();
        return;
      }

      var toggleFollow = e.target.closest('[data-toggle-follow]');
      if (toggleFollow) {
        var targetUid = Number(toggleFollow.dataset.toggleFollow);
        var isFollowing = toggleFollow.dataset.following === '1';
        requireAuth(function () {
          API.setFollow(targetUid, !isFollowing).then(function (r) {
            toast(r.message || (!isFollowing ? '已关注' : '已取消关注'));
            if (state.view === 'circle') loadCircle();
            else if (state.view === 'classmate') openClassmate(state.classmate.id);
            else if (state.view === 'messages') loadMessages();
          }).catch(function (err) { toast(err.message); });
        });
        return;
      }

      // Mine actions
      var mineEdit = e.target.closest('[data-mine-edit]');
      if (mineEdit) {
        var p = state.mine.list.find(function (x) { return Number(x.id) === Number(mineEdit.dataset.mineEdit); });
        if (p) openComposeModal({ editPost: p });
        return;
      }
      var mineVis = e.target.closest('[data-mine-vis]');
      if (mineVis) {
        API.setVisibility(Number(mineVis.dataset.mineVis), mineVis.dataset.nextVis).then(function (r) {
          toast(r.message || '可见范围已更新');
          loadMine();
        }).catch(function (err) { toast(err.message); });
        return;
      }
      var mineAppeal = e.target.closest('[data-mine-appeal]');
      if (mineAppeal) {
        var ap = state.mine.list.find(function (x) { return Number(x.id) === Number(mineAppeal.dataset.mineAppeal); });
        state.appealPostId = Number(mineAppeal.dataset.mineAppeal);
        $('appealError').hidden = true;
        $('appealTextarea').value = '';
        if (ap && ap.riskReason) {
          $('appealReasonHint').textContent = '审核说明：' + ap.riskReason;
          $('appealReasonHint').hidden = false;
        } else {
          $('appealReasonHint').hidden = true;
        }
        $('appealModal').hidden = false;
        return;
      }
      var mineRestore = e.target.closest('[data-mine-restore]');
      if (mineRestore) {
        API.restorePost(Number(mineRestore.dataset.mineRestore)).then(function () {
          toast('动态已恢复');
          loadMine();
        }).catch(function (err) { toast(err.message); });
        return;
      }
      var mineDel = e.target.closest('[data-mine-del]');
      if (mineDel) {
        if (!window.confirm('确认删除这条动态吗？删除后将自动移回草稿箱，可在草稿箱继续编辑或彻底删除。')) return;
        API.deletePost(Number(mineDel.dataset.mineDel)).then(function (r) {
          toast((r && r.message) || '已删除并移回草稿箱，可在草稿箱继续编辑或彻底删除');
          loadMine();
        }).catch(function (err) { toast(err.message); });
        return;
      }
      var editDraft = e.target.closest('[data-edit-draft]');
      if (editDraft) {
        var d = state.mine.drafts.find(function (x) { return Number(x.id) === Number(editDraft.dataset.editDraft); });
        if (d) openComposeModal({ draft: d });
        return;
      }
      var delDraft = e.target.closest('[data-del-draft]');
      if (delDraft) {
        if (!window.confirm('确认彻底删除这份草稿吗？删除后无法恢复。')) return;
        API.deleteDraft(Number(delDraft.dataset.delDraft)).then(function () {
          toast('草稿已彻底删除');
          loadMine();
        }).catch(function (err) { toast(err.message); });
        return;
      }

      // Profile interactions & actions
      var profTab = e.target.closest('[data-prof-tab]');
      if (profTab) {
        state.profile.tab = profTab.dataset.profTab;
        loadProfile();
        return;
      }
      if (e.target.id === 'openEditProfileBtn') {
        var u = API.getUser();
        $('editProfileError').hidden = true;
        $('modalAvatarWrap').innerHTML = API.renderAvatar(u.avatarUrl, u.nickname, 'avatar-lg');
        $('modalNickname').value = u.nickname || '';
        $('modalClassName').value = u.className || '';
        $('modalBio').value = u.bio || '';
        $('editProfileModal').hidden = false;
        return;
      }
      if (e.target.id === 'openChangePwdBtn') {
        openPwdModal(false);
        return;
      }
      if (e.target.id === 'logoutBtn') {
        API.logout().then(function () {
          syncUserChrome();
          toast('已退出登录');
          switchView('feed');
        });
        return;
      }
      if (e.target.id === 'rmComposeVideoBtn') {
        state.compose.video = null;
        renderComposeMedia();
        return;
      }
      var rmImg = e.target.closest('[data-rm-img]');
      if (rmImg) {
        state.compose.images.splice(Number(rmImg.dataset.rmImg), 1);
        renderComposeMedia();
        return;
      }
      var ctag = e.target.closest('[data-ctag]');
      if (ctag) {
        var name = ctag.dataset.ctag;
        var pos = state.compose.tags.indexOf(name);
        if (pos !== -1) state.compose.tags.splice(pos, 1);
        else if (state.compose.tags.length < 5) state.compose.tags.push(name);
        else toast('最多添加 5 个标签');
        renderComposeTags();
        return;
      }
      var rmTag = e.target.closest('[data-rm-tag]');
      if (rmTag) {
        state.compose.tags = state.compose.tags.filter(function (t) { return t !== rmTag.dataset.rmTag; });
        renderComposeTags();
      }
    });

    // Delegated form submits for dynamic detail comment & DM
    document.addEventListener('submit', function (e) {
      if (e.target.id === 'detailCommentForm' && state.detail.post) {
        e.preventDefault();
        requireAuth(function () {
          var inp = $('detailCommentInput');
          var text = inp.value.trim();
          if (!text) return;
          API.addComment(state.detail.post.id, text, state.detail.replyParentId).then(function () {
            inp.value = '';
            state.detail.replyParentId = null;
            state.detail.replyToName = '';
            toast('评论已发布');
            refreshPostDetailPreserveScroll(state.detail.post.id);
          }).catch(function (err) { toast(err.message); });
        });
        return;
      }
      if (e.target.id === 'dmSendForm' && state.messages.activePeerId) {
        e.preventDefault();
        var inp = $('dmSendInput');
        var text = inp.value.trim();
        if (!text) return;
        API.sendMessage(state.messages.activePeerId, text).then(function () {
          inp.value = '';
          return API.getConversation(state.messages.activePeerId);
        }).then(function (r) {
          state.messages.activeChat = r.data;
          renderMessages();
        }).catch(function (err) { toast(err.message); });
      }
    });

    // Compose interactions
    $('composeContent').addEventListener('input', function () {
      $('composeCount').textContent = $('composeContent').value.length + ' / 1000';
    });
    document.querySelectorAll('.ai-strip-panel [data-tone]').forEach(function (b) {
      b.addEventListener('click', function () {
        state.compose.tone = b.dataset.tone;
        document.querySelectorAll('.ai-strip-panel [data-tone]').forEach(function (x) {
          x.classList.toggle('is-active', x.dataset.tone === state.compose.tone);
        });
      });
    });
    $('aiPolishBtn').addEventListener('click', function () {
      var draft = $('composeContent').value.trim();
      if (!draft) { toast('请先输入正文草稿'); return; }
      $('aiPolishBtn').disabled = true;
      API.aiPolish(draft, state.compose.tone).then(function (r) {
        var out = $('aiOutputCard');
        var d = r.data || {};
        out.hidden = false;
        out.innerHTML = '<div class="ai-res-head"><strong>润色结果</strong><span class="muted-note">' + (d.fallbackUsed ? '本地规则降级' : 'AI 生成') + '</span></div>' +
          '<p>' + esc(d.polished || '') + '</p>' +
          '<button type="button" id="applyPolishBtn" class="btn-primary btn-compact">应用到正文</button>';
        $('applyPolishBtn').addEventListener('click', function () {
          $('composeContent').value = d.polished || draft;
          $('composeCount').textContent = $('composeContent').value.length + ' / 1000';
          out.hidden = true;
        });
      }).catch(function (e) { toast(e.message); }).finally(function () { $('aiPolishBtn').disabled = false; });
    });
    $('aiTagsBtn').addEventListener('click', function () {
      var content = $('composeContent').value.trim();
      if (!content && state.compose.mediaMode === 'TEXT') { toast('请先填写正文或上传媒体'); return; }
      $('aiTagsBtn').disabled = true;
      API.aiTags(content, state.compose.mediaMode).then(function (r) {
        var tags = (r.data && r.data.tags) || [];
        tags.forEach(function (t) {
          if (state.compose.tags.indexOf(t) === -1 && state.compose.tags.length < 5) state.compose.tags.push(t);
        });
        renderComposeTags();
        toast(r.message || '已添加推荐标签');
      }).catch(function (e) { toast(e.message); }).finally(function () { $('aiTagsBtn').disabled = false; });
    });

    $('composeMediaTabs').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-media]');
      if (!btn) return;
      state.compose.mediaMode = btn.dataset.media;
      document.querySelectorAll('#composeMediaTabs .seg-btn').forEach(function (b) {
        b.classList.toggle('is-active', b.dataset.media === state.compose.mediaMode);
      });
      renderComposeMedia();
    });
    $('composeVisTabs').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-vis]');
      if (!btn) return;
      state.compose.visibility = btn.dataset.vis;
      document.querySelectorAll('#composeVisTabs .seg-btn').forEach(function (b) {
        b.classList.toggle('is-active', b.dataset.vis === state.compose.visibility);
      });
    });

    $('composeImageInput').addEventListener('change', function (e) {
      var files = Array.prototype.slice.call(e.target.files || []);
      e.target.value = '';
      if (!files.length) return;
      var remain = 9 - state.compose.images.length;
      if (remain <= 0) { toast('最多上传 9 张图片'); return; }
      files = files.slice(0, remain);
      state.compose.uploading = true;
      toast('正在上传图片…');
      Promise.all(files.map(function (f) { return API.uploadMedia(f, 'IMAGE'); })).then(function (results) {
        results.forEach(function (r) {
          state.compose.images.push({ mediaId: r.data.mediaId, url: r.data.url });
        });
        renderComposeMedia();
        toast('上传完成');
      }).catch(function (err) {
        toast(err.message || '图片上传失败');
      }).finally(function () { state.compose.uploading = false; });
    });

    $('composeVideoInput').addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file) return;
      state.compose.uploading = true;
      toast('正在上传视频，请稍候…');
      API.uploadMedia(file, 'VIDEO', 0).then(function (r) {
        state.compose.video = { mediaId: r.data.mediaId, url: r.data.url, durationSec: r.data.durationSec || 0 };
        renderComposeMedia();
        toast('视频上传完成');
      }).catch(function (err) {
        toast(err.message || '视频上传失败');
      }).finally(function () { state.compose.uploading = false; });
    });

    $('composeAddTagBtn').addEventListener('click', function () {
      var raw = $('composeTagInput').value.trim().replace(/^#+/, '');
      if (!raw) return;
      var tag = '#' + raw;
      if (state.compose.tags.length >= 5) { toast('最多添加 5 个标签'); return; }
      if (state.compose.tags.indexOf(tag) === -1) state.compose.tags.push(tag);
      $('composeTagInput').value = '';
      renderComposeTags();
    });

    $('composeSaveDraftBtn').addEventListener('click', function () {
      if (state.compose.uploading) { toast('媒体正在上传中，请稍候'); return; }
      var payload = {
        title: $('composeTitle').value.trim(),
        content: $('composeContent').value.trim(),
        tags: state.compose.tags,
        mediaIds: currentComposeMediaIds()
      };
      var p = state.compose.draftId ? API.updateDraft(state.compose.draftId, payload) : API.saveDraft(payload);
      p.then(function (r) {
        if (r.data && r.data.draft) state.compose.draftId = r.data.draft.id;
        $('composeModal').hidden = true;
        toast('草稿已保存到云端');
        if (state.view === 'mine') loadMine();
      }).catch(function (err) {
        $('composeError').textContent = err.message;
        $('composeError').hidden = false;
      });
    });

    $('composeForm').addEventListener('submit', function (e) {
      e.preventDefault();
      if (state.compose.uploading) { toast('媒体正在上传中，请稍候'); return; }
      $('composeError').hidden = true;
      var payload = {
        title: $('composeTitle').value.trim(),
        content: $('composeContent').value.trim(),
        tags: state.compose.tags,
        visibility: state.compose.visibility,
        mediaIds: currentComposeMediaIds(),
        draftId: state.compose.draftId
      };
      $('composeSubmitBtn').disabled = true;
      var p = state.compose.editPostId
        ? API.updatePost(state.compose.editPostId, payload)
        : API.createPost(payload);
      p.then(function (r) {
        $('composeModal').hidden = true;
        toast(r.message || '发布成功');
        loadHotTags();
        if (state.view === 'mine') loadMine();
        else switchView('feed');
      }).catch(function (err) {
        $('composeError').textContent = err.message || '发布失败';
        $('composeError').hidden = false;
      }).finally(function () { $('composeSubmitBtn').disabled = false; });
    });

    // Appeal form
    $('appealForm').addEventListener('submit', function (e) {
      e.preventDefault();
      $('appealError').hidden = true;
      var reason = $('appealTextarea').value.trim();
      API.appealPost(state.appealPostId, reason).then(function (r) {
        $('appealModal').hidden = true;
        toast(r.message || '申诉已提交');
        loadMine();
      }).catch(function (err) {
        $('appealError').textContent = err.message;
        $('appealError').hidden = false;
      });
    });

    // Edit Profile & Avatar Upload
    $('modalAvatarFile').addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file) return;
      API.uploadAvatar(file).then(function (r) {
        var u = r.data.user || API.getUser();
        $('modalAvatarWrap').innerHTML = API.renderAvatar(u.avatarUrl, u.nickname, 'avatar-lg');
        syncUserChrome();
        toast('头像已更新');
      }).catch(function (err) {
        $('editProfileError').textContent = err.message;
        $('editProfileError').hidden = false;
      });
    });
    $('editProfileForm').addEventListener('submit', function (e) {
      e.preventDefault();
      $('editProfileError').hidden = true;
      API.updateProfile({
        nickname: $('modalNickname').value.trim(),
        className: $('modalClassName').value.trim(),
        bio: $('modalBio').value.trim()
      }).then(function () {
        $('editProfileModal').hidden = true;
        syncUserChrome();
        toast('个人资料已保存');
        if (state.view === 'profile') loadProfile();
      }).catch(function (err) {
        $('editProfileError').textContent = err.message;
        $('editProfileError').hidden = false;
      });
    });

    // Change Password
    $('pwdForm').addEventListener('submit', function (e) {
      e.preventDefault();
      $('pwdError').hidden = true;
      API.changePassword({
        oldPassword: $('oldPwdInput').value,
        newPassword: $('newPwdInput').value,
        confirmPassword: $('confirmPwdInput').value
      }).then(function () {
        state.forcePwd = false;
        $('pwdModal').hidden = true;
        toast('密码修改成功');
      }).catch(function (err) {
        $('pwdError').textContent = err.message;
        $('pwdError').hidden = false;
      });
    });

    // Login / Register
    document.querySelectorAll('.auth-mode-tabs .seg-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        state.authMode = b.dataset.authMode;
        $('loginError').hidden = true;
        syncAuthModeUI();
      });
    });
    $('loginForm').addEventListener('submit', function (e) {
      e.preventDefault();
      $('loginError').hidden = true;
      var studentNo = $('loginStudentNo').value.trim();
      var password = $('loginPassword').value;
      var p;
      if (state.authMode === 'register') {
        p = API.register({
          studentNo: studentNo,
          nickname: $('regNickname').value.trim(),
          className: $('regClassName').value.trim(),
          password: password,
          confirmPassword: $('regConfirmPassword').value
        });
      } else {
        p = API.login({ studentNo: studentNo, password: password });
      }
      $('authSubmitBtn').disabled = true;
      p.then(function (r) {
        $('loginModal').hidden = true;
        syncUserChrome();
        toast(state.authMode === 'register' ? '注册成功，欢迎加入校园圈！' : '登录成功');
        if (r.data && r.data.mustChangePwd) {
          openPwdModal(true);
        }
        loadFeed(true);
      }).catch(function (err) {
        $('loginError').textContent = err.message || '操作失败';
        $('loginError').hidden = false;
      }).finally(function () { $('authSubmitBtn').disabled = false; });
    });
  }

  function bootstrap() {
    initTheme();
    wireEvents();
    syncUserChrome();
    loadHotTags();
    loadFeed(true);
    if (API.isLoggedIn()) {
      API.me().then(function (r) {
        syncUserChrome();
        if (r.data && r.data.mustChangePwd) openPwdModal(true);
      }).catch(function () {
        syncUserChrome();
      });
    }
  }

  bootstrap();
})();
