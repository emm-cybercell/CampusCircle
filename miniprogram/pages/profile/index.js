'use strict';

var env = require('../../config/env');
var api = require('../../services/api');
var auth = require('../../utils/auth');
var theme = require('../../utils/theme');
var validator = require('../../utils/validator');

function getSafeApp() {
  return typeof getApp === 'function' ? getApp() : null;
}

var INTERACTION_TABS = [
  { key: 'liked', label: '我赞过的' },
  { key: 'favorited', label: '我收藏的' },
  { key: 'commented', label: '我评论的' }
];

var pageConfig = {
  data: {
    isDark: false,
    user: null,
    useMock: true,
    followerCount: 0,
    followingCount: 0,
    interactionTabs: INTERACTION_TABS,
    interactionTab: 'liked',
    interactions: [],
    interactionCounts: {
      liked: 0,
      favorited: 0,
      commented: 0
    },
    interactionsLoading: false,
    presetAvatars: [],
    pendingAvatar: '',
    nicknameDraft: '',
    bioDraft: '',
    profileError: '',
    avatarLoading: false,
    savingProfile: false,
    aiTimeoutSimulated: false,
    showPwdSheet: false,
    oldPassword: '',
    newPassword: '',
    confirmPassword: '',
    pwdError: '',
    pwdSaving: false
  },

  onLoad: function () {
    theme.applyPageTheme(this, { selected: 3 });
  },

  onShow: function () {
    var app = getSafeApp();
    if (app && typeof app.ensureAuth === 'function') {
      var res = app.ensureAuth();
      if (!res.ok) return;
    }
    this.syncThemeAndTabBar();
    this.syncProfileState();
  },

  syncThemeAndTabBar: function () {
    var self = this;
    var app = getSafeApp();
    var cachedUnread = (app && app.globalData && Number(app.globalData.unreadCount)) || 0;
    theme.applyPageTheme(this, { selected: 3, unreadCount: cachedUnread });
    if (typeof api.getUnreadSummary === 'function') {
      api.getUnreadSummary().then(function (sum) {
        var totalUnread = (sum && Number(sum.totalUnread)) || 0;
        if (app && app.globalData) {
          app.globalData.unreadCount = totalUnread;
        }
        theme.applyPageTheme(self, { selected: 3, unreadCount: totalUnread });
      }).catch(function () {});
    }
  },

  syncProfileState: function () {
    var self = this;
    var app = getSafeApp();
    var user = (app && app.globalData && app.globalData.user) || auth.getCurrentUser();
    this.setData({
      user: user,
      useMock: env.isMockMode(),
      nicknameDraft: (user && (user.nickname || user.name)) || '',
      bioDraft: (user && user.bio) || '',
      pendingAvatar: (user && (user.avatarUrl || user.avatar)) || '',
      profileError: ''
    });

    api.getPresetAvatars().then(function (avatars) {
      self.setData({ presetAvatars: avatars || [] });
    }).catch(function () {});

    api.getAiTimeoutSimulated().then(function (flag) {
      self.setData({ aiTimeoutSimulated: Boolean(flag) });
    }).catch(function () {});

    if (typeof api.getFollowList === 'function') {
      api.getFollowList('me', 'followers').then(function (res) {
        if (res) {
          self.setData({
            followerCount: Number(res.followersCount) || 0,
            followingCount: Number(res.followingCount) || 0
          });
        }
      }).catch(function () {});
    }

    this.loadInteractions(this.data.interactionTab);
  },

  loadInteractions: function (type) {
    var self = this;
    var targetType = type || this.data.interactionTab || 'liked';
    if (typeof api.getMyInteractions !== 'function') {
      return Promise.resolve();
    }
    this.setData({ interactionsLoading: true });
    return api.getMyInteractions(targetType).then(function (res) {
      var list = (res && Array.isArray(res.list)) ? res.list : [];
      var counts = (res && res.counts) || { liked: 0, favorited: 0, commented: 0 };
      self.setData({
        interactionsLoading: false,
        interactionTab: targetType,
        interactions: list,
        interactionCounts: counts
      });
      return res;
    }).catch(function () {
      self.setData({ interactionsLoading: false });
      return null;
    });
  },

  onSelectInteractionTab: function (e) {
    var key = (e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.key) || 'liked';
    if (key === this.data.interactionTab) return Promise.resolve();
    this.setData({ interactionTab: key });
    return this.loadInteractions(key);
  },

  onOpenInteractionPost: function (e) {
    var postId = e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.postId;
    if (!postId) return;
    if (typeof wx !== 'undefined' && typeof wx.navigateTo === 'function') {
      wx.navigateTo({ url: '/pages/detail/index?id=' + encodeURIComponent(postId) });
    }
  },

  onOpenFollows: function (e) {
    var sub = (e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.sub) || 'followers';
    var followTab = sub === 'followers' ? 'followers' : 'following';
    var app = getSafeApp();
    if (app && app.globalData) {
      app.globalData.pendingMessagesTab = {
        activeTab: 'follows',
        followTab: followTab
      };
    }
    if (typeof wx !== 'undefined' && typeof wx.switchTab === 'function') {
      wx.switchTab({
        url: '/pages/messages/index',
        fail: function () {
          if (typeof wx.navigateTo === 'function') {
            wx.navigateTo({ url: '/pages/messages/index?tab=follows&sub=' + encodeURIComponent(followTab) });
          }
        }
      });
    } else if (typeof wx !== 'undefined' && typeof wx.navigateTo === 'function') {
      wx.navigateTo({ url: '/pages/messages/index?tab=follows&sub=' + encodeURIComponent(followTab) });
    }
  },

  onToggleDarkMode: function (e) {
    var hasDetailVal = e && e.detail && typeof e.detail.value === 'boolean';
    var nextMode = hasDetailVal
      ? (e.detail.value ? 'dark' : 'light')
      : (theme.isDark() ? 'light' : 'dark');
    theme.setTheme(nextMode);
    var app = getSafeApp();
    var unread = (app && app.globalData && Number(app.globalData.unreadCount)) || 0;
    theme.applyPageTheme(this, { selected: 3, unreadCount: unread });
    return nextMode;
  },

  noop: function () {},

  onNicknameInput: function (e) {
    this.setData({ nicknameDraft: (e.detail && e.detail.value) || '', profileError: '' });
  },

  onBioInput: function (e) {
    this.setData({ bioDraft: (e.detail && e.detail.value) || '', profileError: '' });
  },

  onSelectPresetAvatar: function (e) {
    var uri = e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.uri;
    if (uri) {
      this.setData({ pendingAvatar: uri, profileError: '' });
    }
  },

  handlePickedAvatarFile: function (fileObj) {
    var self = this;
    var check = validator.validateAvatarFile(fileObj);
    if (!check.valid) {
      this.setData({ profileError: check.message });
      return Promise.resolve({ ok: false, message: check.message });
    }
    this.setData({ avatarLoading: true, profileError: '' });
    return api.uploadAvatar(fileObj).then(function (res) {
      var nextAvatar = (res && res.avatarUrl) || '';
      var app = getSafeApp();
      var updatedUser = res && res.user;
      if (app && updatedUser && typeof app.updateCurrentUser === 'function') {
        app.updateCurrentUser(updatedUser);
      }
      self.setData({
        avatarLoading: false,
        pendingAvatar: nextAvatar || self.data.pendingAvatar,
        user: updatedUser || auth.getCurrentUser()
      });
      if (typeof wx !== 'undefined' && typeof wx.showToast === 'function') {
        wx.showToast({ title: '头像已更新', icon: 'success' });
      }
      return { ok: true, avatarUrl: nextAvatar };
    }).catch(function (err) {
      self.setData({
        avatarLoading: false,
        profileError: (err && err.message) || '头像上传失败'
      });
      return { ok: false, message: (err && err.message) || '头像上传失败' };
    });
  },

  onChooseAvatar: function () {
    var self = this;
    if (typeof wx === 'undefined') return;
    if (typeof wx.chooseMedia === 'function') {
      wx.chooseMedia({
        count: 1,
        mediaType: ['image'],
        sourceType: ['album', 'camera'],
        success: function (res) {
          var f = res && res.tempFiles && res.tempFiles[0];
          if (f) {
            self.handlePickedAvatarFile(f);
          }
        }
      });
      return;
    }
    if (typeof wx.chooseImage === 'function') {
      wx.chooseImage({
        count: 1,
        sourceType: ['album', 'camera'],
        success: function (res) {
          var f = (res && res.tempFiles && res.tempFiles[0]) ||
            (res && res.tempFilePaths && res.tempFilePaths[0] ? { path: res.tempFilePaths[0], size: 0 } : null);
          if (f) {
            self.handlePickedAvatarFile(f);
          }
        }
      });
    }
  },

  onSaveProfile: function () {
    var self = this;
    if (this.data.savingProfile) return;

    var check = validator.validateProfile({
      nickname: this.data.nicknameDraft,
      bio: this.data.bioDraft
    });
    if (!check.valid) {
      this.setData({ profileError: check.message });
      return Promise.resolve();
    }

    this.setData({ savingProfile: true, profileError: '' });
    return api.updateProfile({
      nickname: check.nickname,
      bio: check.bio,
      avatarUrl: this.data.pendingAvatar
    }).then(function (updated) {
      var app = getSafeApp();
      if (app && typeof app.updateCurrentUser === 'function') {
        app.updateCurrentUser(updated);
      }
      self.setData({
        savingProfile: false,
        user: updated
      });
      if (typeof wx !== 'undefined' && typeof wx.showToast === 'function') {
        wx.showToast({ title: '个人资料已更新', icon: 'success' });
      }
      return updated;
    }).catch(function (err) {
      self.setData({
        savingProfile: false,
        profileError: (err && err.message) || '保存失败'
      });
    });
  },

  onOpenPwdSheet: function () {
    this.setData({
      showPwdSheet: true,
      oldPassword: '',
      newPassword: '',
      confirmPassword: '',
      pwdError: ''
    });
  },

  onClosePwdSheet: function () {
    this.setData({ showPwdSheet: false, pwdError: '' });
  },

  onOldPwdInput: function (e) {
    this.setData({ oldPassword: (e.detail && e.detail.value) || '', pwdError: '' });
  },

  onNewPwdInput: function (e) {
    this.setData({ newPassword: (e.detail && e.detail.value) || '', pwdError: '' });
  },

  onConfirmPwdInput: function (e) {
    this.setData({ confirmPassword: (e.detail && e.detail.value) || '', pwdError: '' });
  },

  onSubmitPwdChange: function () {
    var self = this;
    if (this.data.pwdSaving) return;

    var check = validator.validatePasswordChange(
      this.data.oldPassword,
      this.data.newPassword,
      this.data.confirmPassword
    );
    if (!check.valid) {
      this.setData({ pwdError: check.message });
      return Promise.resolve();
    }

    this.setData({ pwdSaving: true, pwdError: '' });
    return api.changePassword({
      oldPassword: this.data.oldPassword,
      newPassword: this.data.newPassword,
      confirmPassword: this.data.confirmPassword
    }).then(function (data) {
      var app = getSafeApp();
      if (app && typeof app.setSession === 'function' && data && data.accessToken) {
        app.setSession(data);
      }
      self.setData({
        pwdSaving: false,
        showPwdSheet: false,
        oldPassword: '',
        newPassword: '',
        confirmPassword: ''
      });
      if (typeof wx !== 'undefined' && typeof wx.showToast === 'function') {
        wx.showToast({ title: '密码已修改', icon: 'success' });
      }
      return data;
    }).catch(function (err) {
      self.setData({
        pwdSaving: false,
        pwdError: (err && err.message) || '修改密码失败'
      });
    });
  },

  onToggleAiTimeout: function (e) {
    var self = this;
    var enabled = Boolean(e && e.detail && e.detail.value);
    return api.setAiTimeoutSimulated(enabled).then(function (flag) {
      var app = getSafeApp();
      if (app && app.globalData) {
        app.globalData.aiTimeoutSimulated = Boolean(flag);
      }
      self.setData({ aiTimeoutSimulated: Boolean(flag) });
      return flag;
    });
  },

  performResetDemoData: function () {
    var self = this;
    return api.resetDemoData().then(function (res) {
      var app = getSafeApp();
      if (app) {
        if (res && res.session) {
          app.setSession(res.session);
        } else {
          app.bootstrapSession();
        }
        app.globalData.feedNeedsRefresh = true;
      }
      self.syncProfileState();
      if (typeof wx !== 'undefined') {
        if (typeof wx.showToast === 'function') {
          wx.showToast({ title: '本地数据已恢复', icon: 'success' });
        }
        if (typeof wx.switchTab === 'function') {
          wx.switchTab({ url: '/pages/feed/index' });
        }
      }
      return res;
    }).catch(function (err) {
      if (typeof wx !== 'undefined' && typeof wx.showToast === 'function') {
        wx.showToast({ title: (err && err.message) || '恢复初始数据失败', icon: 'none' });
      }
    });
  },

  onResetDemoData: function () {
    var self = this;
    if (typeof wx !== 'undefined' && typeof wx.showModal === 'function') {
      wx.showModal({
        title: '恢复初始数据',
        content: '将清空本地发布、评论与评分修改并恢复初始内容，确认继续？',
        success: function (res) {
          if (res && res.confirm) {
            self.performResetDemoData();
          }
        }
      });
      return;
    }
    return this.performResetDemoData();
  },

  onLogout: function () {
    var app = getSafeApp();
    if (app && typeof app.clearSession === 'function') {
      app.clearSession();
    } else {
      api.logout();
    }
    if (typeof wx !== 'undefined' && typeof wx.reLaunch === 'function') {
      wx.reLaunch({ url: '/pages/login/index' });
    }
  }
};

if (typeof Page === 'function') {
  Page(pageConfig);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = pageConfig;
}
