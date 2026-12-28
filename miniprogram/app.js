'use strict';

var env = require('./config/env');
var auth = require('./utils/auth');
var theme = require('./utils/theme');

var TAB_PAGES = [
  'pages/feed/index',
  'pages/messages/index',
  'pages/my-content/index',
  'pages/profile/index'
];

var appConfig = {
  globalData: {
    user: null,
    accessToken: '',
    refreshToken: '',
    mustChangePwd: false,
    useMock: env.isMockMode(),
    aiTimeoutSimulated: false,
    simulateTranscodeFail: false,
    feedNeedsRefresh: false,
    theme: 'light',
    isDark: false,
    unreadCount: 0,
    windowInfo: {
      statusBarHeight: 20,
      windowWidth: 390,
      windowHeight: 844,
      safeAreaBottomPx: 0,
      safeAreaBottomRpx: 0,
      rpxRatio: 750 / 390
    }
  },

  onLaunch: function () {
    this.initTheme();
    this.refreshWindowInfo();
    this.bootstrapSession();
  },

  initTheme: function () {
    var mode = theme.getTheme();
    this.globalData.theme = mode;
    this.globalData.isDark = mode === 'dark';
    theme.applyNavBarColor(mode);
    return mode;
  },

  getTheme: function () {
    return theme.getTheme();
  },

  isDark: function () {
    return theme.isDark();
  },

  setTheme: function (mode) {
    return theme.setTheme(mode);
  },

  toggleTheme: function (page) {
    return theme.toggleTheme(page);
  },

  applyPageTheme: function (page, extraTabBarData) {
    return theme.applyPageTheme(page, extraTabBarData);
  },

  refreshWindowInfo: function () {
    var info = null;
    if (typeof wx !== 'undefined') {
      try {
        if (typeof wx.getWindowInfo === 'function') {
          info = wx.getWindowInfo();
        } else if (typeof wx.getSystemInfoSync === 'function') {
          info = wx.getSystemInfoSync();
        }
      } catch (e) {
        info = null;
      }
    }
    var statusBarHeight = (info && Number(info.statusBarHeight)) || 20;
    var windowWidth = (info && Number(info.windowWidth)) || 390;
    var windowHeight = (info && Number(info.windowHeight)) || 844;
    var screenHeight = (info && Number(info.screenHeight)) || windowHeight;
    var safeBottom = (info && info.safeArea && Number(info.safeArea.bottom)) || windowHeight;
    var safeAreaBottomPx = Math.max(0, screenHeight - safeBottom);
    var rpxRatio = 750 / (windowWidth || 390);
    this.globalData.windowInfo = {
      statusBarHeight: statusBarHeight,
      windowWidth: windowWidth,
      windowHeight: windowHeight,
      safeAreaBottomPx: safeAreaBottomPx,
      safeAreaBottomRpx: Math.round(safeAreaBottomPx * rpxRatio),
      rpxRatio: rpxRatio
    };
    return this.globalData.windowInfo;
  },

  bootstrapSession: function () {
    var session = auth.getSession();
    this.globalData.useMock = env.isMockMode();
    this.globalData.aiTimeoutSimulated = auth.getAiTimeoutEnabled();
    this.globalData.simulateTranscodeFail = auth.getTranscodeFailEnabled();

    if (session && session.accessToken && session.user) {
      this.globalData.user = session.user;
      this.globalData.accessToken = session.accessToken;
      this.globalData.refreshToken = session.refreshToken || '';
      this.globalData.mustChangePwd = Boolean(session.mustChangePwd || session.user.mustChangePwd);
    } else {
      this.globalData.user = null;
      this.globalData.accessToken = '';
      this.globalData.refreshToken = '';
      this.globalData.mustChangePwd = false;
    }
    return session;
  },

  setSession: function (sessionPayload) {
    var saved = auth.setSession(sessionPayload);
    if (saved) {
      this.globalData.user = saved.user;
      this.globalData.accessToken = saved.accessToken;
      this.globalData.refreshToken = saved.refreshToken || '';
      this.globalData.mustChangePwd = Boolean(saved.mustChangePwd);
    } else {
      this.globalData.user = null;
      this.globalData.accessToken = '';
      this.globalData.refreshToken = '';
      this.globalData.mustChangePwd = false;
    }
    return saved;
  },

  updateCurrentUser: function (user) {
    var saved = auth.setCurrentUser(user);
    this.globalData.user = saved;
    if (saved) {
      this.globalData.mustChangePwd = Boolean(saved.mustChangePwd);
    }
    return saved;
  },

  clearSession: function () {
    auth.clearSession();
    this.globalData.user = null;
    this.globalData.accessToken = '';
    this.globalData.refreshToken = '';
    this.globalData.mustChangePwd = false;
    this.globalData.unreadCount = 0;
    this.globalData.feedNeedsRefresh = false;
    this.globalData.pendingMessagesTab = null;
  },

  ensureAuth: function (options) {
    var opts = options || {};
    this.bootstrapSession();

    if (!this.globalData.accessToken || !this.globalData.user) {
      if (opts.redirect !== false && typeof wx !== 'undefined' && typeof wx.reLaunch === 'function') {
        wx.reLaunch({ url: '/pages/login/index' });
      }
      return { ok: false, reason: 'UNAUTHENTICATED' };
    }

    if (this.globalData.mustChangePwd || this.globalData.user.mustChangePwd) {
      if (opts.redirect !== false && typeof wx !== 'undefined' && typeof wx.reLaunch === 'function') {
        wx.reLaunch({ url: '/pages/login/index?mode=forcePwd' });
      }
      return { ok: false, reason: 'PWD_CHANGE_REQUIRED' };
    }

    return { ok: true, user: this.globalData.user };
  },

  isTabPage: function (routePath) {
    var clean = String(routePath || '').replace(/^\//, '').split('?')[0];
    return TAB_PAGES.indexOf(clean) !== -1;
  }
};

if (typeof App === 'function') {
  App(appConfig);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = appConfig;
}
