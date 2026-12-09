(function () {
  'use strict';

  var Store = window.CampusStore;

  var state = {
    view: 'feed', // 'feed' | 'messages' | 'circle' | 'classmate' | 'mine' | 'profile'
    selectedClassmateId: '',
    classmateBackView: 'circle',
    theme: 'light',
    filters: {
      query: '',
      activeTopic: '',
      tags: [],
      datePreset: 'all',
      startDate: '',
      endDate: ''
    },
    draftFilters: {
      tags: [],
      datePreset: 'all',
      startDate: '',
      endDate: ''
    },
    messages: {
      subTab: 'ALL', // 'ALL' | 'DM' | 'NOTIFY' | 'FOLLOW'
      followSubTab: 'followers', // 'followers' | 'following'
      activePeerId: ''
    },
    mineStatus: 'ALL',
    profileInteractionTab: 'liked', // 'liked' | 'favorited' | 'commented'
    detail: {
      postId: '',
      slideIndex: 0,
      isPlayingVideo: false,
      summaryExpanded: true,
      replyTarget: null
    },
    compose: {
      editId: '',
      draftId: '',
      mediaType: 'IMAGE',
      images: [],
      video: null,
      tags: [],
      aiTone: 'lively',
      polishedResult: null
    },
    appealPostId: '',
    editProfileAvatar: ''
  };

  var toastTimer = null;

  function $(id) {
    return document.getElementById(id);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(msg) {
    var el = $('toastBanner');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.hidden = true;
    }, 2600);
  }

  function isMobileViewport() {
    return window.innerWidth < 900;
  }

  function getColumnCount() {
    var w = window.innerWidth;
    if (w < 900) return 2;
    if (w < 1260) return 3;
    return 4;
  }

  function estimateCardHeight(post) {
    if (post.mediaType === 'TEXT') return 180;
    if (post.mediaType === 'VIDEO') return 220;
    return 330;
  }

  /* Theme Controller (R1) */
  function applyTheme(theme) {
    var isDark = theme === 'dark';
    state.theme = isDark ? 'dark' : 'light';
    document.documentElement.dataset.theme = state.theme;
    if (document.body) {
      document.body.classList.toggle('is-dark', isDark);
    }

    var deskBtn = $('themeToggleBtn');
    var deskLbl = $('themeToggleLabel');
    if (deskBtn) {
      deskBtn.setAttribute('aria-pressed', isDark ? 'true' : 'false');
      deskBtn.setAttribute('aria-label', isDark ? '切换浅色模式' : '切换夜间模式');
    }
    if (deskLbl) {
      deskLbl.textContent = isDark ? '浅色模式' : '夜间模式';
    }

    var mobBtn = $('mobileThemeToggleBtn');
    if (mobBtn) {
      mobBtn.setAttribute('aria-pressed', isDark ? 'true' : 'false');
      mobBtn.setAttribute('aria-label', isDark ? '切换浅色模式' : '切换夜间模式');
    }

    var sw = $('profileThemeSwitch');
    if (sw) {
      sw.classList.toggle('is-on', isDark);
      sw.setAttribute('aria-checked', isDark ? 'true' : 'false');
    }
  }

  function toggleTheme() {
    var next = Store.setTheme(state.theme === 'dark' ? 'light' : 'dark');
    applyTheme(next);
    showToast(next === 'dark' ? '已切换至夜间模式' : '已切换至浅色模式');
  }

  /* Unread Badge Sync (R2) */
  function syncUnreadBadges() {
    var user = Store.getCurrentUser();
    var summary = user ? Store.getUnreadSummary() : { totalUnread: 0 };
    var count = summary.totalUnread || 0;
    var label = count > 99 ? '99+' : String(count);

    var sideBadge = $('sideMsgBadge');
    if (sideBadge) {
      sideBadge.textContent = label;
      sideBadge.hidden = count <= 0;
    }

    var mobBadge = $('mobMsgBadge');
    if (mobBadge) {
      mobBadge.textContent = label;
      mobBadge.hidden = count <= 0;
    }
  }

  function renderMasonry(containerEl, posts) {
    if (!containerEl) return;
    var colsCount = getColumnCount();
    var cols = [];
    var heights = [];
    for (var c = 0; c < colsCount; c += 1) {
      cols.push([]);
      heights.push(0);
    }

    for (var i = 0; i < posts.length; i += 1) {
      var minIdx = 0;
      for (var j = 1; j < colsCount; j += 1) {
        if (heights[j] < heights[minIdx]) minIdx = j;
      }
      cols[minIdx].push(posts[i]);
      heights[minIdx] += estimateCardHeight(posts[i]);
    }

    var html = '';
    for (var colIdx = 0; colIdx < colsCount; colIdx += 1) {
      html += '<div class="masonry-col">';
      var items = cols[colIdx];
      for (var k = 0; k < items.length; k += 1) {
        html += buildPostCardHtml(items[k]);
      }
      html += '</div>';
    }
    containerEl.innerHTML = html;
  }

  function buildPostCardHtml(post) {
    var mediaHtml = '';
    var titleBlockHtml = '';

    if (post.mediaType === 'TEXT') {
      mediaHtml =
        '<div class="post-card-text-cover">' +
        '<h3 class="post-card-text-title">' + escapeHtml(post.title) + '</h3>' +
        '<p class="post-card-text-snippet">' + escapeHtml(post.content) + '</p>' +
        '</div>';
    } else {
      var coverSrc = post.mediaType === 'VIDEO'
        ? ((post.video && post.video.posterUrl) || '')
        : ((post.images && post.images[0]) || '');
      var ratioCls = post.mediaType === 'VIDEO'
        ? 'ratio-16-9'
        : (post.aspectRatio === '1:1' ? 'ratio-1-1' : 'ratio-3-4');
      var videoDot = post.mediaType === 'VIDEO'
        ? '<span class="video-play-dot" aria-hidden="true">' +
          '<svg viewBox="0 0 24 24" width="12" height="12" fill="#FFFFFF">' +
          '<polygon points="7 4 20 12 7 20 7 4"/></svg></span>'
        : '';

      mediaHtml =
        '<div class="post-card-media ' + ratioCls + '">' +
        '<img class="post-card-img" src="' + escapeHtml(coverSrc) + '" alt="' + escapeHtml(post.title) + '">' +
        videoDot +
        '</div>';

      titleBlockHtml =
        '<div class="post-card-info">' +
        '<h3 class="post-card-title">' + escapeHtml(post.title) + '</h3>' +
        '</div>';
    }

    var likedCls = post.isLiked ? ' is-liked' : '';
    var heartSvg = post.isLiked
      ? '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" stroke="currentColor" stroke-width="1.6"><path d="M12 20.5s-7-4.5-9.2-8.4C1.2 9.2 2.7 5.5 6.3 5c2.1-.3 4 .8 5.7 2.7C13.7 5.8 15.6 4.7 17.7 5c3.6.5 5.1 4.2 3.5 7.1-2.2 3.9-9.2 8.4-9.2 8.4z"/></svg>'
      : '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20.5s-7-4.5-9.2-8.4C1.2 9.2 2.7 5.5 6.3 5c2.1-.3 4 .8 5.7 2.7C13.7 5.8 15.6 4.7 17.7 5c3.6.5 5.1 4.2 3.5 7.1-2.2 3.9-9.2 8.4-9.2 8.4z"/></svg>';

    return (
      '<article class="post-card" data-post-id="' + escapeHtml(post.id) + '">' +
      mediaHtml +
      titleBlockHtml +
      '<div class="post-card-foot">' +
      '<button type="button" class="card-author-btn" data-author-id="' + escapeHtml(post.authorId) + '">' +
      '<img class="card-avatar" src="' + escapeHtml(post.authorAvatarUrl) + '" alt="">' +
      '<span class="card-author-name">' + escapeHtml(post.authorNickname) + '</span>' +
      '</button>' +
      '<button type="button" class="card-like-btn' + likedCls + '" data-like-id="' + escapeHtml(post.id) + '" aria-label="点赞">' +
      heartSvg +
      '<span class="tabular-nums">' + (post.likeCount || 0) + '</span>' +
      '</button>' +
      '</div>' +
      '</article>'
    );
  }

  function syncTopUserUi() {
    var user = Store.getCurrentUser();
    var topUserBtn = $('topUserBtn');
    var topLoginBtn = $('topLoginBtn');
    if (user) {
      if (topUserBtn) topUserBtn.hidden = false;
      if (topLoginBtn) topLoginBtn.hidden = true;
      $('topUserAvatar').src = user.avatarUrl;
      $('topUserName').textContent = user.nickname;
    } else {
      if (topUserBtn) topUserBtn.hidden = true;
      if (topLoginBtn) topLoginBtn.hidden = false;
    }
    syncUnreadBadges();
  }

  function syncNavActive() {
    var viewKey = state.view === 'classmate' ? 'circle' : state.view;
    var sideItems = document.querySelectorAll('.side-nav-item');
    for (var i = 0; i < sideItems.length; i += 1) {
      var v = sideItems[i].getAttribute('data-view');
      var active = v === viewKey;
      sideItems[i].classList.toggle('is-active', active);
      sideItems[i].setAttribute('aria-current', active ? 'page' : 'false');
    }

    var mobileTabKey = state.view;
    if (state.view === 'circle') mobileTabKey = 'messages';
    else if (state.view === 'classmate') {
      mobileTabKey = state.classmateBackView === 'feed' ? 'feed' : 'messages';
    }

    var tabItems = document.querySelectorAll('.tab-item[data-tab]');
    for (var j = 0; j < tabItems.length; j += 1) {
      var t = tabItems[j].getAttribute('data-tab');
      tabItems[j].classList.toggle('is-active', t === mobileTabKey);
    }

    var sections = {
      feed: $('viewFeed'),
      messages: $('viewMessages'),
      circle: $('viewCircle'),
      classmate: $('viewClassmate'),
      mine: $('viewMine'),
      profile: $('viewProfile')
    };
    Object.keys(sections).forEach(function (k) {
      if (sections[k]) sections[k].hidden = k !== state.view;
    });
  }

  function switchView(nextView) {
    if ((nextView === 'messages' || nextView === 'mine' || nextView === 'profile') && !Store.getCurrentUser()) {
      openLoginModal();
      return;
    }
    state.view = nextView;
    syncNavActive();
    renderCurrentView();
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function openClassmate(memberId, backView) {
    state.selectedClassmateId = memberId;
    state.classmateBackView = backView || (state.view === 'feed' ? 'feed' : 'circle');
    switchView('classmate');
  }

  function openDmChat(peerId) {
    var user = Store.getCurrentUser();
    if (!user) {
      openLoginModal();
      return;
    }
    if (!peerId || peerId === user.id) return;
    state.messages.subTab = 'DM';
    state.messages.activePeerId = peerId;
    switchView('messages');
    var inp = $('dmMessageInput');
    if (inp) inp.focus();
  }

  function renderCurrentView() {
    syncTopUserUi();
    if (state.view === 'feed') renderFeedView();
    else if (state.view === 'messages') renderMessagesView();
    else if (state.view === 'circle') renderCircleView();
    else if (state.view === 'classmate') renderClassmateView();
    else if (state.view === 'mine') renderMineView();
    else if (state.view === 'profile') renderProfileView();
  }

  function renderTopicBar() {
    var hot = Store.getHotTags();
    var bar = $('topicBar');
    var html = '<button type="button" class="topic-pill' + (!state.filters.activeTopic ? ' is-active' : '') + '" data-topic="">全部</button>';
    for (var i = 0; i < hot.length; i += 1) {
      var t = hot[i];
      var cls = state.filters.activeTopic === t ? ' is-active' : '';
      html += '<button type="button" class="topic-pill' + cls + '" data-topic="' + escapeHtml(t) + '">' + escapeHtml(t) + '</button>';
    }
    bar.innerHTML = html;
  }

  function renderFeedView() {
    renderTopicBar();
    var mergedTags = state.filters.tags.slice();
    if (state.filters.activeTopic && mergedTags.indexOf(state.filters.activeTopic) === -1) {
      mergedTags.push(state.filters.activeTopic);
    }

    var posts = Store.getFeedPosts({
      query: state.filters.query,
      tags: mergedTags,
      datePreset: state.filters.datePreset,
      startDate: state.filters.startDate,
      endDate: state.filters.endDate
    });

    var grid = $('masonryGrid');
    var empty = $('feedEmpty');
    if (posts.length === 0) {
      grid.innerHTML = '';
      empty.hidden = false;
    } else {
      empty.hidden = true;
      renderMasonry(grid, posts);
    }

    var count = state.filters.tags.length +
      ((state.filters.datePreset !== 'all' || state.filters.startDate || state.filters.endDate) ? 1 : 0);
    var dot = $('filterBadgeDot');
    var trigger = $('filterTriggerBtn');
    if (count > 0) {
      dot.textContent = String(count);
      dot.hidden = false;
      trigger.classList.add('has-active');
    } else {
      dot.hidden = true;
      trigger.classList.remove('has-active');
    }

    var strip = $('activeFilterStrip');
    var hasAny = Boolean(state.filters.query || state.filters.activeTopic || count > 0);
    if (hasAny) {
      var parts = ['共 ' + posts.length + ' 条结果'];
      if (state.filters.query) parts.push('关键词「' + state.filters.query + '」');
      if (mergedTags.length) parts.push(mergedTags.join(' '));
      $('activeFilterSummary').textContent = parts.join(' · ');
      strip.hidden = false;
    } else {
      strip.hidden = true;
    }
  }

  /* Messages View (R2) */
  function notificationActionText(type) {
    if (type === 'FOLLOW') return '关注了你';
    if (type === 'LIKE') return '赞了你的动态';
    if (type === 'FAVORITE') return '收藏了你的动态';
    if (type === 'REPLY') return '回复了你的评论';
    return '评论了你的动态';
  }

  function buildNotificationRowsHtml(list) {
    if (!list || list.length === 0) {
      return '<div class="empty-panel"><h2 class="empty-title">暂无互动通知</h2><p class="empty-desc">收到点赞、收藏、评论或新关注时会第一时间提醒你</p></div>';
    }
    var html = '<div class="unified-panel">';
    for (var i = 0; i < list.length; i += 1) {
      var n = list[i];
      html +=
        '<button type="button" class="notify-row" data-notify-id="' + escapeHtml(n.id) + '" data-notify-post="' + escapeHtml(n.postId || '') + '" data-notify-actor="' + escapeHtml(n.actorId) + '">' +
        '<div class="notify-main">' +
        '<img class="member-avatar" style="width:40px;height:40px;" src="' + escapeHtml(n.actorAvatarUrl) + '" alt="">' +
        '<div class="notify-body">' +
        '<div class="notify-title-line">' +
        '<span class="notify-actor">' + escapeHtml(n.actorNickname) + '</span>' +
        '<span class="notify-action">' + notificationActionText(n.type) + '</span>' +
        '</div>' +
        (n.snippet ? '<div class="notify-snippet">' + escapeHtml(n.snippet) + '</div>' : '') +
        (n.postTitle ? '<div class="notify-post-ref">相关动态：' + escapeHtml(n.postTitle) + '</div>' : '') +
        '</div>' +
        '</div>' +
        '<div class="notify-right">' +
        '<span class="comment-time tabular-nums">' + escapeHtml(n.createdAt) + '</span>' +
        (!n.isRead ? '<span class="unread-dot" aria-label="未读"></span>' : '') +
        '</div>' +
        '</button>';
    }
    html += '</div>';
    return html;
  }

  function buildDmSplitHtml() {
    var user = Store.getCurrentUser();
    var threads = Store.getConversations();
    if (!isMobileViewport() && !state.messages.activePeerId && threads.length > 0) {
      state.messages.activePeerId = threads[0].peerId;
    }

    var activePeerId = state.messages.activePeerId;
    var threadRes = activePeerId ? Store.getConversationMessages(activePeerId) : null;
    if (activePeerId && (!threadRes || !threadRes.ok)) {
      state.messages.activePeerId = '';
      activePeerId = '';
      threadRes = null;
    }
    // Refresh thread list & unread badges after opening thread cleared unread
    threads = Store.getConversations();
    syncUnreadBadges();

    var threadsHtml = '';
    if (threads.length === 0) {
      threadsHtml = '<div style="padding:28px 18px;text-align:center;color:var(--text-3);font-size:13px;">暂无私信会话，去同学主页发起对话吧</div>';
    } else {
      for (var i = 0; i < threads.length; i += 1) {
        var th = threads[i];
        var activeCls = th.peerId === activePeerId ? ' is-active' : '';
        threadsHtml +=
          '<button type="button" class="dm-thread-row' + activeCls + '" data-select-peer="' + escapeHtml(th.peerId) + '">' +
          '<img class="member-avatar" style="width:42px;height:42px;" src="' + escapeHtml(th.peerAvatarUrl) + '" alt="">' +
          '<div class="dm-thread-meta">' +
          '<div class="dm-thread-top">' +
          '<span class="dm-thread-name">' + escapeHtml(th.peerNickname) + '</span>' +
          '<span class="dm-thread-time tabular-nums">' + escapeHtml(th.updatedAt) + '</span>' +
          '</div>' +
          '<div class="dm-thread-preview-row">' +
          '<span class="dm-thread-preview">' + escapeHtml(th.lastMessage) + '</span>' +
          (th.unreadCount > 0 ? '<span class="nav-badge tabular-nums">' + th.unreadCount + '</span>' : '') +
          '</div>' +
          '</div>' +
          '</button>';
      }
    }

    var paneHtml = '';
    if (threadRes && threadRes.ok) {
      var peer = threadRes.peer;
      var msgs = threadRes.messages || [];
      var bubblesHtml = '';
      if (msgs.length === 0) {
        bubblesHtml = '<div style="text-align:center;color:var(--text-3);font-size:13px;padding:24px 0;">发送第一条消息，开启私信交流</div>';
      } else {
        for (var m = 0; m < msgs.length; m += 1) {
          var msg = msgs[m];
          var isSelf = user && msg.senderId === user.id;
          bubblesHtml +=
            '<div class="chat-bubble-row' + (isSelf ? ' is-self' : '') + '">' +
            '<div class="chat-bubble">' + escapeHtml(msg.content) + '</div>' +
            '<div class="chat-bubble-time tabular-nums">' + escapeHtml(msg.createdAt) + '</div>' +
            '</div>';
        }
      }

      paneHtml =
        '<div class="dm-pane-head">' +
        '<div class="dm-pane-peer">' +
        '<button type="button" id="dmBackToListBtn" class="dm-back-btn">' +
        '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M15 18l-6-6 6-6"/></svg>' +
        '<span>列表</span></button>' +
        '<img class="avatar-sm" src="' + escapeHtml(peer.avatarUrl) + '" alt="">' +
        '<div style="flex:1;min-width:0;">' +
        '<div style="font-size:14.5px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + escapeHtml(peer.nickname) + '</div>' +
        '<div class="dm-pane-circle" style="font-size:11.5px;color:var(--text-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + escapeHtml(peer.circleName) + '</div>' +
        '</div>' +
        '</div>' +
        '<div class="follow-row-actions">' +
        '<button type="button" class="' + (peer.isFollowing ? 'btn-secondary' : 'btn-primary') + ' btn-compact" data-toggle-follow="' + escapeHtml(peer.id) + '">' + (peer.isFollowing ? '已关注' : '关注') + '</button>' +
        '<button type="button" class="btn-secondary btn-compact" data-open-classmate="' + escapeHtml(peer.id) + '">主页</button>' +
        '</div>' +
        '</div>' +
        '<div id="dmMessagesScroll" class="dm-messages-scroll">' + bubblesHtml + '</div>' +
        '<div class="dm-composer-dock">' +
        '<form id="dmComposerForm" class="dm-composer-form">' +
        '<input type="text" id="dmMessageInput" class="input-field" maxlength="500" placeholder="发私信给 ' + escapeHtml(peer.nickname) + '…">' +
        '<button type="submit" id="dmSendBtn" class="btn-primary btn-compact">发送</button>' +
        '</form>' +
        '</div>';
    } else {
      paneHtml = '<div class="empty-panel" style="box-shadow:none;height:100%;justify-content:center;"><h2 class="empty-title">选择一个会话</h2><p class="empty-desc">点击左侧同学会话即可查看消息并实时聊天</p></div>';
    }

    return (
      '<div class="msg-split-layout' + (activePeerId ? ' has-active-thread' : '') + '">' +
      '<div class="dm-threads-col">' + threadsHtml + '</div>' +
      '<div class="dm-pane">' + paneHtml + '</div>' +
      '</div>'
    );
  }

  function buildFollowListHtml() {
    var user = Store.getCurrentUser();
    var counts = user ? Store.getFollowCounts(user.id) : { followers: 0, following: 0 };
    var sub = state.messages.followSubTab;
    var list = user ? Store.getFollowList(user.id, sub) : [];

    var toolbar =
      '<div class="follow-toolbar">' +
      '<div id="followSubTabs" class="seg-control seg-mini" role="tablist">' +
      '<button type="button" class="seg-btn' + (sub === 'followers' ? ' is-active' : '') + '" data-follow-sub="followers">关注我的人 (' + counts.followers + ')</button>' +
      '<button type="button" class="seg-btn' + (sub === 'following' ? ' is-active' : '') + '" data-follow-sub="following">我关注的 (' + counts.following + ')</button>' +
      '</div>' +
      '<button type="button" id="browseCircleLink" class="btn-secondary btn-compact">浏览同学圈</button>' +
      '</div>';

    if (list.length === 0) {
      return toolbar +
        '<div class="empty-panel">' +
        '<h2 class="empty-title">' + (sub === 'followers' ? '暂时还没有粉丝' : '还没有关注同学') + '</h2>' +
        '<p class="empty-desc">去同学圈看看大家的日常分享吧</p>' +
        '<button type="button" class="btn-primary btn-compact" id="emptyCircleBtn">浏览同学圈</button>' +
        '</div>';
    }

    var rows = '<div class="unified-panel">';
    for (var i = 0; i < list.length; i += 1) {
      var u = list[i];
      rows +=
        '<div class="panel-row">' +
        '<div class="member-left" style="cursor:pointer;" data-open-classmate="' + escapeHtml(u.id) + '">' +
        '<img class="member-avatar" style="width:42px;height:42px;" src="' + escapeHtml(u.avatarUrl) + '" alt="">' +
        '<div class="member-meta">' +
        '<div class="member-name-line">' +
        '<span class="member-name">' + escapeHtml(u.nickname) + '</span>' +
        '<span class="member-circle-chip">' + escapeHtml(u.circleName) + '</span>' +
        '</div>' +
        '<div class="member-bio">' + escapeHtml(u.bio || '暂未填写简介') + '</div>' +
        '</div>' +
        '</div>' +
        '<div class="follow-row-actions">' +
        '<button type="button" class="' + (u.isFollowing ? 'btn-secondary' : 'btn-primary') + ' btn-compact" data-toggle-follow="' + escapeHtml(u.id) + '">' + (u.isFollowing ? '已关注' : '关注') + '</button>' +
        '<button type="button" class="btn-secondary btn-compact" data-open-dm="' + escapeHtml(u.id) + '">私信</button>' +
        '</div>' +
        '</div>';
    }
    rows += '</div>';
    return toolbar + rows;
  }

  function renderMessagesView() {
    var segBtns = document.querySelectorAll('#messagesTabs .seg-btn');
    for (var i = 0; i < segBtns.length; i += 1) {
      var tab = segBtns[i].getAttribute('data-msg-tab');
      var active = tab === state.messages.subTab;
      segBtns[i].classList.toggle('is-active', active);
      segBtns[i].setAttribute('aria-selected', active ? 'true' : 'false');
    }

    var box = $('messagesContainer');
    var sub = state.messages.subTab;

    if (sub === 'DM') {
      box.innerHTML = buildDmSplitHtml();
      var sc = $('dmMessagesScroll');
      if (sc) sc.scrollTop = sc.scrollHeight;
      return;
    }

    if (sub === 'NOTIFY') {
      box.innerHTML = buildNotificationRowsHtml(Store.getNotifications('ALL'));
      return;
    }

    if (sub === 'FOLLOW') {
      box.innerHTML = buildFollowListHtml();
      return;
    }

    // 'ALL': Combined summary (Recent DM + Recent Notifications + Follow summary)
    var threads = Store.getConversations();
    var notifs = Store.getNotifications('ALL');
    var dmPreviewHtml = '';
    if (threads.length > 0) {
      dmPreviewHtml = '<div class="unified-panel">';
      for (var t = 0; t < threads.length; t += 1) {
        var th = threads[t];
        dmPreviewHtml +=
          '<button type="button" class="dm-thread-row" data-jump-dm="' + escapeHtml(th.peerId) + '">' +
          '<img class="member-avatar" style="width:42px;height:42px;" src="' + escapeHtml(th.peerAvatarUrl) + '" alt="">' +
          '<div class="dm-thread-meta">' +
          '<div class="dm-thread-top">' +
          '<span class="dm-thread-name">' + escapeHtml(th.peerNickname) + '</span>' +
          '<span class="dm-thread-time tabular-nums">' + escapeHtml(th.updatedAt) + '</span>' +
          '</div>' +
          '<div class="dm-thread-preview-row">' +
          '<span class="dm-thread-preview">' + escapeHtml(th.lastMessage) + '</span>' +
          (th.unreadCount > 0 ? '<span class="nav-badge tabular-nums">' + th.unreadCount + '</span>' : '') +
          '</div>' +
          '</div>' +
          '</button>';
      }
      dmPreviewHtml += '</div>';
    } else {
      dmPreviewHtml = '<div class="empty-panel"><p class="empty-desc">暂无私信记录</p></div>';
    }

    box.innerHTML =
      '<div class="msg-section-title">最近私信</div>' +
      dmPreviewHtml +
      '<div class="msg-section-title">互动与关注通知</div>' +
      buildNotificationRowsHtml(notifs);
  }

  function renderCircleView() {
    var members = Store.getClassmates();
    var panel = $('circleMembersPanel');
    var html = '';
    for (var i = 0; i < members.length; i += 1) {
      var m = members[i];
      html +=
        '<button type="button" class="panel-row panel-row-interactive" data-open-member="' + escapeHtml(m.id) + '">' +
        '<div class="member-left">' +
        '<img class="member-avatar" src="' + escapeHtml(m.avatarUrl) + '" alt="">' +
        '<div class="member-meta">' +
        '<div class="member-name-line">' +
        '<span class="member-name">' + escapeHtml(m.nickname) + '</span>' +
        '<span class="member-circle-chip">' + escapeHtml(m.circleName) + '</span>' +
        '</div>' +
        '<div class="member-bio">' + escapeHtml(m.bio || '暂未填写简介') + '</div>' +
        '</div>' +
        '</div>' +
        '<div class="member-stats">' +
        '<div class="member-stat-item"><div class="member-stat-val tabular-nums">' + m.postCount + '</div><div class="member-stat-lbl">动态</div></div>' +
        '<div class="member-stat-item"><div class="member-stat-val tabular-nums">' + escapeHtml(m.avgRatingText) + '</div><div class="member-stat-lbl">均分</div></div>' +
        '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#86868b" stroke-width="1.8" stroke-linecap="round"><path d="M9 6l6 6-6 6"/></svg>' +
        '</div>' +
        '</button>';
    }
    panel.innerHTML = html;
  }

  function renderClassmateView() {
    var members = Store.getClassmates();
    var member = members[0];
    for (var i = 0; i < members.length; i += 1) {
      if (members[i].id === state.selectedClassmateId) {
        member = members[i];
        break;
      }
    }
    if (!member) return;

    var curUser = Store.getCurrentUser();
    var isSelf = Boolean(curUser && curUser.id === member.id);
    var actionsHtml = isSelf
      ? ''
      : '<div class="classmate-actions">' +
        '<button type="button" class="' + (member.isFollowing ? 'btn-secondary' : 'btn-primary') + ' btn-compact" data-toggle-follow="' + escapeHtml(member.id) + '">' + (member.isFollowing ? '已关注' : '+ 关注') + '</button>' +
        '<button type="button" class="btn-secondary btn-compact" data-open-dm="' + escapeHtml(member.id) + '">私信</button>' +
        '</div>';

    $('classmateHeroPanel').innerHTML =
      '<div class="classmate-hero-row">' +
      '<div class="member-left">' +
      '<img class="avatar-lg" src="' + escapeHtml(member.avatarUrl) + '" alt="">' +
      '<div class="member-meta">' +
      '<div class="member-name-line">' +
      '<h1 class="page-h1" style="font-size:22px;">' + escapeHtml(member.nickname) + '</h1>' +
      '<span class="member-circle-chip">' + escapeHtml(member.circleName) + '</span>' +
      '</div>' +
      '<p class="page-sub">' + escapeHtml(member.bio || '暂未填写个人简介') + '</p>' +
      '</div>' +
      '</div>' +
      '<div style="display:flex;align-items:center;gap:16px;flex-wrap:wrap;">' +
      '<div class="member-stats" style="display:flex;">' +
      '<div class="member-stat-item"><div class="member-stat-val tabular-nums">' + member.postCount + '</div><div class="member-stat-lbl">动态</div></div>' +
      '<div class="member-stat-item"><div class="member-stat-val tabular-nums">' + member.followerCount + '</div><div class="member-stat-lbl">粉丝</div></div>' +
      '<div class="member-stat-item"><div class="member-stat-val tabular-nums">' + member.likeCount + '</div><div class="member-stat-lbl">获赞</div></div>' +
      '<div class="member-stat-item"><div class="member-stat-val tabular-nums">' + escapeHtml(member.avgRatingText) + '</div><div class="member-stat-lbl">均分</div></div>' +
      '</div>' +
      actionsHtml +
      '</div>' +
      '</div>';

    var posts = Store.getFeedPosts({ authorId: member.id });
    var grid = $('classmateMasonryGrid');
    var empty = $('classmateEmpty');
    if (posts.length === 0) {
      grid.innerHTML = '';
      empty.hidden = false;
    } else {
      empty.hidden = true;
      renderMasonry(grid, posts);
    }
  }

  function statusMeta(post) {
    if (post.isDeleted) return { label: '已删除', cls: 'is-muted' };
    if (post.appealStatus === 'PENDING') return { label: '申诉复核中', cls: 'is-accent' };
    if (post.status === 'PUBLISHED' && post.visibility === 'PRIVATE') return { label: '仅私密', cls: 'is-muted' };
    if (post.status === 'PUBLISHED') return { label: '已发布', cls: 'is-pass' };
    if (post.status === 'PENDING_REVIEW') return { label: '审核中', cls: 'is-warn' };
    if (post.status === 'REJECTED') return { label: '未通过', cls: 'is-reject' };
    return { label: '已发布', cls: 'is-pass' };
  }

  function renderMineView() {
    var segBtns = document.querySelectorAll('#mineStatusTabs .seg-btn');
    for (var i = 0; i < segBtns.length; i += 1) {
      var st = segBtns[i].getAttribute('data-status');
      var active = st === state.mineStatus;
      segBtns[i].classList.toggle('is-active', active);
      segBtns[i].setAttribute('aria-selected', active ? 'true' : 'false');
    }

    var panel = $('mineListPanel');
    var empty = $('mineEmpty');
    var summaryBar = $('mineSummaryBar');

    if (state.mineStatus === 'DRAFT') {
      var drafts = Store.getDrafts();
      if (summaryBar) {
        summaryBar.textContent = '共 ' + drafts.length + ' 条 · 管理动态状态与申诉记录';
      }
      if (drafts.length === 0) {
        panel.innerHTML = '';
        panel.hidden = true;
        empty.hidden = false;
        return;
      }
      panel.hidden = false;
      empty.hidden = true;

      var dHtml = '';
      for (var d = 0; d < drafts.length; d += 1) {
        var dr = drafts[d];
        var dThumb = dr.mediaType === 'IMAGE' && dr.images && dr.images[0]
          ? '<img class="mine-thumb" src="' + escapeHtml(dr.images[0]) + '" alt="">'
          : (dr.mediaType === 'VIDEO' && dr.video && dr.video.posterUrl
            ? '<img class="mine-thumb" src="' + escapeHtml(dr.video.posterUrl) + '" alt="">'
            : '<div class="mine-thumb-placeholder">草</div>');

        dHtml +=
          '<div class="mine-row">' +
          '<div class="mine-main" data-edit-draft="' + escapeHtml(dr.id) + '">' +
          dThumb +
          '<div class="mine-meta">' +
          '<div class="mine-title-row">' +
          '<span class="mine-title">' + escapeHtml(dr.title || '未命名草稿') + '</span>' +
          '<span class="status-badge is-accent">草稿</span>' +
          '</div>' +
          '<div class="mine-sub tabular-nums">更新于 ' + escapeHtml(dr.updatedAt) + '</div>' +
          (dr.content ? '<div class="mine-note">' + escapeHtml(dr.content.slice(0, 64)) + '</div>' : '') +
          '</div>' +
          '</div>' +
          '<div class="mine-actions">' +
          '<button type="button" class="btn-secondary btn-compact" data-edit-draft="' + escapeHtml(dr.id) + '">继续编辑</button>' +
          '<button type="button" class="btn-primary btn-compact" data-publish-draft="' + escapeHtml(dr.id) + '">立即发布</button>' +
          '<button type="button" class="btn-danger-soft btn-compact" data-del-draft="' + escapeHtml(dr.id) + '">删除草稿</button>' +
          '</div>' +
          '</div>';
      }
      panel.innerHTML = dHtml;
      return;
    }

    var posts = Store.getMyPosts(state.mineStatus);
    if (summaryBar) {
      summaryBar.textContent = '共 ' + posts.length + ' 条 · 管理动态状态与申诉记录';
    }
    if (posts.length === 0) {
      panel.innerHTML = '';
      panel.hidden = true;
      empty.hidden = false;
      return;
    }
    panel.hidden = false;
    empty.hidden = true;

    var html = '';
    for (var j = 0; j < posts.length; j += 1) {
      var p = posts[j];
      var stMeta = statusMeta(p);
      var thumb = p.mediaType === 'IMAGE' && p.images[0]
        ? '<img class="mine-thumb" src="' + escapeHtml(p.images[0]) + '" alt="">'
        : (p.mediaType === 'VIDEO' && p.video && p.video.posterUrl
          ? '<img class="mine-thumb" src="' + escapeHtml(p.video.posterUrl) + '" alt="">'
          : '<div class="mine-thumb-placeholder">文</div>');

      var canEdit = !p.isDeleted && p.status !== 'REJECTED' && p.appealStatus !== 'PENDING';
      var canToggleVis = !p.isDeleted && p.status === 'PUBLISHED';
      var canAppeal = !p.isDeleted && (p.status === 'REJECTED' || p.status === 'PENDING_REVIEW') && p.appealStatus === 'NONE' && (p.appealCount || 0) < 2;

      html +=
        '<div class="mine-row">' +
        '<div class="mine-main" data-open-detail="' + escapeHtml(p.id) + '">' +
        thumb +
        '<div class="mine-meta">' +
        '<div class="mine-title-row">' +
        '<span class="mine-title">' + escapeHtml(p.title) + '</span>' +
        '<span class="status-badge ' + stMeta.cls + '">' + stMeta.label + '</span>' +
        '</div>' +
        '<div class="mine-sub tabular-nums">' + escapeHtml(p.createdDate) + ' · 点赞 ' + p.likeCount + ' · 收藏 ' + (p.favoriteCount || 0) + ' · 评论 ' + p.commentCount + '</div>' +
        (p.reviewNote ? '<div class="mine-note">' + escapeHtml(p.reviewNote) + '</div>' : '') +
        (p.appealReason && p.appealStatus === 'PENDING' ? '<div class="mine-note">申诉说明：' + escapeHtml(p.appealReason) + '</div>' : '') +
        '</div>' +
        '</div>' +
        '<div class="mine-actions">' +
        (canToggleVis
          ? '<button type="button" class="btn-secondary btn-compact" data-toggle-vis="' + escapeHtml(p.id) + '" data-next-vis="' + (p.visibility === 'PRIVATE' ? 'PUBLIC' : 'PRIVATE') + '">' + (p.visibility === 'PRIVATE' ? '设为公开' : '设为私密') + '</button>'
          : '') +
        (canEdit ? '<button type="button" class="btn-secondary btn-compact" data-edit-post="' + escapeHtml(p.id) + '">编辑</button>' : '') +
        (canAppeal ? '<button type="button" class="btn-secondary btn-compact" data-appeal-post="' + escapeHtml(p.id) + '">申诉</button>' : '') +
        (!p.isDeleted
          ? '<button type="button" class="btn-danger-soft btn-compact" data-del-post="' + escapeHtml(p.id) + '">删除</button>'
          : '<button type="button" class="btn-primary btn-compact" data-restore-post="' + escapeHtml(p.id) + '">恢复</button>') +
        '</div>' +
        '</div>';
    }
    panel.innerHTML = html;
  }

  function renderProfileView() {
    var user = Store.getCurrentUser();
    var box = $('profileContainer');
    if (!user) {
      box.innerHTML =
        '<div class="empty-panel">' +
        '<h2 class="empty-title">尚未登录校园圈</h2>' +
        '<p class="empty-desc">登录后可编辑个人资料、管理动态与参与互动</p>' +
        '<button type="button" class="btn-primary" id="profileLoginCta">立即登录</button>' +
        '</div>';
      return;
    }

    var presets = Store.getPresetAvatars();
    state.editProfileAvatar = state.editProfileAvatar || user.avatarUrl;
    var presetHtml = '';
    for (var i = 0; i < presets.length; i += 1) {
      var sel = state.editProfileAvatar === presets[i].dataUri ? ' is-selected' : '';
      presetHtml +=
        '<button type="button" class="preset-avatar-btn' + sel + '" data-desk-preset="' + escapeHtml(presets[i].dataUri) + '" aria-label="' + escapeHtml(presets[i].label) + '">' +
        '<img src="' + escapeHtml(presets[i].dataUri) + '" alt="">' +
        '</button>';
    }

    var counts = Store.getFollowCounts(user.id);
    var isDark = state.theme === 'dark';

    var interTab = state.profileInteractionTab || 'liked';
    var interList = Store.getMyInteractions(interTab);
    var interRowsHtml = '';
    if (interList.length === 0) {
      var emptyMsg = interTab === 'liked' ? '还没有点赞过的动态' : (interTab === 'favorited' ? '还没有收藏的动态' : '还没有发表过评论');
      interRowsHtml = '<div style="padding:28px 18px;text-align:center;color:var(--text-3);font-size:13.5px;">' + emptyMsg + '</div>';
    } else {
      for (var k = 0; k < interList.length; k += 1) {
        var item = interList[k];
        var thumb = item.mediaType === 'IMAGE' && item.images[0]
          ? '<img class="mine-thumb" style="width:52px;height:52px;" src="' + escapeHtml(item.images[0]) + '" alt="">'
          : (item.mediaType === 'VIDEO' && item.video && item.video.posterUrl
            ? '<img class="mine-thumb" style="width:52px;height:52px;" src="' + escapeHtml(item.video.posterUrl) + '" alt="">'
            : '<div class="mine-thumb-placeholder" style="width:52px;height:52px;">文</div>');
        interRowsHtml +=
          '<button type="button" class="interactions-row" data-open-detail="' + escapeHtml(item.id) + '">' +
          '<div class="mine-main">' +
          thumb +
          '<div class="mine-meta">' +
          '<div class="mine-title">' + escapeHtml(item.title) + '</div>' +
          '<div class="mine-sub tabular-nums">' + escapeHtml(item.authorNickname) + ' · ' + escapeHtml(item.createdDate) + '</div>' +
          (interTab === 'commented' && item.myLatestComment
            ? '<div class="mine-note">我的评论：' + escapeHtml(item.myLatestComment) + '</div>'
            : '') +
          '</div>' +
          '</div>' +
          '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#86868b" stroke-width="1.8" stroke-linecap="round"><path d="M9 6l6 6-6 6"/></svg>' +
          '</button>';
      }
    }

    box.innerHTML =
      '<div class="settings-group">' +
      '<div class="settings-group-label">个人档案</div>' +
      '<div class="unified-panel">' +
      '<div class="profile-hero-row">' +
      '<img id="deskAvatarPreview" class="avatar-lg" src="' + escapeHtml(state.editProfileAvatar) + '" alt="">' +
      '<div style="flex:1;min-width:0;">' +
      '<div class="member-name-line"><span class="member-name" style="font-size:18px;">' + escapeHtml(user.nickname) + '</span><span class="member-circle-chip">' + escapeHtml(user.circleName) + '</span></div>' +
      '<div class="page-sub tabular-nums" style="margin-top:4px;">学号 ' + escapeHtml(user.studentNo) + '</div>' +
      '</div>' +
      '<label class="btn-secondary btn-compact" for="deskAvatarInput"><input type="file" id="deskAvatarInput" accept="image/*" hidden><span>上传头像</span></label>' +
      '</div>' +
      '<div class="profile-stat-strip tabular-nums">' +
      '<span class="profile-stat-pill"><strong>' + counts.following + '</strong>关注</span>' +
      '<span class="profile-stat-pill"><strong>' + counts.followers + '</strong>粉丝</span>' +
      '</div>' +
      '<div class="profile-field-row">' +
      '<span class="field-lbl">选择校园预设头像</span>' +
      '<div class="preset-avatar-strip">' + presetHtml + '</div>' +
      '</div>' +
      '<div class="profile-field-row">' +
      '<label for="deskNicknameInput" class="field-lbl">昵称</label>' +
      '<input type="text" id="deskNicknameInput" class="input-field" maxlength="20" value="' + escapeHtml(user.nickname) + '">' +
      '</div>' +
      '<div class="profile-field-row">' +
      '<label for="deskBioInput" class="field-lbl">个人简介</label>' +
      '<textarea id="deskBioInput" class="textarea-field" rows="3" maxlength="120">' + escapeHtml(user.bio || '') + '</textarea>' +
      '</div>' +
      '<div class="profile-field-row" style="flex-direction:row;justify-content:flex-end;">' +
      '<button type="button" id="deskSaveProfileBtn" class="btn-primary btn-compact">保存资料</button>' +
      '</div>' +
      '</div>' +
      '</div>' +

      '<div class="settings-group">' +
      '<div class="settings-group-label">外观设置</div>' +
      '<div class="unified-panel">' +
      '<div class="panel-row">' +
      '<div>' +
      '<div style="font-size:14.5px;font-weight:600;color:var(--text);">夜间模式</div>' +
      '<div style="font-size:12.5px;color:var(--text-3);margin-top:2px;">切换深色外观，夜间浏览更舒适</div>' +
      '</div>' +
      '<button type="button" id="profileThemeSwitch" role="switch" aria-checked="' + (isDark ? 'true' : 'false') + '" aria-label="切换夜间模式" class="apple-switch' + (isDark ? ' is-on' : '') + '"></button>' +
      '</div>' +
      '</div>' +
      '</div>' +

      '<div class="settings-group">' +
      '<div class="settings-group-label">我的互动记录</div>' +
      '<div class="unified-panel">' +
      '<div class="interactions-box">' +
      '<div id="profileInteractionTabs" class="seg-control" role="tablist" aria-label="互动记录分类">' +
      '<button type="button" role="tab" class="seg-btn' + (interTab === 'liked' ? ' is-active' : '') + '" data-inter-tab="liked">赞过</button>' +
      '<button type="button" role="tab" class="seg-btn' + (interTab === 'favorited' ? ' is-active' : '') + '" data-inter-tab="favorited">收藏</button>' +
      '<button type="button" role="tab" class="seg-btn' + (interTab === 'commented' ? ' is-active' : '') + '" data-inter-tab="commented">评论过</button>' +
      '</div>' +
      '</div>' +
      '<div id="profileInteractionList" style="border-top:1px solid var(--hairline);">' + interRowsHtml + '</div>' +
      '</div>' +
      '</div>' +

      '<div class="settings-group">' +
      '<div class="settings-group-label">账号与安全</div>' +
      '<div class="unified-panel">' +
      '<button type="button" class="panel-row panel-row-interactive" id="deskChangePwdBtn"><span>修改登录密码</span><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#86868b" stroke-width="1.8" stroke-linecap="round"><path d="M9 6l6 6-6 6"/></svg></button>' +
      '<button type="button" class="panel-row panel-row-interactive" id="deskSwitchAccountBtn"><span>切换账号</span><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#86868b" stroke-width="1.8" stroke-linecap="round"><path d="M9 6l6 6-6 6"/></svg></button>' +
      '<button type="button" class="panel-row panel-row-interactive" id="deskLogoutBtn" style="color:var(--red);"><span>退出登录</span></button>' +
      '</div>' +
      '</div>';
  }

  /* Filter Popover / Bottom Sheet */
  function openFilterPanel() {
    state.draftFilters = {
      tags: state.filters.tags.slice(),
      datePreset: state.filters.datePreset,
      startDate: state.filters.startDate,
      endDate: state.filters.endDate
    };
    syncFilterPanelUi();
    var panel = $('filterPanel');
    if (!isMobileViewport()) {
      var rect = $('filterTriggerBtn').getBoundingClientRect();
      panel.style.top = Math.round(rect.bottom + 10) + 'px';
      panel.style.right = Math.max(16, Math.round(window.innerWidth - rect.right)) + 'px';
    } else {
      panel.style.top = '';
      panel.style.right = '';
    }
    $('filterScrim').hidden = false;
    panel.hidden = false;
    $('filterTriggerBtn').setAttribute('aria-expanded', 'true');
  }

  function closeFilterPanel() {
    $('filterScrim').hidden = true;
    $('filterPanel').hidden = true;
    $('filterTriggerBtn').setAttribute('aria-expanded', 'false');
  }

  function syncFilterPanelUi() {
    var hot = Store.getHotTags();
    var html = '';
    for (var i = 0; i < hot.length; i += 1) {
      var active = state.draftFilters.tags.indexOf(hot[i]) !== -1 ? ' is-active' : '';
      html += '<button type="button" class="chip-pill' + active + '" data-filter-tag="' + escapeHtml(hot[i]) + '">' + escapeHtml(hot[i]) + '</button>';
    }
    $('filterTagsGrid').innerHTML = html;

    var presetBtns = document.querySelectorAll('#filterDatePresets .chip-pill');
    for (var j = 0; j < presetBtns.length; j += 1) {
      var p = presetBtns[j].getAttribute('data-preset');
      presetBtns[j].classList.toggle('is-active', p === state.draftFilters.datePreset);
    }
    $('filterStartDate').value = state.draftFilters.startDate || '';
    $('filterEndDate').value = state.draftFilters.endDate || '';
  }

  /* Post Detail Modal */
  function openDetailModal(postId) {
    var post = Store.getPostDetail(postId);
    if (!post) {
      showToast('动态不存在或暂不可查看');
      return;
    }
    state.detail.postId = postId;
    state.detail.slideIndex = 0;
    state.detail.isPlayingVideo = false;
    state.detail.summaryExpanded = true;
    state.detail.replyTarget = null;
    renderDetailDialog(post);
    $('detailModal').hidden = false;
  }

  function renderDetailDialog(post) {
    var curUser = Store.getCurrentUser();
    var isOwner = Boolean(curUser && curUser.id === post.authorId);

    var mediaHtml = '';
    if (post.mediaType === 'IMAGE' && post.images.length > 0) {
      var idx = Math.max(0, Math.min(state.detail.slideIndex, post.images.length - 1));
      var navBtns = post.images.length > 1
        ? '<button type="button" class="slide-nav-btn prev" id="detailPrevImg" aria-label="上一张"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M15 18l-6-6 6-6"/></svg></button>' +
          '<button type="button" class="slide-nav-btn next" id="detailNextImg" aria-label="下一张"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 18l6-6-6-6"/></svg></button>'
        : '';
      var dots = '';
      if (post.images.length > 1) {
        dots = '<div class="slide-dots">';
        for (var i = 0; i < post.images.length; i += 1) {
          dots += '<span class="slide-dot' + (i === idx ? ' is-active' : '') + '"></span>';
        }
        dots += '</div>';
      }
      mediaHtml =
        '<div class="detail-media-pane">' +
        '<img class="detail-media-img" src="' + escapeHtml(post.images[idx]) + '" alt="' + escapeHtml(post.title) + '">' +
        navBtns + dots +
        '</div>';
    } else if (post.mediaType === 'VIDEO' && post.video) {
      if (post.video.url && state.detail.isPlayingVideo) {
        mediaHtml =
          '<div class="detail-media-pane"><video class="detail-media-img" src="' + escapeHtml(post.video.url) + '" controls autoplay playsinline></video></div>';
      } else {
        mediaHtml =
          '<div class="detail-media-pane">' +
          '<div class="video-stage">' +
          '<img class="detail-media-img" src="' + escapeHtml(post.video.posterUrl || '') + '" alt="' + escapeHtml(post.title) + '">' +
          '<button type="button" id="detailVideoPlayBtn" class="video-play-btn-lg">' +
          (state.detail.isPlayingVideo ? '正在播放 · 点击暂停' : '播放视频 · 00:' + String(post.video.durationSec || 30).padStart(2, '0')) +
          '</button>' +
          '</div>' +
          '</div>';
      }
    } else {
      mediaHtml =
        '<div class="detail-media-pane">' +
        '<div class="detail-text-poster">' +
        '<h2>' + escapeHtml(post.title) + '</h2>' +
        '<p>' + escapeHtml(post.content) + '</p>' +
        '</div>' +
        '</div>';
    }

    var tagsHtml = '';
    for (var t = 0; t < post.tags.length; t += 1) {
      tagsHtml += '<button type="button" class="detail-tag-btn" data-detail-tag="' + escapeHtml(post.tags[t]) + '">' + escapeHtml(post.tags[t]) + '</button>';
    }

    var starsHtml = '';
    for (var s = 1; s <= 5; s += 1) {
      var activeStar = post.myScore >= s ? ' is-active' : '';
      starsHtml += '<button type="button" class="star-btn' + activeStar + '" data-rate-score="' + s + '" aria-label="评分 ' + s + ' 星">★</button>';
    }

    var summaryHtml = post.summary
      ? '<div class="detail-summary-box">' +
        '<button type="button" id="detailSummaryToggle" class="detail-summary-head">' +
        '<span>内容摘要</span><span>' + (state.detail.summaryExpanded ? '收起' : '展开') + '</span></button>' +
        (state.detail.summaryExpanded ? '<p class="detail-summary-text">' + escapeHtml(post.summary) + '</p>' : '') +
        '</div>'
      : '';

    var commentsHtml = '';
    if (post.comments.length === 0) {
      commentsHtml = '<p style="font-size:13px;color:var(--text-3);">暂无评论，来分享你的想法吧</p>';
    } else {
      for (var c = 0; c < post.comments.length; c += 1) {
        var cm = post.comments[c];
        var repsHtml = '';
        if (cm.replies && cm.replies.length > 0) {
          repsHtml = '<div class="replies-list">';
          for (var r = 0; r < cm.replies.length; r += 1) {
            var rep = cm.replies[r];
            repsHtml +=
              '<div class="reply-row" data-reply-parent="' + escapeHtml(cm.id) + '" data-reply-uid="' + escapeHtml(rep.authorId) + '" data-reply-nick="' + escapeHtml(rep.authorNickname) + '">' +
              '<strong>' + escapeHtml(rep.authorNickname) + '</strong>' +
              (rep.replyToNickname ? ' 回复 @' + escapeHtml(rep.replyToNickname) : '') +
              '：' + escapeHtml(rep.content) +
              '</div>';
          }
          repsHtml += '</div>';
        }
        commentsHtml +=
          '<div class="comment-item">' +
          '<div class="comment-row" data-reply-parent="' + escapeHtml(cm.id) + '" data-reply-uid="' + escapeHtml(cm.authorId) + '" data-reply-nick="' + escapeHtml(cm.authorNickname) + '">' +
          '<img class="comment-avatar" src="' + escapeHtml(cm.authorAvatarUrl) + '" alt="">' +
          '<div class="comment-body">' +
          '<div class="comment-meta"><span class="comment-author">' + escapeHtml(cm.authorNickname) + '</span><span class="comment-time tabular-nums">' + escapeHtml(cm.createdAt) + '</span></div>' +
          '<div class="comment-text">' + escapeHtml(cm.content) + '</div>' +
          '</div>' +
          '</div>' +
          repsHtml +
          '</div>';
      }
    }

    var ownerBtns = isOwner && !post.isDeleted
      ? '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
        (post.status === 'PUBLISHED'
          ? '<button type="button" class="btn-secondary btn-compact" data-detail-vis="' + escapeHtml(post.id) + '" data-next-vis="' + (post.visibility === 'PRIVATE' ? 'PUBLIC' : 'PRIVATE') + '">' + (post.visibility === 'PRIVATE' ? '设为公开' : '设为私密') + '</button>'
          : '') +
        (post.status !== 'REJECTED' ? '<button type="button" class="btn-secondary btn-compact" data-detail-edit="' + escapeHtml(post.id) + '">编辑</button>' : '') +
        '<button type="button" class="btn-danger-soft btn-compact" data-detail-del="' + escapeHtml(post.id) + '">删除</button>' +
        '</div>'
      : '';

    var authorSocialBtns = !isOwner
      ? '<div class="detail-author-actions">' +
        '<button type="button" class="' + (post.authorIsFollowing ? 'btn-secondary' : 'btn-primary') + ' btn-compact" data-toggle-follow="' + escapeHtml(post.authorId) + '">' + (post.authorIsFollowing ? '已关注' : '关注') + '</button>' +
        '<button type="button" class="btn-secondary btn-compact" data-open-dm="' + escapeHtml(post.authorId) + '">私信</button>' +
        '</div>'
      : '';

    var replyBar = state.detail.replyTarget
      ? '<div class="reply-target-bar"><span>正在回复 @' + escapeHtml(state.detail.replyTarget.nickname) + '</span><button type="button" id="cancelReplyBtn" class="link-btn">取消</button></div>'
      : '';

    var likedBtnCls = post.isLiked ? 'btn-danger-soft btn-compact' : 'btn-secondary btn-compact';
    var favBtnCls = post.isFavorited ? 'btn-primary btn-compact' : 'btn-secondary btn-compact';

    $('detailDialog').innerHTML =
      mediaHtml +
      '<div class="detail-info-pane">' +
      '<div class="detail-head">' +
      '<button type="button" class="detail-mobile-back" data-close-modal="detailModal">' +
      '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M15 18l-6-6 6-6"/></svg>' +
      '<span>返回</span></button>' +
      '<button type="button" class="card-author-btn" data-detail-author="' + escapeHtml(post.authorId) + '">' +
      '<img class="avatar-sm" src="' + escapeHtml(post.authorAvatarUrl) + '" alt="">' +
      '<div style="text-align:left;min-width:0;"><div style="font-size:14px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + escapeHtml(post.authorNickname) + '</div>' +
      '<div style="font-size:11.5px;color:var(--text-3);white-space:nowrap;">' + escapeHtml(post.createdDate + ' ' + post.createdTime) + (post.editedAt ? ' · 已编辑' : '') + '</div></div>' +
      '</button>' +
      authorSocialBtns +
      '<button type="button" class="icon-close-btn detail-desktop-close" data-close-modal="detailModal" aria-label="关闭详情">' +
      '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M18 6L6 18"/><path d="M6 6l12 12"/></svg>' +
      '</button>' +
      '</div>' +
      '<div class="detail-scroll">' +
      '<h1 class="detail-title">' + escapeHtml(post.title) + '</h1>' +
      (post.content ? '<p class="detail-body">' + escapeHtml(post.content) + '</p>' : '') +
      (tagsHtml ? '<div class="detail-tags">' + tagsHtml + '</div>' : '') +
      summaryHtml +
      ownerBtns +
      '<div class="detail-interact-bar">' +
      '<div class="detail-interact-actions">' +
      '<button type="button" id="detailLikeBtn" class="' + likedBtnCls + '">' +
      (post.isLiked ? '已赞 ' : '点赞 ') + '<span class="tabular-nums">' + (post.likeCount || 0) + '</span>' +
      '</button>' +
      '<button type="button" id="detailFavoriteBtn" class="' + favBtnCls + '">' +
      (post.isFavorited ? '已收藏 ' : '收藏 ') + '<span class="tabular-nums">' + (post.favoriteCount || 0) + '</span>' +
      '</button>' +
      '</div>' +
      '<div class="rating-widget">' +
      '<div class="stars-row">' + starsHtml + '</div>' +
      '<span class="rating-meta-txt tabular-nums">' + (post.ratingCount > 0 ? (post.avgRating.toFixed(1) + ' 分（' + post.ratingCount + '人）') : '点击评分') + '</span>' +
      '</div>' +
      '</div>' +
      '<div class="comments-section">' +
      '<div class="comments-head tabular-nums">评论（' + post.commentCount + '）</div>' +
      commentsHtml +
      '</div>' +
      '</div>' +
      (post.status === 'PUBLISHED' && !post.isDeleted
        ? '<div class="detail-comment-dock">' +
          replyBar +
          '<form id="detailCommentForm" class="comment-form-row">' +
          '<input type="text" id="detailCommentInput" class="input-field" maxlength="500" placeholder="' + (state.detail.replyTarget ? ('回复 @' + escapeHtml(state.detail.replyTarget.nickname) + '…') : '写下你的评论…') + '">' +
          '<button type="submit" class="btn-primary btn-compact">发送</button>' +
          '</form>' +
          '</div>'
        : '') +
      '</div>';
  }

  /* Compose / Edit Modal */
  function openComposeModal(editId, draftId) {
    if (!Store.getCurrentUser()) {
      openLoginModal();
      return;
    }
    state.compose.editId = editId || '';
    state.compose.draftId = (!editId && draftId) ? draftId : '';
    state.compose.aiTone = 'lively';
    state.compose.polishedResult = null;
    $('composeError').hidden = true;
    $('aiOutputCard').hidden = true;

    var saveDraftBtn = $('composeSaveDraftBtn');

    if (editId) {
      var p = Store.getPostDetail(editId);
      if (!p) return;
      $('composeHeading').textContent = '编辑动态';
      $('composeSubmitBtn').textContent = '保存修改';
      if (saveDraftBtn) saveDraftBtn.hidden = true;
      $('composeTitle').value = p.title || '';
      $('composeContent').value = p.content || '';
      state.compose.mediaType = p.mediaType || 'TEXT';
      state.compose.images = (p.images || []).slice();
      state.compose.video = p.video ? Object.assign({}, p.video) : null;
      state.compose.tags = (p.tags || []).slice();
    } else if (state.compose.draftId) {
      var dr = Store.getDraftById(state.compose.draftId);
      if (!dr) return;
      $('composeHeading').textContent = '编辑草稿';
      $('composeSubmitBtn').textContent = '立即发布';
      if (saveDraftBtn) saveDraftBtn.hidden = false;
      $('composeTitle').value = dr.title || '';
      $('composeContent').value = dr.content || '';
      state.compose.mediaType = dr.mediaType || 'IMAGE';
      state.compose.images = (dr.images || []).slice();
      state.compose.video = dr.video ? Object.assign({}, dr.video) : null;
      state.compose.tags = (dr.tags || []).slice();
    } else {
      $('composeHeading').textContent = '发布动态';
      $('composeSubmitBtn').textContent = '发布';
      if (saveDraftBtn) saveDraftBtn.hidden = false;
      $('composeTitle').value = '';
      $('composeContent').value = '';
      state.compose.mediaType = 'IMAGE';
      state.compose.images = [];
      state.compose.video = null;
      state.compose.tags = [];
    }
    syncComposeUi();
    $('composeModal').hidden = false;
  }

  function syncComposeUi() {
    $('composeCount').textContent = ($('composeContent').value || '').length + ' / 1000';

    var mtTabs = document.querySelectorAll('#composeMediaTabs .seg-btn');
    for (var i = 0; i < mtTabs.length; i += 1) {
      mtTabs[i].classList.toggle('is-active', mtTabs[i].getAttribute('data-media') === state.compose.mediaType);
    }

    $('composeMediaImagesBox').hidden = state.compose.mediaType !== 'IMAGE';
    $('composeMediaVideoBox').hidden = state.compose.mediaType !== 'VIDEO';
    $('composeMediaTextHint').hidden = state.compose.mediaType !== 'TEXT';

    var imgHtml = '';
    for (var j = 0; j < state.compose.images.length; j += 1) {
      imgHtml +=
        '<div class="thumb-item">' +
        '<img src="' + escapeHtml(state.compose.images[j]) + '" alt="">' +
        '<button type="button" class="thumb-remove" data-rm-img="' + j + '" aria-label="移除图片">×</button>' +
        '</div>';
    }
    $('composeImagesPreview').innerHTML = imgHtml;

    var vidBox = $('composeVideoPreview');
    if (state.compose.video) {
      vidBox.hidden = false;
      vidBox.innerHTML =
        '<div style="display:flex;align-items:center;justify-content:space-between;padding:10px 14px;background:var(--bg);border-radius:12px;">' +
        '<span style="font-size:13px;font-weight:500;">已选择视频文件</span>' +
        '<button type="button" id="rmVideoBtn" class="link-btn" style="color:var(--red);">移除</button>' +
        '</div>';
    } else {
      vidBox.hidden = true;
      vidBox.innerHTML = '';
    }

    $('composeTagCount').textContent = state.compose.tags.length + ' / 5';
    var selEl = $('composeSelectedTags');
    if (state.compose.tags.length > 0) {
      selEl.hidden = false;
      var sHtml = '';
      for (var t = 0; t < state.compose.tags.length; t += 1) {
        sHtml += '<span class="selected-tag-chip">' + escapeHtml(state.compose.tags[t]) + '<button type="button" data-rm-tag="' + t + '" aria-label="移除标签">×</button></span>';
      }
      selEl.innerHTML = sHtml;
    } else {
      selEl.hidden = true;
      selEl.innerHTML = '';
    }

    var hot = Store.getHotTags();
    var hHtml = '';
    for (var h = 0; h < hot.length; h += 1) {
      var active = state.compose.tags.indexOf(hot[h]) !== -1 ? ' is-active' : '';
      hHtml += '<button type="button" class="chip-pill' + active + '" data-compose-hot="' + escapeHtml(hot[h]) + '">' + escapeHtml(hot[h]) + '</button>';
    }
    $('composeHotTags').innerHTML = hHtml;
  }

  function openLoginModal() {
    $('loginError').hidden = true;
    $('loginStudentNo').value = '';
    $('loginPassword').value = '';
    $('loginModal').hidden = false;
  }

  function openPwdModal(forced) {
    $('pwdError').hidden = true;
    $('oldPwdInput').value = '';
    $('newPwdInput').value = '';
    $('confirmPwdInput').value = '';
    $('pwdForceNotice').hidden = !forced;
    $('pwdCloseBtn').hidden = Boolean(forced);
    $('pwdCancelBtn').hidden = Boolean(forced);
    $('pwdModal').hidden = false;
  }

  function openEditProfileModal() {
    var user = Store.getCurrentUser();
    if (!user) return;
    $('editProfileError').hidden = true;
    state.editProfileAvatar = user.avatarUrl;
    $('modalAvatarPreview').src = user.avatarUrl;
    $('modalNickname').value = user.nickname;
    $('modalBio').value = user.bio || '';
    var presets = Store.getPresetAvatars();
    var html = '';
    for (var i = 0; i < presets.length; i += 1) {
      var sel = state.editProfileAvatar === presets[i].dataUri ? ' is-selected' : '';
      html += '<button type="button" class="preset-avatar-btn' + sel + '" data-modal-preset="' + escapeHtml(presets[i].dataUri) + '"><img src="' + escapeHtml(presets[i].dataUri) + '" alt=""></button>';
    }
    $('modalPresetAvatars').innerHTML = html;
    $('editProfileModal').hidden = false;
  }

  function openAppealModal(postId) {
    var p = Store.getPostDetail(postId);
    if (!p) return;
    state.appealPostId = postId;
    $('appealError').hidden = true;
    $('appealTextarea').value = '';
    if (p.reviewNote) {
      $('appealReasonHint').textContent = p.reviewNote;
      $('appealReasonHint').hidden = false;
    } else {
      $('appealReasonHint').hidden = true;
    }
    $('appealModal').hidden = false;
  }

  function readFileAsDataUrl(file, cb) {
    var reader = new FileReader();
    reader.onload = function () {
      cb(String(reader.result || ''));
    };
    reader.readAsDataURL(file);
  }

  /* Event Wiring */
  function bindEvents() {
    window.addEventListener('scroll', function () {
      $('topBar').classList.toggle('is-scrolled', window.scrollY > 8);
    }, { passive: true });

    var resizeTimer = null;
    window.addEventListener('resize', function () {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        if (state.view === 'feed') renderFeedView();
        else if (state.view === 'classmate') renderClassmateView();
      }, 150);
    });

    // Theme toggles
    $('themeToggleBtn').addEventListener('click', toggleTheme);
    $('mobileThemeToggleBtn').addEventListener('click', toggleTheme);

    // Desktop sidebar nav
    $('brandHomeBtn').addEventListener('click', function () { switchView('feed'); });
    $('desktopPublishBtn').addEventListener('click', function () { openComposeModal('', ''); });
    $('minePublishBtn').addEventListener('click', function () { openComposeModal('', ''); });
    $('mineEmptyPublishBtn').addEventListener('click', function () { openComposeModal('', ''); });
    $('topUserBtn').addEventListener('click', function () { switchView('profile'); });
    $('topLoginBtn').addEventListener('click', openLoginModal);

    var sideNavBtns = document.querySelectorAll('.side-nav-item');
    for (var i = 0; i < sideNavBtns.length; i += 1) {
      sideNavBtns[i].addEventListener('click', function () {
        switchView(this.getAttribute('data-view'));
      });
    }

    // Mobile tabbar
    var mobileTabs = document.querySelectorAll('.tab-item[data-tab]');
    for (var j = 0; j < mobileTabs.length; j += 1) {
      mobileTabs[j].addEventListener('click', function () {
        var tab = this.getAttribute('data-tab');
        if (tab === 'publish') {
          openComposeModal('', '');
          return;
        }
        switchView(tab);
      });
    }

    // Messages view tabs & read all
    $('messagesTabs').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-msg-tab]');
      if (!btn) return;
      state.messages.subTab = btn.getAttribute('data-msg-tab');
      if (state.messages.subTab === 'DM' && isMobileViewport()) {
        // Keep activePeerId only when explicitly opened; tapping DM tab shows thread list on mobile
        state.messages.activePeerId = '';
      }
      renderMessagesView();
    });

    $('markAllReadBtn').addEventListener('click', function () {
      var res = Store.markAllNotificationsRead();
      if (res && res.needAuth) {
        openLoginModal();
        return;
      }
      syncUnreadBadges();
      renderMessagesView();
      showToast('全部消息已标为已读');
    });

    // Search
    $('searchForm').addEventListener('submit', function (e) {
      e.preventDefault();
      state.filters.query = $('searchInput').value.trim();
      $('searchClearBtn').hidden = !state.filters.query;
      if (state.view !== 'feed') state.view = 'feed';
      syncNavActive();
      renderFeedView();
    });

    $('searchInput').addEventListener('input', function () {
      $('searchClearBtn').hidden = !this.value;
      if (!this.value && state.filters.query) {
        state.filters.query = '';
        renderFeedView();
      }
    });

    $('searchClearBtn').addEventListener('click', function () {
      $('searchInput').value = '';
      state.filters.query = '';
      this.hidden = true;
      renderFeedView();
    });

    // Topic bar click
    $('topicBar').addEventListener('click', function (e) {
      var btn = e.target.closest('.topic-pill');
      if (!btn) return;
      state.filters.activeTopic = btn.getAttribute('data-topic') || '';
      renderFeedView();
    });

    $('clearAllFiltersBtn').addEventListener('click', clearAllFilters);
    $('emptyClearBtn').addEventListener('click', clearAllFilters);

    // Filter popover/sheet
    $('filterTriggerBtn').addEventListener('click', function () {
      if ($('filterPanel').hidden) openFilterPanel();
      else closeFilterPanel();
    });
    $('filterCloseBtn').addEventListener('click', closeFilterPanel);
    $('filterScrim').addEventListener('click', closeFilterPanel);

    $('filterTagsGrid').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-filter-tag]');
      if (!btn) return;
      var tag = btn.getAttribute('data-filter-tag');
      var idx = state.draftFilters.tags.indexOf(tag);
      if (idx === -1) state.draftFilters.tags.push(tag);
      else state.draftFilters.tags.splice(idx, 1);
      syncFilterPanelUi();
    });

    $('filterDatePresets').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-preset]');
      if (!btn) return;
      state.draftFilters.datePreset = btn.getAttribute('data-preset');
      state.draftFilters.startDate = '';
      state.draftFilters.endDate = '';
      syncFilterPanelUi();
    });

    $('filterStartDate').addEventListener('change', function () {
      state.draftFilters.startDate = this.value;
      state.draftFilters.datePreset = 'all';
    });
    $('filterEndDate').addEventListener('change', function () {
      state.draftFilters.endDate = this.value;
      state.draftFilters.datePreset = 'all';
    });

    $('filterResetBtn').addEventListener('click', function () {
      state.draftFilters = { tags: [], datePreset: 'all', startDate: '', endDate: '' };
      syncFilterPanelUi();
    });

    $('filterApplyBtn').addEventListener('click', function () {
      var s = state.draftFilters.startDate;
      var en = state.draftFilters.endDate;
      if (s && en && s > en) {
        state.draftFilters.startDate = en;
        state.draftFilters.endDate = s;
      }
      state.filters.tags = state.draftFilters.tags.slice();
      state.filters.datePreset = state.draftFilters.datePreset;
      state.filters.startDate = state.draftFilters.startDate;
      state.filters.endDate = state.draftFilters.endDate;
      closeFilterPanel();
      if (state.view !== 'feed') state.view = 'feed';
      syncNavActive();
      renderFeedView();
    });

    // Classmate back button
    $('classmateBackBtn').addEventListener('click', function () {
      switchView(state.classmateBackView || 'circle');
    });

    // Global delegated clicks
    document.addEventListener('click', function (e) {
      var closeModalBtn = e.target.closest('[data-close-modal]');
      if (closeModalBtn) {
        var modalId = closeModalBtn.getAttribute('data-close-modal');
        if (modalId && $(modalId)) $(modalId).hidden = true;
        return;
      }

      if (e.target.classList.contains('modal-backdrop')) {
        if (e.target.id === 'pwdModal' && !$('pwdForceNotice').hidden) return;
        e.target.hidden = true;
        return;
      }

      // Toggle Follow (from Classmate, Messages/Follow, DM header, Detail header)
      var followBtn = e.target.closest('[data-toggle-follow]');
      if (followBtn) {
        e.stopPropagation();
        var fRes = Store.toggleFollow(followBtn.getAttribute('data-toggle-follow'));
        if (!fRes.ok) {
          if (fRes.needAuth) openLoginModal();
          else showToast(fRes.message);
          return;
        }
        showToast(fRes.isFollowing ? '已关注该同学' : '已取消关注');
        if (!$('detailModal').hidden && state.detail.postId) {
          var pNow = Store.getPostDetail(state.detail.postId);
          if (pNow) renderDetailDialog(pNow);
        }
        renderCurrentView();
        return;
      }

      // Open DM Chat (from Classmate, Messages/Follow, Detail header)
      var dmBtn = e.target.closest('[data-open-dm]');
      if (dmBtn) {
        e.stopPropagation();
        var peerId = dmBtn.getAttribute('data-open-dm');
        if (!$('detailModal').hidden) $('detailModal').hidden = true;
        openDmChat(peerId);
        return;
      }

      // Messages view interactions
      var jumpDmBtn = e.target.closest('[data-jump-dm]');
      if (jumpDmBtn) {
        openDmChat(jumpDmBtn.getAttribute('data-jump-dm'));
        return;
      }
      var selPeerBtn = e.target.closest('[data-select-peer]');
      if (selPeerBtn) {
        state.messages.activePeerId = selPeerBtn.getAttribute('data-select-peer');
        renderMessagesView();
        var dmInp = $('dmMessageInput');
        if (dmInp) dmInp.focus();
        return;
      }
      if (e.target.closest('#dmBackToListBtn')) {
        state.messages.activePeerId = '';
        renderMessagesView();
        return;
      }
      var followSubBtn = e.target.closest('[data-follow-sub]');
      if (followSubBtn) {
        state.messages.followSubTab = followSubBtn.getAttribute('data-follow-sub');
        renderMessagesView();
        return;
      }
      if (e.target.closest('#browseCircleLink') || e.target.closest('#emptyCircleBtn')) {
        switchView('circle');
        return;
      }
      var openClassmateBtn = e.target.closest('[data-open-classmate]');
      if (openClassmateBtn) {
        openClassmate(openClassmateBtn.getAttribute('data-open-classmate'), 'messages');
        return;
      }
      var notifyRow = e.target.closest('[data-notify-id]');
      if (notifyRow) {
        Store.markNotificationRead(notifyRow.getAttribute('data-notify-id'));
        syncUnreadBadges();
        var pid = notifyRow.getAttribute('data-notify-post');
        var aid = notifyRow.getAttribute('data-notify-actor');
        if (pid) {
          openDetailModal(pid);
        } else if (aid) {
          openClassmate(aid, 'messages');
        }
        renderMessagesView();
        return;
      }

      // Feed / Classmate Card Like
      var likeBtn = e.target.closest('[data-like-id]');
      if (likeBtn) {
        e.stopPropagation();
        var likeRes = Store.toggleLike(likeBtn.getAttribute('data-like-id'));
        if (!likeRes.ok) {
          if (likeRes.needAuth) openLoginModal();
          return;
        }
        renderCurrentView();
        return;
      }

      // Card Author click
      var authorBtn = e.target.closest('[data-author-id]');
      if (authorBtn) {
        e.stopPropagation();
        openClassmate(authorBtn.getAttribute('data-author-id'), state.view === 'feed' ? 'feed' : 'circle');
        return;
      }

      // Card click -> Detail
      var card = e.target.closest('.post-card');
      if (card) {
        openDetailModal(card.getAttribute('data-post-id'));
        return;
      }

      // Circle member click
      var memberBtn = e.target.closest('[data-open-member]');
      if (memberBtn) {
        openClassmate(memberBtn.getAttribute('data-open-member'), 'circle');
        return;
      }

      // My Content & Interaction Records Actions
      var mineDetail = e.target.closest('[data-open-detail]');
      if (mineDetail) {
        openDetailModal(mineDetail.getAttribute('data-open-detail'));
        return;
      }
      var visBtn = e.target.closest('[data-toggle-vis]');
      if (visBtn) {
        var vRes = Store.setPostVisibility(visBtn.getAttribute('data-toggle-vis'), visBtn.getAttribute('data-next-vis'));
        if (!vRes.ok) {
          showToast(vRes.message);
          return;
        }
        showToast(vRes.post.visibility === 'PRIVATE' ? '已设为仅自己可见' : '已恢复公开展示');
        renderMineView();
        return;
      }
      var editBtn = e.target.closest('[data-edit-post]');
      if (editBtn) {
        openComposeModal(editBtn.getAttribute('data-edit-post'), '');
        return;
      }
      var appealBtn = e.target.closest('[data-appeal-post]');
      if (appealBtn) {
        openAppealModal(appealBtn.getAttribute('data-appeal-post'));
        return;
      }
      var delBtn = e.target.closest('[data-del-post]');
      if (delBtn) {
        Store.deletePost(delBtn.getAttribute('data-del-post'));
        showToast('动态已移至已删除');
        renderMineView();
        return;
      }
      var restoreBtn = e.target.closest('[data-restore-post]');
      if (restoreBtn) {
        var rRes = Store.restorePost(restoreBtn.getAttribute('data-restore-post'));
        if (!rRes.ok) {
          showToast(rRes.message);
          return;
        }
        showToast('动态已恢复');
        renderMineView();
        return;
      }
      var editDraftBtn = e.target.closest('[data-edit-draft]');
      if (editDraftBtn) {
        openComposeModal('', editDraftBtn.getAttribute('data-edit-draft'));
        return;
      }
      var pubDraftBtn = e.target.closest('[data-publish-draft]');
      if (pubDraftBtn) {
        var pRes = Store.publishDraft(pubDraftBtn.getAttribute('data-publish-draft'));
        if (!pRes.ok) {
          showToast(pRes.message);
          return;
        }
        showToast(pRes.post.status === 'PUBLISHED' ? '草稿已发布' : '已提交审核');
        renderMineView();
        return;
      }
      var delDraftBtn = e.target.closest('[data-del-draft]');
      if (delDraftBtn) {
        Store.deleteDraft(delDraftBtn.getAttribute('data-del-draft'));
        showToast('草稿已删除');
        renderMineView();
        return;
      }

      // Profile Appearance & Interaction Records
      if (e.target.closest('#profileThemeSwitch')) {
        toggleTheme();
        return;
      }
      var interTabBtn = e.target.closest('[data-inter-tab]');
      if (interTabBtn) {
        state.profileInteractionTab = interTabBtn.getAttribute('data-inter-tab');
        renderProfileView();
        return;
      }

      // Profile Buttons
      if (e.target.closest('#profileLoginCta') || e.target.closest('#deskSwitchAccountBtn')) {
        openLoginModal();
        return;
      }
      if (e.target.closest('#deskChangePwdBtn')) {
        openPwdModal(false);
        return;
      }
      if (e.target.closest('#deskLogoutBtn')) {
        Store.logout();
        state.editProfileAvatar = '';
        state.messages.activePeerId = '';
        showToast('已退出登录');
        switchView('feed');
        return;
      }
      var deskPreset = e.target.closest('[data-desk-preset]');
      if (deskPreset) {
        state.editProfileAvatar = deskPreset.getAttribute('data-desk-preset');
        renderProfileView();
        return;
      }
      var modalPreset = e.target.closest('[data-modal-preset]');
      if (modalPreset) {
        state.editProfileAvatar = modalPreset.getAttribute('data-modal-preset');
        $('modalAvatarPreview').src = state.editProfileAvatar;
        var btns = document.querySelectorAll('[data-modal-preset]');
        for (var mp = 0; mp < btns.length; mp += 1) {
          btns[mp].classList.toggle('is-selected', btns[mp] === modalPreset);
        }
        return;
      }
      if (e.target.closest('#deskSaveProfileBtn')) {
        var resUp = Store.updateProfile($('deskNicknameInput').value, $('deskBioInput').value, state.editProfileAvatar);
        if (!resUp.ok) {
          showToast(resUp.message);
          return;
        }
        showToast('个人资料已保存');
        renderProfileView();
        syncTopUserUi();
        return;
      }
    });

    // DM Composer Form Submit
    document.addEventListener('submit', function (e) {
      if (e.target && e.target.id === 'dmComposerForm') {
        e.preventDefault();
        var inp = $('dmMessageInput');
        var res = Store.sendDirectMessage(state.messages.activePeerId, inp ? inp.value : '');
        if (!res.ok) {
          if (res.needAuth) openLoginModal();
          else showToast(res.message);
          return;
        }
        if (inp) inp.value = '';
        renderMessagesView();
        var nextInp = $('dmMessageInput');
        if (nextInp) nextInp.focus();
      }
    });

    // My Content status segmented control
    $('mineStatusTabs').addEventListener('click', function (e) {
      var btn = e.target.closest('.seg-btn');
      if (!btn) return;
      state.mineStatus = btn.getAttribute('data-status');
      renderMineView();
    });

    // Profile avatar upload
    document.addEventListener('change', function (e) {
      if (e.target && e.target.id === 'deskAvatarInput' && e.target.files[0]) {
        readFileAsDataUrl(e.target.files[0], function (uri) {
          state.editProfileAvatar = uri;
          if ($('deskAvatarPreview')) $('deskAvatarPreview').src = uri;
        });
      } else if (e.target && e.target.id === 'modalAvatarFile' && e.target.files[0]) {
        readFileAsDataUrl(e.target.files[0], function (uri) {
          state.editProfileAvatar = uri;
          $('modalAvatarPreview').src = uri;
        });
      }
    });

    // Detail Modal Interactions
    $('detailDialog').addEventListener('click', function (e) {
      var post = Store.getPostDetail(state.detail.postId);
      if (!post) return;

      if (e.target.closest('#detailPrevImg')) {
        state.detail.slideIndex = (state.detail.slideIndex - 1 + post.images.length) % post.images.length;
        renderDetailDialog(post);
        return;
      }
      if (e.target.closest('#detailNextImg')) {
        state.detail.slideIndex = (state.detail.slideIndex + 1) % post.images.length;
        renderDetailDialog(post);
        return;
      }
      if (e.target.closest('#detailVideoPlayBtn')) {
        state.detail.isPlayingVideo = !state.detail.isPlayingVideo;
        renderDetailDialog(post);
        return;
      }
      if (e.target.closest('#detailSummaryToggle')) {
        state.detail.summaryExpanded = !state.detail.summaryExpanded;
        renderDetailDialog(post);
        return;
      }
      var tagBtn = e.target.closest('[data-detail-tag]');
      if (tagBtn) {
        state.filters.activeTopic = tagBtn.getAttribute('data-detail-tag');
        $('detailModal').hidden = true;
        switchView('feed');
        return;
      }
      var authorLink = e.target.closest('[data-detail-author]');
      if (authorLink) {
        var aid = authorLink.getAttribute('data-detail-author');
        $('detailModal').hidden = true;
        openClassmate(aid, state.view === 'feed' ? 'feed' : 'circle');
        return;
      }
      var dVis = e.target.closest('[data-detail-vis]');
      if (dVis) {
        var vr = Store.setPostVisibility(dVis.getAttribute('data-detail-vis'), dVis.getAttribute('data-next-vis'));
        if (!vr.ok) {
          showToast(vr.message);
          return;
        }
        showToast(vr.post.visibility === 'PRIVATE' ? '已设为仅自己可见' : '已恢复公开展示');
        renderDetailDialog(vr.post);
        renderCurrentView();
        return;
      }
      var dEdit = e.target.closest('[data-detail-edit]');
      if (dEdit) {
        $('detailModal').hidden = true;
        openComposeModal(dEdit.getAttribute('data-detail-edit'), '');
        return;
      }
      var dDel = e.target.closest('[data-detail-del]');
      if (dDel) {
        Store.deletePost(dDel.getAttribute('data-detail-del'));
        $('detailModal').hidden = true;
        showToast('动态已删除');
        renderCurrentView();
        return;
      }
      if (e.target.closest('#detailLikeBtn')) {
        var lr = Store.toggleLike(post.id);
        if (!lr.ok) {
          if (lr.needAuth) openLoginModal();
          return;
        }
        renderDetailDialog(Store.getPostDetail(post.id));
        renderCurrentView();
        return;
      }
      if (e.target.closest('#detailFavoriteBtn')) {
        var fr = Store.toggleFavorite(post.id);
        if (!fr.ok) {
          if (fr.needAuth) openLoginModal();
          return;
        }
        showToast(fr.isFavorited ? '已加入收藏' : '已取消收藏');
        renderDetailDialog(Store.getPostDetail(post.id));
        renderCurrentView();
        return;
      }
      var starBtn = e.target.closest('[data-rate-score]');
      if (starBtn) {
        var score = Number(starBtn.getAttribute('data-rate-score'));
        var rr = Store.ratePost(post.id, score);
        if (!rr.ok) {
          if (rr.needAuth) openLoginModal();
          return;
        }
        showToast('已评分 ' + score + ' 星');
        renderDetailDialog(Store.getPostDetail(post.id));
        renderCurrentView();
        return;
      }
      var replyEl = e.target.closest('[data-reply-parent]');
      if (replyEl) {
        state.detail.replyTarget = {
          parentId: replyEl.getAttribute('data-reply-parent'),
          userId: replyEl.getAttribute('data-reply-uid'),
          nickname: replyEl.getAttribute('data-reply-nick')
        };
        renderDetailDialog(post);
        var inp = $('detailCommentInput');
        if (inp) inp.focus();
        return;
      }
      if (e.target.closest('#cancelReplyBtn')) {
        state.detail.replyTarget = null;
        renderDetailDialog(post);
      }
    });

    $('detailDialog').addEventListener('submit', function (e) {
      if (e.target && e.target.id === 'detailCommentForm') {
        e.preventDefault();
        var inp = $('detailCommentInput');
        var res = Store.addComment(state.detail.postId, inp ? inp.value : '', state.detail.replyTarget);
        if (!res.ok) {
          if (res.needAuth) openLoginModal();
          else showToast(res.message);
          return;
        }
        state.detail.replyTarget = null;
        renderDetailDialog(res.post);
        renderCurrentView();
        showToast('评论已发布');
      }
    });

    // Compose Modal Events
    $('composeContent').addEventListener('input', syncComposeUi);
    $('composeMediaTabs').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-media]');
      if (!btn) return;
      state.compose.mediaType = btn.getAttribute('data-media');
      syncComposeUi();
    });

    $('composeImageInput').addEventListener('change', function () {
      var files = Array.prototype.slice.call(this.files || []);
      var remain = Math.max(0, 9 - state.compose.images.length);
      files.slice(0, remain).forEach(function (file) {
        readFileAsDataUrl(file, function (uri) {
          if (state.compose.images.length < 9) {
            state.compose.images.push(uri);
            syncComposeUi();
          }
        });
      });
      this.value = '';
    });

    $('composeVideoInput').addEventListener('change', function () {
      var f = this.files && this.files[0];
      if (!f) return;
      var url = URL.createObjectURL(f);
      state.compose.video = { posterUrl: './assets/covers/stage-concert.jpg', durationSec: 30, url: url };
      syncComposeUi();
      this.value = '';
    });

    $('composeImagesPreview').addEventListener('click', function (e) {
      var rm = e.target.closest('[data-rm-img]');
      if (!rm) return;
      state.compose.images.splice(Number(rm.getAttribute('data-rm-img')), 1);
      syncComposeUi();
    });

    $('composeVideoPreview').addEventListener('click', function (e) {
      if (e.target.closest('#rmVideoBtn')) {
        state.compose.video = null;
        syncComposeUi();
      }
    });

    $('composeAddTagBtn').addEventListener('click', addCustomComposeTag);
    $('composeTagInput').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        addCustomComposeTag();
      }
    });

    $('composeSelectedTags').addEventListener('click', function (e) {
      var rm = e.target.closest('[data-rm-tag]');
      if (!rm) return;
      state.compose.tags.splice(Number(rm.getAttribute('data-rm-tag')), 1);
      syncComposeUi();
    });

    $('composeHotTags').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-compose-hot]');
      if (!btn) return;
      var tag = btn.getAttribute('data-compose-hot');
      var idx = state.compose.tags.indexOf(tag);
      if (idx !== -1) state.compose.tags.splice(idx, 1);
      else if (state.compose.tags.length < 5) state.compose.tags.push(tag);
      else showToast('最多添加 5 个话题标签');
      syncComposeUi();
    });

    // AI Strip inside Compose
    document.querySelector('.ai-strip-panel [role="group"]').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-tone]');
      if (!btn) return;
      state.compose.aiTone = btn.getAttribute('data-tone');
      var all = this.querySelectorAll('.seg-btn');
      for (var i = 0; i < all.length; i += 1) {
        all[i].classList.toggle('is-active', all[i] === btn);
      }
    });

    $('aiPolishBtn').addEventListener('click', function () {
      var res = Store.aiPolish($('composeTitle').value, $('composeContent').value, state.compose.aiTone);
      var out = $('aiOutputCard');
      if (!res.ok) {
        out.innerHTML = '<span style="color:var(--red);">' + escapeHtml(res.message) + '</span>';
        out.hidden = false;
        return;
      }
      state.compose.polishedResult = res;
      out.innerHTML =
        '<div style="font-weight:600;">' + escapeHtml(res.note) + '</div>' +
        '<div><strong>推荐标题：</strong>' + escapeHtml(res.title) + '</div>' +
        '<div>' + escapeHtml(res.content) + '</div>' +
        '<div style="display:flex;gap:8px;justify-content:flex-end;">' +
        '<button type="button" id="discardPolishBtn" class="btn-secondary btn-compact">保留原文</button>' +
        '<button type="button" id="adoptPolishBtn" class="btn-primary btn-compact">采纳替换</button>' +
        '</div>';
      out.hidden = false;
    });

    $('aiTagsBtn').addEventListener('click', function () {
      var res = Store.aiSuggestTags($('composeTitle').value, $('composeContent').value, state.compose.mediaType);
      var out = $('aiOutputCard');
      if (!res.ok) {
        out.innerHTML = '<span style="color:var(--red);">' + escapeHtml(res.message) + '</span>';
        out.hidden = false;
        return;
      }
      var btns = '';
      for (var i = 0; i < res.tags.length; i += 1) {
        btns += '<button type="button" class="chip-pill" data-adopt-ai-tag="' + escapeHtml(res.tags[i]) + '">+ ' + escapeHtml(res.tags[i]) + '</button>';
      }
      out.innerHTML =
        '<div style="font-weight:600;">点击即可添加到话题标签</div>' +
        '<div class="filter-chips">' + btns + '</div>';
      out.hidden = false;
    });

    $('aiPrecheckBtn').addEventListener('click', function () {
      var res = Store.aiPrecheck($('composeTitle').value, $('composeContent').value, state.compose.tags);
      var color = res.level === 'block' ? 'var(--red)' : (res.level === 'warn' ? 'var(--amber)' : 'var(--live)');
      var out = $('aiOutputCard');
      out.innerHTML =
        '<div style="font-weight:600;color:' + color + ';">' + escapeHtml(res.title) + '</div>' +
        '<div style="color:var(--text-2);">' + escapeHtml(res.desc) + '</div>';
      out.hidden = false;
    });

    $('aiOutputCard').addEventListener('click', function (e) {
      if (e.target.closest('#adoptPolishBtn') && state.compose.polishedResult) {
        $('composeTitle').value = state.compose.polishedResult.title;
        $('composeContent').value = state.compose.polishedResult.content;
        $('aiOutputCard').hidden = true;
        syncComposeUi();
        return;
      }
      if (e.target.closest('#discardPolishBtn')) {
        $('aiOutputCard').hidden = true;
        return;
      }
      var tagBtn = e.target.closest('[data-adopt-ai-tag]');
      if (tagBtn) {
        var tag = tagBtn.getAttribute('data-adopt-ai-tag');
        if (state.compose.tags.indexOf(tag) === -1 && state.compose.tags.length < 5) {
          state.compose.tags.push(tag);
          syncComposeUi();
        }
      }
    });

    $('composeSaveDraftBtn').addEventListener('click', function () {
      if (state.compose.editId) return;
      var res = Store.saveDraft({
        title: $('composeTitle').value,
        content: $('composeContent').value,
        mediaType: state.compose.mediaType,
        images: state.compose.images,
        video: state.compose.video,
        tags: state.compose.tags
      }, state.compose.draftId);
      if (!res.ok) {
        $('composeError').textContent = res.message;
        $('composeError').hidden = false;
        return;
      }
      $('composeModal').hidden = true;
      state.mineStatus = 'DRAFT';
      showToast('已保存到草稿箱');
      switchView('mine');
    });

    $('composeForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var payload = {
        title: $('composeTitle').value,
        content: $('composeContent').value,
        mediaType: state.compose.mediaType,
        images: state.compose.images,
        video: state.compose.video,
        tags: state.compose.tags
      };
      var res = state.compose.draftId
        ? Store.publishDraft(state.compose.draftId, payload)
        : Store.savePost(payload, state.compose.editId);

      if (!res.ok) {
        $('composeError').textContent = res.message;
        $('composeError').hidden = false;
        return;
      }
      $('composeModal').hidden = true;
      showToast(res.post.status === 'PUBLISHED' ? '已发布动态' : '已提交审核');
      if (res.post.status === 'PUBLISHED') switchView('feed');
      else switchView('mine');
    });

    // Appeal Form
    $('appealForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var res = Store.appealPost(state.appealPostId, $('appealTextarea').value);
      if (!res.ok) {
        $('appealError').textContent = res.message;
        $('appealError').hidden = false;
        return;
      }
      $('appealModal').hidden = true;
      showToast('申诉已提交');
      renderMineView();
    });

    // Edit Profile Modal Form
    $('editProfileForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var res = Store.updateProfile($('modalNickname').value, $('modalBio').value, state.editProfileAvatar);
      if (!res.ok) {
        $('editProfileError').textContent = res.message;
        $('editProfileError').hidden = false;
        return;
      }
      $('editProfileModal').hidden = true;
      showToast('个人资料已更新');
      renderCurrentView();
    });

    // Password Change Modal Form
    $('pwdForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var res = Store.changePassword($('oldPwdInput').value, $('newPwdInput').value, $('confirmPwdInput').value);
      if (!res.ok) {
        $('pwdError').textContent = res.message;
        $('pwdError').hidden = false;
        return;
      }
      $('pwdModal').hidden = true;
      showToast('密码已更新');
    });

    // Login Form
    $('loginForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var res = Store.login($('loginStudentNo').value, $('loginPassword').value);
      if (!res.ok) {
        $('loginError').textContent = res.message;
        $('loginError').hidden = false;
        return;
      }
      $('loginModal').hidden = true;
      state.editProfileAvatar = res.user.avatarUrl;
      renderCurrentView();
      if (res.mustChangePwd) {
        openPwdModal(true);
      } else {
        showToast('欢迎回来，' + res.user.nickname);
      }
    });
  }

  function addCustomComposeTag() {
    var raw = $('composeTagInput').value.trim().replace(/^#+/, '').trim();
    if (!raw) return;
    var tag = '#' + raw.slice(0, 16);
    if (state.compose.tags.indexOf(tag) === -1) {
      if (state.compose.tags.length >= 5) {
        showToast('最多添加 5 个标签');
        return;
      }
      state.compose.tags.push(tag);
    }
    $('composeTagInput').value = '';
    syncComposeUi();
  }

  function clearAllFilters() {
    state.filters = { query: '', activeTopic: '', tags: [], datePreset: 'all', startDate: '', endDate: '' };
    $('searchInput').value = '';
    $('searchClearBtn').hidden = true;
    renderFeedView();
  }

  document.addEventListener('DOMContentLoaded', function () {
    applyTheme(Store.getTheme());
    bindEvents();
    syncNavActive();
    renderCurrentView();
  });
})();
