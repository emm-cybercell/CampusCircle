'use strict';

var theme = require('../utils/theme');

var TAB_PATHS = [
  '/pages/feed/index',
  '/pages/messages/index',
  '/pages/my-content/index',
  '/pages/profile/index'
];

var componentConfig = {
  properties: {
    selected: {
      type: Number,
      value: 0
    },
    isDark: {
      type: Boolean,
      value: false
    },
    unreadCount: {
      type: Number,
      value: 0
    }
  },

  data: {
    resolvedSelected: 0,
    resolvedDark: false,
    badgeText: ''
  },

  lifetimes: {
    attached: function () {
      this.syncState();
    }
  },

  observers: {
    'selected, isDark, unreadCount': function () {
      this.syncState();
    }
  },

  methods: {
    syncState: function () {
      var sel = Number(this.data.selected);
      if (isNaN(sel) || sel < 0 || sel > 3) {
        sel = 0;
      }
      var dark = Boolean(this.data.isDark || theme.isDark());
      var unread = Math.max(0, Number(this.data.unreadCount) || 0);
      this.setData({
        resolvedSelected: sel,
        resolvedDark: dark,
        badgeText: unread > 99 ? '99+' : (unread > 0 ? String(unread) : '')
      });
    },

    onTapTab: function (e) {
      var dataset = (e && e.currentTarget && e.currentTarget.dataset) || {};
      var idx = Number(dataset.index);
      var url = dataset.path || TAB_PATHS[idx] || '/pages/feed/index';
      if (typeof wx !== 'undefined' && typeof wx.switchTab === 'function') {
        wx.switchTab({ url: url });
      }
    },

    onTapPublish: function () {
      if (typeof wx !== 'undefined' && typeof wx.navigateTo === 'function') {
        wx.navigateTo({ url: '/pages/publish/index' });
      }
    }
  }
};

if (typeof Component === 'function') {
  Component(componentConfig);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = componentConfig;
}
