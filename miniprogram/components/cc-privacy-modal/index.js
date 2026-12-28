'use strict';

var pendingResolvers = [];

Component({
  data: {
    visible: false
  },

  lifetimes: {
    attached: function () {
      var self = this;
      if (typeof wx !== 'undefined' && typeof wx.onNeedPrivacyAuthorization === 'function') {
        wx.onNeedPrivacyAuthorization(function (resolve) {
          pendingResolvers.push(resolve);
          self.setData({ visible: true });
        });
      }
    }
  },

  methods: {
    noop: function () {},

    onOpenContract: function () {
      if (typeof wx !== 'undefined' && typeof wx.openPrivacyContract === 'function') {
        wx.openPrivacyContract();
      }
    },

    onAgree: function () {
      this.setData({ visible: false });
      while (pendingResolvers.length > 0) {
        var r = pendingResolvers.shift();
        try { r({ buttonId: 'agree-privacy-btn', event: 'agree' }); } catch (e) {}
      }
    },

    onDisagree: function () {
      this.setData({ visible: false });
      while (pendingResolvers.length > 0) {
        var r = pendingResolvers.shift();
        try { r({ event: 'disagree' }); } catch (e) {}
      }
    }
  }
});
