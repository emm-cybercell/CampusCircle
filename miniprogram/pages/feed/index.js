'use strict';

var api = require('../../services/api');
var format = require('../../utils/format');
var theme = require('../../utils/theme');

function getSafeApp() {
  return typeof getApp === 'function' ? getApp() : null;
}

function estimateCardHeight(post) {
  var mt = String((post && post.mediaType) || 'TEXT').toLowerCase();
  if (mt === 'text') {
    return 240;
  }
  return format.getRpxHeightForWidth((post && post.aspectRatio) || '3:4', 348) + 120;
}

function splitColumns(list) {
  var leftList = [];
  var rightList = [];
  var leftH = 0;
  var rightH = 0;
  for (var i = 0; i < (list || []).length; i += 1) {
    var item = list[i];
    var h = estimateCardHeight(item);
    if (leftH <= rightH) {
      leftList.push(item);
      leftH += h;
    } else {
      rightList.push(item);
      rightH += h;
    }
  }
  return { leftList: leftList, rightList: rightList };
}

function buildTagChips(hotTags, selectedTags) {
  var sel = Array.isArray(selectedTags) ? selectedTags : [];
  return (hotTags || []).map(function (t) {
    return {
      tag: t,
      active: sel.indexOf(t) !== -1
    };
  });
}

var pageConfig = {
  data: {
    user: null,
    isDark: false,
    loading: true,
    loadingMore: false,
    errorMsg: '',
    hotTags: [],
    tagChips: [],
    selectedTags: [],
    datePreset: 'all',
    startDate: '',
    endDate: '',
    semanticInput: '',
    semanticQuery: '',
    searchMode: '',
    hasActiveFilter: false,
    activeFilterCount: 0,
    posts: [],
    leftList: [],
    rightList: [],
    page: 1,
    size: 10,
    total: 0,
    hasMore: false,
    showFilterSheet: false,
    showRateSheet: false,
    rateSheet: {
      postId: '',
      postExcerpt: '',
      avgRating: 0,
      ratingCount: 0,
      myScore: 0
    },
    _hasLoadedOnce: false
  },

  onLoad: function () {
    theme.applyPageTheme(this, { selected: 0 });
    this.loadHotTags();
  },

  onShow: function () {
    var app = getSafeApp();
    if (app && typeof app.ensureAuth === 'function') {
      var res = app.ensureAuth();
      if (!res.ok) return;
      this.setData({ user: res.user });
    }
    this.syncThemeAndTabBar();
    var needsRefresh = !this.data._hasLoadedOnce || (app && app.globalData && app.globalData.feedNeedsRefresh);
    if (app && app.globalData && app.globalData.feedNeedsRefresh) {
      app.globalData.feedNeedsRefresh = false;
    }
    if (needsRefresh) {
      this.loadPosts({ append: false });
    }
  },

  syncThemeAndTabBar: function () {
    var self = this;
    var app = getSafeApp();
    var cachedUnread = (app && app.globalData && Number(app.globalData.unreadCount)) || 0;
    theme.applyPageTheme(this, { selected: 0, unreadCount: cachedUnread });
    if (typeof api.getUnreadSummary === 'function') {
      api.getUnreadSummary().then(function (sum) {
        var totalUnread = (sum && Number(sum.totalUnread)) || 0;
        if (app && app.globalData) {
          app.globalData.unreadCount = totalUnread;
        }
        theme.applyPageTheme(self, { selected: 0, unreadCount: totalUnread });
      }).catch(function () {});
    }
  },

  onToggleTheme: function () {
    var app = getSafeApp();
    var unread = (app && app.globalData && Number(app.globalData.unreadCount)) || 0;
    theme.toggleTheme(this);
    theme.applyPageTheme(this, { selected: 0, unreadCount: unread });
  },

  onPullDownRefresh: function () {
    var self = this;
    this.loadPosts({ append: false }).then(function () {
      if (typeof wx !== 'undefined' && typeof wx.stopPullDownRefresh === 'function') {
        wx.stopPullDownRefresh();
      }
    }).catch(function () {
      if (typeof wx !== 'undefined' && typeof wx.stopPullDownRefresh === 'function') {
        wx.stopPullDownRefresh();
      }
      self.setData({ loading: false });
    });
  },

  onReachBottom: function () {
    if (this.data.hasMore && !this.data.loading && !this.data.loadingMore) {
      this.loadPosts({ append: true });
    }
  },

  loadHotTags: function () {
    var self = this;
    return api.getHotTags().then(function (tags) {
      var list = Array.isArray(tags) ? tags : [];
      self.setData({
        hotTags: list,
        tagChips: buildTagChips(list, self.data.selectedTags)
      });
      return list;
    }).catch(function () {
      return [];
    });
  },

  syncFilterStateSummary: function () {
    var count = (this.data.selectedTags || []).length;
    if ((this.data.datePreset && this.data.datePreset !== 'all') || this.data.startDate || this.data.endDate) {
      count += 1;
    }
    if (this.data.semanticQuery) {
      count += 1;
    }
    this.setData({
      hasActiveFilter: count > 0,
      activeFilterCount: count,
      tagChips: buildTagChips(this.data.hotTags, this.data.selectedTags)
    });
  },

  loadPosts: function (options) {
    var self = this;
    var opts = options || {};
    var append = Boolean(opts.append);
    var nextPage = append ? (this.data.page + 1) : 1;

    if (append) {
      this.setData({ loadingMore: true, errorMsg: '' });
    } else {
      this.setData({ loading: true, errorMsg: '' });
    }

    var query = {
      page: nextPage,
      size: this.data.size
    };
    if (this.data.selectedTags.length > 0) {
      query.tags = this.data.selectedTags.join(',');
    }
    if (this.data.datePreset && this.data.datePreset !== 'all') {
      query.datePreset = this.data.datePreset;
    }
    if (this.data.startDate) {
      query.dateFrom = this.data.startDate;
    }
    if (this.data.endDate) {
      query.dateTo = this.data.endDate;
    }
    if (this.data.semanticQuery) {
      query.q = this.data.semanticQuery;
    }

    return api.getPosts(query).then(function (res) {
      var incoming = (res && Array.isArray(res.list)) ? res.list : [];
      var merged = append ? self.data.posts.concat(incoming) : incoming;
      var cols = splitColumns(merged);
      self.setData({
        loading: false,
        loadingMore: false,
        _hasLoadedOnce: true,
        posts: merged,
        leftList: cols.leftList,
        rightList: cols.rightList,
        page: (res && res.page) || nextPage,
        total: (res && res.total !== undefined) ? res.total : merged.length,
        hasMore: Boolean(res && res.hasMore),
        searchMode: (res && res.searchMode) || ''
      });
      self.syncFilterStateSummary();
      return res;
    }).catch(function (err) {
      self.setData({
        loading: false,
        loadingMore: false,
        errorMsg: (err && err.message) || '动态加载失败，请稍后重试'
      });
      return null;
    });
  },

  onRetryLoad: function () {
    return this.loadPosts({ append: false });
  },

  onLoadMore: function () {
    if (this.data.hasMore && !this.data.loadingMore) {
      return this.loadPosts({ append: true });
    }
    return Promise.resolve();
  },

  onSemanticInput: function (e) {
    this.setData({ semanticInput: (e.detail && e.detail.value) || '' });
  },

  onSemanticConfirm: function () {
    var q = String(this.data.semanticInput || '').trim();
    this.setData({ semanticQuery: q });
    this.syncFilterStateSummary();
    return this.loadPosts({ append: false });
  },

  onClearSemantic: function () {
    this.setData({ semanticInput: '', semanticQuery: '', searchMode: '' });
    this.syncFilterStateSummary();
    return this.loadPosts({ append: false });
  },

  onSelectAllTags: function () {
    this.setData({ selectedTags: [] });
    this.syncFilterStateSummary();
    return this.loadPosts({ append: false });
  },

  onToggleTagChip: function (e) {
    var tag = e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.tag;
    if (!tag) return Promise.resolve();
    var next = this.data.selectedTags.slice();
    var idx = next.indexOf(tag);
    if (idx === -1) {
      next.push(tag);
    } else {
      next.splice(idx, 1);
    }
    this.setData({ selectedTags: next });
    this.syncFilterStateSummary();
    return this.loadPosts({ append: false });
  },

  onOpenFilterSheet: function () {
    this.setData({ showFilterSheet: true });
  },

  onCloseFilterSheet: function () {
    this.setData({ showFilterSheet: false });
  },

  onApplyFilter: function (e) {
    var d = (e && e.detail) || {};
    this.setData({
      selectedTags: Array.isArray(d.tags) ? d.tags.slice() : [],
      datePreset: d.datePreset || 'all',
      startDate: d.startDate || '',
      endDate: d.endDate || '',
      showFilterSheet: false
    });
    this.syncFilterStateSummary();
    return this.loadPosts({ append: false });
  },

  onResetFilter: function () {
    this.setData({
      selectedTags: [],
      datePreset: 'all',
      startDate: '',
      endDate: ''
    });
    this.syncFilterStateSummary();
    return this.loadPosts({ append: false });
  },

  onResetAllFilters: function () {
    this.setData({
      selectedTags: [],
      datePreset: 'all',
      startDate: '',
      endDate: '',
      semanticInput: '',
      semanticQuery: '',
      searchMode: '',
      showFilterSheet: false
    });
    this.syncFilterStateSummary();
    return this.loadPosts({ append: false });
  },

  patchPost: function (postId, patch) {
    var updated = this.data.posts.map(function (p) {
      return p.id === postId ? Object.assign({}, p, patch) : p;
    });
    var cols = splitColumns(updated);
    this.setData({
      posts: updated,
      leftList: cols.leftList,
      rightList: cols.rightList
    });
  },

  onToggleLike: function (e) {
    var self = this;
    var postId = e && e.detail && e.detail.postId;
    if (!postId) return Promise.resolve();
    var target = null;
    for (var i = 0; i < this.data.posts.length; i += 1) {
      if (this.data.posts[i].id === postId) {
        target = this.data.posts[i];
        break;
      }
    }
    if (!target) return Promise.resolve();

    var nextLiked = !target.isLiked;
    var nextCount = Math.max(0, (Number(target.likeCount) || 0) + (nextLiked ? 1 : -1));
    this.patchPost(postId, { isLiked: nextLiked, likeCount: nextCount });

    var req = nextLiked ? api.likePost(postId) : api.unlikePost(postId);
    return req.then(function (res) {
      if (res) {
        self.patchPost(postId, {
          isLiked: Boolean(res.isLiked),
          likeCount: Number(res.likeCount) || 0
        });
      }
      return res;
    }).catch(function () {
      self.patchPost(postId, {
        isLiked: Boolean(target.isLiked),
        likeCount: Number(target.likeCount) || 0
      });
    });
  },

  onOpenRateSheet: function (e) {
    var post = (e && e.detail && e.detail.post) || {};
    this.setData({
      showRateSheet: true,
      rateSheet: {
        postId: post.id || '',
        postExcerpt: post.content || '',
        avgRating: Number(post.avgRating) || 0,
        ratingCount: Number(post.ratingCount) || 0,
        myScore: Number(post.myScore) || 0
      }
    });
  },

  onCloseRateSheet: function () {
    this.setData({ showRateSheet: false });
  },

  onConfirmRate: function (e) {
    var self = this;
    var detail = (e && e.detail) || {};
    if (!detail.postId || !detail.score) return Promise.resolve();
    return api.ratePost(detail.postId, detail.score).then(function (res) {
      self.patchPost(detail.postId, {
        avgRating: res.avgRating,
        ratingCount: res.ratingCount,
        myScore: res.myScore
      });
      self.setData({ showRateSheet: false });
      if (typeof wx !== 'undefined' && typeof wx.showToast === 'function') {
        wx.showToast({ title: '评分已保存', icon: 'success' });
      }
      return res;
    }).catch(function (err) {
      if (typeof wx !== 'undefined' && typeof wx.showToast === 'function') {
        wx.showToast({ title: (err && err.message) || '评分失败', icon: 'none' });
      }
    });
  },

  onCardTap: function (e) {
    var postId = e && e.detail && e.detail.postId;
    if (!postId) return;
    if (typeof wx !== 'undefined' && typeof wx.navigateTo === 'function') {
      wx.navigateTo({ url: '/pages/detail/index?id=' + encodeURIComponent(postId) });
    }
  },

  onAuthorTap: function (e) {
    var authorId = e && e.detail && e.detail.authorId;
    if (!authorId) return;
    if (typeof wx !== 'undefined' && typeof wx.navigateTo === 'function') {
      wx.navigateTo({ url: '/pages/classmate/index?authorId=' + encodeURIComponent(authorId) });
    }
  },

  onGoPublish: function () {
    if (typeof wx !== 'undefined' && typeof wx.navigateTo === 'function') {
      wx.navigateTo({ url: '/pages/publish/index' });
    }
  },

  onOpenDetail: function (e) {
    var postId = (e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.postId) || 'p1';
    if (typeof wx !== 'undefined' && typeof wx.navigateTo === 'function') {
      wx.navigateTo({ url: '/pages/detail/index?id=' + encodeURIComponent(postId) });
    }
  },

  onGoProfile: function () {
    if (typeof wx !== 'undefined' && typeof wx.switchTab === 'function') {
      wx.switchTab({ url: '/pages/profile/index' });
    }
  }
};

if (typeof Page === 'function') {
  Page(pageConfig);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = pageConfig;
}
