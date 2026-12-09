'use strict';

var DEFAULTS = {
  USE_MOCK: true,
  MODE: 'mock',
  BASE_URL: 'https://api.campuscircle.example.edu',
  CLASS_NAME: '计算机 2024 级',
  TIMEOUTS: {
    DEFAULT: 10000,
    A1_POLISH: 8000,
    A2_TAGS: 6000,
    A4_SEARCH: 3500,
    UPLOAD: 30000
  }
};

function cloneTimeouts(src) {
  var t = src || DEFAULTS.TIMEOUTS;
  return {
    DEFAULT: Number(t.DEFAULT) || DEFAULTS.TIMEOUTS.DEFAULT,
    A1_POLISH: Number(t.A1_POLISH) || DEFAULTS.TIMEOUTS.A1_POLISH,
    A2_TAGS: Number(t.A2_TAGS) || DEFAULTS.TIMEOUTS.A2_TAGS,
    A4_SEARCH: Number(t.A4_SEARCH) || DEFAULTS.TIMEOUTS.A4_SEARCH,
    UPLOAD: Number(t.UPLOAD) || DEFAULTS.TIMEOUTS.UPLOAD
  };
}

function normalizeBaseUrl(url) {
  return String(url || '').trim().replace(/\/+$/, '');
}

var env = {
  USE_MOCK: DEFAULTS.USE_MOCK,
  MODE: DEFAULTS.MODE,
  BASE_URL: DEFAULTS.BASE_URL,
  CLASS_NAME: DEFAULTS.CLASS_NAME,
  TIMEOUTS: cloneTimeouts(DEFAULTS.TIMEOUTS),

  isMockMode: function () {
    return Boolean(env.USE_MOCK);
  },

  getMode: function () {
    return env.isMockMode() ? 'mock' : 'http';
  },

  getBaseUrl: function () {
    return normalizeBaseUrl(env.BASE_URL);
  },

  setUseMock: function (flag, baseUrl) {
    env.USE_MOCK = Boolean(flag);
    env.MODE = env.USE_MOCK ? 'mock' : 'http';
    if (typeof baseUrl === 'string' && baseUrl.trim()) {
      env.BASE_URL = normalizeBaseUrl(baseUrl);
    }
    return env.getConfig();
  },

  setMode: function (mode, baseUrl) {
    var normalized = String(mode || '').trim().toLowerCase();
    if (normalized === 'http') {
      return env.setUseMock(false, baseUrl);
    }
    return env.setUseMock(true, baseUrl);
  },

  setBaseUrl: function (url) {
    var clean = normalizeBaseUrl(url);
    if (!clean) {
      throw new Error('BASE_URL 不能为空');
    }
    env.BASE_URL = clean;
    return env.BASE_URL;
  },

  setConfig: function (partial) {
    if (!partial || typeof partial !== 'object') {
      return env.getConfig();
    }
    if (Object.prototype.hasOwnProperty.call(partial, 'USE_MOCK')) {
      env.USE_MOCK = Boolean(partial.USE_MOCK);
      env.MODE = env.USE_MOCK ? 'mock' : 'http';
    } else if (Object.prototype.hasOwnProperty.call(partial, 'MODE')) {
      env.MODE = String(partial.MODE).toLowerCase() === 'http' ? 'http' : 'mock';
      env.USE_MOCK = env.MODE !== 'http';
    }
    if (typeof partial.BASE_URL === 'string' && partial.BASE_URL.trim()) {
      env.BASE_URL = normalizeBaseUrl(partial.BASE_URL);
    }
    if (typeof partial.CLASS_NAME === 'string' && partial.CLASS_NAME.trim()) {
      env.CLASS_NAME = partial.CLASS_NAME.trim();
    }
    if (partial.TIMEOUTS && typeof partial.TIMEOUTS === 'object') {
      env.TIMEOUTS = cloneTimeouts(Object.assign({}, env.TIMEOUTS, partial.TIMEOUTS));
    }
    return env.getConfig();
  },

  getConfig: function () {
    return {
      USE_MOCK: env.isMockMode(),
      MODE: env.getMode(),
      BASE_URL: env.getBaseUrl(),
      CLASS_NAME: env.CLASS_NAME,
      TIMEOUTS: cloneTimeouts(env.TIMEOUTS)
    };
  },

  resetConfig: function () {
    env.USE_MOCK = DEFAULTS.USE_MOCK;
    env.MODE = DEFAULTS.MODE;
    env.BASE_URL = DEFAULTS.BASE_URL;
    env.CLASS_NAME = DEFAULTS.CLASS_NAME;
    env.TIMEOUTS = cloneTimeouts(DEFAULTS.TIMEOUTS);
    return env.getConfig();
  }
};

// Optional storage override on load (safe-guarded for Node v24 & Miniprogram)
(function loadStorageOverride() {
  if (typeof wx !== 'undefined' && typeof wx.getStorageSync === 'function') {
    try {
      var stored = wx.getStorageSync('cc_env_override');
      if (typeof stored === 'string' && stored.trim()) {
        stored = JSON.parse(stored);
      }
      if (stored && typeof stored === 'object') {
        env.setConfig(stored);
      }
    } catch (e) {
      // Ignore storage override errors silently
    }
  }
})();

module.exports = env;
