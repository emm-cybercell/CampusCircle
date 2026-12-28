'use strict';

var api = require('../../services/api');
var auth = require('../../utils/auth');
var theme = require('../../utils/theme');
var validator = require('../../utils/validator');

function getSafeApp() {
  return typeof getApp === 'function' ? getApp() : null;
}

var pageConfig = {
  data: {
    isDark: false,
    peerId: '',
    currentUserId: '',
    loading: true,
    errorMsg: '',
    peer: null,
    thread: null,
    messages: [],
    inputText: '',
    sendError: '',
    sending: false
  },

  onLoad: function (options) {
    var opts = options || {};
    var peerId = opts.peerId || opts.userId || opts.id || '';
    this.setData({ peerId: peerId });
    theme.applyPageTheme(this);
  },

  onShow: function () {
    var app = getSafeApp();
    if (app && typeof app.ensureAuth === 'function') {
      var res = app.ensureAuth();
      if (!res.ok) return;
    }
    var cur = auth.getCurrentUser();
    this.setData({ currentUserId: (cur && cur.id) || '' });
    theme.applyPageTheme(this);
    this.loadMessages();
  },

  onPullDownRefresh: function () {
    this.loadMessages().finally(function () {
      if (typeof wx !== 'undefined' && typeof wx.stopPullDownRefresh === 'function') {
        wx.stopPullDownRefresh();
      }
    });
  },

  loadMessages: function () {
    var self = this;
    var peerId = this.data.peerId;
    if (!peerId) {
      this.setData({ loading: false, errorMsg: '缺少对话对象参数' });
      return Promise.resolve(null);
    }
    this.setData({ loading: true, errorMsg: '' });
    return api.getConversationMessages(peerId).then(function (res) {
      var peer = (res && res.peer) || null;
      var thread = (res && res.thread) || null;
      var msgs = (res && Array.isArray(res.list)) ? res.list : [];
      var cur = auth.getCurrentUser();
      var myId = (cur && cur.id) || self.data.currentUserId || '';
      var decorated = msgs.map(function (m) {
        return Object.assign({}, m, { isSelf: m.senderId === myId });
      });
      var app = getSafeApp();
      if (app && app.globalData && res && res.unread) {
        app.globalData.unreadCount = Number(res.unread.totalUnread) || 0;
      }
      if (peer && peer.nickname && typeof wx !== 'undefined' && typeof wx.setNavigationBarTitle === 'function') {
        wx.setNavigationBarTitle({ title: peer.nickname });
      }
      self.setData({
        loading: false,
        currentUserId: myId,
        peer: peer,
        thread: thread,
        messages: decorated
      });
      return res;
    }).catch(function (err) {
      self.setData({
        loading: false,
        errorMsg: (err && err.message) || '加载私信会话失败'
      });
      return null;
    });
  },

  onRetry: function () {
    return this.loadMessages();
  },

  onInputChange: function (e) {
    this.setData({
      inputText: (e.detail && e.detail.value) || '',
      sendError: ''
    });
  },

  onSendMessage: function () {
    var self = this;
    if (this.data.sending) return Promise.resolve({ ok: false });
    var check = validator.validateDirectMessage(this.data.inputText);
    if (!check.valid) {
      this.setData({ sendError: check.message });
      return Promise.resolve({ ok: false, message: check.message });
    }
    this.setData({ sending: true, sendError: '' });
    return api.sendDirectMessage(this.data.peerId, check.content).then(function (res) {
      var msg = (res && res.message) || (res && res.id ? res : null);
      var nextList = self.data.messages.slice();
      if (msg) {
        nextList.push(Object.assign({}, msg, { isSelf: true }));
      }
      var app = getSafeApp();
      if (app && app.globalData && res && res.unread) {
        app.globalData.unreadCount = Number(res.unread.totalUnread) || 0;
      }
      self.setData({
        sending: false,
        inputText: '',
        messages: nextList,
        thread: (res && res.thread) || self.data.thread
      });
      return { ok: true, data: res };
    }).catch(function (err) {
      self.setData({
        sending: false,
        sendError: (err && err.message) || '私信发送失败'
      });
      return { ok: false, message: (err && err.message) || '私信发送失败' };
    });
  },

  onOpenPeerProfile: function () {
    var peerId = this.data.peerId;
    if (!peerId) return;
    if (typeof wx !== 'undefined' && typeof wx.navigateTo === 'function') {
      wx.navigateTo({ url: '/pages/classmate/index?authorId=' + encodeURIComponent(peerId) });
    }
  },

  onGoBack: function () {
    if (typeof wx !== 'undefined' && typeof wx.navigateBack === 'function') {
      wx.navigateBack({
        fail: function () {
          if (typeof wx.switchTab === 'function') {
            wx.switchTab({ url: '/pages/messages/index' });
          }
        }
      });
    }
  }
};

if (typeof Page === 'function') {
  Page(pageConfig);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = pageConfig;
}
