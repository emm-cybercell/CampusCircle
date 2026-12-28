'use strict';

var env = require('../config/env');
var auth = require('../utils/auth');

var refreshInFlight = null;
var lastRedirectAt = 0;
var lastRedirectUrl = '';
var authRedirectHandler = null;

var MEDIA_URL_KEYS = {
  url: true,
  coverUrl: true,
  thumbUrl: true,
  avatarUrl: true,
  avatar: true,
  authorAvatarUrl: true,
  authorAvatar: true,
  actorAvatarUrl: true,
  peerAvatarUrl: true,
  posterUri: true,
  posterUrl: true
};

function resolveResponseMediaUrls(node) {
  if (!node || typeof node !== 'object') return node;
  if (Array.isArray(node)) {
    for (var i = 0; i < node.length; i += 1) {
      if (typeof node[i] === 'string' && node[i].indexOf('/uploads/') === 0) {
        node[i] = env.resolveMediaUrl(node[i]);
      } else if (node[i] && typeof node[i] === 'object') {
        resolveResponseMediaUrls(node[i]);
      }
    }
    return node;
  }
  var keys = Object.keys(node);
  for (var k = 0; k < keys.length; k += 1) {
    var key = keys[k];
    var val = node[key];
    if (typeof val === 'string' && (MEDIA_URL_KEYS[key] || val.indexOf('/uploads/') === 0)) {
      node[key] = env.resolveMediaUrl(val);
    } else if (key === 'images' && Array.isArray(val)) {
      for (var j = 0; j < val.length; j += 1) {
        if (typeof val[j] === 'string') val[j] = env.resolveMediaUrl(val[j]);
      }
    } else if (val && typeof val === 'object') {
      resolveResponseMediaUrls(val);
    }
  }
  return node;
}

function syncAppGlobalSession() {
  if (typeof getApp === 'function') {
    try {
      var app = getApp();
      if (app && typeof app.bootstrapSession === 'function') {
        app.bootstrapSession();
      }
    } catch (e) {}
  }
}

function ApiError(opts) {
  var o = opts || {};
  var err = new Error(o.message || '请求失败');
  err.name = 'ApiError';
  err.code = o.code !== undefined ? o.code : -1;
  err.data = o.data !== undefined ? o.data : null;
  err.traceId = o.traceId || '';
  err.timestamp = o.timestamp || Math.floor(Date.now() / 1000);
  err.statusCode = o.statusCode || 0;
  err.isTimeout = Boolean(o.isTimeout);
  err.isNetworkError = Boolean(o.isNetworkError);
  return err;
}

function setAuthRedirectHandler(fn) {
  authRedirectHandler = typeof fn === 'function' ? fn : null;
}

function safeReLaunch(targetUrl) {
  var now = Date.now();
  var targetRoute = String(targetUrl || '').split('?')[0].replace(/^\//, '');
  if (typeof getCurrentPages === 'function') {
    try {
      var pages = getCurrentPages();
      if (Array.isArray(pages) && pages.length > 0) {
        var topRoute = String((pages[pages.length - 1] && pages[pages.length - 1].route) || '').replace(/^\//, '');
        if (topRoute === targetRoute && now - lastRedirectAt < 800) return;
      }
    } catch (e) {}
  }
  if (lastRedirectUrl === targetUrl && now - lastRedirectAt < 300) return;
  lastRedirectAt = now;
  lastRedirectUrl = targetUrl;
  if (authRedirectHandler) {
    try { authRedirectHandler({ url: targetUrl }); } catch (e) {}
  }
  if (typeof wx !== 'undefined' && typeof wx.reLaunch === 'function') {
    try { wx.reLaunch({ url: targetUrl }); } catch (e) {}
  }
}

function handleRevokedSession() {
  auth.clearSession();
  syncAppGlobalSession();
  safeReLaunch('/pages/login/index?reason=revoked');
}

function buildQueryString(params) {
  if (!params || typeof params !== 'object') return '';
  var parts = [];
  var keys = Object.keys(params);
  for (var i = 0; i < keys.length; i += 1) {
    var k = keys[i];
    var v = params[k];
    if (v === undefined || v === null || v === '') continue;
    if (Array.isArray(v)) {
      if (v.length === 0) continue;
      parts.push(encodeURIComponent(k) + '=' + encodeURIComponent(v.join(',')));
    } else {
      parts.push(encodeURIComponent(k) + '=' + encodeURIComponent(String(v)));
    }
  }
  return parts.join('&');
}

function appendQueryToUrl(url, params) {
  var qs = buildQueryString(params);
  if (!qs) return url;
  return url + (url.indexOf('?') === -1 ? '?' : '&') + qs;
}

function normalizeHttpEnvelope(rawBody, statusCode) {
  var parsed = rawBody;
  if (typeof parsed === 'string') {
    var trimmed = parsed.trim();
    if (trimmed) {
      try { parsed = JSON.parse(trimmed); } catch (e) { parsed = { message: trimmed }; }
    } else {
      parsed = {};
    }
  }

  if (parsed && typeof parsed === 'object' && typeof parsed.code === 'number') {
    return {
      code: parsed.code,
      message: parsed.message || (parsed.code === 0 ? 'ok' : '请求失败'),
      data: parsed.data !== undefined ? parsed.data : null,
      traceId: parsed.traceId || '',
      timestamp: parsed.timestamp || Math.floor(Date.now() / 1000),
      statusCode: statusCode
    };
  }

  if (statusCode >= 200 && statusCode < 300) {
    return {
      code: 0,
      message: 'ok',
      data: parsed !== undefined ? parsed : {},
      traceId: '',
      timestamp: Math.floor(Date.now() / 1000),
      statusCode: statusCode
    };
  }

  return {
    code: statusCode === 401 ? 40101 : (statusCode || -1),
    message: (parsed && parsed.message) || ('HTTP ' + (statusCode || 'Error')),
    data: parsed || null,
    traceId: (parsed && parsed.traceId) || '',
    timestamp: Math.floor(Date.now() / 1000),
    statusCode: statusCode
  };
}

function dispatchRaw(options) {
  var method = String(options.method || 'GET').toUpperCase();
  var url = String(options.url || '');
  var timeout = Number(options.timeout) || env.TIMEOUTS.DEFAULT || 10000;
  var isUpload = Boolean(options.isUpload);

  var headers = {};
  if (!isUpload) headers['Content-Type'] = 'application/json';
  if (!options.skipAuth) {
    var token = auth.getAccessToken();
    if (token) headers.Authorization = 'Bearer ' + token;
  }
  if (options.header && typeof options.header === 'object') {
    var hKeys = Object.keys(options.header);
    for (var i = 0; i < hKeys.length; i += 1) {
      headers[hKeys[i]] = options.header[hKeys[i]];
    }
  }

  var baseUrl = env.getBaseUrl();
  var fullPath = url.indexOf('http://') === 0 || url.indexOf('https://') === 0
    ? url
    : (baseUrl + (url.charAt(0) === '/' ? url : '/' + url));

  if (isUpload) {
    if (typeof wx === 'undefined' || typeof wx.uploadFile !== 'function') {
      return Promise.reject(ApiError({ code: -1, message: '当前运行环境不支持文件上传', isNetworkError: true }));
    }
    return new Promise(function (resolve, reject) {
      var uploadHeaders = Object.assign({}, headers);
      delete uploadHeaders['Content-Type'];
      var rawForm = options.formData || {};
      var safeForm = {};
      Object.keys(rawForm).forEach(function (k) {
        if (rawForm[k] !== undefined && rawForm[k] !== null) {
          safeForm[k] = String(rawForm[k]);
        }
      });
      var task = wx.uploadFile({
        url: fullPath,
        filePath: options.filePath,
        name: options.name || 'file',
        formData: safeForm,
        header: uploadHeaders,
        timeout: timeout,
        success: function (res) { resolve(normalizeHttpEnvelope(res.data, res.statusCode)); },
        fail: function (err) {
          var isTimeout = Boolean(err && err.errMsg && /timeout/i.test(err.errMsg));
          reject(ApiError({
            code: isTimeout ? 408 : -1,
            message: isTimeout ? '上传超时，请稍后重试' : ((err && err.errMsg) || '文件上传失败'),
            isTimeout: isTimeout,
            isNetworkError: !isTimeout
          }));
        }
      });
      if (task && typeof task.onProgressUpdate === 'function' && typeof options.onProgress === 'function') {
        task.onProgressUpdate(options.onProgress);
      }
    });
  }

  if (typeof wx === 'undefined' || typeof wx.request !== 'function') {
    return Promise.reject(ApiError({ code: -1, message: '当前运行环境不支持 HTTP 请求', isNetworkError: true }));
  }

  var queryParams = options.params || ((method === 'GET' || method === 'DELETE') ? options.data : null);
  var finalUrl = appendQueryToUrl(fullPath, queryParams);
  var bodyData = (method === 'GET' || method === 'DELETE') ? undefined : (options.data || {});

  return new Promise(function (resolve, reject) {
    wx.request({
      url: finalUrl,
      method: method,
      data: bodyData,
      header: headers,
      timeout: timeout,
      dataType: 'json',
      success: function (res) { resolve(normalizeHttpEnvelope(res.data, res.statusCode)); },
      fail: function (err) {
        var isTimeout = Boolean(err && err.errMsg && /timeout/i.test(err.errMsg));
        reject(ApiError({
          code: isTimeout ? 408 : -1,
          message: isTimeout ? '请求超时，请稍后重试' : ((err && err.errMsg) || '网络请求失败'),
          isTimeout: isTimeout,
          isNetworkError: !isTimeout
        }));
      }
    });
  });
}

function handleEnvelope(envelope, options) {
  if (!envelope || typeof envelope !== 'object') {
    throw ApiError({ code: -1, message: '服务端响应格式异常' });
  }

  if (envelope.code === 0) {
    if (envelope.data && typeof envelope.data === 'object') {
      resolveResponseMediaUrls(envelope.data);
    }
    return options.returnEnvelope ? envelope : envelope.data;
  }

  var isAuthExpired = envelope.code === 40101 || envelope.statusCode === 401;
  if (isAuthExpired && !options._retried && !options._isRefresh && !options.skipAuth) {
    var rt = auth.getRefreshToken();
    if (!rt) {
      handleRevokedSession();
      throw ApiError(envelope);
    }

    if (!refreshInFlight) {
      refreshInFlight = dispatchRaw({
        url: '/api/v1/auth/refresh',
        method: 'POST',
        data: { refreshToken: rt },
        skipAuth: true,
        _isRefresh: true
      }).then(function (refEnv) {
        if (!refEnv || refEnv.code !== 0 || !refEnv.data || !refEnv.data.accessToken) {
          throw ApiError(refEnv || { code: 40102, message: '刷新凭证失效' });
        }
        auth.setTokens({
          accessToken: refEnv.data.accessToken,
          refreshToken: refEnv.data.refreshToken || rt
        });
        syncAppGlobalSession();
        return refEnv.data.accessToken;
      }).catch(function (err) {
        handleRevokedSession();
        throw err;
      }).finally(function () {
        refreshInFlight = null;
      });
    }

    return refreshInFlight.then(function () {
      var retryOpts = Object.assign({}, options, { _retried: true });
      return request(retryOpts);
    });
  }

  if (envelope.code === 40102 || (isAuthExpired && options._retried)) {
    handleRevokedSession();
    throw ApiError(envelope);
  }

  if (envelope.code === 40302) {
    auth.setMustChangePwd(true);
    syncAppGlobalSession();
    if (!options.skipPwdRedirect) {
      safeReLaunch('/pages/login/index?mode=forcePwd');
    }
    throw ApiError(envelope);
  }

  throw ApiError(envelope);
}

function request(options) {
  var opts = options || {};
  return dispatchRaw(opts).then(function (envelope) {
    return handleEnvelope(envelope, opts);
  });
}

function upload(options) {
  return request(Object.assign({}, options, {
    method: 'POST',
    isUpload: true,
    timeout: (options && options.timeout) || env.TIMEOUTS.UPLOAD
  }));
}

function get(url, params, options) {
  return request(Object.assign({}, options, { url: url, method: 'GET', params: params }));
}
function post(url, data, options) {
  return request(Object.assign({}, options, { url: url, method: 'POST', data: data }));
}
function put(url, data, options) {
  return request(Object.assign({}, options, { url: url, method: 'PUT', data: data }));
}
function del(url, data, options) {
  return request(Object.assign({}, options, { url: url, method: 'DELETE', data: data }));
}

module.exports = {
  request: request,
  upload: upload,
  get: get,
  post: post,
  put: put,
  del: del,
  ApiError: ApiError,
  setAuthRedirectHandler: setAuthRedirectHandler
};
