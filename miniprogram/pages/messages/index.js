'use strict';

var api = require('../../services/api');
var auth = require('../../utils/auth');
var theme = require('../../utils/theme');

function getSafeApp() {
  return typeof getApp === 'function' ? getApp() : null;
}

var pageConfig = {
  data: {
    isDark: false,
    loading: true,
    errorMsg: '',
    activeTab: 'chat',
    followTab: 'followers',
    conversations: [],
    notifications: [],
    followers: [],
    following: [],
    unreadSummary: {
      unreadNotifications: 0,
      unreadMessages: 0,
      totalUnread: 0
    },
    markingRead: false,
    currentUserId: ''
  },

  onLoad: function (options) {
    var opts = options || {};
    var nextState = {};
    if (opts.tab && (opts.tab === 'chat' || opts.tab === 'notify' || opts.tab === 'follows')) {
      nextState.activeTab = opts.tab;
    }
    if (opts.sub && (opts.sub === 'followers' || opts.sub === 'following')) {
      nextState.followTab = opts.sub;
    }
    if (Object.keys(nextState).length > 0) {
      this.setData(nextState);
    }
    theme.applyPageTheme(this, { selected: 1 });
  },

  onShow: function () {
    var app = getSafeApp();
    if (app && typeof app.ensureAuth === 'function') {
      var res = app.ensureAuth();
      if (!res.ok) return;
    }
    var cur = auth.getCurrentUser();
    var cachedUnread = (app && app.globalData && Number(app.globalData.unreadCount)) || 0;
    var nextState = { currentUserId: (cur && cur.id) || '' };
    var pending = app && app.globalData && app.globalData.pendingMessagesTab;
    if (pending && typeof pending === 'object') {
      if (pending.activeTab === 'chat' || pending.activeTab === 'notify' || pending.activeTab === 'follows') {
        nextState.activeTab = pending.activeTab;
      }
      if (pending.followTab === 'followers' || pending.followTab === 'following') {
        nextState.followTab = pending.followTab;
      }
      app.globalData.pendingMessagesTab = null;
    }
    this.setData(nextState);
    theme.applyPageTheme(this, { selected: 1, unreadCount: cachedUnread });
    this.loadAllData();
  },

  onPullDownRefresh: function () {
    this.loadAllData().then(function () {
      if (typeof wx !== 'undefined' && typeof wx.stopPullDownRefresh === 'function') {
        wx.stopPullDownRefresh();
      }
    }).catch(function () {
      if (typeof wx !== 'undefined' && typeof wx.stopPullDownRefresh === 'function') {
        wx.stopPullDownRefresh();
      }
    });
  },

  syncUnreadBadge: function (summary) {
    var app = getSafeApp();
    var sum = summary || { unreadNotifications: 0, unreadMessages: 0, totalUnread: 0 };
    var total = Number(sum.totalUnread) || 0;
    if (app && app.globalData) {
      app.globalData.unreadCount = total;
    }
    this.setData({ unreadSummary: sum });
    theme.applyPageTheme(this, { selected: 1, unreadCount: total });
  },

  loadAllData: function () {
    var self = this;
    this.setData({ loading: true, errorMsg: '' });
    var safe = function (p, fallback) {
      return Promise.resolve(p).catch(function () { return fallback; });
    };
    return Promise.all([
      safe(api.getUnreadSummary(), { unreadNotifications: 0, unreadMessages: 0, totalUnread: 0 }),
      safe(api.getConversations(), { list: [] }),
      safe(api.getNotifications({ type: 'ALL' }), { list: [] }),
      safe(api.getFollowList('me', 'followers'), { list: [] }),
      safe(api.getFollowList('me', 'following'), { list: [] })
    ]).then(function (results) {
      var unread = results[0] || { unreadNotifications: 0, unreadMessages: 0, totalUnread: 0 };
      var convRes = results[1] || {};
      var notifRes = results[2] || {};
      var followersRes = results[3] || {};
      var followingRes = results[4] || {};

      self.setData({
        loading: false,
        conversations: Array.isArray(convRes.list) ? convRes.list : [],
        notifications: Array.isArray(notifRes.list) ? notifRes.list : [],
        followers: Array.isArray(followersRes.list) ? followersRes.list : [],
        following: Array.isArray(followingRes.list) ? followingRes.list : []
      });
      self.syncUnreadBadge(unread);
      return results;
    });
  },

  onRetry: function () {
    return this.loadAllData();
  },

  onSelectTab: function (e) {
    var tab = (e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.tab) || 'chat';
    if (tab !== this.data.activeTab) {
      this.setData({ activeTab: tab });
    }
  },

  onSelectFollowTab: function (e) {
    var sub = (e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.sub) || 'followers';
    if (sub !== this.data.followTab) {
      this.setData({ followTab: sub });
    }
  },

  onOpenChat: function (e) {
    var peerId = e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.peerId;
    if (!peerId) return;
    if (typeof wx !== 'undefined' && typeof wx.navigateTo === 'function') {
      wx.navigateTo({ url: '/pages/chat/index?peerId=' + encodeURIComponent(peerId) });
    }
  },

  onOpenClassmate: function (e) {
    var userId = e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.userId;
    if (!userId) return;
    if (typeof wx !== 'undefined' && typeof wx.navigateTo === 'function') {
      wx.navigateTo({ url: '/pages/classmate/index?authorId=' + encodeURIComponent(userId) });
    }
  },

  onTapNotification: function (e) {
    var self = this;
    var ds = (e && e.currentTarget && e.currentTarget.dataset) || {};
    var notifId = ds.id;
    var postId = ds.postId;
    var actorId = ds.actorId;

    var markPromise = Promise.resolve();
    if (notifId) {
      var list = this.data.notifications.map(function (n) {
        return n.id === notifId ? Object.assign({}, n, { isRead: true }) : n;
      });
      this.setData({ notifications: list });
      markPromise = api.markNotificationsRead([notifId]).then(function (res) {
        if (res && res.unread) {
          self.syncUnreadBadge(res.unread);
        }
        return res;
      }).catch(function () {});
    }

    return markPromise.then(function () {
      if (typeof wx !== 'undefined' && typeof wx.navigateTo === 'function') {
        if (postId) {
          wx.navigateTo({ url: '/pages/detail/index?id=' + encodeURIComponent(postId) });
        } else if (actorId) {
          wx.navigateTo({ url: '/pages/classmate/index?authorId=' + encodeURIComponent(actorId) });
        }
      }
    });
  },

  onMarkAllRead: function () {
    var self = this;
    if (this.data.markingRead) return Promise.resolve();
    this.setData({ markingRead: true });
    return api.markNotificationsRead([]).then(function (res) {
      var nextNotifs = self.data.notifications.map(function (n) {
        return Object.assign({}, n, { isRead: true });
      });
      self.setData({
        markingRead: false,
        notifications: nextNotifs
      });
      if (res && res.unread) {
        self.syncUnreadBadge(res.unread);
      } else {
        self.syncUnreadBadge({
          unreadNotifications: 0,
          unreadMessages: self.data.unreadSummary.unreadMessages || 0,
          totalUnread: self.data.unreadSummary.unreadMessages || 0
        });
      }
      if (typeof wx !== 'undefined' && typeof wx.showToast === 'function') {
        wx.showToast({ title: '通知已全部已读', icon: 'success' });
      }
      return res;
    }).catch(function () {
      self.setData({ markingRead: false });
    });
  },

  onToggleFollow: function (e) {
    var self = this;
    var ds = (e && e.currentTarget && e.currentTarget.dataset) || {};
    var userId = ds.userId;
    if (!userId || userId === this.data.currentUserId) return Promise.resolve();
    var currentlyFollowing = Boolean(ds.following);
    var req = currentlyFollowing ? api.unfollowUser(userId) : api.followUser(userId);
    return req.then(function (res) {
      var nextFollowing = res ? Boolean(res.isFollowing) : !currentlyFollowing;
      var updateList = function (arr) {
        return arr.map(function (u) {
          return u.id === userId ? Object.assign({}, u, { isFollowing: nextFollowing }) : u;
        });
      };
      self.setData({
        followers: updateList(self.data.followers),
        following: updateList(self.data.following)
      });
      if (typeof wx !== 'undefined' && typeof wx.showToast === 'function') {
        wx.showToast({ title: nextFollowing ? '已关注' : '已取消关注', icon: 'success' });
      }
      return api.getFollowList('me', 'following').then(function (fRes) {
        self.setData({
          following: (fRes && Array.isArray(fRes.list)) ? fRes.list : self.data.following
        });
        return res;
      });
    }).catch(function (err) {
      if (typeof wx !== 'undefined' && typeof wx.showToast === 'function') {
        wx.showToast({ title: (err && err.message) || '操作失败', icon: 'none' });
      }
    });
  }
};

if (typeof Page === 'function') {
  Page(pageConfig);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = pageConfig;
}
