'use strict';

(function (global) {
  var STORAGE_KEY = 'cc_web_session_v1';
  var refreshPromise = null;
  var onForcePwdChange = null;
  var onSessionExpired = null;

  function loadSession() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      return parsed && parsed.accessToken ? parsed : null;
    } catch (e) {
      return null;
    }
  }

  function saveSession(data) {
    if (!data || !data.accessToken) {
      clearSession();
      return null;
    }
    var current = loadSession() || {};
    var next = {
      accessToken: data.accessToken,
      refreshToken: data.refreshToken || current.refreshToken || '',
      mustChangePwd: Boolean(data.mustChangePwd),
      user: data.user || current.user || null
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch (e) {}
    return next;
  }

  function clearSession() {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (e) {}
  }

  function getSession() {
    return loadSession();
  }

  function getUser() {
    var s = loadSession();
    return s ? s.user : null;
  }

  function isLoggedIn() {
    return Boolean(loadSession());
  }

  function setHooks(hooks) {
    onForcePwdChange = hooks && hooks.onForcePwdChange ? hooks.onForcePwdChange : null;
    onSessionExpired = hooks && hooks.onSessionExpired ? hooks.onSessionExpired : null;
  }

  function buildUrl(path, query) {
    var url = path;
    if (query && typeof query === 'object') {
      var params = new URLSearchParams();
      Object.keys(query).forEach(function (k) {
        var v = query[k];
        if (v !== undefined && v !== null && String(v).trim() !== '') {
          params.append(k, String(v).trim());
        }
      });
      var qs = params.toString();
      if (qs) url += (url.indexOf('?') === -1 ? '?' : '&') + qs;
    }
    return url;
  }

  function doRefresh() {
    if (refreshPromise) return refreshPromise;
    var s = loadSession();
    if (!s || !s.refreshToken) {
      clearSession();
      return Promise.reject(new Error('登录状态已失效，请重新登录'));
    }
    refreshPromise = fetch('/api/v1/auth/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: s.refreshToken })
    })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        if (res && res.code === 0 && res.data && res.data.accessToken) {
          saveSession(res.data);
          return res.data.accessToken;
        }
        clearSession();
        if (onSessionExpired) onSessionExpired();
        throw new Error((res && res.message) || '登录状态已失效，请重新登录');
      })
      .finally(function () {
        refreshPromise = null;
      });
    return refreshPromise;
  }

  function request(method, path, opts) {
    opts = opts || {};
    var url = buildUrl(path, opts.query);
    var headers = {};
    var session = loadSession();
    if (session && session.accessToken && !opts.noAuth) {
      headers['Authorization'] = 'Bearer ' + session.accessToken;
    }
    var fetchOpts = { method: method, headers: headers };
    if (opts.formData) {
      fetchOpts.body = opts.formData;
    } else if (opts.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      fetchOpts.body = JSON.stringify(opts.body);
    }

    return fetch(url, fetchOpts).then(function (resp) {
      return resp.text().then(function (txt) {
        var json = null;
        try { json = txt ? JSON.parse(txt) : null; } catch (e) {}
        if (!json) {
          if (!resp.ok) throw new Error('服务请求失败 (' + resp.status + ')');
          return { code: 0, data: null, message: '' };
        }
        if (json.code === 0) {
          return json;
        }
        if ((json.code === 40101 || resp.status === 401) && !opts._retried && !opts.noAuth && loadSession()) {
          return doRefresh().then(function () {
            return request(method, path, Object.assign({}, opts, { _retried: true }));
          });
        }
        if (json.code === 40102) {
          clearSession();
          if (onSessionExpired) onSessionExpired();
        }
        if (json.code === 40302) {
          if (onForcePwdChange) onForcePwdChange();
        }
        var err = new Error(json.message || '请求失败');
        err.code = json.code;
        err.data = json.data;
        throw err;
      });
    });
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function avatarColor(name) {
    var palette = ['#0071E3', '#34C759', '#AF52DE', '#FF9500', '#FF3B30', '#5856D6', '#00B4D8'];
    var s = String(name || '同');
    var sum = 0;
    for (var i = 0; i < s.length; i++) sum += s.charCodeAt(i);
    return palette[sum % palette.length];
  }

  function renderAvatar(url, name, cls) {
    var safeName = escapeHtml(name || '同学');
    var ch = escapeHtml((String(name || '同').trim() || '同').charAt(0).toUpperCase());
    if (url && /^(\/uploads\/|\/assets\/|https?:\/\/)/.test(url)) {
      return '<img class="' + cls + '" src="' + escapeHtml(url) + '" alt="' + safeName + '" loading="lazy">';
    }
    return '<span class="' + cls + ' avatar-fallback" style="background:' + avatarColor(name) + '" aria-hidden="true">' + ch + '</span>';
  }

  global.CCApi = {
    getSession: getSession,
    saveSession: saveSession,
    clearSession: clearSession,
    getUser: getUser,
    isLoggedIn: isLoggedIn,
    setHooks: setHooks,
    escapeHtml: escapeHtml,
    renderAvatar: renderAvatar,

    // Auth
    register: function (payload) {
      return request('POST', '/api/v1/auth/register', { body: payload, noAuth: true }).then(function (r) {
        saveSession(r.data);
        return r;
      });
    },
    login: function (payload) {
      return request('POST', '/api/v1/auth/login', { body: payload, noAuth: true }).then(function (r) {
        saveSession(r.data);
        return r;
      });
    },
    logout: function () {
      return request('POST', '/api/v1/auth/logout').catch(function () {}).finally(function () {
        clearSession();
      });
    },
    me: function () {
      return request('GET', '/api/v1/auth/me').then(function (r) {
        var s = loadSession();
        if (s && r.data) {
          saveSession({ accessToken: s.accessToken, refreshToken: s.refreshToken, mustChangePwd: Boolean(r.data.mustChangePwd), user: r.data });
        }
        return r;
      });
    },
    changePassword: function (payload) {
      return request('PUT', '/api/v1/auth/password', { body: payload }).then(function (r) {
        if (r.data && r.data.accessToken) saveSession(r.data);
        return r;
      });
    },

    // Profile & Users
    updateProfile: function (payload) {
      return request('PUT', '/api/v1/users/me', { body: payload }).then(function (r) {
        var s = loadSession();
        if (s && r.data) saveSession({ accessToken: s.accessToken, refreshToken: s.refreshToken, mustChangePwd: s.mustChangePwd, user: r.data });
        return r;
      });
    },
    uploadAvatar: function (file) {
      var fd = new FormData();
      fd.append('file', file);
      return request('POST', '/api/v1/users/me/avatar', { formData: fd }).then(function (r) {
        var s = loadSession();
        if (s && r.data && r.data.user) saveSession({ accessToken: s.accessToken, refreshToken: s.refreshToken, mustChangePwd: s.mustChangePwd, user: r.data.user });
        return r;
      });
    },
    getUserProfile: function (id) { return request('GET', '/api/v1/users/' + id + '/profile'); },
    getCircle: function (query) { return request('GET', '/api/v1/users/circle', { query: query }); },
    getHotTags: function () { return request('GET', '/api/v1/tags/hot'); },

    // Media & AI
    uploadMedia: function (file, kind, durationSec) {
      var fd = new FormData();
      fd.append('file', file);
      fd.append('kind', kind || 'IMAGE');
      if (durationSec) fd.append('durationSec', String(Math.round(durationSec)));
      return request('POST', '/api/v1/media/upload', { formData: fd });
    },
    aiPolish: function (draft, tone) { return request('POST', '/api/v1/ai/polish', { body: { draft: draft, tone: tone } }); },
    aiTags: function (content, mediaDesc) { return request('POST', '/api/v1/ai/tags', { body: { content: content, mediaDesc: mediaDesc } }); },

    // Posts
    listPosts: function (query) { return request('GET', '/api/v1/posts', { query: query }); },
    listMine: function (query) { return request('GET', '/api/v1/posts/mine', { query: query }); },
    getPost: function (id) { return request('GET', '/api/v1/posts/' + id); },
    createPost: function (body) { return request('POST', '/api/v1/posts', { body: body }); },
    updatePost: function (id, body) { return request('PUT', '/api/v1/posts/' + id, { body: body }); },
    deletePost: function (id) { return request('DELETE', '/api/v1/posts/' + id); },
    restorePost: function (id) { return request('POST', '/api/v1/posts/' + id + '/restore'); },
    setVisibility: function (id, visibility) { return request('PUT', '/api/v1/posts/' + id + '/visibility', { body: { visibility: visibility } }); },
    appealPost: function (id, reason) { return request('POST', '/api/v1/posts/' + id + '/appeal', { body: { reason: reason } }); },

    // Interactions
    setLike: function (id, on) { return request(on ? 'PUT' : 'DELETE', '/api/v1/posts/' + id + '/like'); },
    setFavorite: function (id, on) { return request(on ? 'PUT' : 'DELETE', '/api/v1/posts/' + id + '/favorite'); },
    ratePost: function (id, score) { return request('PUT', '/api/v1/posts/' + id + '/rating', { body: { score: score } }); },
    addComment: function (id, content, parentId) { return request('POST', '/api/v1/posts/' + id + '/comments', { body: { content: content, parentId: parentId || null } }); },
    deleteComment: function (id) { return request('DELETE', '/api/v1/comments/' + id); },
    myInteractions: function (type) { return request('GET', '/api/v1/users/me/interactions', { query: { type: type } }); },

    // Drafts
    listDrafts: function () { return request('GET', '/api/v1/drafts'); },
    saveDraft: function (body) { return request('POST', '/api/v1/drafts', { body: body }); },
    updateDraft: function (id, body) { return request('PUT', '/api/v1/drafts/' + id, { body: body }); },
    deleteDraft: function (id) { return request('DELETE', '/api/v1/drafts/' + id); },

    // Social & Messages
    setFollow: function (id, on) { return request(on ? 'PUT' : 'DELETE', '/api/v1/users/' + id + '/follow'); },
    getFollows: function (id, type) { return request('GET', '/api/v1/users/' + id + '/follows', { query: { type: type } }); },
    getUnread: function () { return request('GET', '/api/v1/messages/unread'); },
    getNotifications: function (type) { return request('GET', '/api/v1/messages/notifications', { query: { type: type || 'ALL' } }); },
    markNotificationsRead: function (ids) { return request('PUT', '/api/v1/messages/notifications/read', { body: { ids: ids || [] } }); },
    getConversations: function () { return request('GET', '/api/v1/messages/conversations'); },
    getConversation: function (peerId) { return request('GET', '/api/v1/messages/conversations/' + peerId); },
    sendMessage: function (peerId, content) { return request('POST', '/api/v1/messages/conversations/' + peerId, { body: { content: content } }); }
  };
})(window);
