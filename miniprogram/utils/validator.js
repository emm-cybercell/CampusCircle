'use strict';

var format = require('./format');

var LIMITS = {
  PASSWORD_MIN_LEN: 8,
  PASSWORD_MAX_LEN: 32,
  TITLE_MAX_LEN: 40,
  CONTENT_MAX_LEN: 1000,
  NICKNAME_MAX_LEN: 20,
  BIO_MAX_LEN: 120,
  AVATAR_MAX_BYTES: 5 * 1024 * 1024,
  IMAGE_MAX_BYTES: 10 * 1024 * 1024,
  IMAGE_MAX_COUNT: 9,
  VIDEO_MAX_BYTES: 50 * 1024 * 1024,
  VIDEO_REC_SECONDS: 60,
  VIDEO_MAX_SECONDS: 120,
  TAG_MAX_COUNT: 5,
  TAG_MAX_LEN: 16,
  APPEAL_MIN_LEN: 10,
  APPEAL_MAX_LEN: 300,
  COMMENT_MAX_LEN: 500,
  DM_MAX_LEN: 500
};

function makeResult(valid, message, extras) {
  var res = {
    valid: Boolean(valid),
    ok: Boolean(valid),
    message: message || ''
  };
  if (extras && typeof extras === 'object') {
    var keys = Object.keys(extras);
    for (var i = 0; i < keys.length; i += 1) {
      res[keys[i]] = extras[keys[i]];
    }
  }
  return res;
}

function getFileExt(file) {
  if (!file) {
    return '';
  }
  var pathStr = typeof file === 'string'
    ? file
    : String(file.name || file.tempFilePath || file.path || '');
  var clean = pathStr.split('?')[0].split('#')[0];
  var dotIdx = clean.lastIndexOf('.');
  if (dotIdx === -1) {
    return '';
  }
  return clean.slice(dotIdx + 1).toLowerCase();
}

function validateStudentNo(studentNo) {
  var clean = String(studentNo || '').trim();
  if (!clean) {
    return makeResult(false, '请输入学号');
  }
  if (!/^[A-Za-z0-9_-]{4,32}$/.test(clean)) {
    return makeResult(false, '学号格式不正确（4–32 位字母或数字）');
  }
  return makeResult(true, '', { studentNo: clean });
}

function validatePasswordChange(arg1, arg2, arg3) {
  var oldPassword;
  var newPassword;
  var confirmPassword;

  if (arg1 && typeof arg1 === 'object' && !Array.isArray(arg1)) {
    oldPassword = arg1.oldPassword;
    newPassword = arg1.newPassword;
    confirmPassword = arg1.confirmPassword;
  } else {
    oldPassword = arg1;
    newPassword = arg2;
    confirmPassword = arg3;
  }

  if (!oldPassword) {
    return makeResult(false, '请输入原密码');
  }
  var trimmedNew = String(newPassword || '').trim();
  if (trimmedNew.length < LIMITS.PASSWORD_MIN_LEN || trimmedNew.length > LIMITS.PASSWORD_MAX_LEN
      || !/[A-Za-z]/.test(trimmedNew) || !/\d/.test(trimmedNew)) {
    return makeResult(false, '新密码需为 8–32 位，且同时包含字母和数字');
  }
  if (String(newPassword) === String(oldPassword)) {
    return makeResult(false, '新密码不能与原密码相同');
  }
  if (confirmPassword !== undefined && String(newPassword) !== String(confirmPassword)) {
    return makeResult(false, '两次输入的新密码不一致');
  }
  return makeResult(true, '');
}

function validateNickname(nickname) {
  var clean = String(nickname || '').trim();
  if (!clean) {
    return makeResult(false, '昵称不能为空');
  }
  if (clean.length > LIMITS.NICKNAME_MAX_LEN) {
    return makeResult(false, '昵称不能超过 20 个字');
  }
  return makeResult(true, '', { nickname: clean });
}

function validateProfile(arg1, arg2) {
  var nickname;
  var bio;
  if (arg1 && typeof arg1 === 'object') {
    nickname = arg1.nickname;
    bio = arg1.bio;
  } else {
    nickname = arg1;
    bio = arg2;
  }
  var nickRes = validateNickname(nickname);
  if (!nickRes.valid) {
    return nickRes;
  }
  var cleanBio = String(bio || '').trim();
  if (cleanBio.length > LIMITS.BIO_MAX_LEN) {
    return makeResult(false, '个人简介不能超过 120 个字');
  }
  return makeResult(true, '', { nickname: nickRes.nickname, bio: cleanBio });
}

function validateAvatarFile(file) {
  if (!file) {
    return makeResult(false, '请选择头像图片');
  }
  var ext = getFileExt(file);
  var mime = (typeof file === 'object' && file.type) ? String(file.type).trim().toLowerCase() : '';
  var allowedExts = ['jpg', 'jpeg', 'png', 'webp'];
  var allowedMimes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

  if (mime && allowedMimes.indexOf(mime) === -1) {
    return makeResult(false, '头像仅支持 JPG/JPEG/PNG/WEBP 格式');
  }

  var isDataImageUri = typeof file === 'string' && /^data:image\/(jpeg|jpg|png|webp);/i.test(file);
  var isAllowed = isDataImageUri ||
    (ext && allowedExts.indexOf(ext) !== -1) ||
    (!ext && mime && allowedMimes.indexOf(mime) !== -1);

  if (!isAllowed) {
    return makeResult(false, '头像仅支持 JPG/JPEG/PNG/WEBP 格式');
  }
  var size = (typeof file === 'object' && Number(file.size)) || 0;
  if (size > LIMITS.AVATAR_MAX_BYTES) {
    return makeResult(false, '头像文件大小不能超过 5MB');
  }
  return makeResult(true, '');
}

function validatePostImageFile(file) {
  if (!file) {
    return makeResult(false, '请选择图片文件');
  }
  var ext = getFileExt(file);
  var mime = (typeof file === 'object' && file.type) ? String(file.type).trim().toLowerCase() : '';
  var allowedExts = ['jpg', 'jpeg', 'png', 'webp'];
  var allowedMimes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

  if (mime && allowedMimes.indexOf(mime) === -1) {
    return makeResult(false, '仅支持 JPG/PNG/WEBP 图片格式');
  }

  var isDataImageUri = typeof file === 'string' && /^data:image\/(jpeg|jpg|png|webp);/i.test(file);
  var isAllowed = isDataImageUri ||
    (ext && allowedExts.indexOf(ext) !== -1) ||
    (!ext && mime && allowedMimes.indexOf(mime) !== -1);

  if (!isAllowed) {
    return makeResult(false, '仅支持 JPG/PNG/WEBP 图片格式');
  }
  var size = (typeof file === 'object' && Number(file.size)) || 0;
  if (size > LIMITS.IMAGE_MAX_BYTES) {
    return makeResult(false, '单张图片大小不能超过 10MB');
  }
  return makeResult(true, '');
}

function validatePostImages(files, existingCount) {
  var list = Array.isArray(files) ? files : [];
  var baseCount = Number(existingCount) || 0;
  if (baseCount + list.length > LIMITS.IMAGE_MAX_COUNT) {
    return makeResult(false, '最多上传 9 张图片');
  }
  for (var i = 0; i < list.length; i += 1) {
    var single = validatePostImageFile(list[i]);
    if (!single.valid) {
      return single;
    }
  }
  return makeResult(true, '');
}

function validateVideoFile(file) {
  if (!file) {
    return makeResult(false, '请选择视频文件');
  }
  var ext = getFileExt(file);
  var mime = (typeof file === 'object' && file.type) ? String(file.type).toLowerCase() : '';
  var allowedExts = ['mp4', 'mov'];
  var allowedMimes = ['video/mp4', 'video/quicktime'];

  var isAllowed = (ext && allowedExts.indexOf(ext) !== -1) ||
    (!ext && mime && allowedMimes.indexOf(mime) !== -1);

  if (!isAllowed) {
    return makeResult(false, '视频仅支持 .mp4 或 .mov 格式');
  }
  var size = (typeof file === 'object' && Number(file.size)) || 0;
  if (size > LIMITS.VIDEO_MAX_BYTES) {
    return makeResult(false, '视频文件大小不能超过 50MB');
  }
  var duration = (typeof file === 'object' && Number(file.duration)) || 0;
  if (duration > LIMITS.VIDEO_MAX_SECONDS) {
    return makeResult(false, '视频时长不能超过 120 秒');
  }
  if (duration > LIMITS.VIDEO_REC_SECONDS) {
    return makeResult(true, '', { warning: '视频超过 60 秒推荐时长，转码耗时可能较长' });
  }
  return makeResult(true, '');
}

function validateTag(rawTag, existingTags, checkDfaFn) {
  var norm = format.normalizeTag(rawTag);
  if (!norm) {
    return makeResult(false, '标签不能为空');
  }
  var plain = norm.slice(1);
  if (plain.length > LIMITS.TAG_MAX_LEN) {
    return makeResult(false, '单个标签不能超过 16 个字符');
  }
  var current = Array.isArray(existingTags) ? existingTags : [];
  if (current.indexOf(norm) !== -1) {
    return makeResult(false, '标签「' + norm + '」已存在', { isDuplicate: true });
  }
  if (current.length >= LIMITS.TAG_MAX_COUNT) {
    return makeResult(false, '单条动态最多添加 5 个标签');
  }
  if (typeof checkDfaFn === 'function') {
    var dfa = checkDfaFn(plain);
    if (dfa && !dfa.ok) {
      return makeResult(false, '标签包含敏感词（' + (dfa.hits || []).join('、') + '），禁止添加', {
        dfaHits: dfa.hits || []
      });
    }
  }
  return makeResult(true, '', { tag: norm });
}

function validateAppealReason(reason) {
  var len = String(reason || '').trim().length;
  if (len < LIMITS.APPEAL_MIN_LEN) {
    return makeResult(false, '申诉理由至少填写 10 个字');
  }
  if (len > LIMITS.APPEAL_MAX_LEN) {
    return makeResult(false, '申诉理由不能超过 300 个字');
  }
  return makeResult(true, '');
}

function validateRatingScore(score) {
  if (typeof score !== 'number' && typeof score !== 'string') {
    return makeResult(false, '评分必须在 1 到 5 星之间');
  }
  if (typeof score === 'string' && !score.trim()) {
    return makeResult(false, '评分必须在 1 到 5 星之间');
  }
  var n = Number(score);
  if (!(Number.isInteger(n) && n >= 1 && n <= 5)) {
    return makeResult(false, '评分必须在 1 到 5 星之间');
  }
  return makeResult(true, '', { score: n });
}

function validateCommentContent(content) {
  var clean = String(content || '').trim();
  if (!clean.length) {
    return makeResult(false, '评论内容不能为空');
  }
  if (clean.length > LIMITS.COMMENT_MAX_LEN) {
    return makeResult(false, '评论内容不能超过 500 个字');
  }
  return makeResult(true, '', { content: clean });
}

function validateDirectMessage(content) {
  var clean = String(content || '').trim();
  if (!clean.length) {
    return makeResult(false, '私信内容不能为空');
  }
  if (clean.length > LIMITS.DM_MAX_LEN) {
    return makeResult(false, '私信内容不能超过 500 个字');
  }
  return makeResult(true, '', { content: clean });
}

function validatePostContent(title, content) {
  var t = String(title || '').trim();
  var c = String(content || '').trim();
  if (t.length > LIMITS.TITLE_MAX_LEN) {
    return makeResult(false, '动态标题不能超过 40 个字符');
  }
  if (c.length > LIMITS.CONTENT_MAX_LEN) {
    return makeResult(false, '动态正文不能超过 1000 个字符');
  }
  return makeResult(true, '', { title: t, content: c });
}

module.exports = {
  LIMITS: LIMITS,
  validateStudentNo: validateStudentNo,
  validatePasswordChange: validatePasswordChange,
  validatePostContent: validatePostContent,
  validateNickname: validateNickname,
  validateProfile: validateProfile,
  validateAvatarFile: validateAvatarFile,
  validatePostImageFile: validatePostImageFile,
  validatePostImages: validatePostImages,
  validateVideoFile: validateVideoFile,
  validateTag: validateTag,
  validateAppealReason: validateAppealReason,
  validateRatingScore: validateRatingScore,
  validateCommentContent: validateCommentContent,
  validateDirectMessage: validateDirectMessage
};
