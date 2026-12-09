'use strict';

var auth = require('../utils/auth');
var format = require('../utils/format');
var validator = require('../utils/validator');
var mockData = require('./mock-data');

var pendingTimers = [];
var seqCounter = 100;

function nextId(prefix) {
  seqCounter += 1;
  return prefix + '_' + Date.now().toString(36) + '_' + seqCounter;
}

function makeTraceId() {
  seqCounter += 1;
  return 'mock-' + Date.now().toString(36) + '-' + seqCounter;
}

function ok(data, message) {
  return {
    code: 0,
    message: message || 'ok',
    data: data !== undefined ? data : {},
    traceId: makeTraceId(),
    timestamp: Math.floor(Date.now() / 1000)
  };
}

function fail(code, message, data) {
  return {
    code: code,
    message: message || '请求失败',
    data: data !== undefined ? data : null,
    traceId: makeTraceId(),
    timestamp: Math.floor(Date.now() / 1000)
  };
}

function scheduleTimer(fn, delayMs) {
  var timer = setTimeout(function () {
    var idx = pendingTimers.indexOf(timer);
    if (idx !== -1) {
      pendingTimers.splice(idx, 1);
    }
    fn();
  }, delayMs);
  if (timer && typeof timer.unref === 'function') {
    timer.unref();
  }
  pendingTimers.push(timer);
  return timer;
}

function clearPendingTimers() {
  for (var i = 0; i < pendingTimers.length; i += 1) {
    clearTimeout(pendingTimers[i]);
  }
  pendingTimers = [];
}

function loadDb() {
  var db = auth.getItem(auth.STORAGE_KEYS.MOCK_DB, null);
  if (typeof db === 'string') {
    try {
      db = JSON.parse(db);
    } catch (e) {
      db = null;
    }
  }
  if (!db || !Array.isArray(db.users) || !Array.isArray(db.posts)) {
    db = mockData.createInitialDatabase();
    auth.setItem(auth.STORAGE_KEYS.MOCK_DB, db);
  }
  if (!Array.isArray(db.follows)) {
    db.follows = [];
  }
  if (!Array.isArray(db.notifications)) {
    db.notifications = [];
  }
  if (!Array.isArray(db.directMessages)) {
    db.directMessages = [];
  }
  if (!Array.isArray(db.drafts)) {
    db.drafts = [];
  }
  if (!Array.isArray(db.uploadedMedia)) {
    db.uploadedMedia = [];
  }
  if (!Array.isArray(db.auditLogs)) {
    db.auditLogs = [];
  }
  for (var pi = 0; pi < db.posts.length; pi += 1) {
    if (!db.posts[pi].visibility) {
      db.posts[pi].visibility = 'PUBLIC';
    }
    if (!Array.isArray(db.posts[pi].favorites)) {
      db.posts[pi].favorites = [];
    }
  }
  return db;
}

function saveDb(db) {
  auth.setItem(auth.STORAGE_KEYS.MOCK_DB, db);
  return db;
}

function resetDatabase() {
  clearPendingTimers();
  var fresh = mockData.createInitialDatabase();
  auth.setAiTimeoutEnabled(false);
  auth.setTranscodeFailEnabled(false);
  saveDb(fresh);
  return fresh;
}

function findUserById(db, userId) {
  for (var i = 0; i < db.users.length; i += 1) {
    if (db.users[i].id === userId) {
      return db.users[i];
    }
  }
  return null;
}

function findUserByStudentNo(db, studentNo) {
  var clean = String(studentNo || '').trim();
  for (var i = 0; i < db.users.length; i += 1) {
    if (db.users[i].studentNo === clean) {
      return db.users[i];
    }
  }
  return null;
}

function findPostById(db, postId) {
  for (var i = 0; i < db.posts.length; i += 1) {
    if (db.posts[i].id === postId) {
      return db.posts[i];
    }
  }
  return null;
}

function encodeToken(payload) {
  var json = JSON.stringify(payload);
  var encoded = encodeURIComponent(json);
  return 'cc_jwt.' + encoded + '.mock';
}

function decodeToken(token) {
  if (!token || typeof token !== 'string') {
    return null;
  }
  var parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'cc_jwt' || parts[2] !== 'mock') {
    return null;
  }
  try {
    return JSON.parse(decodeURIComponent(parts[1]));
  } catch (e) {
    return null;
  }
}

function issueTokenPair(user) {
  var nowSec = Math.floor(Date.now() / 1000);
  var accessToken = encodeToken({
    uid: user.id,
    tv: user.tokenVersion || 1,
    typ: 'access',
    iat: nowSec,
    exp: nowSec + 7200,
    jti: nextId('at')
  });
  var refreshToken = encodeToken({
    uid: user.id,
    tv: user.tokenVersion || 1,
    typ: 'refresh',
    iat: nowSec,
    exp: nowSec + 7 * 86400,
    jti: nextId('rt')
  });
  return { accessToken: accessToken, refreshToken: refreshToken };
}

function toUserDto(u) {
  if (!u) {
    return null;
  }
  var avatar = u.avatarUrl || u.avatar || mockData.PRESET_AVATARS[0].dataUri;
  var nick = u.nickname || u.name || '同学';
  return {
    id: u.id,
    studentNo: u.studentNo,
    nickname: nick,
    name: nick,
    className: u.className || mockData.CLASS_NAME,
    avatarUrl: avatar,
    avatar: avatar,
    bio: u.bio || '',
    role: u.role || 'STUDENT',
    mustChangePwd: Boolean(u.mustChangePwd)
  };
}

function computeRatingStats(ratingsObj, viewerId) {
  var ratings = ratingsObj || {};
  var keys = Object.keys(ratings);
  var sum = 0;
  var dist = [0, 0, 0, 0, 0];
  for (var i = 0; i < keys.length; i += 1) {
    var score = Number(ratings[keys[i]]);
    if (score >= 1 && score <= 5) {
      sum += score;
      dist[score - 1] += 1;
    }
  }
  var count = keys.length;
  var avg = count > 0 ? Number((sum / count).toFixed(1)) : 0;
  var myScore = viewerId && ratings[viewerId] ? Number(ratings[viewerId]) : 0;
  return {
    avgRating: avg,
    ratingCount: count,
    myScore: myScore,
    ratingDist: dist
  };
}

function countComments(comments) {
  var list = Array.isArray(comments) ? comments : [];
  var total = 0;
  for (var i = 0; i < list.length; i += 1) {
    total += 1;
    if (Array.isArray(list[i].replies)) {
      total += list[i].replies.length;
    }
  }
  return total;
}

function normalizeMediaType(mt) {
  var upper = String(mt || 'TEXT').toUpperCase();
  if (upper === 'IMAGES' || upper === 'IMAGE') return 'IMAGE';
  if (upper === 'VIDEO') return 'VIDEO';
  return 'TEXT';
}

function toPostCardDto(post, db, viewerId) {
  var author = findUserById(db, post.authorId) || {
    id: post.authorId,
    nickname: '匿名同学',
    avatarUrl: mockData.PRESET_AVATARS[0].dataUri
  };
  var authorNick = author.nickname || author.name || '匿名同学';
  var authorAvatar = author.avatarUrl || author.avatar || mockData.PRESET_AVATARS[0].dataUri;
  var mediaType = normalizeMediaType(post.mediaType);
  var images = Array.isArray(post.images) ? post.images.slice() : [];
  var video = post.video ? Object.assign({}, post.video) : null;
  var transcodeStatus = post.transcodeStatus || (video && video.transcodeStatus) || 'READY';
  if (video) {
    video.transcodeStatus = transcodeStatus;
    video.durationSec = video.durationSec !== undefined ? video.durationSec : (video.duration || 0);
    video.duration = video.durationSec;
    video.status = transcodeStatus === 'READY'
      ? 'ready'
      : (transcodeStatus === 'FAILED' ? 'failed' : 'transcoding');
  }
  var coverUrl = '';
  if (mediaType === 'IMAGE' && images.length > 0) {
    coverUrl = images[0];
  } else if (mediaType === 'VIDEO' && video) {
    coverUrl = video.posterUri || video.thumbUrl || '';
  }

  var likes = Array.isArray(post.likes) ? post.likes : [];
  var favorites = Array.isArray(post.favorites) ? post.favorites : [];
  var ratingInfo = computeRatingStats(post.ratings, viewerId);
  var visibility = post.visibility === 'PRIVATE' ? 'PRIVATE' : 'PUBLIC';

  return {
    id: post.id,
    authorId: post.authorId,
    authorNickname: authorNick,
    authorName: authorNick,
    authorAvatarUrl: authorAvatar,
    authorAvatar: authorAvatar,
    createdDate: post.createdDate,
    createdTime: post.createdTime,
    editedAt: post.editedAt || null,
    mediaType: mediaType,
    aspectRatio: post.aspectRatio || (mediaType === 'VIDEO' ? '16:9' : '3:4'),
    images: images,
    coverUrl: coverUrl,
    imagesCount: images.length,
    video: video,
    media: Array.isArray(post.media) ? post.media.slice() : [],
    transcodeStatus: transcodeStatus,
    content: post.content || '',
    title: String(post.title || '').trim() || String(post.content || '').replace(/\s+/g, ' ').trim().slice(0, 22) || '校园动态',
    aiSummary: post.aiSummary || '',
    tags: Array.isArray(post.tags) ? post.tags.slice() : [],
    editorialTheme: post.editorialTheme !== undefined ? post.editorialTheme : 0,
    visibility: visibility,
    isPrivate: visibility === 'PRIVATE',
    likeCount: likes.length,
    isLiked: Boolean(viewerId && likes.indexOf(viewerId) !== -1),
    favoriteCount: favorites.length,
    isFavorited: Boolean(viewerId && favorites.indexOf(viewerId) !== -1),
    commentCount: countComments(post.comments),
    avgRating: ratingInfo.avgRating,
    ratingCount: ratingInfo.ratingCount,
    myScore: ratingInfo.myScore
  };
}

function enrichComments(comments, db) {
  var list = Array.isArray(comments) ? comments : [];
  return list.map(function (c) {
    var u = findUserById(db, c.authorId);
    var nick = (u && (u.nickname || u.name)) || c.authorNickname || c.authorName || '同学';
    var avatar = (u && (u.avatarUrl || u.avatar)) || c.authorAvatarUrl || mockData.PRESET_AVATARS[0].dataUri;
    var replies = Array.isArray(c.replies) ? c.replies.map(function (r) {
      var ru = findUserById(db, r.authorId);
      var rNick = (ru && (ru.nickname || ru.name)) || r.authorNickname || r.authorName || '同学';
      var rAvatar = (ru && (ru.avatarUrl || ru.avatar)) || r.authorAvatarUrl || mockData.PRESET_AVATARS[0].dataUri;
      return {
        id: r.id,
        authorId: r.authorId,
        authorNickname: rNick,
        authorName: rNick,
        authorAvatarUrl: rAvatar,
        parentId: r.parentId || c.id,
        replyToUserId: r.replyToUserId || null,
        replyToNickname: r.replyToNickname || r.replyToName || '',
        content: r.content,
        createdAt: r.createdAt
      };
    }) : [];
    return {
      id: c.id,
      authorId: c.authorId,
      authorNickname: nick,
      authorName: nick,
      authorAvatarUrl: avatar,
      parentId: null,
      replyToUserId: null,
      replyToNickname: '',
      content: c.content,
      createdAt: c.createdAt,
      replies: replies
    };
  });
}

function toPostDetailDto(post, db, viewerId) {
  var base = toPostCardDto(post, db, viewerId);
  var ratingInfo = computeRatingStats(post.ratings, viewerId);
  return Object.assign({}, base, {
    ratingDist: ratingInfo.ratingDist,
    comments: enrichComments(post.comments, db),
    moderationStatus: post.moderationStatus || 'AUTO_PASS',
    dfaLevel: post.dfaLevel || 'NONE',
    riskScore: Number(post.riskScore) || 0,
    riskReason: post.riskReason || '',
    appealStatus: post.appealStatus || 'NONE',
    appealReason: post.appealReason || '',
    appealedAt: post.appealedAt || null,
    appealReply: post.appealReply || '',
    appealCount: Number(post.appealCount) || 0,
    isDeleted: Boolean(post.isDeleted),
    deletedAt: post.deletedAt || null
  });
}

function toMyPostDto(post, db, viewerId) {
  var detail = toPostDetailDto(post, db, viewerId);
  var appealCount = Number(post.appealCount) || 0;
  var canEdit = !post.isDeleted &&
    post.moderationStatus !== 'REJECTED' &&
    post.appealStatus !== 'PENDING';
  var canAppeal = !post.isDeleted &&
    (post.moderationStatus === 'REJECTED' || post.moderationStatus === 'PENDING_REVIEW') &&
    (post.appealStatus === 'NONE' || post.appealStatus === 'REJECTED') &&
    appealCount < 2;
  return Object.assign({}, detail, {
    canEdit: canEdit,
    canAppeal: canAppeal,
    canRestore: Boolean(post.isDeleted),
    canToggleVisibility: !post.isDeleted && post.moderationStatus === 'AUTO_PASS'
  });
}

function makeThreadId(uidA, uidB) {
  return 'dm_' + [String(uidA || ''), String(uidB || '')].sort().join('_');
}

function isFollowingUser(db, followerId, followeeId) {
  if (!followerId || !followeeId) return false;
  for (var i = 0; i < db.follows.length; i += 1) {
    if (db.follows[i].followerId === followerId && db.follows[i].followeeId === followeeId) {
      return true;
    }
  }
  return false;
}

function countFollowers(db, userId) {
  var cnt = 0;
  for (var i = 0; i < db.follows.length; i += 1) {
    if (db.follows[i].followeeId === userId) cnt += 1;
  }
  return cnt;
}

function countFollowing(db, userId) {
  var cnt = 0;
  for (var i = 0; i < db.follows.length; i += 1) {
    if (db.follows[i].followerId === userId) cnt += 1;
  }
  return cnt;
}

function createNotification(db, opts) {
  var o = opts || {};
  if (!o.actorId || !o.targetUserId || o.actorId === o.targetUserId) {
    return null;
  }
  var targetPost = o.post || null;
  var postTitle = o.postTitle || (targetPost && (targetPost.title || String(targetPost.content || '').slice(0, 22))) || '';
  var item = {
    id: nextId('n'),
    type: o.type || 'LIKE',
    actorId: o.actorId,
    targetUserId: o.targetUserId,
    postId: o.postId || (targetPost && targetPost.id) || null,
    postTitle: postTitle,
    snippet: o.snippet || '',
    isRead: false,
    createdAt: format.formatDateTime(new Date())
  };
  db.notifications.unshift(item);
  return item;
}

function formatNotificationActionText(type) {
  if (type === 'FOLLOW') return '关注了你';
  if (type === 'LIKE') return '赞了你的动态';
  if (type === 'FAVORITE') return '收藏了你的动态';
  if (type === 'REPLY') return '回复了你的评论';
  return '评论了你的动态';
}

function toNotificationDto(n, db) {
  var actor = findUserById(db, n.actorId);
  var actorNick = (actor && (actor.nickname || actor.name)) || '同学';
  var actorAvatar = (actor && (actor.avatarUrl || actor.avatar)) || mockData.PRESET_AVATARS[0].dataUri;
  return {
    id: n.id,
    type: n.type,
    actionText: formatNotificationActionText(n.type),
    actorId: n.actorId,
    actorNickname: actorNick,
    actorAvatarUrl: actorAvatar,
    targetUserId: n.targetUserId,
    postId: n.postId || null,
    postTitle: n.postTitle || '',
    snippet: n.snippet || '',
    isRead: Boolean(n.isRead),
    createdAt: n.createdAt
  };
}

function computeUnreadSummary(db, userId) {
  var unreadNotifications = 0;
  var unreadMessages = 0;
  for (var i = 0; i < db.notifications.length; i += 1) {
    if (db.notifications[i].targetUserId === userId && !db.notifications[i].isRead) {
      unreadNotifications += 1;
    }
  }
  for (var j = 0; j < db.directMessages.length; j += 1) {
    if (db.directMessages[j].receiverId === userId && !db.directMessages[j].isRead) {
      unreadMessages += 1;
    }
  }
  return {
    unreadNotifications: unreadNotifications,
    unreadMessages: unreadMessages,
    totalUnread: unreadNotifications + unreadMessages
  };
}

function buildConversationList(db, currentUserId) {
  var threadMap = {};
  for (var i = 0; i < db.directMessages.length; i += 1) {
    var m = db.directMessages[i];
    if (m.senderId !== currentUserId && m.receiverId !== currentUserId) {
      continue;
    }
    var peerId = m.senderId === currentUserId ? m.receiverId : m.senderId;
    var tid = m.threadId || makeThreadId(currentUserId, peerId);
    if (!threadMap[tid]) {
      var peer = findUserById(db, peerId);
      threadMap[tid] = {
        threadId: tid,
        peerId: peerId,
        peerNickname: (peer && (peer.nickname || peer.name)) || '同学',
        peerAvatarUrl: (peer && (peer.avatarUrl || peer.avatar)) || mockData.PRESET_AVATARS[0].dataUri,
        peerCircle: (peer && peer.className) || mockData.CLASS_NAME,
        lastMessage: m.content,
        lastSenderId: m.senderId,
        updatedAt: m.createdAt,
        unreadCount: 0
      };
    }
    var cur = threadMap[tid];
    if (!cur.updatedAt || m.createdAt >= cur.updatedAt) {
      cur.lastMessage = m.content;
      cur.lastSenderId = m.senderId;
      cur.updatedAt = m.createdAt;
    }
    if (m.receiverId === currentUserId && !m.isRead) {
      cur.unreadCount += 1;
    }
  }
  return Object.keys(threadMap)
    .map(function (k) { return threadMap[k]; })
    .sort(function (a, b) {
      return a.updatedAt < b.updatedAt ? 1 : (a.updatedAt > b.updatedAt ? -1 : 0);
    });
}

function toDraftDto(d) {
  var images = Array.isArray(d.images) ? d.images.slice() : [];
  var video = d.video ? Object.assign({}, d.video) : null;
  var media = Array.isArray(d.media) ? d.media.slice() : [];
  var mediaType = normalizeMediaType(d.mediaType || (video ? 'VIDEO' : (images.length > 0 ? 'IMAGE' : 'TEXT')));
  return {
    id: d.id,
    authorId: d.authorId,
    title: d.title || '',
    content: d.content || '',
    mediaType: mediaType,
    images: images,
    coverUrl: images[0] || (video && (video.posterUri || video.thumbUrl)) || '',
    video: video,
    media: media,
    aspectRatio: d.aspectRatio || (mediaType === 'VIDEO' ? '16:9' : '3:4'),
    tags: Array.isArray(d.tags) ? d.tags.slice() : [],
    updatedAt: d.updatedAt || ''
  };
}

function extractBearerToken(header) {
  if (!header || typeof header !== 'object') {
    return '';
  }
  var raw = header.Authorization || header.authorization || '';
  if (typeof raw !== 'string') {
    return '';
  }
  var match = /^Bearer\s+(.+)$/i.exec(raw.trim());
  return match ? match[1].trim() : '';
}

function authenticateRequest(header, db, allowForcePwd) {
  var token = extractBearerToken(header);
  if (!token) {
    return { error: fail(40101, '未登录或访问令牌缺失') };
  }
  var claims = decodeToken(token);
  if (!claims || claims.typ !== 'access') {
    return { error: fail(40101, '访问令牌无效') };
  }
  var nowSec = Math.floor(Date.now() / 1000);
  if (claims.exp && claims.exp < nowSec) {
    return { error: fail(40101, '访问令牌已过期') };
  }
  var user = findUserById(db, claims.uid);
  if (!user || user.status !== 'ACTIVE' || Number(claims.tv) !== Number(user.tokenVersion || 1)) {
    return { error: fail(40102, '登录状态已失效（密码变更或账号状态已更新），请重新登录') };
  }
  if (!allowForcePwd && user.mustChangePwd) {
    return { error: fail(40302, 'PWD_CHANGE_REQUIRED：首次登录或密码被重置，请先修改密码', { mustChangePwd: true }) };
  }
  return { user: user, claims: claims };
}

function addAuditLog(db, targetType, targetId, action, operatorId, detail) {
  db.auditLogs.unshift({
    id: nextId('al'),
    targetType: targetType,
    targetId: targetId,
    action: action,
    operatorId: operatorId || 'system',
    detail: detail || '',
    createdAt: format.formatDateTime(new Date())
  });
}

function settleModeration(postId) {
  var db = loadDb();
  var post = findPostById(db, postId);
  if (!post || post.isDeleted || post.moderationStatus !== 'PENDING_MOD') {
    return null;
  }
  var aiTimeout = auth.getAiTimeoutEnabled() || Boolean(db.aiTimeoutSimulated);
  var mod = mockData.runA3Moderation(post.content, post.tags, aiTimeout);
  post.moderationStatus = mod.status;
  post.dfaLevel = mod.dfaLevel;
  post.riskScore = mod.riskScore;
  post.riskReason = mod.riskReason;
  if (mod.status === 'AUTO_PASS') {
    post.aiSummary = mockData.buildA4Summary(post);
  }
  addAuditLog(db, 'POST', post.id, 'AI_MOD', 'system', 'Verdict: ' + mod.status + ' (' + mod.riskScore + ')');
  saveDb(db);
  return post;
}

function settleVideoTranscode(mediaId, forceTargetStatus) {
  var db = loadDb();
  var failFlag = forceTargetStatus
    ? (forceTargetStatus === 'FAILED')
    : (auth.getTranscodeFailEnabled() || Boolean(db.simulateTranscodeFail));
  var finalStatus = failFlag ? 'FAILED' : 'READY';

  for (var i = 0; i < db.uploadedMedia.length; i += 1) {
    if (db.uploadedMedia[i].mediaId === mediaId) {
      db.uploadedMedia[i].transcodeStatus = finalStatus;
      if (finalStatus === 'READY' && !db.uploadedMedia[i].url) {
        db.uploadedMedia[i].url = mockData.PRESET_VIDEOS[0].url;
      }
    }
  }

  for (var j = 0; j < db.posts.length; j += 1) {
    var p = db.posts[j];
    if (p.mediaType === 'VIDEO' && p.media && p.media[0] && p.media[0].mediaId === mediaId) {
      p.transcodeStatus = finalStatus;
      p.media[0].transcodeStatus = finalStatus;
      if (finalStatus === 'READY') {
        p.media[0].url = p.media[0].url || mockData.PRESET_VIDEOS[0].url;
      }
      if (p.video) {
        p.video.transcodeStatus = finalStatus;
        p.video.status = finalStatus === 'READY' ? 'ready' : 'failed';
        if (finalStatus === 'READY') {
          p.video.url = p.video.url || mockData.PRESET_VIDEOS[0].url;
        }
      }
    }
  }
  saveDb(db);
  return finalStatus;
}

function collectHistoryTags(db, userId) {
  var freq = {};
  for (var i = 0; i < db.posts.length; i += 1) {
    var p = db.posts[i];
    if (p.authorId === userId && !p.isDeleted && Array.isArray(p.tags)) {
      for (var j = 0; j < p.tags.length; j += 1) {
        var t = p.tags[j];
        freq[t] = (freq[t] || 0) + 1;
      }
    }
  }
  var keys = Object.keys(freq).sort(function (a, b) {
    return freq[b] - freq[a];
  });
  return keys;
}

function matchesDateFilter(post, query) {
  var dStr = post.createdDate;
  var today = format.getOffsetDateStr(0);
  var preset = query.datePreset || '';
  if (preset === 'today') {
    if (dStr !== today) return false;
  } else if (preset === 'week') {
    var min7 = format.getOffsetDateStr(6);
    if (dStr < min7 || dStr > today) return false;
  } else if (preset === 'month') {
    if (dStr.slice(0, 7) !== today.slice(0, 7)) return false;
  }

  var dateFrom = query.dateFrom || query.startDate || '';
  var dateTo = query.dateTo || query.endDate || '';
  if (dateFrom && dateTo && dateFrom > dateTo) {
    var tmp = dateFrom;
    dateFrom = dateTo;
    dateTo = tmp;
  }
  if (dateFrom && dStr < dateFrom) return false;
  if (dateTo && dStr > dateTo) return false;
  return true;
}

function parseTagFilter(query) {
  var raw = query.tags !== undefined ? query.tags : (query.tagId !== undefined ? query.tagId : query.tag);
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.map(format.normalizeTag).filter(Boolean);
  }
  return String(raw)
    .split(',')
    .map(format.normalizeTag)
    .filter(Boolean);
}

function parsePathAndQuery(rawUrl, explicitParams) {
  var urlStr = String(rawUrl || '');
  var qIdx = urlStr.indexOf('?');
  var pathname = qIdx === -1 ? urlStr : urlStr.slice(0, qIdx);
  var query = {};
  if (qIdx !== -1) {
    var qs = urlStr.slice(qIdx + 1).split('&');
    for (var i = 0; i < qs.length; i += 1) {
      if (!qs[i]) continue;
      var eq = qs[i].indexOf('=');
      var k = eq === -1 ? decodeURIComponent(qs[i]) : decodeURIComponent(qs[i].slice(0, eq));
      var v = eq === -1 ? '' : decodeURIComponent(qs[i].slice(eq + 1));
      query[k] = v;
    }
  }
  if (explicitParams && typeof explicitParams === 'object') {
    var keys = Object.keys(explicitParams);
    for (var j = 0; j < keys.length; j += 1) {
      var pk = keys[j];
      if (explicitParams[pk] !== undefined && explicitParams[pk] !== null && explicitParams[pk] !== '') {
        query[pk] = explicitParams[pk];
      }
    }
  }
  pathname = pathname.replace(/\/+$/, '') || '/';
  return { pathname: pathname, query: query };
}

function handleRequest(req) {
  var method = String((req && req.method) || 'GET').toUpperCase();
  var parsed = parsePathAndQuery(req && req.url, req && (req.params || (method === 'GET' ? req.data : null)));
  var path = parsed.pathname;
  var query = parsed.query;
  var body = (req && req.data && typeof req.data === 'object') ? req.data : {};
  var header = (req && req.header) || {};
  var db = loadDb();

  // 1. POST /api/v1/auth/login
  if (method === 'POST' && path === '/api/v1/auth/login') {
    var stuCheck = validator.validateStudentNo(body.studentNo);
    if (!stuCheck.valid) {
      return Promise.resolve(fail(400, stuCheck.message));
    }
    if (!body.password) {
      return Promise.resolve(fail(400, '请输入登录密码'));
    }
    var loginUser = findUserByStudentNo(db, stuCheck.studentNo);
    if (!loginUser || loginUser.password !== String(body.password)) {
      return Promise.resolve(fail(400, '学号或密码错误'));
    }
    if (loginUser.status !== 'ACTIVE') {
      return Promise.resolve(fail(40301, '账号已被管理员禁用或注销'));
    }
    var pair = issueTokenPair(loginUser);
    return Promise.resolve(ok({
      accessToken: pair.accessToken,
      refreshToken: pair.refreshToken,
      mustChangePwd: Boolean(loginUser.mustChangePwd),
      user: toUserDto(loginUser)
    }));
  }

  // 2. POST /api/v1/auth/refresh
  if (method === 'POST' && path === '/api/v1/auth/refresh') {
    var rt = body.refreshToken || '';
    var rtClaims = decodeToken(rt);
    var nowSec = Math.floor(Date.now() / 1000);
    if (!rtClaims || rtClaims.typ !== 'refresh' || (rtClaims.exp && rtClaims.exp < nowSec)) {
      return Promise.resolve(fail(40102, '刷新令牌已过期或无效，请重新登录'));
    }
    var rtUser = findUserById(db, rtClaims.uid);
    if (!rtUser || rtUser.status !== 'ACTIVE' || Number(rtClaims.tv) !== Number(rtUser.tokenVersion || 1)) {
      return Promise.resolve(fail(40102, '登录状态已失效，请重新登录'));
    }
    var rotated = issueTokenPair(rtUser);
    return Promise.resolve(ok({
      accessToken: rotated.accessToken,
      refreshToken: rotated.refreshToken
    }));
  }

  // 3. PUT /api/v1/auth/password (exempt from 40302)
  if (method === 'PUT' && path === '/api/v1/auth/password') {
    var pwdAuth = authenticateRequest(header, db, true);
    if (pwdAuth.error) {
      return Promise.resolve(pwdAuth.error);
    }
    var pwdUser = pwdAuth.user;
    var pwdCheck = validator.validatePasswordChange({
      oldPassword: body.oldPassword,
      newPassword: body.newPassword,
      confirmPassword: body.confirmPassword
    });
    if (!pwdCheck.valid) {
      return Promise.resolve(fail(400, pwdCheck.message));
    }
    if (String(body.oldPassword) !== pwdUser.password) {
      return Promise.resolve(fail(400, '原密码不正确'));
    }
    pwdUser.password = String(body.newPassword);
    pwdUser.mustChangePwd = false;
    pwdUser.tokenVersion = (pwdUser.tokenVersion || 1) + 1;
    addAuditLog(db, 'USER', pwdUser.id, 'PASSWORD_CHANGE', pwdUser.id, 'tokenVersion -> ' + pwdUser.tokenVersion);
    saveDb(db);
    var freshPair = issueTokenPair(pwdUser);
    return Promise.resolve(ok({
      accessToken: freshPair.accessToken,
      refreshToken: freshPair.refreshToken,
      mustChangePwd: false,
      user: toUserDto(pwdUser)
    }, '密码已更新'));
  }

  // All remaining routes require active student auth and disallow 40302 locked users
  var authRes = authenticateRequest(header, db, false);
  if (authRes.error) {
    return Promise.resolve(authRes.error);
  }
  var currentUser = authRes.user;

  // 4. PUT /api/v1/users/me
  if (method === 'PUT' && path === '/api/v1/users/me') {
    var profCheck = validator.validateProfile({
      nickname: body.nickname !== undefined ? body.nickname : currentUser.nickname,
      bio: body.bio !== undefined ? body.bio : currentUser.bio
    });
    if (!profCheck.valid) {
      return Promise.resolve(fail(400, profCheck.message));
    }
    currentUser.nickname = profCheck.nickname;
    currentUser.name = profCheck.nickname;
    currentUser.bio = profCheck.bio;
    if (typeof body.avatarUrl === 'string' && body.avatarUrl.trim()) {
      currentUser.avatarUrl = body.avatarUrl.trim();
      currentUser.avatar = currentUser.avatarUrl;
    }
    saveDb(db);
    return Promise.resolve(ok(toUserDto(currentUser), '个人资料已更新'));
  }

  // 5. POST /api/v1/users/me/avatar
  if (method === 'POST' && path === '/api/v1/users/me/avatar') {
    var avFile = req.fileObj || (req.filePath ? { path: req.filePath, size: Number(req.fileSize || 0) } : null);
    if (avFile) {
      var avCheck = validator.validateAvatarFile(avFile);
      if (!avCheck.valid) {
        return Promise.resolve(fail(400, avCheck.message));
      }
    }
    var newAvatarUrl = (body && body.avatarUrl) ||
      (req.filePath && /^data:image\//.test(req.filePath) ? req.filePath : '') ||
      mockData.makeAvatarUri('自定义头像', (currentUser.nickname || 'CC').slice(0, 1), '#E11D48', '#4F46E5');
    currentUser.avatarUrl = newAvatarUrl;
    currentUser.avatar = newAvatarUrl;
    saveDb(db);
    return Promise.resolve(ok({
      avatarUrl: newAvatarUrl,
      user: toUserDto(currentUser)
    }, '头像上传成功'));
  }

  // 6. POST /api/v1/media/upload
  if (method === 'POST' && path === '/api/v1/media/upload') {
    var form = req.formData || body || {};
    var kind = String(form.kind || 'IMAGE').toUpperCase() === 'VIDEO' ? 'VIDEO' : 'IMAGE';
    var mediaFile = req.fileObj || (req.filePath ? {
      path: req.filePath,
      size: Number(form.size || req.fileSize || 0),
      duration: Number(form.durationSec || form.duration || 0)
    } : null);

    if (kind === 'VIDEO') {
      if (mediaFile) {
        var vidCheck = validator.validateVideoFile(mediaFile);
        if (!vidCheck.valid) {
          return Promise.resolve(fail(400, vidCheck.message));
        }
      }
      var vidId = nextId('vid');
      var dur = Number((mediaFile && mediaFile.duration) || form.durationSec || 24);
      var poster = form.posterUri || mockData.makeVideoPosterUri(form.title || '校园视频动态');
      var vidRecord = {
        mediaId: vidId,
        kind: 'VIDEO',
        url: '',
        thumbUrl: poster,
        transcodeStatus: 'PROCESSING',
        durationSec: dur,
        sizeBytes: (mediaFile && mediaFile.size) || 2048000,
        aspectRatio: '16:9',
        title: form.title || '校园视频动态'
      };
      db.uploadedMedia.push(vidRecord);
      saveDb(db);
      if (!form.manualTranscode) {
        scheduleTimer(function () {
          settleVideoTranscode(vidId);
        }, 600);
      }
      return Promise.resolve(ok(Object.assign({}, vidRecord)));
    }

    if (mediaFile) {
      var imgCheck = validator.validatePostImageFile(mediaFile);
      if (!imgCheck.valid) {
        return Promise.resolve(fail(400, imgCheck.message));
      }
    }
    var imgId = nextId('img');
    var presetFallback = mockData.PRESET_PHOTOS[db.uploadedMedia.length % mockData.PRESET_PHOTOS.length];
    var imgUrl = (req.filePath && /^data:image\//.test(req.filePath))
      ? req.filePath
      : (form.dataUri || presetFallback.dataUri);
    var imgRecord = {
      mediaId: imgId,
      kind: 'IMAGE',
      url: imgUrl,
      thumbUrl: imgUrl,
      transcodeStatus: 'READY',
      durationSec: 0,
      sizeBytes: (mediaFile && mediaFile.size) || 512000,
      aspectRatio: form.aspectRatio || presetFallback.aspectRatio || '3:4'
    };
    db.uploadedMedia.push(imgRecord);
    saveDb(db);
    return Promise.resolve(ok(Object.assign({}, imgRecord)));
  }

  // 7. POST /api/v1/ai/polish
  if (method === 'POST' && path === '/api/v1/ai/polish') {
    var aiTimeoutPolish = auth.getAiTimeoutEnabled() || Boolean(db.aiTimeoutSimulated);
    var polishRes = mockData.runA1Polish(body.draft, body.tone, aiTimeoutPolish);
    if (!polishRes.ok) {
      return Promise.resolve(fail(400, polishRes.message));
    }
    return Promise.resolve(ok({
      polished: polishRes.polished,
      fallbackUsed: Boolean(polishRes.fallbackUsed),
      tone: polishRes.tone || body.tone || 'lively',
      message: polishRes.message
    }, polishRes.message));
  }

  // 8. POST /api/v1/ai/tags
  if (method === 'POST' && path === '/api/v1/ai/tags') {
    var aiTimeoutTags = auth.getAiTimeoutEnabled() || Boolean(db.aiTimeoutSimulated);
    var hist = collectHistoryTags(db, currentUser.id);
    var tagRes = mockData.runA2Tags(body.content, body.mediaDesc, hist, aiTimeoutTags);
    if (!tagRes.ok) {
      return Promise.resolve(fail(400, tagRes.message));
    }
    return Promise.resolve(ok({
      tags: tagRes.tags,
      fallback: Boolean(tagRes.fallback),
      fallbackUsed: Boolean(tagRes.fallbackUsed),
      source: tagRes.source,
      message: tagRes.message
    }, tagRes.message));
  }

  // 9. GET /api/v1/posts/mine
  if (method === 'GET' && path === '/api/v1/posts/mine') {
    var statusFilter = String(query.status || 'ALL').toUpperCase();
    var mineAll = db.posts.filter(function (p) {
      if (p.authorId !== currentUser.id) return false;
      if (statusFilter === 'ALL') return true;
      if (statusFilter === 'DELETED' || statusFilter === 'SOFT_DELETED') return Boolean(p.isDeleted);
      if (p.isDeleted) return false;
      if (statusFilter === 'PRIVATE') return p.visibility === 'PRIVATE';
      if (statusFilter === 'APPEAL_PENDING' || statusFilter === 'APPEALING') return p.appealStatus === 'PENDING';
      return p.moderationStatus === statusFilter;
    });
    var pageM = Math.max(1, parseInt(query.page, 10) || 1);
    var sizeM = Math.min(50, Math.max(1, parseInt(query.size, 10) || 10));
    var totalM = mineAll.length;
    var sliceM = mineAll.slice((pageM - 1) * sizeM, pageM * sizeM).map(function (p) {
      return toMyPostDto(p, db, currentUser.id);
    });
    return Promise.resolve(ok({
      list: sliceM,
      total: totalM,
      page: pageM,
      size: sizeM,
      hasMore: pageM * sizeM < totalM
    }));
  }

  // 10. POST /api/v1/posts
  if (method === 'POST' && path === '/api/v1/posts') {
    var title = String(body.title || '').trim();
    var content = String(body.content || '').trim();
    if (body.mediaIds !== undefined && !Array.isArray(body.mediaIds)) {
      return Promise.resolve(fail(400, 'mediaIds 参数必须为数组'));
    }
    var rawMediaIds = Array.isArray(body.mediaIds) ? body.mediaIds : [];
    var rawTags = Array.isArray(body.tags) ? body.tags : [];
    var cleanTags = [];
    for (var ti = 0; ti < rawTags.length; ti += 1) {
      var normT = format.normalizeTag(rawTags[ti]);
      if (!normT) continue;
      if (normT.slice(1).length > validator.LIMITS.TAG_MAX_LEN) {
        return Promise.resolve(fail(400, '单个标签不能超过 16 个字符'));
      }
      if (cleanTags.indexOf(normT) === -1) {
        cleanTags.push(normT);
      }
    }
    if (cleanTags.length > validator.LIMITS.TAG_MAX_COUNT) {
      return Promise.resolve(fail(400, '单条动态最多添加 5 个标签'));
    }

    var resolvedImages = [];
    var resolvedVideo = null;
    var resolvedMedia = [];
    var mediaAspect = body.aspectRatio || '';

    for (var mi = 0; mi < rawMediaIds.length; mi += 1) {
      var mid = rawMediaIds[mi];
      var foundMedia = null;
      if (mid) {
        for (var um = 0; um < db.uploadedMedia.length; um += 1) {
          if (db.uploadedMedia[um].mediaId === mid) {
            foundMedia = db.uploadedMedia[um];
            break;
          }
        }
        if (!foundMedia && Array.isArray(db.drafts)) {
          for (var dm = 0; dm < db.drafts.length; dm += 1) {
            var dItem = db.drafts[dm];
            if (dItem.authorId === currentUser.id && Array.isArray(dItem.media)) {
              for (var dmi = 0; dmi < dItem.media.length; dmi += 1) {
                if (dItem.media[dmi].mediaId === mid) {
                  foundMedia = dItem.media[dmi];
                  break;
                }
              }
            }
            if (foundMedia) break;
          }
        }
      }
      if (!mid || !foundMedia) {
        return Promise.resolve(fail(400, '包含无效或不存在的媒体 ID'));
      }
      resolvedMedia.push(Object.assign({}, foundMedia));
      if (foundMedia.kind === 'VIDEO') {
        if (resolvedVideo) {
          return Promise.resolve(fail(400, '每条动态最多上传 1 个视频'));
        }
        resolvedVideo = {
          title: foundMedia.title || '校园视频动态',
          duration: foundMedia.durationSec || 24,
          durationSec: foundMedia.durationSec || 24,
          status: foundMedia.transcodeStatus === 'READY' ? 'ready' : (foundMedia.transcodeStatus === 'FAILED' ? 'failed' : 'transcoding'),
          transcodeStatus: foundMedia.transcodeStatus || 'PROCESSING',
          posterUri: foundMedia.thumbUrl,
          url: foundMedia.url || ''
        };
        mediaAspect = foundMedia.aspectRatio || '16:9';
      } else {
        resolvedImages.push(foundMedia.url);
        if (!mediaAspect) mediaAspect = foundMedia.aspectRatio || '3:4';
      }
    }

    if (resolvedVideo && resolvedImages.length > 0) {
      return Promise.resolve(fail(400, '视频和图片不能同时上传'));
    }

    // Also allow preset/direct mediaPreview when creating via simplified UI/test
    if (resolvedMedia.length === 0 && body.mediaPreview) {
      if (body.mediaPreview.kind === 'VIDEO') {
        var pv = body.mediaPreview;
        var vId = pv.mediaId || nextId('vid');
        var ts = pv.transcodeStatus || 'PROCESSING';
        resolvedVideo = {
          title: pv.title || '校园视频动态',
          duration: pv.durationSec || pv.duration || 24,
          durationSec: pv.durationSec || pv.duration || 24,
          status: ts === 'READY' ? 'ready' : (ts === 'FAILED' ? 'failed' : 'transcoding'),
          transcodeStatus: ts,
          posterUri: pv.thumbUrl || pv.posterUri || mockData.makeVideoPosterUri(pv.title || '校园视频'),
          url: pv.url || ''
        };
        resolvedMedia.push({
          mediaId: vId,
          kind: 'VIDEO',
          url: resolvedVideo.url,
          thumbUrl: resolvedVideo.posterUri,
          transcodeStatus: ts,
          durationSec: resolvedVideo.durationSec,
          aspectRatio: '16:9'
        });
        mediaAspect = '16:9';
      } else if (Array.isArray(body.mediaPreview.images)) {
        resolvedImages = body.mediaPreview.images.slice(0, 9);
        resolvedMedia = resolvedImages.map(function (u, idx) {
          return {
            mediaId: nextId('img_' + idx),
            kind: 'IMAGE',
            url: u,
            thumbUrl: u,
            transcodeStatus: 'READY',
            durationSec: 0,
            aspectRatio: body.aspectRatio || '3:4'
          };
        });
      }
    }

    if (!content && resolvedImages.length === 0 && !resolvedVideo) {
      return Promise.resolve(fail(400, '请填写正文或添加图片/视频'));
    }
    if (resolvedImages.length > validator.LIMITS.IMAGE_MAX_COUNT) {
      return Promise.resolve(fail(400, '最多上传 9 张图片'));
    }

    var dfaCheck = mockData.checkDFA(title + ' ' + content + ' ' + cleanTags.join(' '));
    if (dfaCheck.level === 'BLOCK') {
      return Promise.resolve(fail(
        42201,
        '内容包含违规敏感词（' + dfaCheck.blockHits.join('、') + '），已被拦截',
        { dfaLevel: 'BLOCK', hits: dfaCheck.blockHits }
      ));
    }

    var postMediaType = resolvedVideo ? 'VIDEO' : (resolvedImages.length > 0 ? 'IMAGE' : 'TEXT');
    var now = new Date();
    var newPost = {
      id: nextId('p'),
      authorId: currentUser.id,
      createdDate: format.formatDate(now),
      createdTime: format.pad2(now.getHours()) + ':' + format.pad2(now.getMinutes()),
      editedAt: null,
      mediaType: postMediaType,
      aspectRatio: mediaAspect || (postMediaType === 'VIDEO' ? '16:9' : '3:4'),
      editorialTheme: db.posts.length % 3,
      images: resolvedImages,
      video: resolvedVideo,
      media: resolvedMedia,
      transcodeStatus: resolvedVideo ? resolvedVideo.transcodeStatus : 'READY',
      title: title || content.replace(/\s+/g, ' ').slice(0, 22) || '校园动态',
      content: content,
      aiSummary: '',
      tags: cleanTags,
      visibility: body.visibility === 'PRIVATE' ? 'PRIVATE' : 'PUBLIC',
      likes: [],
      favorites: [],
      ratings: {},
      comments: [],
      moderationStatus: 'PENDING_MOD',
      dfaLevel: dfaCheck.level,
      riskScore: 0,
      riskReason: 'AI 闸门二异步预审中，请稍候查看结果',
      appealStatus: 'NONE',
      appealReason: '',
      appealedAt: null,
      appealReply: '',
      appealCount: 0,
      isDeleted: false,
      deletedAt: null
    };

    db.posts.unshift(newPost);
    if (body.draftId) {
      db.drafts = db.drafts.filter(function (d) {
        return !(d.id === body.draftId && d.authorId === currentUser.id);
      });
    }
    addAuditLog(db, 'POST', newPost.id, 'POST_CREATE', currentUser.id, 'Submitted to PENDING_MOD');
    saveDb(db);

    if (!body.manualModeration) {
      scheduleTimer(function () {
        settleModeration(newPost.id);
      }, 150);
    }

    return Promise.resolve(ok({
      postId: newPost.id,
      moderationStatus: newPost.moderationStatus,
      dfaLevel: newPost.dfaLevel,
      riskScore: newPost.riskScore,
      transcodeStatus: newPost.transcodeStatus,
      post: toMyPostDto(newPost, db, currentUser.id)
    }, '动态已提交预审'));
  }

  // 11. GET /api/v1/posts
  if (method === 'GET' && path === '/api/v1/posts') {
    var filterTags = parseTagFilter(query);
    var searchMode = '';
    var aiTimeoutSearch = auth.getAiTimeoutEnabled() || Boolean(db.aiTimeoutSimulated);

    var filtered = db.posts.filter(function (p) {
      if (p.isDeleted || p.moderationStatus !== 'AUTO_PASS' || p.visibility === 'PRIVATE') {
        return false;
      }
      if (query.authorId && p.authorId !== query.authorId) {
        return false;
      }
      for (var t = 0; t < filterTags.length; t += 1) {
        if ((p.tags || []).indexOf(filterTags[t]) === -1) {
          return false;
        }
      }
      if (!matchesDateFilter(p, query)) {
        return false;
      }
      if (query.q && String(query.q).trim()) {
        var author = findUserById(db, p.authorId);
        var sem = mockData.scoreSemanticMatch(p, query.q, author ? author.nickname : '', aiTimeoutSearch);
        searchMode = sem.mode;
        if (!sem.matched) {
          return false;
        }
      }
      return true;
    });

    var page = Math.max(1, parseInt(query.page, 10) || 1);
    var size = Math.min(50, Math.max(1, parseInt(query.size, 10) || 10));
    var total = filtered.length;
    var list = filtered.slice((page - 1) * size, page * size).map(function (p) {
      return toPostCardDto(p, db, currentUser.id);
    });

    return Promise.resolve(ok({
      list: list,
      total: total,
      page: page,
      size: size,
      hasMore: page * size < total,
      searchMode: searchMode
    }));
  }

  // Dynamic post routes: /api/v1/posts/{id}[/action]
  var postMatch = /^\/api\/v1\/posts\/([^/]+)(?:\/(like|favorite|rating|comments|appeal|restore|visibility))?$/.exec(path);
  if (postMatch) {
    var targetPostId = postMatch[1];
    var action = postMatch[2] || '';
    var targetPost = findPostById(db, targetPostId);

    // 12. GET /api/v1/posts/{id}
    if (method === 'GET' && !action) {
      if (
        !targetPost ||
        ((targetPost.isDeleted || targetPost.moderationStatus !== 'AUTO_PASS' || targetPost.visibility === 'PRIVATE') &&
          targetPost.authorId !== currentUser.id)
      ) {
        return Promise.resolve(fail(404, '动态不存在或无权查看'));
      }
      return Promise.resolve(ok(toPostDetailDto(targetPost, db, currentUser.id)));
    }

    // 13. PUT /api/v1/posts/{id}
    if (method === 'PUT' && !action) {
      if (!targetPost) {
        return Promise.resolve(fail(404, '动态不存在'));
      }
      if (targetPost.authorId !== currentUser.id) {
        return Promise.resolve(fail(40301, '仅作者本人可编辑此动态'));
      }
      if (targetPost.isDeleted || targetPost.moderationStatus === 'REJECTED' || targetPost.appealStatus === 'PENDING') {
        return Promise.resolve(fail(400, '未通过、申诉中或已删除动态不可编辑'));
      }
      var nextTitle = body.title !== undefined ? String(body.title).trim() : (targetPost.title || '');
      var nextContent = body.content !== undefined ? String(body.content).trim() : targetPost.content;
      var nextTags = targetPost.tags || [];
      if (Array.isArray(body.tags)) {
        nextTags = [];
        for (var ei = 0; ei < body.tags.length; ei += 1) {
          var nt = format.normalizeTag(body.tags[ei]);
          if (nt && nextTags.indexOf(nt) === -1) {
            if (nt.slice(1).length > validator.LIMITS.TAG_MAX_LEN) {
              return Promise.resolve(fail(400, '单个标签不能超过 16 个字符'));
            }
            nextTags.push(nt);
          }
        }
        if (nextTags.length > validator.LIMITS.TAG_MAX_COUNT) {
          return Promise.resolve(fail(400, '单条动态最多添加 5 个标签'));
        }
      }
      if (body.mediaIds !== undefined && !Array.isArray(body.mediaIds)) {
        return Promise.resolve(fail(400, 'mediaIds 参数必须为数组'));
      }
      if (!nextContent && (!targetPost.images || targetPost.images.length === 0) && !targetPost.video && !Array.isArray(body.mediaIds)) {
        return Promise.resolve(fail(400, '正文和媒体不能同时为空'));
      }

      var hasMediaIdsUpdate = Array.isArray(body.mediaIds);
      var updatedImgs = Array.isArray(targetPost.images) ? targetPost.images.slice() : [];
      var updatedMedia = Array.isArray(targetPost.media) ? targetPost.media.slice() : [];
      var updatedVideo = targetPost.video ? Object.assign({}, targetPost.video) : null;

      if (hasMediaIdsUpdate) {
        updatedImgs = [];
        updatedMedia = [];
        updatedVideo = null;
        for (var em = 0; em < body.mediaIds.length; em += 1) {
          var emId = body.mediaIds[em];
          var foundEm = null;
          if (emId) {
            for (var umIdx = 0; umIdx < db.uploadedMedia.length; umIdx += 1) {
              if (db.uploadedMedia[umIdx].mediaId === emId) {
                foundEm = db.uploadedMedia[umIdx];
                break;
              }
            }
            if (!foundEm && Array.isArray(targetPost.media)) {
              for (var pmIdx = 0; pmIdx < targetPost.media.length; pmIdx += 1) {
                if (targetPost.media[pmIdx].mediaId === emId) {
                  foundEm = targetPost.media[pmIdx];
                  break;
                }
              }
            }
          }
          if (!emId || !foundEm) {
            return Promise.resolve(fail(400, '包含无效或不存在的媒体 ID'));
          }
          updatedMedia.push(Object.assign({}, foundEm));
          if (foundEm.kind === 'VIDEO') {
            if (updatedVideo) {
              return Promise.resolve(fail(400, '单条动态仅支持上传 1 个视频'));
            }
            updatedVideo = {
              title: foundEm.title || '校园视频动态',
              duration: foundEm.durationSec || 24,
              durationSec: foundEm.durationSec || 24,
              status: foundEm.transcodeStatus === 'READY' ? 'ready' : (foundEm.transcodeStatus === 'FAILED' ? 'failed' : 'transcoding'),
              transcodeStatus: foundEm.transcodeStatus || 'PROCESSING',
              posterUri: foundEm.thumbUrl,
              url: foundEm.url || ''
            };
          } else {
            updatedImgs.push(foundEm.url);
          }
        }
        if (updatedVideo && updatedImgs.length > 0) {
          return Promise.resolve(fail(400, '视频和图片不能同时上传'));
        }
        if (updatedImgs.length > validator.LIMITS.IMAGE_MAX_COUNT) {
          return Promise.resolve(fail(400, '最多上传 9 张图片'));
        }
      }

      if (!nextContent && updatedImgs.length === 0 && !updatedVideo) {
        return Promise.resolve(fail(400, '正文和媒体不能同时为空'));
      }

      var editDfa = mockData.checkDFA(nextTitle + ' ' + nextContent + ' ' + nextTags.join(' '));
      if (editDfa.level === 'BLOCK') {
        return Promise.resolve(fail(
          42201,
          '内容包含违规敏感词（' + editDfa.blockHits.join('、') + '），已被拦截',
          { dfaLevel: 'BLOCK', hits: editDfa.blockHits }
        ));
      }

      if (body.title !== undefined) {
        targetPost.title = nextTitle;
      }
      if (body.visibility === 'PRIVATE' || body.visibility === 'PUBLIC') {
        targetPost.visibility = body.visibility;
      }
      targetPost.content = nextContent;
      targetPost.tags = nextTags;

      if (hasMediaIdsUpdate) {
        targetPost.media = updatedMedia;
        targetPost.images = updatedImgs;
        targetPost.video = updatedVideo;
        targetPost.mediaType = updatedVideo ? 'VIDEO' : (updatedImgs.length > 0 ? 'IMAGE' : 'TEXT');
        targetPost.transcodeStatus = updatedVideo ? updatedVideo.transcodeStatus : 'READY';
      }

      targetPost.editedAt = format.formatShortDateTime(new Date());
      targetPost.moderationStatus = 'PENDING_MOD';
      targetPost.dfaLevel = editDfa.level;
      targetPost.riskScore = 0;
      targetPost.riskReason = '内容已编辑，正在重新执行 AI 预审';
      addAuditLog(db, 'POST', targetPost.id, 'POST_EDIT', currentUser.id, 'Re-queued to PENDING_MOD');
      saveDb(db);

      if (!body.manualModeration) {
        scheduleTimer(function () {
          settleModeration(targetPost.id);
        }, 150);
      }
      return Promise.resolve(ok(toMyPostDto(targetPost, db, currentUser.id), '修改已保存，正在重新预审'));
    }

    // 14. DELETE /api/v1/posts/{id}
    if (method === 'DELETE' && !action) {
      if (!targetPost) {
        return Promise.resolve(fail(404, '动态不存在'));
      }
      if (targetPost.authorId !== currentUser.id) {
        return Promise.resolve(fail(40301, '仅作者本人可删除此动态'));
      }
      targetPost.isDeleted = true;
      targetPost.deletedAt = format.formatDateTime(new Date());
      addAuditLog(db, 'POST', targetPost.id, 'SOFT_DELETE', currentUser.id, 'Author soft-deleted post');
      saveDb(db);
      return Promise.resolve(ok({ postId: targetPost.id, isDeleted: true }, '已软删除'));
    }

    // 15 & 16. PUT / DELETE /api/v1/posts/{id}/like
    if ((method === 'PUT' || method === 'DELETE') && action === 'like') {
      if (
        !targetPost ||
        targetPost.isDeleted ||
        targetPost.moderationStatus !== 'AUTO_PASS' ||
        (targetPost.visibility === 'PRIVATE' && targetPost.authorId !== currentUser.id)
      ) {
        return Promise.resolve(fail(404, '动态不存在或暂不可点赞'));
      }
      if (!Array.isArray(targetPost.likes)) {
        targetPost.likes = [];
      }
      var likeIdx = targetPost.likes.indexOf(currentUser.id);
      if (method === 'PUT') {
        if (likeIdx === -1) {
          targetPost.likes.push(currentUser.id);
          createNotification(db, {
            type: 'LIKE',
            actorId: currentUser.id,
            targetUserId: targetPost.authorId,
            post: targetPost,
            snippet: '赞了你的动态'
          });
        }
        saveDb(db);
        return Promise.resolve(ok({ likeCount: targetPost.likes.length, isLiked: true }));
      }
      if (likeIdx !== -1) {
        targetPost.likes.splice(likeIdx, 1);
      }
      saveDb(db);
      return Promise.resolve(ok({ likeCount: targetPost.likes.length, isLiked: false }));
    }

    // 16b. PUT / DELETE /api/v1/posts/{id}/favorite
    if ((method === 'PUT' || method === 'DELETE') && action === 'favorite') {
      if (
        !targetPost ||
        targetPost.isDeleted ||
        targetPost.moderationStatus !== 'AUTO_PASS' ||
        (targetPost.visibility === 'PRIVATE' && targetPost.authorId !== currentUser.id)
      ) {
        return Promise.resolve(fail(404, '动态不存在或暂不可收藏'));
      }
      if (!Array.isArray(targetPost.favorites)) {
        targetPost.favorites = [];
      }
      var favIdx = targetPost.favorites.indexOf(currentUser.id);
      if (method === 'PUT') {
        if (favIdx === -1) {
          targetPost.favorites.push(currentUser.id);
          createNotification(db, {
            type: 'FAVORITE',
            actorId: currentUser.id,
            targetUserId: targetPost.authorId,
            post: targetPost,
            snippet: '收藏了你的动态'
          });
        }
        saveDb(db);
        return Promise.resolve(ok({ favoriteCount: targetPost.favorites.length, isFavorited: true }));
      }
      if (favIdx !== -1) {
        targetPost.favorites.splice(favIdx, 1);
      }
      saveDb(db);
      return Promise.resolve(ok({ favoriteCount: targetPost.favorites.length, isFavorited: false }));
    }

    // 17. PUT /api/v1/posts/{id}/rating
    if (method === 'PUT' && action === 'rating') {
      if (
        !targetPost ||
        targetPost.isDeleted ||
        targetPost.moderationStatus !== 'AUTO_PASS' ||
        (targetPost.visibility === 'PRIVATE' && targetPost.authorId !== currentUser.id)
      ) {
        return Promise.resolve(fail(404, '动态不存在或暂不可评分'));
      }
      var scoreCheck = validator.validateRatingScore(body.score);
      if (!scoreCheck.valid) {
        return Promise.resolve(fail(400, scoreCheck.message));
      }
      if (!targetPost.ratings || typeof targetPost.ratings !== 'object') {
        targetPost.ratings = {};
      }
      targetPost.ratings[currentUser.id] = scoreCheck.score;
      saveDb(db);
      var stats = computeRatingStats(targetPost.ratings, currentUser.id);
      return Promise.resolve(ok(stats, '评分已记录'));
    }

    // 18. POST /api/v1/posts/{id}/comments
    if (method === 'POST' && action === 'comments') {
      if (
        !targetPost ||
        targetPost.isDeleted ||
        targetPost.moderationStatus !== 'AUTO_PASS' ||
        (targetPost.visibility === 'PRIVATE' && targetPost.authorId !== currentUser.id)
      ) {
        return Promise.resolve(fail(404, '动态不存在或暂不可评论'));
      }
      var cCheck = validator.validateCommentContent(body.content);
      if (!cCheck.valid) {
        return Promise.resolve(fail(400, cCheck.message));
      }
      var cDfa = mockData.checkDFA(cCheck.content);
      if (cDfa.level === 'BLOCK') {
        return Promise.resolve(fail(
          42201,
          '评论包含违规敏感词（' + cDfa.blockHits.join('、') + '），已被拦截',
          { dfaLevel: 'BLOCK', hits: cDfa.blockHits }
        ));
      }
      if (!Array.isArray(targetPost.comments)) {
        targetPost.comments = [];
      }
      var nowStr = format.formatDateTime(new Date());
      var parentId = body.parentId || null;
      var newCommentObj;

      if (parentId) {
        var rootComment = null;
        var replyTargetUser = body.replyToUserId ? findUserById(db, body.replyToUserId) : null;
        for (var ci = 0; ci < targetPost.comments.length; ci += 1) {
          var rc = targetPost.comments[ci];
          if (rc.id === parentId) {
            rootComment = rc;
            if (!replyTargetUser) {
              replyTargetUser = findUserById(db, rc.authorId);
            }
            break;
          }
          if (Array.isArray(rc.replies)) {
            for (var ri = 0; ri < rc.replies.length; ri += 1) {
              if (rc.replies[ri].id === parentId) {
                rootComment = rc;
                if (!replyTargetUser) {
                  replyTargetUser = findUserById(db, rc.replies[ri].authorId);
                }
                break;
              }
            }
          }
          if (rootComment) break;
        }
        if (!rootComment) {
          return Promise.resolve(fail(404, '要回复的评论不存在'));
        }
        if (!Array.isArray(rootComment.replies)) {
          rootComment.replies = [];
        }
        newCommentObj = {
          id: nextId('r'),
          authorId: currentUser.id,
          authorNickname: currentUser.nickname,
          authorAvatarUrl: currentUser.avatarUrl,
          parentId: rootComment.id,
          replyToUserId: replyTargetUser ? replyTargetUser.id : rootComment.authorId,
          replyToNickname: replyTargetUser ? (replyTargetUser.nickname || replyTargetUser.name) : (rootComment.authorNickname || ''),
          content: cCheck.content,
          createdAt: nowStr
        };
        rootComment.replies.push(newCommentObj);
        if (replyTargetUser && replyTargetUser.id !== currentUser.id) {
          createNotification(db, {
            type: 'REPLY',
            actorId: currentUser.id,
            targetUserId: replyTargetUser.id,
            post: targetPost,
            snippet: cCheck.content
          });
        }
        if (targetPost.authorId !== currentUser.id && (!replyTargetUser || replyTargetUser.id !== targetPost.authorId)) {
          createNotification(db, {
            type: 'COMMENT',
            actorId: currentUser.id,
            targetUserId: targetPost.authorId,
            post: targetPost,
            snippet: cCheck.content
          });
        }
      } else {
        newCommentObj = {
          id: nextId('c'),
          authorId: currentUser.id,
          authorNickname: currentUser.nickname,
          authorAvatarUrl: currentUser.avatarUrl,
          parentId: null,
          replyToUserId: null,
          replyToNickname: '',
          content: cCheck.content,
          createdAt: nowStr,
          replies: []
        };
        targetPost.comments.push(newCommentObj);
        createNotification(db, {
          type: 'COMMENT',
          actorId: currentUser.id,
          targetUserId: targetPost.authorId,
          post: targetPost,
          snippet: cCheck.content
        });
      }
      saveDb(db);
      return Promise.resolve(ok({
        comment: newCommentObj,
        commentCount: countComments(targetPost.comments)
      }, '评论已发布'));
    }

    // 19. POST /api/v1/posts/{id}/appeal
    if (method === 'POST' && action === 'appeal') {
      if (!targetPost) {
        return Promise.resolve(fail(404, '动态不存在'));
      }
      if (targetPost.authorId !== currentUser.id) {
        return Promise.resolve(fail(40301, '仅作者本人可发起申诉'));
      }
      var appCheck = validator.validateAppealReason(body.reason);
      if (!appCheck.valid) {
        return Promise.resolve(fail(400, appCheck.message));
      }
      if (targetPost.isDeleted) {
        return Promise.resolve(fail(400, '已删除动态无法申诉'));
      }
      if (targetPost.moderationStatus !== 'REJECTED' && targetPost.moderationStatus !== 'PENDING_REVIEW') {
        return Promise.resolve(fail(400, '仅未通过或待人工复核的动态可发起申诉'));
      }
      if (targetPost.appealStatus === 'PENDING') {
        return Promise.resolve(fail(400, '该动态正在申诉复核中，请勿重复提交'));
      }
      if ((Number(targetPost.appealCount) || 0) >= 2) {
        return Promise.resolve(fail(400, '单条动态最多仅可申诉 2 次'));
      }
      var appealedAt = format.formatDateTime(new Date());
      targetPost.appealStatus = 'PENDING';
      targetPost.appealReason = String(body.reason).trim();
      targetPost.appealedAt = appealedAt;
      targetPost.appealCount = (Number(targetPost.appealCount) || 0) + 1;
      addAuditLog(db, 'POST', targetPost.id, 'USER_APPEAL', currentUser.id, 'Appeal #' + targetPost.appealCount + ': ' + targetPost.appealReason);
      saveDb(db);
      return Promise.resolve(ok({
        appealStatus: 'PENDING',
        appealedAt: appealedAt,
        appealCount: targetPost.appealCount
      }, '申诉已提交'));
    }

    // 20. POST /api/v1/posts/{id}/restore
    if (method === 'POST' && action === 'restore') {
      if (!targetPost) {
        return Promise.resolve(fail(404, '动态不存在'));
      }
      if (targetPost.authorId !== currentUser.id) {
        return Promise.resolve(fail(40301, '仅作者本人可恢复此动态'));
      }
      if (!targetPost.isDeleted) {
        return Promise.resolve(fail(400, '该动态未被删除，无需恢复'));
      }
      targetPost.isDeleted = false;
      targetPost.deletedAt = null;
      addAuditLog(db, 'POST', targetPost.id, 'RESTORE', currentUser.id, 'Author restored soft-deleted post');
      saveDb(db);
      return Promise.resolve(ok(toMyPostDto(targetPost, db, currentUser.id), '已恢复动态'));
    }

    // 21. PUT /api/v1/posts/{id}/visibility
    if (method === 'PUT' && action === 'visibility') {
      if (!targetPost) {
        return Promise.resolve(fail(404, '动态不存在'));
      }
      if (targetPost.authorId !== currentUser.id) {
        return Promise.resolve(fail(40301, '仅作者本人可修改可见状态'));
      }
      if (targetPost.isDeleted) {
        return Promise.resolve(fail(400, '已删除动态不可修改可见状态'));
      }
      var nextVis = String(body.visibility || '').toUpperCase();
      if (nextVis !== 'PUBLIC' && nextVis !== 'PRIVATE') {
        return Promise.resolve(fail(400, 'visibility 必须为 PUBLIC 或 PRIVATE'));
      }
      if (nextVis === 'PUBLIC' && targetPost.moderationStatus === 'REJECTED') {
        return Promise.resolve(fail(400, '未通过审核的动态不可设为公开'));
      }
      targetPost.visibility = nextVis;
      addAuditLog(db, 'POST', targetPost.id, 'VISIBILITY_CHANGE', currentUser.id, 'Visibility -> ' + nextVis);
      saveDb(db);
      return Promise.resolve(ok(
        toMyPostDto(targetPost, db, currentUser.id),
        nextVis === 'PRIVATE' ? '已设为仅自己可见' : '已设为公开可见'
      ));
    }
  }

  // 22. Drafts endpoints: /api/v1/drafts[/:id]
  if (method === 'GET' && path === '/api/v1/drafts') {
    var myDrafts = db.drafts
      .filter(function (d) { return d.authorId === currentUser.id; })
      .sort(function (a, b) {
        return (a.updatedAt || '') < (b.updatedAt || '') ? 1 : ((a.updatedAt || '') > (b.updatedAt || '') ? -1 : 0);
      })
      .map(toDraftDto);
    return Promise.resolve(ok({ list: myDrafts, total: myDrafts.length }));
  }

  if (method === 'POST' && path === '/api/v1/drafts') {
    var dTitle = String(body.title || '').trim();
    var dContent = String(body.content || '').trim();
    var dTags = Array.isArray(body.tags) ? body.tags.map(format.normalizeTag).filter(Boolean).slice(0, 5) : [];
    var dMediaIds = Array.isArray(body.mediaIds) ? body.mediaIds : [];
    var dImages = Array.isArray(body.images) ? body.images.slice(0, 9) : [];
    var dVideo = body.video ? Object.assign({}, body.video) : null;
    var dMedia = Array.isArray(body.media) ? body.media.slice() : [];

    if (dMediaIds.length > 0 && dMedia.length === 0) {
      dImages = [];
      dVideo = null;
      for (var dmi2 = 0; dmi2 < dMediaIds.length; dmi2 += 1) {
        var dmRec = null;
        for (var um2 = 0; um2 < db.uploadedMedia.length; um2 += 1) {
          if (db.uploadedMedia[um2].mediaId === dMediaIds[dmi2]) {
            dmRec = db.uploadedMedia[um2];
            break;
          }
        }
        if (dmRec) {
          dMedia.push(Object.assign({}, dmRec));
          if (dmRec.kind === 'VIDEO') {
            dVideo = {
              title: dmRec.title || '校园视频动态',
              duration: dmRec.durationSec || 24,
              durationSec: dmRec.durationSec || 24,
              status: dmRec.transcodeStatus === 'READY' ? 'ready' : 'transcoding',
              transcodeStatus: dmRec.transcodeStatus || 'PROCESSING',
              posterUri: dmRec.thumbUrl || '/assets/covers/stage-concert.jpg',
              url: dmRec.url || ''
            };
          } else {
            dImages.push(dmRec.url);
          }
        }
      }
    } else if (body.mediaPreview) {
      if (body.mediaPreview.kind === 'VIDEO') {
        var dpv = body.mediaPreview;
        dVideo = {
          title: dpv.title || '校园视频动态',
          duration: dpv.durationSec || dpv.duration || 24,
          durationSec: dpv.durationSec || dpv.duration || 24,
          status: dpv.transcodeStatus === 'READY' ? 'ready' : 'transcoding',
          transcodeStatus: dpv.transcodeStatus || 'READY',
          posterUri: dpv.thumbUrl || dpv.posterUri || '/assets/covers/stage-concert.jpg',
          url: dpv.url || ''
        };
        dMedia = [{
          mediaId: dpv.mediaId || nextId('vid'),
          kind: 'VIDEO',
          url: dVideo.url,
          thumbUrl: dVideo.posterUri,
          transcodeStatus: dVideo.transcodeStatus,
          durationSec: dVideo.durationSec,
          aspectRatio: '16:9'
        }];
      } else if (Array.isArray(body.mediaPreview.images)) {
        dImages = body.mediaPreview.images.slice(0, 9);
        dMedia = dImages.map(function (u, idx) {
          return {
            mediaId: nextId('img_' + idx),
            kind: 'IMAGE',
            url: u,
            thumbUrl: u,
            transcodeStatus: 'READY',
            durationSec: 0,
            aspectRatio: body.aspectRatio || '3:4'
          };
        });
      }
    }

    if (!dTitle && !dContent && dImages.length === 0 && !dVideo) {
      return Promise.resolve(fail(400, '请至少填写标题、正文或添加媒体后再保存草稿'));
    }

    var dMediaType = dVideo ? 'VIDEO' : (dImages.length > 0 ? 'IMAGE' : 'TEXT');
    var nowDraftTime = format.formatDateTime(new Date());
    var existingDraft = null;
    if (body.draftId) {
      for (var di = 0; di < db.drafts.length; di += 1) {
        if (db.drafts[di].id === body.draftId && db.drafts[di].authorId === currentUser.id) {
          existingDraft = db.drafts[di];
          break;
        }
      }
    }
    if (existingDraft) {
      existingDraft.title = dTitle;
      existingDraft.content = dContent;
      existingDraft.mediaType = dMediaType;
      existingDraft.images = dImages;
      existingDraft.video = dVideo;
      existingDraft.media = dMedia;
      existingDraft.aspectRatio = body.aspectRatio || existingDraft.aspectRatio || (dMediaType === 'VIDEO' ? '16:9' : '3:4');
      existingDraft.tags = dTags;
      existingDraft.updatedAt = nowDraftTime;
      saveDb(db);
      return Promise.resolve(ok({ draft: toDraftDto(existingDraft) }, '草稿已更新'));
    }

    var newDraft = {
      id: nextId('draft'),
      authorId: currentUser.id,
      title: dTitle,
      content: dContent,
      mediaType: dMediaType,
      images: dImages,
      video: dVideo,
      media: dMedia,
      aspectRatio: body.aspectRatio || (dMediaType === 'VIDEO' ? '16:9' : '3:4'),
      tags: dTags,
      updatedAt: nowDraftTime
    };
    db.drafts.unshift(newDraft);
    saveDb(db);
    return Promise.resolve(ok({ draft: toDraftDto(newDraft) }, '草稿已保存'));
  }

  var draftMatch = /^\/api\/v1\/drafts\/([^/]+)$/.exec(path);
  if (draftMatch) {
    var targetDraftId = draftMatch[1];
    var targetDraftIdx = -1;
    for (var dfi = 0; dfi < db.drafts.length; dfi += 1) {
      if (db.drafts[dfi].id === targetDraftId) {
        targetDraftIdx = dfi;
        break;
      }
    }
    if (targetDraftIdx === -1) {
      return Promise.resolve(fail(404, '草稿不存在'));
    }
    var targetDraft = db.drafts[targetDraftIdx];
    if (targetDraft.authorId !== currentUser.id) {
      return Promise.resolve(fail(40301, '仅作者本人可操作该草稿'));
    }
    if (method === 'PUT') {
      var uTitle = body.title !== undefined ? String(body.title).trim() : targetDraft.title;
      var uContent = body.content !== undefined ? String(body.content).trim() : targetDraft.content;
      var uTags = Array.isArray(body.tags) ? body.tags.map(format.normalizeTag).filter(Boolean).slice(0, 5) : targetDraft.tags;
      var uImages = Array.isArray(body.images) ? body.images.slice(0, 9) : targetDraft.images;
      var uVideo = body.video !== undefined ? body.video : targetDraft.video;
      if (!uTitle && !uContent && (!uImages || uImages.length === 0) && !uVideo) {
        return Promise.resolve(fail(400, '草稿内容不能为空'));
      }
      targetDraft.title = uTitle;
      targetDraft.content = uContent;
      targetDraft.tags = uTags;
      targetDraft.images = uImages;
      targetDraft.video = uVideo;
      if (Array.isArray(body.media)) {
        targetDraft.media = body.media.slice();
      }
      targetDraft.mediaType = uVideo ? 'VIDEO' : (uImages && uImages.length > 0 ? 'IMAGE' : 'TEXT');
      targetDraft.updatedAt = format.formatDateTime(new Date());
      saveDb(db);
      return Promise.resolve(ok({ draft: toDraftDto(targetDraft) }, '草稿已更新'));
    }
    if (method === 'DELETE') {
      db.drafts.splice(targetDraftIdx, 1);
      saveDb(db);
      return Promise.resolve(ok({ draftId: targetDraftId }, '草稿已删除'));
    }
  }

  // 23. GET /api/v1/users/me/interactions?type=liked|favorited|commented
  if (method === 'GET' && path === '/api/v1/users/me/interactions') {
    var interType = String(query.type || 'liked').toLowerCase();
    var visiblePosts = db.posts.filter(function (p) {
      return !p.isDeleted && p.moderationStatus === 'AUTO_PASS' && (p.visibility !== 'PRIVATE' || p.authorId === currentUser.id);
    });
    var likedList = [];
    var favoritedList = [];
    var commentedList = [];

    for (var ii = 0; ii < visiblePosts.length; ii += 1) {
      var vp = visiblePosts[ii];
      if (Array.isArray(vp.likes) && vp.likes.indexOf(currentUser.id) !== -1) {
        likedList.push(toPostCardDto(vp, db, currentUser.id));
      }
      if (Array.isArray(vp.favorites) && vp.favorites.indexOf(currentUser.id) !== -1) {
        favoritedList.push(toPostCardDto(vp, db, currentUser.id));
      }
      var myLastComment = '';
      var myLastAt = '';
      var cmts = Array.isArray(vp.comments) ? vp.comments : [];
      for (var ci2 = 0; ci2 < cmts.length; ci2 += 1) {
        var cm = cmts[ci2];
        if (cm.authorId === currentUser.id) {
          if (!myLastAt || (cm.createdAt || '') >= myLastAt) {
            myLastComment = cm.content;
            myLastAt = cm.createdAt || '';
          }
        }
        if (Array.isArray(cm.replies)) {
          for (var ri2 = 0; ri2 < cm.replies.length; ri2 += 1) {
            var rp = cm.replies[ri2];
            if (rp.authorId === currentUser.id) {
              if (!myLastAt || (rp.createdAt || '') >= myLastAt) {
                myLastComment = rp.content;
                myLastAt = rp.createdAt || '';
              }
            }
          }
        }
      }
      if (myLastComment) {
        var cDto = toPostCardDto(vp, db, currentUser.id);
        cDto.myLatestComment = myLastComment;
        cDto.myCommentedAt = myLastAt;
        commentedList.push(cDto);
      }
    }

    var activeList = interType === 'favorited' ? favoritedList : (interType === 'commented' ? commentedList : likedList);
    return Promise.resolve(ok({
      type: interType,
      list: activeList,
      total: activeList.length,
      counts: {
        liked: likedList.length,
        favorited: favoritedList.length,
        commented: commentedList.length
      }
    }));
  }

  // 24. Follow endpoints: /api/v1/users/:id/follow & /api/v1/users/:id/follows
  var followMatch = /^\/api\/v1\/users\/([^/]+)\/(follow|follows)$/.exec(path);
  if (followMatch) {
    var fTargetId = followMatch[1] === 'me' ? currentUser.id : followMatch[1];
    var fAction = followMatch[2];
    var fTargetUser = findUserById(db, fTargetId);
    if (!fTargetUser || fTargetUser.status !== 'ACTIVE') {
      return Promise.resolve(fail(404, '同学不存在'));
    }

    if (fAction === 'follow' && (method === 'PUT' || method === 'DELETE')) {
      if (fTargetId === currentUser.id) {
        return Promise.resolve(fail(400, '不能关注自己'));
      }
      var existingFollowIdx = -1;
      for (var fi = 0; fi < db.follows.length; fi += 1) {
        if (db.follows[fi].followerId === currentUser.id && db.follows[fi].followeeId === fTargetId) {
          existingFollowIdx = fi;
          break;
        }
      }
      if (method === 'PUT') {
        if (existingFollowIdx === -1) {
          db.follows.unshift({
            followerId: currentUser.id,
            followeeId: fTargetId,
            createdAt: format.formatDateTime(new Date())
          });
          createNotification(db, {
            type: 'FOLLOW',
            actorId: currentUser.id,
            targetUserId: fTargetId,
            snippet: '开始关注你'
          });
          saveDb(db);
        }
        return Promise.resolve(ok({
          isFollowing: true,
          followersCount: countFollowers(db, fTargetId),
          followingCount: countFollowing(db, fTargetId)
        }, '已关注'));
      }
      if (existingFollowIdx !== -1) {
        db.follows.splice(existingFollowIdx, 1);
        saveDb(db);
      }
      return Promise.resolve(ok({
        isFollowing: false,
        followersCount: countFollowers(db, fTargetId),
        followingCount: countFollowing(db, fTargetId)
      }, '已取消关注'));
    }

    if (fAction === 'follows' && method === 'GET') {
      var listType = String(query.type || 'followers').toLowerCase();
      var followItems = [];
      for (var fli = 0; fli < db.follows.length; fli += 1) {
        var rec = db.follows[fli];
        if (listType === 'following' && rec.followerId === fTargetId) {
          var feUser = findUserById(db, rec.followeeId);
          if (feUser && feUser.status === 'ACTIVE') {
            var feDto = toUserDto(feUser);
            feDto.isFollowing = isFollowingUser(db, currentUser.id, feUser.id);
            feDto.followsMe = isFollowingUser(db, feUser.id, currentUser.id);
            feDto.followedAt = rec.createdAt;
            followItems.push(feDto);
          }
        } else if (listType !== 'following' && rec.followeeId === fTargetId) {
          var frUser = findUserById(db, rec.followerId);
          if (frUser && frUser.status === 'ACTIVE') {
            var frDto = toUserDto(frUser);
            frDto.isFollowing = isFollowingUser(db, currentUser.id, frUser.id);
            frDto.followsMe = true;
            frDto.followedAt = rec.createdAt;
            followItems.push(frDto);
          }
        }
      }
      return Promise.resolve(ok({
        type: listType,
        list: followItems,
        total: followItems.length,
        followersCount: countFollowers(db, fTargetId),
        followingCount: countFollowing(db, fTargetId)
      }));
    }
  }

  // 25. Messages, Notifications & Direct Chat
  if (method === 'GET' && path === '/api/v1/messages/unread') {
    return Promise.resolve(ok(computeUnreadSummary(db, currentUser.id)));
  }

  if (method === 'GET' && path === '/api/v1/messages/notifications') {
    var notifFilter = String(query.type || 'ALL').toUpperCase();
    var myNotifs = db.notifications
      .filter(function (n) {
        if (n.targetUserId !== currentUser.id) return false;
        if (notifFilter === 'FOLLOW') return n.type === 'FOLLOW';
        if (notifFilter === 'INTERACT') return ['LIKE', 'FAVORITE', 'COMMENT', 'REPLY'].indexOf(n.type) !== -1;
        return true;
      })
      .sort(function (a, b) {
        return (a.createdAt || '') < (b.createdAt || '') ? 1 : ((a.createdAt || '') > (b.createdAt || '') ? -1 : 0);
      })
      .map(function (n) { return toNotificationDto(n, db); });
    var summary = computeUnreadSummary(db, currentUser.id);
    return Promise.resolve(ok({
      list: myNotifs,
      total: myNotifs.length,
      unreadCount: summary.unreadNotifications
    }));
  }

  if (method === 'PUT' && path === '/api/v1/messages/notifications/read') {
    var ids = Array.isArray(body.ids) ? body.ids : null;
    var updatedCount = 0;
    for (var ni = 0; ni < db.notifications.length; ni += 1) {
      var nItem = db.notifications[ni];
      if (nItem.targetUserId === currentUser.id && !nItem.isRead) {
        if (!ids || ids.length === 0 || ids.indexOf(nItem.id) !== -1) {
          nItem.isRead = true;
          updatedCount += 1;
        }
      }
    }
    if (updatedCount > 0) {
      saveDb(db);
    }
    return Promise.resolve(ok({
      updatedCount: updatedCount,
      unread: computeUnreadSummary(db, currentUser.id)
    }));
  }

  if (method === 'GET' && path === '/api/v1/messages/conversations') {
    var convs = buildConversationList(db, currentUser.id);
    var convSummary = computeUnreadSummary(db, currentUser.id);
    return Promise.resolve(ok({
      list: convs,
      total: convs.length,
      unreadMessages: convSummary.unreadMessages
    }));
  }

  var convPeerMatch = /^\/api\/v1\/messages\/conversations\/([^/]+)$/.exec(path);
  if (convPeerMatch) {
    var peerId = decodeURIComponent(convPeerMatch[1]);
    if (peerId === currentUser.id) {
      return Promise.resolve(fail(400, '不能给自己发送私信'));
    }
    var peerUser = findUserById(db, peerId);
    if (!peerUser || peerUser.status !== 'ACTIVE') {
      return Promise.resolve(fail(404, '目标同学不存在'));
    }
    var tid = makeThreadId(currentUser.id, peerId);

    if (method === 'GET') {
      var markedRead = false;
      var msgs = [];
      for (var dmi3 = 0; dmi3 < db.directMessages.length; dmi3 += 1) {
        var msg = db.directMessages[dmi3];
        if ((msg.senderId === currentUser.id && msg.receiverId === peerId) ||
            (msg.senderId === peerId && msg.receiverId === currentUser.id)) {
          if (msg.receiverId === currentUser.id && !msg.isRead) {
            msg.isRead = true;
            markedRead = true;
          }
          msgs.push(Object.assign({}, msg));
        }
      }
      if (markedRead) {
        saveDb(db);
      }
      var allConvs = buildConversationList(db, currentUser.id);
      var threadObj = null;
      for (var tci = 0; tci < allConvs.length; tci += 1) {
        if (allConvs[tci].peerId === peerId) {
          threadObj = allConvs[tci];
          break;
        }
      }
      if (!threadObj) {
        threadObj = {
          threadId: tid,
          peerId: peerId,
          peerNickname: peerUser.nickname || peerUser.name || '同学',
          peerAvatarUrl: peerUser.avatarUrl || peerUser.avatar || mockData.PRESET_AVATARS[0].dataUri,
          peerCircle: peerUser.className || mockData.CLASS_NAME,
          lastMessage: '',
          lastSenderId: '',
          updatedAt: '',
          unreadCount: 0
        };
      }
      return Promise.resolve(ok({
        thread: threadObj,
        peer: toUserDto(peerUser),
        list: msgs,
        unread: computeUnreadSummary(db, currentUser.id)
      }));
    }

    if (method === 'POST') {
      var dmCheck = validator.validateDirectMessage(body.content);
      if (!dmCheck.valid) {
        return Promise.resolve(fail(400, dmCheck.message));
      }
      var dmDfa = mockData.checkDFA(dmCheck.content);
      if (dmDfa.level === 'BLOCK') {
        return Promise.resolve(fail(
          42201,
          '私信包含违规敏感词（' + dmDfa.blockHits.join('、') + '），已被拦截',
          { dfaLevel: 'BLOCK', hits: dmDfa.blockHits }
        ));
      }
      var dmRecord = {
        id: nextId('dm'),
        threadId: tid,
        senderId: currentUser.id,
        receiverId: peerId,
        content: dmCheck.content,
        createdAt: format.formatDateTime(new Date()),
        isRead: false
      };
      db.directMessages.push(dmRecord);
      saveDb(db);
      var updatedThread = {
        threadId: tid,
        peerId: peerId,
        peerNickname: peerUser.nickname || peerUser.name || '同学',
        peerAvatarUrl: peerUser.avatarUrl || peerUser.avatar || mockData.PRESET_AVATARS[0].dataUri,
        peerCircle: peerUser.className || mockData.CLASS_NAME,
        lastMessage: dmRecord.content,
        lastSenderId: currentUser.id,
        updatedAt: dmRecord.createdAt,
        unreadCount: 0
      };
      return Promise.resolve(ok({
        message: dmRecord,
        thread: updatedThread,
        unread: computeUnreadSummary(db, currentUser.id)
      }, '发送成功'));
    }
  }

  return Promise.resolve(fail(404, '未匹配到 Mock 接口：' + method + ' ' + path));
}

// Supplemental Mock/QA Helpers
function getHotTags() {
  return mockData.HOT_TAGS.slice();
}

function getPresetAvatars() {
  return mockData.PRESET_AVATARS.slice();
}

function getClassmates() {
  var db = loadDb();
  var viewer = auth.getCurrentUser();
  var viewerId = viewer ? viewer.id : null;
  return db.users
    .filter(function (u) { return u.status === 'ACTIVE'; })
    .map(function (u) {
      var approved = db.posts.filter(function (p) {
        return p.authorId === u.id && !p.isDeleted && p.moderationStatus === 'AUTO_PASS' && p.visibility !== 'PRIVATE';
      });
      var ratingSum = 0;
      var ratingCnt = 0;
      for (var i = 0; i < approved.length; i += 1) {
        var r = approved[i].ratings || {};
        var rKeys = Object.keys(r);
        for (var j = 0; j < rKeys.length; j += 1) {
          ratingSum += Number(r[rKeys[j]]) || 0;
          ratingCnt += 1;
        }
      }
      var dto = toUserDto(u);
      dto.approvedPostCount = approved.length;
      dto.avgReceivedRating = ratingCnt > 0 ? Number((ratingSum / ratingCnt).toFixed(1)) : 0;
      dto.followersCount = countFollowers(db, u.id);
      dto.followingCount = countFollowing(db, u.id);
      dto.isFollowing = viewerId ? isFollowingUser(db, viewerId, u.id) : false;
      return dto;
    });
}

function getClassmateDetail(authorId, query) {
  var db = loadDb();
  var target = findUserById(db, authorId);
  if (!target || target.status !== 'ACTIVE') {
    return null;
  }
  var viewer = auth.getCurrentUser();
  var viewerId = viewer ? viewer.id : null;
  var approvedAll = db.posts.filter(function (p) {
    return p.authorId === target.id && !p.isDeleted && p.moderationStatus === 'AUTO_PASS' && p.visibility !== 'PRIVATE';
  });
  var ratingSum = 0;
  var ratingCnt = 0;
  for (var i = 0; i < approvedAll.length; i += 1) {
    var r = approvedAll[i].ratings || {};
    var rKeys = Object.keys(r);
    for (var j = 0; j < rKeys.length; j += 1) {
      ratingSum += Number(r[rKeys[j]]) || 0;
      ratingCnt += 1;
    }
  }
  var q = query || {};
  var page = Math.max(1, parseInt(q.page, 10) || 1);
  var size = Math.min(50, Math.max(1, parseInt(q.size, 10) || 20));
  var sliced = approvedAll.slice((page - 1) * size, page * size).map(function (p) {
    return toPostCardDto(p, db, viewerId);
  });
  var avgVal = ratingCnt > 0 ? Number((ratingSum / ratingCnt).toFixed(1)) : 0;
  var authorDto = toUserDto(target);
  authorDto.followersCount = countFollowers(db, target.id);
  authorDto.followingCount = countFollowing(db, target.id);
  authorDto.isFollowing = viewerId ? isFollowingUser(db, viewerId, target.id) : false;
  return {
    author: authorDto,
    stats: {
      postCount: approvedAll.length,
      avgRating: avgVal,
      avgRatingText: ratingCnt > 0 ? ('★ ' + avgVal.toFixed(1)) : '暂无',
      ratingCount: ratingCnt,
      followersCount: authorDto.followersCount,
      followingCount: authorDto.followingCount,
      isFollowing: authorDto.isFollowing
    },
    list: sliced,
    total: approvedAll.length,
    page: page,
    size: size,
    hasMore: page * size < approvedAll.length
  };
}

function previewModeration(payload) {
  var db = loadDb();
  var aiTimeout = auth.getAiTimeoutEnabled() || Boolean(db.aiTimeoutSimulated);
  return mockData.runA3Moderation(payload && payload.content, payload && payload.tags, aiTimeout);
}

function demoLoginAsUser(userId) {
  var db = loadDb();
  var u = findUserById(db, userId);
  if (!u || u.status !== 'ACTIVE') {
    throw new Error('目标演示同学不存在');
  }
  var pair = issueTokenPair(u);
  var session = {
    accessToken: pair.accessToken,
    refreshToken: pair.refreshToken,
    mustChangePwd: Boolean(u.mustChangePwd),
    user: toUserDto(u)
  };
  auth.setSession(session);
  return session;
}

function demoAdvanceTranscode(postId, targetStatus) {
  var db = loadDb();
  var post = findPostById(db, postId);
  if (!post || post.mediaType !== 'VIDEO') {
    throw new Error('视频动态不存在');
  }
  var normalizedStatus = targetStatus === 'FAILED' ? 'FAILED' : 'READY';
  var normalizedState = normalizedStatus === 'READY' ? 'ready' : 'failed';
  post.transcodeStatus = normalizedStatus;
  if (post.video) {
    post.video.transcodeStatus = normalizedStatus;
    post.video.status = normalizedState;
    if (normalizedStatus === 'READY' && !post.video.url) {
      post.video.url = mockData.PRESET_VIDEOS[0].url;
    }
  }
  if (Array.isArray(post.media) && post.media[0]) {
    post.media[0].transcodeStatus = normalizedStatus;
    post.media[0].status = normalizedState;
    if (normalizedStatus === 'READY' && !post.media[0].url) {
      post.media[0].url = mockData.PRESET_VIDEOS[0].url;
    }
    var targetMediaId = post.media[0].mediaId;
    if (targetMediaId && Array.isArray(db.uploadedMedia)) {
      for (var umIdx = 0; umIdx < db.uploadedMedia.length; umIdx += 1) {
        var em = db.uploadedMedia[umIdx];
        if (em.mediaId === targetMediaId) {
          em.transcodeStatus = normalizedStatus;
          em.status = normalizedState;
          if (normalizedStatus === 'READY' && !em.url) {
            em.url = mockData.PRESET_VIDEOS[0].url;
          }
        }
      }
    }
  }
  addAuditLog(db, 'POST', post.id, 'VIDEO_TRANSCODE', 'system', 'Transcode -> ' + normalizedStatus);
  saveDb(db);
  var viewer = auth.getCurrentUser();
  return toMyPostDto(post, db, viewer ? viewer.id : null);
}

function demoAdvanceModeration(postId) {
  var settled = settleModeration(postId);
  if (!settled) {
    throw new Error('动态不在预审中或不存在');
  }
  var db = loadDb();
  var viewer = auth.getCurrentUser();
  return toMyPostDto(settled, db, viewer ? viewer.id : null);
}

function demoSimulateAdminReviewDecision(postId, decision, comment) {
  var db = loadDb();
  var post = findPostById(db, postId);
  if (!post) {
    throw new Error('动态不存在');
  }
  var dec = String(decision || 'PASS').toUpperCase();
  var note = String(comment || '').trim() || '管理员已完成复核';
  if (dec === 'PASS') {
    post.moderationStatus = 'AUTO_PASS';
    post.riskReason = '管理员人工复核通过：' + note;
    post.aiSummary = mockData.buildA4Summary(post);
  } else if (dec === 'DELETE') {
    post.isDeleted = true;
    post.deletedAt = format.formatDateTime(new Date());
    post.riskReason = '管理员下架删除：' + note;
  } else {
    post.moderationStatus = 'REJECTED';
    post.riskReason = '管理员人工复核未通过：' + note;
  }
  addAuditLog(db, 'POST', post.id, 'ADMIN_' + dec, 'admin', note);
  saveDb(db);
  var viewer = auth.getCurrentUser();
  return toMyPostDto(post, db, viewer ? viewer.id : null);
}

function demoSimulateAdminAppealDecision(postId, approved, reply) {
  var db = loadDb();
  var post = findPostById(db, postId);
  if (!post) {
    throw new Error('动态不存在');
  }
  if (approved) {
    post.moderationStatus = 'AUTO_PASS';
    post.appealStatus = 'APPROVED';
    post.appealReply = String(reply || '').trim() || '管理员复核通过，动态已恢复展示';
    post.aiSummary = mockData.buildA4Summary(post);
    addAuditLog(db, 'POST', post.id, 'APPEAL_APPROVE', 'admin', post.appealReply);
  } else {
    post.moderationStatus = 'REJECTED';
    post.appealStatus = 'REJECTED';
    post.appealReply = String(reply || '').trim() || '申诉驳回，维持原审核结论';
    addAuditLog(db, 'POST', post.id, 'APPEAL_REJECT', 'admin', post.appealReply);
  }
  saveDb(db);
  var viewer = auth.getCurrentUser();
  return toMyPostDto(post, db, viewer ? viewer.id : null);
}

function demoRevokeUserToken(userId, opts) {
  var db = loadDb();
  var u = findUserById(db, userId);
  if (!u) {
    throw new Error('同学不存在');
  }
  u.tokenVersion = (u.tokenVersion || 1) + 1;
  if (opts && opts.mustChangePwd) {
    u.mustChangePwd = true;
  }
  if (opts && opts.status) {
    u.status = opts.status;
  }
  addAuditLog(db, 'USER', u.id, 'ADMIN_REVOKE_TOKEN', 'admin', 'tokenVersion -> ' + u.tokenVersion);
  saveDb(db);
  return { userId: u.id, tokenVersion: u.tokenVersion, mustChangePwd: u.mustChangePwd, status: u.status };
}

function demoGetAuditLogs(targetId) {
  var db = loadDb();
  if (!targetId) {
    return db.auditLogs.slice();
  }
  return db.auditLogs.filter(function (l) {
    return l.targetId === targetId;
  });
}

function getAiTimeoutSimulated() {
  return auth.getAiTimeoutEnabled();
}

function setAiTimeoutSimulated(enabled) {
  var flag = auth.setAiTimeoutEnabled(enabled);
  var db = loadDb();
  db.aiTimeoutSimulated = flag;
  saveDb(db);
  return flag;
}

module.exports = {
  handleRequest: handleRequest,
  loadDb: loadDb,
  saveDb: saveDb,
  resetDatabase: resetDatabase,
  clearPendingTimers: clearPendingTimers,
  toUserDto: toUserDto,
  toPostCardDto: toPostCardDto,
  toPostDetailDto: toPostDetailDto,
  toMyPostDto: toMyPostDto,
  getHotTags: getHotTags,
  getPresetAvatars: getPresetAvatars,
  getClassmates: getClassmates,
  getClassmateDetail: getClassmateDetail,
  previewModeration: previewModeration,
  demoLoginAsUser: demoLoginAsUser,
  demoAdvanceTranscode: demoAdvanceTranscode,
  demoAdvanceModeration: demoAdvanceModeration,
  demoSimulateAdminReviewDecision: demoSimulateAdminReviewDecision,
  demoSimulateAdminAppealDecision: demoSimulateAdminAppealDecision,
  demoRevokeUserToken: demoRevokeUserToken,
  demoGetAuditLogs: demoGetAuditLogs,
  getAiTimeoutSimulated: getAiTimeoutSimulated,
  setAiTimeoutSimulated: setAiTimeoutSimulated
};
