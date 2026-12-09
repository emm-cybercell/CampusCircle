'use strict';

var api = require('../../services/api');
var auth = require('../../utils/auth');
var theme = require('../../utils/theme');
var validator = require('../../utils/validator');

var DEMO_ACCOUNTS = [
  { id: 'u1', name: '林知夏', studentNo: '20240801', tag: '正常账号', pwd: '123456' },
  { id: 'u2', name: '陈予安', studentNo: '20240802', tag: '正常账号', pwd: '123456' },
  { id: 'u3', name: '周亦辰', studentNo: '20240803', tag: '零发帖', pwd: '123456' },
  { id: 'u4', name: '陆景行', studentNo: '20240804', tag: '需首登改密', pwd: '123456' }
];

function getSafeApp() {
  return typeof getApp === 'function' ? getApp() : null;
}

var pageConfig = {
  data: {
    isDark: false,
    mode: 'login',
    studentNo: '',
    password: '',
    loading: false,
    errorMsg: '',
    revokedNotice: '',
    showResetTip: false,
    demoAccounts: DEMO_ACCOUNTS,
    oldPassword: '',
    newPassword: '',
    confirmPassword: '',
    pwdLoading: false,
    pwdError: '',
    activeUserName: '',
    activeStudentNo: ''
  },

  onLoad: function (options) {
    theme.applyPageTheme(this);
    var opts = options || {};
    var app = getSafeApp();
    if (app && typeof app.bootstrapSession === 'function') {
      app.bootstrapSession();
    }
    var user = auth.getCurrentUser();
    var mustPwd = auth.getMustChangePwd() || opts.mode === 'forcePwd';

    if (opts.reason === 'revoked') {
      this.setData({
        revokedNotice: '登录凭证已失效或被重置，请重新登录。'
      });
    }

    if (mustPwd && user) {
      this.enterForcePwdMode(user);
    } else {
      this.setData({ mode: 'login' });
    }
  },

  onShow: function () {
    theme.applyPageTheme(this);
    var user = auth.getCurrentUser();
    var mustPwd = auth.getMustChangePwd();
    if (mustPwd && user) {
      this.enterForcePwdMode(user);
    }
  },

  enterForcePwdMode: function (user) {
    if (typeof wx !== 'undefined' && typeof wx.hideHomeButton === 'function') {
      try {
        wx.hideHomeButton();
      } catch (e) {
        // Ignore in non-supporting runtimes
      }
    }
    this.setData({
      mode: 'forcePwd',
      activeUserName: (user && (user.nickname || user.name)) || '',
      activeStudentNo: (user && user.studentNo) || '',
      pwdError: '',
      oldPassword: '',
      newPassword: '',
      confirmPassword: ''
    });
  },

  onStudentNoInput: function (e) {
    this.setData({
      studentNo: (e.detail && e.detail.value) || '',
      errorMsg: ''
    });
  },

  onPasswordInput: function (e) {
    this.setData({
      password: (e.detail && e.detail.value) || '',
      errorMsg: ''
    });
  },

  onToggleResetTip: function () {
    this.setData({
      showResetTip: !this.data.showResetTip
    });
  },

  onSelectDemoAccount: function (e) {
    var ds = (e.currentTarget && e.currentTarget.dataset) || {};
    this.setData({
      studentNo: ds.studentNo || '',
      password: ds.pwd || '123456',
      errorMsg: '',
      revokedNotice: ''
    });
  },

  onSubmitLogin: function () {
    var self = this;
    if (this.data.loading) return;

    var stuRes = validator.validateStudentNo(this.data.studentNo);
    if (!stuRes.valid) {
      this.setData({ errorMsg: stuRes.message });
      return Promise.resolve();
    }
    if (!this.data.password) {
      this.setData({ errorMsg: '请输入登录密码' });
      return Promise.resolve();
    }

    this.setData({ loading: true, errorMsg: '', revokedNotice: '' });
    return api.login({
      studentNo: stuRes.studentNo,
      password: this.data.password
    }).then(function (data) {
      var app = getSafeApp();
      if (app && typeof app.setSession === 'function') {
        app.setSession(data);
      }
      self.setData({ loading: false });
      if (data && (data.mustChangePwd || (data.user && data.user.mustChangePwd))) {
        self.enterForcePwdMode(data.user);
        return data;
      }
      if (typeof wx !== 'undefined') {
        if (typeof wx.showToast === 'function') {
          wx.showToast({ title: '登录成功', icon: 'success' });
        }
        if (typeof wx.switchTab === 'function') {
          wx.switchTab({ url: '/pages/feed/index' });
        }
      }
      return data;
    }).catch(function (err) {
      self.setData({
        loading: false,
        errorMsg: (err && err.message) || '登录失败，请检查学号与密码'
      });
    });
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

  onSubmitForcePwd: function () {
    var self = this;
    if (this.data.pwdLoading) return;

    var check = validator.validatePasswordChange(
      this.data.oldPassword,
      this.data.newPassword,
      this.data.confirmPassword
    );
    if (!check.valid) {
      this.setData({ pwdError: check.message });
      return Promise.resolve();
    }

    this.setData({ pwdLoading: true, pwdError: '' });
    return api.changePassword({
      oldPassword: this.data.oldPassword,
      newPassword: this.data.newPassword,
      confirmPassword: this.data.confirmPassword
    }).then(function (data) {
      var app = getSafeApp();
      if (app && typeof app.setSession === 'function' && data && data.accessToken) {
        app.setSession(data);
      } else if (app && typeof app.bootstrapSession === 'function') {
        app.bootstrapSession();
      }
      self.setData({ pwdLoading: false });
      if (typeof wx !== 'undefined') {
        if (typeof wx.showToast === 'function') {
          wx.showToast({ title: '密码已更新', icon: 'success' });
        }
        if (typeof wx.switchTab === 'function') {
          wx.switchTab({ url: '/pages/feed/index' });
        }
      }
      return data;
    }).catch(function (err) {
      self.setData({
        pwdLoading: false,
        pwdError: (err && err.message) || '修改密码失败'
      });
    });
  },

  onSwitchAccount: function () {
    var app = getSafeApp();
    if (app && typeof app.clearSession === 'function') {
      app.clearSession();
    } else {
      auth.clearSession();
    }
    this.setData({
      mode: 'login',
      studentNo: '',
      password: '',
      oldPassword: '',
      newPassword: '',
      confirmPassword: '',
      pwdError: '',
      errorMsg: ''
    });
  }
};

if (typeof Page === 'function') {
  Page(pageConfig);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = pageConfig;
}
