'use strict';

var STORAGE_KEYS = {
  ACCESS_TOKEN: 'cc_access_token',
  REFRESH_TOKEN: 'cc_refresh_token',
  CURRENT_USER: 'cc_current_user',
  MUST_CHANGE_PWD: 'cc_must_change_pwd',
  AI_TIMEOUT_ENABLED: 'cc_ai_timeout_enabled',
  TRANSCODE_FAIL_ENABLED: 'cc_transcode_fail_enabled',
  MOCK_DB: 'cc_mock_db_v1',
  THEME: 'cc_theme'
};

var memoryStore = Object.create(null);
var memoryAuthoritativeKeys = Object.create(null);

function getItem(key, defaultValue) {
  if (memoryAuthoritativeKeys[key]) {
    if (Object.prototype.hasOwnProperty.call(memoryStore, key)) {
      return memoryStore[key];
    }
    return defaultValue !== undefined ? defaultValue : null;
  }
  if (typeof wx !== 'undefined' && typeof wx.getStorageSync === 'function') {
    try {
      var val = wx.getStorageSync(key);
      if (val !== '' && val !== undefined && val !== null) {
        return val;
      }
    } catch (e) {
      // Fall back to memory store
    }
  }
  if (Object.prototype.hasOwnProperty.call(memoryStore, key)) {
    return memoryStore[key];
  }
  return defaultValue !== undefined ? defaultValue : null;
}

function setItem(key, value) {
  memoryStore[key] = value;
  if (typeof wx !== 'undefined' && typeof wx.setStorageSync === 'function') {
    try {
      wx.setStorageSync(key, value);
      delete memoryAuthoritativeKeys[key];
    } catch (e) {
      memoryAuthoritativeKeys[key] = true;
    }
  }
}

function removeItem(key) {
  delete memoryStore[key];
  if (typeof wx !== 'undefined' && typeof wx.removeStorageSync === 'function') {
    try {
      wx.removeStorageSync(key);
      delete memoryAuthoritativeKeys[key];
    } catch (e) {
      memoryAuthoritativeKeys[key] = true;
    }
  }
}

function clearMemoryFallback() {
  var keys = Object.keys(memoryStore);
  for (var i = 0; i < keys.length; i += 1) {
    delete memoryStore[keys[i]];
  }
  var authKeys = Object.keys(memoryAuthoritativeKeys);
  for (var j = 0; j < authKeys.length; j += 1) {
    delete memoryAuthoritativeKeys[authKeys[j]];
  }
}

function sanitizeUser(user) {
  if (!user || typeof user !== 'object') {
    return null;
  }
  var copy = {};
  var keys = Object.keys(user);
  for (var i = 0; i < keys.length; i += 1) {
    var k = keys[i];
    if (k !== 'password') {
      copy[k] = user[k];
    }
  }
  if (copy.nickname && !copy.name) {
    copy.name = copy.nickname;
  } else if (copy.name && !copy.nickname) {
    copy.nickname = copy.name;
  }
  if (copy.avatarUrl && !copy.avatar) {
    copy.avatar = copy.avatarUrl;
  } else if (copy.avatar && !copy.avatarUrl) {
    copy.avatarUrl = copy.avatar;
  }
  return copy;
}

function getAccessToken() {
  var tok = getItem(STORAGE_KEYS.ACCESS_TOKEN, null);
  return tok ? String(tok) : null;
}

function setAccessToken(token) {
  if (token) {
    setItem(STORAGE_KEYS.ACCESS_TOKEN, String(token));
  } else {
    removeItem(STORAGE_KEYS.ACCESS_TOKEN);
  }
}

function getRefreshToken() {
  var tok = getItem(STORAGE_KEYS.REFRESH_TOKEN, null);
  return tok ? String(tok) : null;
}

function setRefreshToken(token) {
  if (token) {
    setItem(STORAGE_KEYS.REFRESH_TOKEN, String(token));
  } else {
    removeItem(STORAGE_KEYS.REFRESH_TOKEN);
  }
}

function setTokens(tokens) {
  if (!tokens || typeof tokens !== 'object') {
    return;
  }
  if (Object.prototype.hasOwnProperty.call(tokens, 'accessToken')) {
    setAccessToken(tokens.accessToken);
  }
  if (Object.prototype.hasOwnProperty.call(tokens, 'refreshToken')) {
    setRefreshToken(tokens.refreshToken);
  }
}

function getCurrentUser() {
  var raw = getItem(STORAGE_KEYS.CURRENT_USER, null);
  if (!raw) {
    return null;
  }
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw);
    } catch (e) {
      return null;
    }
  }
  return sanitizeUser(raw);
}

function setCurrentUser(user) {
  if (!user || typeof user !== 'object') {
    removeItem(STORAGE_KEYS.CURRENT_USER);
    return null;
  }
  var safe = sanitizeUser(user);
  setItem(STORAGE_KEYS.CURRENT_USER, safe);
  return safe;
}

function getMustChangePwd() {
  var flag = getItem(STORAGE_KEYS.MUST_CHANGE_PWD, false);
  if (flag === true || flag === 'true') {
    return true;
  }
  var user = getCurrentUser();
  return Boolean(user && user.mustChangePwd);
}

function setMustChangePwd(flag) {
  var boolFlag = Boolean(flag);
  setItem(STORAGE_KEYS.MUST_CHANGE_PWD, boolFlag);
  var user = getCurrentUser();
  if (user) {
    user.mustChangePwd = boolFlag;
    setCurrentUser(user);
  }
  return boolFlag;
}

function setSession(payload) {
  if (!payload || typeof payload !== 'object') {
    clearSession();
    return null;
  }
  if (Object.prototype.hasOwnProperty.call(payload, 'accessToken')) {
    setAccessToken(payload.accessToken);
  }
  if (Object.prototype.hasOwnProperty.call(payload, 'refreshToken')) {
    setRefreshToken(payload.refreshToken);
  }
  if (payload.user) {
    setCurrentUser(payload.user);
  }
  var mustChange = payload.mustChangePwd !== undefined
    ? Boolean(payload.mustChangePwd)
    : Boolean(payload.user && payload.user.mustChangePwd);
  setMustChangePwd(mustChange);
  return getSession();
}

function getSession() {
  var accessToken = getAccessToken();
  var user = getCurrentUser();
  if (!accessToken || !user) {
    return null;
  }
  return {
    accessToken: accessToken,
    refreshToken: getRefreshToken() || '',
    mustChangePwd: getMustChangePwd(),
    user: user
  };
}

function clearSession() {
  removeItem(STORAGE_KEYS.ACCESS_TOKEN);
  removeItem(STORAGE_KEYS.REFRESH_TOKEN);
  removeItem(STORAGE_KEYS.CURRENT_USER);
  removeItem(STORAGE_KEYS.MUST_CHANGE_PWD);
}

function isAuthenticated() {
  return Boolean(getAccessToken() && getCurrentUser());
}

function getAiTimeoutEnabled() {
  var val = getItem(STORAGE_KEYS.AI_TIMEOUT_ENABLED, false);
  return val === true || val === 'true';
}

function setAiTimeoutEnabled(flag) {
  var boolFlag = Boolean(flag);
  setItem(STORAGE_KEYS.AI_TIMEOUT_ENABLED, boolFlag);
  return boolFlag;
}

function getTranscodeFailEnabled() {
  var val = getItem(STORAGE_KEYS.TRANSCODE_FAIL_ENABLED, false);
  return val === true || val === 'true';
}

function setTranscodeFailEnabled(flag) {
  var boolFlag = Boolean(flag);
  setItem(STORAGE_KEYS.TRANSCODE_FAIL_ENABLED, boolFlag);
  return boolFlag;
}

module.exports = {
  STORAGE_KEYS: STORAGE_KEYS,
  getItem: getItem,
  setItem: setItem,
  removeItem: removeItem,
  clearMemoryFallback: clearMemoryFallback,
  getAccessToken: getAccessToken,
  setAccessToken: setAccessToken,
  getRefreshToken: getRefreshToken,
  setRefreshToken: setRefreshToken,
  setTokens: setTokens,
  getCurrentUser: getCurrentUser,
  setCurrentUser: setCurrentUser,
  setUser: setCurrentUser,
  getMustChangePwd: getMustChangePwd,
  setMustChangePwd: setMustChangePwd,
  getSession: getSession,
  setSession: setSession,
  clearSession: clearSession,
  isAuthenticated: isAuthenticated,
  getAiTimeoutEnabled: getAiTimeoutEnabled,
  setAiTimeoutEnabled: setAiTimeoutEnabled,
  getTranscodeFailEnabled: getTranscodeFailEnabled,
  setTranscodeFailEnabled: setTranscodeFailEnabled
};
