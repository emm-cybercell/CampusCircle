'use strict';

var env = require('../../config/env');
var api = require('../../services/api');
var theme = require('../../utils/theme');
var validator = require('../../utils/validator');

function getSafeApp() {
  return typeof getApp === 'function' ? getApp() : null;
}

var STATUS_TABS = [
  { key: 'ALL', label: '全部' },
  { key: 'AUTO_PASS', label: '已发布' },
  { key: 'PRIVATE', label: '仅私密' },
  { key: 'PENDING_REVIEW', label: '待复核' },
  { key: 'REJECTED', label: '未通过' },
  { key: 'APPEAL_PENDING', label: '申诉中' },
  { key: 'DRAFT', label: '草稿箱' }
];

function decorateMyPost(raw, isMockMode) {
  var p = Object.assign({}, raw || {});
  var images = Array.isArray(p.images) ? p.images : [];
  var video = p.video || null;
  var thumbUrl = p.coverUrl || images[0] || (video && (video.posterUri || video.posterUrl || video.thumbUrl)) || '';
  var ratingCount = Number(p.ratingCount) || 0;
  var avgRating = Number(p.avgRating) || 0;

  var noticeLine = '';
  if (p.isDeleted) {
    noticeLine = '已删除（' + (p.deletedAt || '已移除') + '），其他同学不可见，可随时恢复';
  } else if (p.visibility === 'PRIVATE') {
    noticeLine = '当前仅自己可见，不会展示在发现页或同学主页';
  } else if (p.appealStatus === 'PENDING') {
    noticeLine = '申诉复核中：' + (p.appealReason || '已提交管理员复核');
  } else if (p.appealReply) {
    noticeLine = '复核反馈：' + p.appealReply;
  } else if (p.moderationStatus !== 'AUTO_PASS' && p.riskReason) {
    noticeLine = p.riskReason;
  } else if (p.mediaType === 'VIDEO' && p.transcodeStatus && p.transcodeStatus !== 'READY') {
    noticeLine = p.transcodeStatus === 'FAILED' ? '视频处理失败，请进入详情查看' : '视频处理中';
  }

  var canEdit = !p.isDeleted && p.moderationStatus !== 'REJECTED' && p.appealStatus !== 'PENDING';
  var canAppeal = !p.isDeleted &&
    (p.moderationStatus === 'REJECTED' || p.moderationStatus === 'PENDING_REVIEW') &&
    p.appealStatus !== 'PENDING' &&
    (Number(p.appealCount) || 0) < 2;
  var canToggleVisibility = !p.isDeleted && p.moderationStatus === 'AUTO_PASS';
  var pillStatus = p.status || '';
  if (!p.isDeleted && p.visibility === 'PRIVATE' && p.moderationStatus === 'AUTO_PASS') {
    pillStatus = 'PRIVATE';
  }

  p.isDraft = false;
  p.pillStatus = pillStatus;
  p.thumbUrl = thumbUrl;
  p.avgRatingText = ratingCount > 0 && avgRating > 0 ? avgRating.toFixed(1) : '暂无';
  p.noticeLine = noticeLine;
  p.canEdit = canEdit;
  p.canAppeal = canAppeal;
  p.canRestore = Boolean(p.isDeleted);
  p.canToggleVisibility = canToggleVisibility;
  p.canDemoSettle = Boolean(isMockMode && !p.isDeleted && p.moderationStatus === 'PENDING_MOD');
  p.canDemoApproveAppeal = Boolean(isMockMode && !p.isDeleted && p.appealStatus === 'PENDING');
  return p;
}

function decorateDraft(raw) {
  var d = Object.assign({}, raw || {});
  var images = Array.isArray(d.images) ? d.images : [];
  var video = d.video || null;
  var thumbUrl = d.coverUrl || images[0] || (video && (video.posterUri || video.thumbUrl)) || '';
  return Object.assign({}, d, {
    isDraft: true,
    status: 'DRAFT',
    pillStatus: 'DRAFT',
    moderationStatus: 'DRAFT',
    appealStatus: 'NONE',
    isDeleted: false,
    thumbUrl: thumbUrl,
    createdDate: (d.updatedAt || '').slice(0, 10) || '草稿',
    noticeLine: '草稿已保存至云端草稿箱，支持继续编辑、发布或彻底删除'
  });
}

var pageConfig = {
  data: {
    isDark: false,
    statusTabs: STATUS_TABS,
    statusFilter: 'ALL',
    loading: true,
    errorMsg: '',
    posts: [],
    total: 0,
    isMockMode: true,
    showAppealSheet: false,
    appealTargetId: '',
    appealTargetRisk: '',
    appealReason: '',
    appealError: '',
    submittingAppeal: false,
    showDeleteModal: false,
    deleteTargetId: ''
  },

  onLoad: function () {
    theme.applyPageTheme(this, { selected: 2 });
  },

  onShow: function () {
    var app = getSafeApp();
    if (app && typeof app.ensureAuth === 'function') {
      var res = app.ensureAuth();
      if (!res.ok) return;
    }
    this.setData({ isMockMode: env.isMockMode() });
    this.syncThemeAndTabBar();
    this.loadMyPosts();
  },

  syncThemeAndTabBar: function () {
    var self = this;
    var app = getSafeApp();
    var cachedUnread = (app && app.globalData && Number(app.globalData.unreadCount)) || 0;
    theme.applyPageTheme(this, { selected: 2, unreadCount: cachedUnread });
    if (typeof api.getUnreadSummary === 'function') {
      api.getUnreadSummary().then(function (sum) {
        var totalUnread = (sum && Number(sum.totalUnread)) || 0;
        if (app && app.globalData) {
          app.globalData.unreadCount = totalUnread;
        }
        theme.applyPageTheme(self, { selected: 2, unreadCount: totalUnread });
      }).catch(function () {});
    }
  },

  noop: function () {},

  loadMyPosts: function () {
    var self = this;
    var isMock = env.isMockMode();
    var filter = this.data.statusFilter || 'ALL';
    this.setData({ loading: true, errorMsg: '', isMockMode: isMock });

    if (filter === 'DRAFT') {
      return api.getDrafts().then(function (res) {
        var rawDrafts = (res && Array.isArray(res.list)) ? res.list : [];
        var decorated = rawDrafts.map(decorateDraft);
        self.setData({
          loading: false,
          posts: decorated,
          total: (res && res.total !== undefined) ? res.total : decorated.length
        });
        return res;
      }).catch(function (err) {
        self.setData({
          loading: false,
          errorMsg: (err && err.message) || '加载草稿箱失败'
        });
        return null;
      });
    }

    return api.getMyPosts({
      status: filter,
      page: 1,
      size: 50
    }).then(function (res) {
      var rawList = (res && Array.isArray(res.list)) ? res.list : [];
      var decorated = rawList.map(function (item) {
        return decorateMyPost(item, isMock);
      });
      self.setData({
        loading: false,
        posts: decorated,
        total: (res && res.total !== undefined) ? res.total : decorated.length
      });
      return res;
    }).catch(function (err) {
      self.setData({
        loading: false,
        errorMsg: (err && err.message) || '加载我的内容失败'
      });
      return null;
    });
  },

  onRetry: function () {
    return this.loadMyPosts();
  },

  onSelectStatus: function (e) {
    var key = (e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.key) || 'ALL';
    if (key === this.data.statusFilter) return Promise.resolve();
    this.setData({ statusFilter: key });
    return this.loadMyPosts();
  },

  onGoPublish: function () {
    if (typeof wx !== 'undefined' && typeof wx.navigateTo === 'function') {
      wx.navigateTo({ url: '/pages/publish/index' });
    }
  },

  onOpenDetail: function (e) {
    var ds = (e && e.currentTarget && e.currentTarget.dataset) || {};
    var postId = ds.postId;
    if (!postId) return;
    if (ds.isDraft) {
      if (typeof wx !== 'undefined' && typeof wx.navigateTo === 'function') {
        wx.navigateTo({ url: '/pages/publish/index?draftId=' + encodeURIComponent(postId) });
      }
      return;
    }
    if (typeof wx !== 'undefined' && typeof wx.navigateTo === 'function') {
      wx.navigateTo({ url: '/pages/detail/index?id=' + encodeURIComponent(postId) });
    }
  },

  onEditPost: function (e) {
    var postId = e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.postId;
    if (!postId) return;
    if (typeof wx !== 'undefined' && typeof wx.navigateTo === 'function') {
      wx.navigateTo({ url: '/pages/publish/index?editId=' + encodeURIComponent(postId) });
    }
  },

  onToggleVisibility: function (e) {
    var self = this;
    var ds = (e && e.currentTarget && e.currentTarget.dataset) || {};
    var postId = ds.postId;
    if (!postId) return Promise.resolve();
    var currentVis = String(ds.visibility || 'PUBLIC').toUpperCase();
    var nextVis = currentVis === 'PRIVATE' ? 'PUBLIC' : 'PRIVATE';
    return api.setPostVisibility(postId, nextVis).then(function (res) {
      var app = getSafeApp();
      if (app && app.globalData) {
        app.globalData.feedNeedsRefresh = true;
      }
      if (typeof wx !== 'undefined' && typeof wx.showToast === 'function') {
        wx.showToast({
          title: nextVis === 'PRIVATE' ? '已设为仅私密' : '已设为公开',
          icon: 'success'
        });
      }
      return self.loadMyPosts().then(function () {
        return res;
      });
    }).catch(function (err) {
      if (typeof wx !== 'undefined' && typeof wx.showToast === 'function') {
        wx.showToast({ title: (err && err.message) || '切换可见状态失败', icon: 'none' });
      }
    });
  },

  onRestorePost: function (e) {
    var self = this;
    var postId = e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.postId;
    if (!postId) return Promise.resolve();
    return api.restorePost(postId).then(function (res) {
      var app = getSafeApp();
      if (app && app.globalData) {
        app.globalData.feedNeedsRefresh = true;
      }
      if (typeof wx !== 'undefined' && typeof wx.showToast === 'function') {
        wx.showToast({ title: '已恢复动态', icon: 'success' });
      }
      return self.loadMyPosts().then(function () {
        return res;
      });
    }).catch(function (err) {
      if (typeof wx !== 'undefined' && typeof wx.showToast === 'function') {
        wx.showToast({ title: (err && err.message) || '恢复失败', icon: 'none' });
      }
    });
  },

  onContinueDraft: function (e) {
    var draftId = e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.draftId;
    if (!draftId) return;
    if (typeof wx !== 'undefined' && typeof wx.navigateTo === 'function') {
      wx.navigateTo({ url: '/pages/publish/index?draftId=' + encodeURIComponent(draftId) });
    }
  },

  onPublishDraft: function (e) {
    var self = this;
    var draftId = e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.draftId;
    if (!draftId) return Promise.resolve();
    return api.publishDraft(draftId).then(function (res) {
      var app = getSafeApp();
      if (app && app.globalData) {
        app.globalData.feedNeedsRefresh = true;
      }
      if (typeof wx !== 'undefined' && typeof wx.showToast === 'function') {
        wx.showToast({ title: '草稿已发布', icon: 'success' });
      }
      return self.loadMyPosts().then(function () {
        return res;
      });
    }).catch(function (err) {
      if (typeof wx !== 'undefined' && typeof wx.showToast === 'function') {
        wx.showToast({ title: (err && err.message) || '发布草稿失败', icon: 'none' });
      }
    });
  },

  onDeleteDraft: function (e) {
    var self = this;
    var draftId = e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.draftId;
    if (!draftId) return Promise.resolve();
    var doRemove = function () {
      return api.deleteDraft(draftId).then(function (res) {
        if (typeof wx !== 'undefined' && typeof wx.showToast === 'function') {
          wx.showToast({ title: '草稿已彻底删除', icon: 'success' });
        }
        return self.loadMyPosts().then(function () {
          return res;
        });
      }).catch(function (err) {
        if (typeof wx !== 'undefined' && typeof wx.showToast === 'function') {
          wx.showToast({ title: (err && err.message) || '删除草稿失败', icon: 'none' });
        }
      });
    };
    if (typeof wx !== 'undefined' && typeof wx.showModal === 'function') {
      return new Promise(function (resolve) {
        wx.showModal({
          title: '确认彻底删除',
          content: '确认彻底删除这份草稿吗？删除后无法恢复。',
          confirmColor: '#FF3B30',
          success: function (res) {
            if (res && res.confirm) {
              doRemove().then(resolve).catch(resolve);
            } else {
              resolve();
            }
          }
        });
      });
    }
    return doRemove();
  },

  onDeletePost: function (e) {
    var self = this;
    var postId = e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.postId;
    if (!postId) return Promise.resolve();

    var doDelete = function () {
      return api.deletePost(postId).then(function () {
        var app = getSafeApp();
        if (app && app.globalData) {
          app.globalData.feedNeedsRefresh = true;
        }
        if (typeof wx !== 'undefined' && typeof wx.showToast === 'function') {
          wx.showToast({ title: '已移回草稿箱', icon: 'success' });
        }
        return self.loadMyPosts();
      });
    };

    if (typeof wx !== 'undefined' && typeof wx.showModal === 'function') {
      return new Promise(function (resolve) {
        wx.showModal({
          title: '确认删除',
          content: '删除后该动态将下架并自动放回草稿箱，可在草稿箱继续编辑或彻底删除，确认吗？',
          confirmColor: '#FF3B30',
          success: function (res) {
            if (res && res.confirm) {
              doDelete().then(resolve).catch(resolve);
            } else {
              resolve();
            }
          }
        });
      });
    }
    return doDelete();
  },

  onCancelDeleteModal: function () {
    this.setData({ showDeleteModal: false, deleteTargetId: '' });
  },

  onConfirmDeleteModal: function () {
    var self = this;
    var postId = this.data.deleteTargetId;
    this.setData({ showDeleteModal: false, deleteTargetId: '' });
    if (!postId) return Promise.resolve();
    return api.deletePost(postId).then(function () {
      var app = getSafeApp();
      if (app && app.globalData) {
        app.globalData.feedNeedsRefresh = true;
      }
      if (typeof wx !== 'undefined' && typeof wx.showToast === 'function') {
        wx.showToast({ title: '已移回草稿箱', icon: 'success' });
      }
      return self.loadMyPosts();
    });
  },

  onOpenAppealSheet: function (e) {
    var postId = e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.postId;
    if (!postId) return;
    var target = null;
    for (var i = 0; i < this.data.posts.length; i += 1) {
      if (this.data.posts[i].id === postId) {
        target = this.data.posts[i];
        break;
      }
    }
    this.setData({
      showAppealSheet: true,
      appealTargetId: postId,
      appealTargetRisk: (target && target.riskReason) || '',
      appealReason: '',
      appealError: ''
    });
  },

  onCloseAppealSheet: function () {
    this.setData({ showAppealSheet: false, appealError: '' });
  },

  onAppealInput: function (e) {
    this.setData({
      appealReason: (e.detail && e.detail.value) || '',
      appealError: ''
    });
  },

  onSubmitAppeal: function () {
    var self = this;
    if (!this.data.appealTargetId || this.data.submittingAppeal) return Promise.resolve();
    var trimmedReason = String(this.data.appealReason || '').trim();
    var check = validator.validateAppealReason(trimmedReason);
    if (!check.valid) {
      this.setData({ appealError: check.message });
      return Promise.resolve({ ok: false, message: check.message });
    }
    this.setData({ submittingAppeal: true, appealError: '' });
    return api.appealPost(this.data.appealTargetId, { reason: trimmedReason }).then(function (res) {
      self.setData({
        submittingAppeal: false,
        showAppealSheet: false,
        appealReason: ''
      });
      if (typeof wx !== 'undefined' && typeof wx.showToast === 'function') {
        wx.showToast({ title: '申诉已提交', icon: 'success' });
      }
      return self.loadMyPosts().then(function () {
        return { ok: true, data: res };
      });
    }).catch(function (err) {
      self.setData({
        submittingAppeal: false,
        appealError: (err && err.message) || '提交申诉失败'
      });
      return { ok: false, message: (err && err.message) || '提交申诉失败' };
    });
  },

  onDemoSettleModeration: function (e) {
    var self = this;
    var postId = e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.postId;
    if (!postId) return Promise.resolve();
    return api.demoAdvanceModeration(postId).then(function () {
      var app = getSafeApp();
      if (app && app.globalData) {
        app.globalData.feedNeedsRefresh = true;
      }
      return self.loadMyPosts();
    });
  },

  onDemoApproveAppeal: function (e) {
    var self = this;
    var postId = e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.postId;
    if (!postId) return Promise.resolve();
    return api.demoSimulateAdminAppealDecision(postId, true, '管理员复核通过，已恢复发布').then(function () {
      var app = getSafeApp();
      if (app && app.globalData) {
        app.globalData.feedNeedsRefresh = true;
      }
      return self.loadMyPosts();
    });
  },

  onGoFeed: function () {
    if (typeof wx !== 'undefined' && typeof wx.switchTab === 'function') {
      wx.switchTab({ url: '/pages/feed/index' });
    }
  }
};

if (typeof Page === 'function') {
  Page(pageConfig);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = pageConfig;
}
