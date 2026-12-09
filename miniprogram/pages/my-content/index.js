'use strict';

var env = require('../../config/env');
var api = require('../../services/api');
var validator = require('../../utils/validator');

function getSafeApp() {
  return typeof getApp === 'function' ? getApp() : null;
}

var STATUS_TABS = [
  { key: 'ALL', label: '全部' },
  { key: 'AUTO_PASS', label: '已发布' },
  { key: 'PENDING_REVIEW', label: '待复核' },
  { key: 'REJECTED', label: '未通过' },
  { key: 'APPEAL_PENDING', label: '申诉中' },
  { key: 'DELETED', label: '回收站' }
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
    noticeLine = '已软删除（' + (p.deletedAt || '已留痕') + '），公共信息流不可见';
  } else if (p.appealStatus === 'PENDING') {
    noticeLine = '申诉复核中：' + (p.appealReason || '已提交管理员复核');
  } else if (p.appealReply) {
    noticeLine = '复核反馈：' + p.appealReply;
  } else if (p.moderationStatus !== 'AUTO_PASS' && p.riskReason) {
    noticeLine = p.riskReason;
  } else if (p.mediaType === 'VIDEO' && p.transcodeStatus && p.transcodeStatus !== 'READY') {
    noticeLine = p.transcodeStatus === 'FAILED' ? '视频转码失败，可进入详情重试' : '视频异步转码中（5–15s）';
  }

  var canEdit = !p.isDeleted && p.moderationStatus !== 'REJECTED' && p.appealStatus !== 'PENDING';
  var canAppeal = !p.isDeleted &&
    (p.moderationStatus === 'REJECTED' || p.moderationStatus === 'PENDING_REVIEW') &&
    p.appealStatus !== 'PENDING' &&
    (Number(p.appealCount) || 0) < 2;

  p.thumbUrl = thumbUrl;
  p.avgRatingText = ratingCount > 0 && avgRating > 0 ? avgRating.toFixed(1) : '暂无';
  p.noticeLine = noticeLine;
  p.canEdit = canEdit;
  p.canAppeal = canAppeal;
  p.canDemoSettle = Boolean(isMockMode && !p.isDeleted && p.moderationStatus === 'PENDING_MOD');
  p.canDemoApproveAppeal = Boolean(isMockMode && !p.isDeleted && p.appealStatus === 'PENDING');
  return p;
}

var pageConfig = {
  data: {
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
    submittingAppeal: false
  },

  onShow: function () {
    var app = getSafeApp();
    if (app && typeof app.ensureAuth === 'function') {
      var res = app.ensureAuth();
      if (!res.ok) return;
    }
    this.setData({ isMockMode: env.isMockMode() });
    this.loadMyPosts();
  },

  noop: function () {},

  loadMyPosts: function () {
    var self = this;
    var isMock = env.isMockMode();
    this.setData({ loading: true, errorMsg: '', isMockMode: isMock });
    return api.getMyPosts({
      status: this.data.statusFilter,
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
    if (key === this.data.statusFilter) return;
    this.setData({ statusFilter: key });
    return this.loadMyPosts();
  },

  onGoPublish: function () {
    if (typeof wx !== 'undefined' && typeof wx.navigateTo === 'function') {
      wx.navigateTo({ url: '/pages/publish/index' });
    }
  },

  onOpenDetail: function (e) {
    var postId = e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.postId;
    if (!postId) return;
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
          wx.showToast({ title: '已移入回收站', icon: 'success' });
        }
        return self.loadMyPosts();
      });
    };

    if (typeof wx !== 'undefined' && typeof wx.showModal === 'function') {
      return new Promise(function (resolve) {
        wx.showModal({
          title: '确认软删除',
          content: '删除后公共信息流将不再展示该动态，但会在回收站保留审计留痕。',
          confirmColor: '#E11D48',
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
