'use strict';

var auth = require('./auth');

var THEME_KEY = auth.STORAGE_KEYS.THEME || 'cc_theme';

function normalizeTheme(mode) {
  return String(mode || '').trim().toLowerCase() === 'dark' ? 'dark' : 'light';
}

function getSafeApp() {
  return typeof getApp === 'function' ? getApp() : null;
}

function getTheme() {
  var stored = auth.getItem(THEME_KEY, '');
  if (!stored) {
    var app = getSafeApp();
    if (app && app.globalData && app.globalData.theme) {
      return normalizeTheme(app.globalData.theme);
    }
    return 'light';
  }
  return normalizeTheme(stored);
}

function isDark() {
  return getTheme() === 'dark';
}

function applyNavBarColor(mode) {
  var dark = normalizeTheme(mode) === 'dark';
  if (typeof wx !== 'undefined' && typeof wx.setNavigationBarColor === 'function') {
    try {
      wx.setNavigationBarColor({
        frontColor: dark ? '#ffffff' : '#000000',
        backgroundColor: dark ? '#1C1C1E' : '#F5F5F7',
        animation: {
          duration: 180,
          timingFunc: 'easeInOut'
        }
      });
    } catch (e) {
      // Ignore navigation bar color errors in headless test runtime
    }
  }
  if (typeof wx !== 'undefined' && typeof wx.setBackgroundColor === 'function') {
    try {
      wx.setBackgroundColor({
        backgroundColor: dark ? '#000000' : '#F5F5F7'
      });
    } catch (e) {
      // Ignore background color errors
    }
  }
}

function setTheme(mode) {
  var next = normalizeTheme(mode);
  auth.setItem(THEME_KEY, next);
  var app = getSafeApp();
  if (app && app.globalData) {
    app.globalData.theme = next;
    app.globalData.isDark = next === 'dark';
  }
  applyNavBarColor(next);
  return next;
}

function applyPageTheme(page, extraTabBarData) {
  var mode = getTheme();
  var dark = mode === 'dark';
  var app = getSafeApp();
  if (app && app.globalData) {
    app.globalData.theme = mode;
    app.globalData.isDark = dark;
  }
  applyNavBarColor(mode);

  var targetPage = page;
  if (!targetPage && typeof getCurrentPages === 'function') {
    try {
      var pages = getCurrentPages();
      if (Array.isArray(pages) && pages.length > 0) {
        targetPage = pages[pages.length - 1];
      }
    } catch (e) {
      targetPage = null;
    }
  }

  if (targetPage && typeof targetPage.setData === 'function') {
    targetPage.setData({
      isDark: dark,
      theme: mode
    });
  }
  if (targetPage && typeof targetPage.getTabBar === 'function') {
    var tabBar = targetPage.getTabBar();
    if (tabBar && typeof tabBar.setData === 'function') {
      var patch = Object.assign({ isDark: dark }, extraTabBarData || {});
      tabBar.setData(patch);
    }
  }
  return dark;
}

function toggleTheme(page) {
  var next = isDark() ? 'light' : 'dark';
  setTheme(next);
  applyPageTheme(page);
  return next;
}

module.exports = {
  THEME_KEY: THEME_KEY,
  normalizeTheme: normalizeTheme,
  getTheme: getTheme,
  isDark: isDark,
  setTheme: setTheme,
  toggleTheme: toggleTheme,
  applyNavBarColor: applyNavBarColor,
  applyPageTheme: applyPageTheme
};
