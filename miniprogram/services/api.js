'use strict';

var env = require('../config/env');
var auth = require('../utils/auth');
var requestModule = require('./request');

// 1. Auth
function register(payload) {
  var p = payload || {};
  return requestModule.post('/api/v1/auth/register', {
    studentNo: p.studentNo,
    nickname: p.nickname,
    className: p.className || '',
    password: p.password,
    confirmPassword: p.confirmPassword || p.password
  }, {
    skipAuth: true,
    skipPwdRedirect: true
  }).then(function (data) {
    auth.setSession({
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
      mustChangePwd: Boolean(data.mustChangePwd),
      user: data.user
    });
    return data;
  });
}

function login(payload) {
  var p = payload || {};
  return requestModule.post('/api/v1/auth/login', {
    studentNo: p.studentNo,
    password: p.password
  }, {
    skipAuth: true,
    skipPwdRedirect: true
  }).then(function (data) {
    auth.setSession({
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
      mustChangePwd: Boolean(data.mustChangePwd),
      user: data.user
    });
    return data;
  });
}

function refreshToken(token) {
  return requestModule.post('/api/v1/auth/refresh', {
    refreshToken: token || auth.getRefreshToken()
  }, {
    skipAuth: true,
    _isRefresh: true
  }).then(function (data) {
    if (data && data.accessToken) {
      auth.setTokens({
        accessToken: data.accessToken,
        refreshToken: data.refreshToken || token
      });
    }
    return data;
  });
}

function changePassword(payload) {
  var p = payload || {};
  return requestModule.put('/api/v1/auth/password', {
    oldPassword: p.oldPassword,
    newPassword: p.newPassword,
    confirmPassword: p.confirmPassword
  }, {
    skipPwdRedirect: true
  }).then(function (data) {
    auth.setMustChangePwd(false);
    if (data && data.accessToken) {
      auth.setTokens({
        accessToken: data.accessToken,
        refreshToken: data.refreshToken
      });
    }
    if (data && data.user) {
      auth.setCurrentUser(data.user);
    }
    return data;
  });
}

function logout() {
  return requestModule.post('/api/v1/auth/logout', {}).catch(function () {}).then(function () {
    auth.clearSession();
    return { ok: true };
  });
}

// 2. Profile & Media
function updateProfile(payload) {
  var p = payload || {};
  var body = {
    nickname: p.nickname,
    bio: p.bio
  };
  if (typeof p.className === 'string') body.className = p.className.trim();
  if (typeof p.avatarUrl === 'string' && p.avatarUrl.trim() && p.avatarUrl.indexOf('data:image/svg+xml') !== 0) {
    body.avatarUrl = p.avatarUrl.trim();
  }
  return requestModule.put('/api/v1/users/me', body).then(function (user) {
    if (user && (user.id || user.user)) {
      var userDto = user.user || user;
      auth.setCurrentUser(userDto);
      return userDto;
    }
    return user;
  });
}

function uploadAvatar(fileOrPath, options) {
  var opts = options || {};
  var filePath = typeof fileOrPath === 'string'
    ? fileOrPath
    : (fileOrPath && (fileOrPath.tempFilePath || fileOrPath.path)) || '';
  return requestModule.upload({
    url: '/api/v1/users/me/avatar',
    filePath: filePath,
    name: 'file',
    formData: opts.formData || {},
    onProgress: opts.onProgress
  }).then(function (data) {
    if (data && data.avatarUrl) {
      var cur = auth.getCurrentUser();
      if (cur) {
        cur.avatarUrl = data.avatarUrl;
        cur.avatar = data.avatarUrl;
        auth.setCurrentUser(cur);
      }
    }
    return data;
  });
}

function uploadMedia(fileOrPath, kind, options) {
  var opts = options || {};
  var mediaKind = String(kind || 'IMAGE').toUpperCase() === 'VIDEO' ? 'VIDEO' : 'IMAGE';
  var filePath = typeof fileOrPath === 'string'
    ? fileOrPath
    : (fileOrPath && (fileOrPath.tempFilePath || fileOrPath.path)) || '';
  var fileObj = (fileOrPath && typeof fileOrPath === 'object') ? fileOrPath : null;
  var form = Object.assign({}, opts.formData || {}, { kind: mediaKind });
  if (fileObj && fileObj.size !== undefined) form.size = String(fileObj.size);
  if (fileObj && fileObj.duration !== undefined) form.durationSec = String(Math.round(fileObj.duration));
  return requestModule.upload({
    url: '/api/v1/media/upload',
    filePath: filePath,
    name: 'file',
    formData: form,
    timeout: env.TIMEOUTS.UPLOAD,
    onProgress: opts.onProgress
  });
}

// 3. AI
function polishDraft(payload) {
  var p = payload || {};
  return requestModule.post('/api/v1/ai/polish', {
    draft: p.draft,
    tone: p.tone || 'lively'
  }, { timeout: env.TIMEOUTS.A1_POLISH });
}

function suggestTags(payload) {
  var p = payload || {};
  return requestModule.post('/api/v1/ai/tags', {
    content: p.content,
    mediaDesc: p.mediaDesc || 'TEXT'
  }, { timeout: env.TIMEOUTS.A2_TAGS });
}

// 4. Posts & Interactions
function createPost(payload) { return requestModule.post('/api/v1/posts', payload || {}); }
function getPosts(query) {
  var q = query || {};
  return requestModule.get('/api/v1/posts', q, {
    timeout: q.q ? env.TIMEOUTS.A4_SEARCH : env.TIMEOUTS.DEFAULT
  });
}
function getPostDetail(postId) { return requestModule.get('/api/v1/posts/' + encodeURIComponent(postId)); }
function getMyPosts(query) { return requestModule.get('/api/v1/posts/mine', query || {}); }
function updatePost(postId, payload) { return requestModule.put('/api/v1/posts/' + encodeURIComponent(postId), payload || {}); }
function deletePost(postId) { return requestModule.del('/api/v1/posts/' + encodeURIComponent(postId)); }
function likePost(postId) { return requestModule.put('/api/v1/posts/' + encodeURIComponent(postId) + '/like', {}); }
function unlikePost(postId) { return requestModule.del('/api/v1/posts/' + encodeURIComponent(postId) + '/like', {}); }
function ratePost(postId, score) { return requestModule.put('/api/v1/posts/' + encodeURIComponent(postId) + '/rating', { score: score }); }
function createComment(postId, payload) { return requestModule.post('/api/v1/posts/' + encodeURIComponent(postId) + '/comments', payload || {}); }
function appealPost(postId, payload) { return requestModule.post('/api/v1/posts/' + encodeURIComponent(postId) + '/appeal', payload || {}); }
function restorePost(postId) { return requestModule.post('/api/v1/posts/' + encodeURIComponent(postId) + '/restore', {}); }
function setPostVisibility(postId, visibility) { return requestModule.put('/api/v1/posts/' + encodeURIComponent(postId) + '/visibility', { visibility: visibility }); }
function favoritePost(postId) { return requestModule.put('/api/v1/posts/' + encodeURIComponent(postId) + '/favorite', {}); }
function unfavoritePost(postId) { return requestModule.del('/api/v1/posts/' + encodeURIComponent(postId) + '/favorite', {}); }

// 4b. Drafts & Interactions
function getDrafts() { return requestModule.get('/api/v1/drafts', {}); }
function saveDraft(payload) { return requestModule.post('/api/v1/drafts', payload || {}); }
function updateDraft(draftId, payload) { return requestModule.put('/api/v1/drafts/' + encodeURIComponent(draftId), payload || {}); }
function deleteDraft(draftId) { return requestModule.del('/api/v1/drafts/' + encodeURIComponent(draftId), {}); }

function publishDraft(draftOrId) {
  var resolveDraft = typeof draftOrId !== 'object'
    ? getDrafts().then(function (res) {
        var list = (res && res.list) || [];
        for (var i = 0; i < list.length; i += 1) {
          if (String(list[i].id) === String(draftOrId)) return list[i];
        }
        throw requestModule.ApiError({ code: 404, message: '草稿不存在' });
      })
    : Promise.resolve(draftOrId);

  return resolveDraft.then(function (draft) {
    if (!draft) throw requestModule.ApiError({ code: 404, message: '草稿不存在' });
    var media = Array.isArray(draft.media) ? draft.media : [];
    var mediaIds = media
      .map(function (m) { return m && m.mediaId; })
      .filter(function (id) { return id && /^m\d+$/.test(String(id)); });
    return createPost({
      title: draft.title || '',
      content: draft.content || '',
      tags: Array.isArray(draft.tags) ? draft.tags : [],
      aspectRatio: draft.aspectRatio || '3:4',
      draftId: draft.id,
      mediaIds: mediaIds
    });
  });
}

function getMyInteractions(type) {
  return requestModule.get('/api/v1/users/me/interactions', { type: type || 'liked' });
}

// 4c. Follows, Notifications & Direct Messages
function followUser(userId) { return requestModule.put('/api/v1/users/' + encodeURIComponent(userId) + '/follow', {}); }
function unfollowUser(userId) { return requestModule.del('/api/v1/users/' + encodeURIComponent(userId) + '/follow', {}); }
function getFollowList(userId, type) {
  return requestModule.get('/api/v1/users/' + encodeURIComponent(userId || 'me') + '/follows', { type: type || 'followers' });
}
function getUnreadSummary() { return requestModule.get('/api/v1/messages/unread', {}); }
function getNotifications(query) { return requestModule.get('/api/v1/messages/notifications', query || {}); }
function markNotificationsRead(ids) { return requestModule.put('/api/v1/messages/notifications/read', { ids: Array.isArray(ids) ? ids : [] }); }
function getConversations() { return requestModule.get('/api/v1/messages/conversations', {}); }
function getConversationMessages(peerId) { return requestModule.get('/api/v1/messages/conversations/' + encodeURIComponent(peerId), {}); }
function sendDirectMessage(peerId, content) {
  var text = typeof content === 'string' ? content : ((content && content.content) || '');
  return requestModule.post('/api/v1/messages/conversations/' + encodeURIComponent(peerId), { content: text });
}

// 5. Real Backend Domain Helpers
function getHotTags() {
  return requestModule.get('/api/v1/tags/hot', {}, { skipAuth: true }).then(function (res) {
    var list = (res && res.list) || [];
    return list.map(function (t) { return typeof t === 'string' ? t : t.name; });
  }).catch(function () {
    return ['#校园生活', '#学习打卡', '#校园美食', '#运动健身', '#摄影打卡'];
  });
}

function getPresetAvatars() {
  return Promise.resolve([]);
}

function getClassmates() {
  return requestModule.get('/api/v1/users/circle', { page: 1, size: 50 }).then(function (res) {
    return (res && res.list) || [];
  });
}

function getClassmateDetail(authorId, query) {
  return Promise.all([
    requestModule.get('/api/v1/users/' + encodeURIComponent(authorId) + '/profile'),
    getPosts(Object.assign({}, query || {}, { authorId: authorId }))
  ]).then(function (results) {
    var profile = results[0] || {};
    var postsRes = results[1] || {};
    var list = postsRes.list || [];
    var sum = 0;
    var cnt = 0;
    for (var i = 0; i < list.length; i += 1) {
      if (list[i].ratingCount > 0) {
        sum += Number(list[i].avgRating || 0) * Number(list[i].ratingCount || 0);
        cnt += Number(list[i].ratingCount || 0);
      }
    }
    var avg = cnt > 0 ? Number((sum / cnt).toFixed(1)) : 0;
    return {
      author: profile,
      stats: {
        postCount: profile.postCount !== undefined ? profile.postCount : list.length,
        followersCount: profile.followersCount || 0,
        followingCount: profile.followingCount || 0,
        isFollowing: Boolean(profile.isFollowing),
        avgRating: avg,
        avgRatingText: cnt > 0 ? ('★ ' + avg.toFixed(1)) : '暂无',
        ratingCount: cnt
      },
      list: list,
      total: postsRes.total || list.length,
      page: postsRes.page || 1,
      size: postsRes.size || 20,
      hasMore: Boolean(postsRes.hasMore)
    };
  });
}

function previewModeration() {
  return Promise.resolve({
    status: 'AUTO_PASS',
    riskScore: 0.08,
    riskReason: '发布时将由服务端统一敏感词引擎与 AI 审核实时校验'
  });
}

module.exports = {
  register: register,
  login: login,
  refreshToken: refreshToken,
  changePassword: changePassword,
  logout: logout,
  updateProfile: updateProfile,
  uploadAvatar: uploadAvatar,
  uploadMedia: uploadMedia,
  polishDraft: polishDraft,
  suggestTags: suggestTags,
  createPost: createPost,
  getPosts: getPosts,
  getPostDetail: getPostDetail,
  getMyPosts: getMyPosts,
  updatePost: updatePost,
  deletePost: deletePost,
  likePost: likePost,
  unlikePost: unlikePost,
  ratePost: ratePost,
  createComment: createComment,
  appealPost: appealPost,
  restorePost: restorePost,
  setPostVisibility: setPostVisibility,
  favoritePost: favoritePost,
  unfavoritePost: unfavoritePost,
  getDrafts: getDrafts,
  saveDraft: saveDraft,
  updateDraft: updateDraft,
  deleteDraft: deleteDraft,
  publishDraft: publishDraft,
  getMyInteractions: getMyInteractions,
  followUser: followUser,
  unfollowUser: unfollowUser,
  getFollowList: getFollowList,
  getUnreadSummary: getUnreadSummary,
  getNotifications: getNotifications,
  markNotificationsRead: markNotificationsRead,
  getConversations: getConversations,
  getConversationMessages: getConversationMessages,
  sendDirectMessage: sendDirectMessage,
  getHotTags: getHotTags,
  getPresetAvatars: getPresetAvatars,
  getClassmates: getClassmates,
  getClassmateDetail: getClassmateDetail,
  getClassmateProfile: getClassmateDetail,
  previewModeration: previewModeration
};
