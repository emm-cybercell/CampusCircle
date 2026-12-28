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
    mode: 'login',
    studentNo: '',
    nickname: '',
    className: '',
    password: '',
    regConfirmPassword: '',
    loading: false,
    errorMsg: '',
    revokedNotice: '',
    showResetTip: false,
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
      this.setData({ revokedNotice: '登录凭证已失效或被重置，请重新登录。' });
    }
    if (mustPwd && user) {
      this.enterForcePwdMode(user);
    } else {
      this.setData({ mode: opts.mode === 'register' ? 'register' : 'login' });
    }
  },

  onShow: function () {
    theme.applyPageTheme(this);
    var user = auth.getCurrentUser();
    if (auth.getMustChangePwd() && user) {
      this.enterForcePwdMode(user);
    }
  },

  enterForcePwdMode: function (user) {
    if (typeof wx !== 'undefined' && typeof wx.hideHomeButton === 'function') {
      try { wx.hideHomeButton(); } catch (e) {}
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

  onSwitchAuthMode: function (e) {
    var m = (e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.mode) || 'login';
    if (m === 'login' || m === 'register') {
      this.setData({ mode: m, errorMsg: '' });
    }
  },

  onStudentNoInput: function (e) { this.setData({ studentNo: (e.detail && e.detail.value) || '', errorMsg: '' }); },
  onNicknameInput: function (e) { this.setData({ nickname: (e.detail && e.detail.value) || '', errorMsg: '' }); },
  onClassNameInput: function (e) { this.setData({ className: (e.detail && e.detail.value) || '', errorMsg: '' }); },
  onPasswordInput: function (e) { this.setData({ password: (e.detail && e.detail.value) || '', errorMsg: '' }); },
  onRegConfirmInput: function (e) { this.setData({ regConfirmPassword: (e.detail && e.detail.value) || '', errorMsg: '' }); },
  onToggleResetTip: function () { this.setData({ showResetTip: !this.data.showResetTip }); },

  onSubmitAuth: function () {
    var self = this;
    if (this.data.loading) return Promise.resolve();

    var stuRes = validator.validateStudentNo(this.data.studentNo);
    if (!stuRes.valid) {
      this.setData({ errorMsg: stuRes.message });
      return Promise.resolve();
    }
    if (!this.data.password) {
      this.setData({ errorMsg: '请输入登录密码' });
      return Promise.resolve();
    }

    var req;
    if (this.data.mode === 'register') {
      var nickRes = validator.validateNickname(this.data.nickname);
      if (!nickRes.valid) {
        this.setData({ errorMsg: nickRes.message });
        return Promise.resolve();
      }
      var pwd = String(this.data.password);
      if (pwd.length < 8 || pwd.length > 32 || !/[A-Za-z]/.test(pwd) || !/\d/.test(pwd)) {
        this.setData({ errorMsg: '密码需为 8–32 位，且同时包含字母和数字' });
        return Promise.resolve();
      }
      if (pwd !== String(this.data.regConfirmPassword)) {
        this.setData({ errorMsg: '两次输入的密码不一致' });
        return Promise.resolve();
      }
      this.setData({ loading: true, errorMsg: '', revokedNotice: '' });
      req = api.register({
        studentNo: stuRes.studentNo,
        nickname: nickRes.nickname,
        className: String(this.data.className || '').trim(),
        password: pwd,
        confirmPassword: this.data.regConfirmPassword
      });
    } else {
      this.setData({ loading: true, errorMsg: '', revokedNotice: '' });
      req = api.login({
        studentNo: stuRes.studentNo,
        password: this.data.password
      });
    }

    return req.then(function (data) {
      var app = getSafeApp();
      if (app && typeof app.setSession === 'function') app.setSession(data);
      self.setData({ loading: false });
      if (data && (data.mustChangePwd || (data.user && data.user.mustChangePwd))) {
        self.enterForcePwdMode(data.user);
        return data;
      }
      if (typeof wx !== 'undefined') {
        if (typeof wx.showToast === 'function') {
          wx.showToast({ title: self.data.mode === 'register' ? '注册成功' : '登录成功', icon: 'success' });
        }
        if (typeof wx.switchTab === 'function') {
          wx.switchTab({ url: '/pages/feed/index' });
        }
      }
      return data;
    }).catch(function (err) {
      self.setData({
        loading: false,
        errorMsg: (err && err.message) || '操作失败，请检查账号与密码'
      });
    });
  },

  onSubmitLogin: function () { return this.onSubmitAuth(); },
  onOldPwdInput: function (e) { this.setData({ oldPassword: (e.detail && e.detail.value) || '', pwdError: '' }); },
  onNewPwdInput: function (e) { this.setData({ newPassword: (e.detail && e.detail.value) || '', pwdError: '' }); },
  onConfirmPwdInput: function (e) { this.setData({ confirmPassword: (e.detail && e.detail.value) || '', pwdError: '' }); },

  onSubmitForcePwd: function () {
    var self = this;
    if (this.data.pwdLoading) return Promise.resolve();
    var check = validator.validatePasswordChange(this.data.oldPassword, this.data.newPassword, this.data.confirmPassword);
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
        if (typeof wx.showToast === 'function') wx.showToast({ title: '密码已更新', icon: 'success' });
        if (typeof wx.switchTab === 'function') wx.switchTab({ url: '/pages/feed/index' });
      }
      return data;
    }).catch(function (err) {
      self.setData({ pwdLoading: false, pwdError: (err && err.message) || '修改密码失败' });
    });
  },

  onSwitchAccount: function () {
    var app = getSafeApp();
    api.logout().finally(function () {
      if (app && typeof app.clearSession === 'function') app.clearSession();
      else auth.clearSession();
    });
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

if (typeof Page === 'function') Page(pageConfig);
if (typeof module !== 'undefined' && module.exports) module.exports = pageConfig;
