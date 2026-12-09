'use strict';

var env = require('../config/env');
var auth = require('../utils/auth');
var requestModule = require('./request');
var mockData = require('../mock/mock-data');
var mockAdapter = require('../mock/mock-adapter');

function checkMockModeError() {
  if (!env.isMockMode()) {
    return Promise.reject(requestModule.ApiError({
      code: 40301,
      message: '仅 Mock 演示模式支持此操作'
    }));
  }
  return null;
}

// 1. Auth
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
  auth.clearSession();
  return Promise.resolve({ ok: true });
}

// 2. Profile & Media
function updateProfile(payload) {
  var p = payload || {};
  var body = {
    nickname: p.nickname,
    bio: p.bio
  };
  if (typeof p.avatarUrl === 'string' && p.avatarUrl.trim()) {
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
  var fileObj = (fileOrPath && typeof fileOrPath === 'object') ? fileOrPath : null;
  return requestModule.upload({
    url: '/api/v1/users/me/avatar',
    filePath: filePath,
    fileObj: fileObj,
    fileSize: opts.size || (fileObj && fileObj.size) || 0,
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
  var form = Object.assign({}, opts.formData || {}, {
    kind: mediaKind
  });
  if (fileObj && fileObj.size !== undefined) form.size = fileObj.size;
  if (fileObj && fileObj.duration !== undefined) form.durationSec = fileObj.duration;
  return requestModule.upload({
    url: '/api/v1/media/upload',
    filePath: filePath,
    fileObj: fileObj,
    fileSize: opts.size || (fileObj && fileObj.size) || 0,
    name: 'file',
    formData: form,
    timeout: env.TIMEOUTS.UPLOAD,
    onProgress: opts.onProgress
  });
}

// 3. AI A1 & A2
function polishDraft(payload) {
  var p = payload || {};
  return requestModule.post('/api/v1/ai/polish', {
    draft: p.draft,
    tone: p.tone || 'lively'
  }, {
    timeout: env.TIMEOUTS.A1_POLISH
  });
}

function suggestTags(payload) {
  var p = payload || {};
  return requestModule.post('/api/v1/ai/tags', {
    content: p.content,
    mediaDesc: p.mediaDesc || 'TEXT'
  }, {
    timeout: env.TIMEOUTS.A2_TAGS
  });
}

// 4. Posts & Interactions
function createPost(payload) {
  return requestModule.post('/api/v1/posts', payload || {});
}

function getPosts(query) {
  var q = query || {};
  return requestModule.get('/api/v1/posts', q, {
    timeout: q.q ? env.TIMEOUTS.A4_SEARCH : env.TIMEOUTS.DEFAULT
  });
}

function getPostDetail(postId) {
  return requestModule.get('/api/v1/posts/' + encodeURIComponent(postId));
}

function getMyPosts(query) {
  return requestModule.get('/api/v1/posts/mine', query || {});
}

function updatePost(postId, payload) {
  return requestModule.put('/api/v1/posts/' + encodeURIComponent(postId), payload || {});
}

function deletePost(postId) {
  return requestModule.del('/api/v1/posts/' + encodeURIComponent(postId));
}

function likePost(postId) {
  return requestModule.put('/api/v1/posts/' + encodeURIComponent(postId) + '/like', {});
}

function unlikePost(postId) {
  return requestModule.del('/api/v1/posts/' + encodeURIComponent(postId) + '/like', {});
}

function ratePost(postId, score) {
  return requestModule.put('/api/v1/posts/' + encodeURIComponent(postId) + '/rating', {
    score: score
  });
}

function createComment(postId, payload) {
  return requestModule.post('/api/v1/posts/' + encodeURIComponent(postId) + '/comments', payload || {});
}

function appealPost(postId, payload) {
  return requestModule.post('/api/v1/posts/' + encodeURIComponent(postId) + '/appeal', payload || {});
}

function restorePost(postId) {
  return requestModule.post('/api/v1/posts/' + encodeURIComponent(postId) + '/restore', {});
}

function setPostVisibility(postId, visibility) {
  return requestModule.put('/api/v1/posts/' + encodeURIComponent(postId) + '/visibility', {
    visibility: visibility
  });
}

function favoritePost(postId) {
  return requestModule.put('/api/v1/posts/' + encodeURIComponent(postId) + '/favorite', {});
}

function unfavoritePost(postId) {
  return requestModule.del('/api/v1/posts/' + encodeURIComponent(postId) + '/favorite', {});
}

// 4b. Drafts & Personal Interactions (R3, R4)
function getDrafts() {
  return requestModule.get('/api/v1/drafts', {});
}

function saveDraft(payload) {
  return requestModule.post('/api/v1/drafts', payload || {});
}

function updateDraft(draftId, payload) {
  return requestModule.put('/api/v1/drafts/' + encodeURIComponent(draftId), payload || {});
}

function deleteDraft(draftId) {
  return requestModule.del('/api/v1/drafts/' + encodeURIComponent(draftId), {});
}

function publishDraft(draftOrId) {
  var resolveDraft = typeof draftOrId === 'string'
    ? getDrafts().then(function (res) {
        var list = (res && res.list) || [];
        for (var i = 0; i < list.length; i += 1) {
          if (list[i].id === draftOrId) return list[i];
        }
        throw requestModule.ApiError({ code: 404, message: '草稿不存在' });
      })
    : Promise.resolve(draftOrId);

  return resolveDraft.then(function (draft) {
    if (!draft) {
      throw requestModule.ApiError({ code: 404, message: '草稿不存在' });
    }
    var media = Array.isArray(draft.media) ? draft.media : [];
    var mediaIds = [];
    for (var i = 0; i < media.length; i += 1) {
      if (media[i] && media[i].mediaId) {
        mediaIds.push(media[i].mediaId);
      }
    }
    var payload = {
      title: draft.title || '',
      content: draft.content || '',
      tags: Array.isArray(draft.tags) ? draft.tags : [],
      aspectRatio: draft.aspectRatio || '3:4',
      draftId: draft.id
    };
    if (mediaIds.length > 0) {
      payload.mediaIds = mediaIds;
    } else if (draft.video) {
      payload.mediaPreview = Object.assign({ kind: 'VIDEO' }, draft.video);
    } else if (Array.isArray(draft.images) && draft.images.length > 0) {
      payload.mediaPreview = { kind: 'IMAGE', images: draft.images.slice() };
    }
    return createPost(payload);
  });
}

function getMyInteractions(type) {
  return requestModule.get('/api/v1/users/me/interactions', {
    type: type || 'liked'
  });
}

// 4c. Follows, Notifications & Direct Messages (R2)
function followUser(userId) {
  return requestModule.put('/api/v1/users/' + encodeURIComponent(userId) + '/follow', {});
}

function unfollowUser(userId) {
  return requestModule.del('/api/v1/users/' + encodeURIComponent(userId) + '/follow', {});
}

function getFollowList(userId, type) {
  var uid = userId || 'me';
  return requestModule.get('/api/v1/users/' + encodeURIComponent(uid) + '/follows', {
    type: type || 'followers'
  });
}

function getUnreadSummary() {
  return requestModule.get('/api/v1/messages/unread', {});
}

function getNotifications(query) {
  return requestModule.get('/api/v1/messages/notifications', query || {});
}

function markNotificationsRead(ids) {
  return requestModule.put('/api/v1/messages/notifications/read', {
    ids: Array.isArray(ids) ? ids : []
  });
}

function getConversations() {
  return requestModule.get('/api/v1/messages/conversations', {});
}

function getConversationMessages(peerId) {
  return requestModule.get('/api/v1/messages/conversations/' + encodeURIComponent(peerId), {});
}

function sendDirectMessage(peerId, content) {
  var text = typeof content === 'string' ? content : ((content && content.content) || '');
  return requestModule.post('/api/v1/messages/conversations/' + encodeURIComponent(peerId), {
    content: text
  });
}

// 5. Supplemental Domain & QA/Demo Helpers
function getHotTags() {
  if (env.isMockMode()) {
    return Promise.resolve(mockAdapter.getHotTags());
  }
  return Promise.resolve(mockData.HOT_TAGS.slice());
}

function getPresetAvatars() {
  return Promise.resolve(mockAdapter.getPresetAvatars());
}

function getClassmates() {
  if (!auth.isAuthenticated()) {
    return Promise.reject(requestModule.ApiError({ code: 40101, message: '请先登录' }));
  }
  if (env.isMockMode()) {
    return Promise.resolve(mockAdapter.getClassmates());
  }
  return getPosts({ page: 1, size: 50 }).then(function (res) {
    var map = {};
    var list = (res && res.list) || [];
    for (var i = 0; i < list.length; i += 1) {
      var item = list[i];
      if (!map[item.authorId]) {
        map[item.authorId] = {
          id: item.authorId,
          nickname: item.authorNickname || item.authorName,
          name: item.authorNickname || item.authorName,
          avatarUrl: item.authorAvatarUrl || item.authorAvatar,
          className: env.CLASS_NAME
        };
      }
    }
    return Object.keys(map).map(function (k) { return map[k]; });
  });
}

function getClassmateDetail(authorId, query) {
  if (!auth.isAuthenticated()) {
    return Promise.reject(requestModule.ApiError({ code: 40101, message: '请先登录' }));
  }
  if (auth.getMustChangePwd()) {
    return Promise.reject(requestModule.ApiError({ code: 40302, message: 'PWD_CHANGE_REQUIRED' }));
  }
  if (env.isMockMode()) {
    var detail = mockAdapter.getClassmateDetail(authorId, query);
    if (!detail) {
      return Promise.reject(requestModule.ApiError({ code: 404, message: '同学不存在' }));
    }
    return Promise.resolve(detail);
  }
  return getPosts(Object.assign({}, query || {}, { authorId: authorId })).then(function (res) {
    var list = (res && res.list) || [];
    var first = list[0];
    var author = first
      ? {
          id: authorId,
          nickname: first.authorNickname || first.authorName || '同学',
          name: first.authorNickname || first.authorName || '同学',
          avatarUrl: first.authorAvatarUrl || first.authorAvatar || mockData.PRESET_AVATARS[0].dataUri,
          studentNo: first.authorStudentNo || '',
          className: env.CLASS_NAME,
          bio: ''
        }
      : {
          id: authorId,
          nickname: '同班同学',
          name: '同班同学',
          avatarUrl: mockData.PRESET_AVATARS[0].dataUri,
          studentNo: '',
          className: env.CLASS_NAME,
          bio: ''
        };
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
      author: author,
      stats: {
        postCount: (res && res.total) || list.length,
        avgRating: avg,
        avgRatingText: cnt > 0 ? ('★ ' + avg.toFixed(1)) : '暂无',
        ratingCount: cnt
      },
      list: list,
      total: (res && res.total) || list.length,
      page: (res && res.page) || 1,
      size: (res && res.size) || 20,
      hasMore: Boolean(res && res.hasMore)
    };
  });
}

function previewModeration(payload) {
  return Promise.resolve(mockAdapter.previewModeration(payload));
}

function getAiTimeoutSimulated() {
  return Promise.resolve(mockAdapter.getAiTimeoutSimulated());
}

function setAiTimeoutSimulated(enabled) {
  return Promise.resolve(mockAdapter.setAiTimeoutSimulated(enabled));
}

function resetDemoData() {
  var mockErr = checkMockModeError();
  if (mockErr) return mockErr;
  mockAdapter.resetDatabase();
  var current = auth.getCurrentUser();
  if (current) {
    var session = mockAdapter.demoLoginAsUser(current.id || 'u1');
    return Promise.resolve({ ok: true, session: session });
  }
  return Promise.resolve({ ok: true, session: null });
}

function demoLoginAsUser(userId) {
  var mockErr = checkMockModeError();
  if (mockErr) return mockErr;
  try {
    return Promise.resolve(mockAdapter.demoLoginAsUser(userId));
  } catch (e) {
    return Promise.reject(e);
  }
}

function demoAdvanceTranscode(postId, targetStatus) {
  var mockErr = checkMockModeError();
  if (mockErr) return mockErr;
  try {
    return Promise.resolve(mockAdapter.demoAdvanceTranscode(postId, targetStatus));
  } catch (e) {
    return Promise.reject(e);
  }
}

function demoAdvanceModeration(postId) {
  var mockErr = checkMockModeError();
  if (mockErr) return mockErr;
  try {
    return Promise.resolve(mockAdapter.demoAdvanceModeration(postId));
  } catch (e) {
    return Promise.reject(e);
  }
}

function demoSimulateAdminReviewDecision(postId, decision, comment) {
  var mockErr = checkMockModeError();
  if (mockErr) return mockErr;
  try {
    return Promise.resolve(mockAdapter.demoSimulateAdminReviewDecision(postId, decision, comment));
  } catch (e) {
    return Promise.reject(e);
  }
}

function demoSimulateAdminAppealDecision(postId, approved, reply) {
  var mockErr = checkMockModeError();
  if (mockErr) return mockErr;
  try {
    return Promise.resolve(mockAdapter.demoSimulateAdminAppealDecision(postId, approved, reply));
  } catch (e) {
    return Promise.reject(e);
  }
}

function demoRevokeUserToken(userId, opts) {
  var mockErr = checkMockModeError();
  if (mockErr) return mockErr;
  try {
    return Promise.resolve(mockAdapter.demoRevokeUserToken(userId, opts));
  } catch (e) {
    return Promise.reject(e);
  }
}

function demoGetAuditLogs(targetId) {
  var mockErr = checkMockModeError();
  if (mockErr) return mockErr;
  try {
    return Promise.resolve(mockAdapter.demoGetAuditLogs(targetId));
  } catch (e) {
    return Promise.reject(e);
  }
}

module.exports = {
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
  previewModeration: previewModeration,
  getAiTimeoutSimulated: getAiTimeoutSimulated,
  setAiTimeoutSimulated: setAiTimeoutSimulated,
  resetDemoData: resetDemoData,
  demoResetData: resetDemoData,
  demoLoginAsUser: demoLoginAsUser,
  demoAdvanceTranscode: demoAdvanceTranscode,
  demoAdvanceModeration: demoAdvanceModeration,
  demoSimulateAdminReviewDecision: demoSimulateAdminReviewDecision,
  demoSimulateAdminAppealDecision: demoSimulateAdminAppealDecision,
  demoRevokeUserToken: demoRevokeUserToken,
  demoGetAuditLogs: demoGetAuditLogs
};
