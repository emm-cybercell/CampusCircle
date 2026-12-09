'use strict';

function pad2(n) {
  var num = Number(n);
  if (!isFinite(num)) {
    return '00';
  }
  var floored = Math.floor(Math.abs(num));
  var prefix = num < 0 ? '-' : '';
  return prefix + (floored < 10 ? '0' + floored : String(floored));
}

function parseDateInput(input) {
  if (input === null || input === undefined || input === '') {
    return null;
  }
  if (input instanceof Date) {
    return isNaN(input.getTime()) ? null : new Date(input.getTime());
  }
  if (typeof input === 'number') {
    if (!isFinite(input)) {
      return null;
    }
    var ms = input < 1e12 ? input * 1000 : input;
    var numDate = new Date(ms);
    return isNaN(numDate.getTime()) ? null : numDate;
  }
  var str = String(input).trim();
  if (!str) {
    return null;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    var parts = str.split('-');
    return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), 0, 0, 0);
  }
  if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}(:\d{2})?$/.test(str)) {
    var normalized = str.replace(/-/g, '/');
    var dt = new Date(normalized);
    return isNaN(dt.getTime()) ? null : dt;
  }
  var parsed = new Date(str);
  if (isNaN(parsed.getTime())) {
    parsed = new Date(str.replace(/-/g, '/'));
  }
  return isNaN(parsed.getTime()) ? null : parsed;
}

function formatDate(input) {
  var d = parseDateInput(input);
  if (!d) {
    return '';
  }
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}

function formatShortDateTime(input) {
  var d = parseDateInput(input);
  if (!d) {
    return '';
  }
  return pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
}

function formatDateTime(input) {
  var d = parseDateInput(input);
  if (!d) {
    return '';
  }
  return formatDate(d) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
}

function formatRelativeTime(input, nowMs) {
  var d = parseDateInput(input);
  if (!d) {
    return '';
  }
  var now = nowMs ? new Date(nowMs) : new Date();
  var diffMs = now.getTime() - d.getTime();
  var diffSec = Math.floor(diffMs / 1000);
  if (diffSec < 60 && diffSec >= -30) {
    return '刚刚';
  }
  var diffMin = Math.floor(diffSec / 60);
  if (diffMin >= 1 && diffMin < 60) {
    return diffMin + ' 分钟前';
  }
  var sameDay = d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  var diffHour = Math.floor(diffMin / 60);
  if (diffHour >= 1 && diffHour < 24 && sameDay) {
    return diffHour + ' 小时前';
  }
  var yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (d.getFullYear() === yesterday.getFullYear() &&
    d.getMonth() === yesterday.getMonth() &&
    d.getDate() === yesterday.getDate()) {
    return '昨天 ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  if (d.getFullYear() === now.getFullYear()) {
    return formatShortDateTime(d);
  }
  return formatDate(d);
}

function formatDuration(seconds) {
  var s = Number(seconds);
  if (!isFinite(s) || s <= 0) {
    return '00:00';
  }
  var total = Math.floor(s);
  var mins = Math.floor(total / 60);
  var secs = total % 60;
  return pad2(mins) + ':' + pad2(secs);
}

function formatCompactCount(num) {
  var n = Math.max(0, Number(num) || 0);
  if (n >= 10000) {
    return (n / 10000).toFixed(1).replace(/\.0$/, '') + 'w';
  }
  if (n >= 1000) {
    return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
  }
  return String(Math.floor(n));
}

function formatFileSize(bytes) {
  var n = Math.max(0, Number(bytes) || 0);
  if (n < 1024) {
    return n + ' B';
  }
  if (n < 1048576) {
    return (n / 1024).toFixed(1).replace(/\.0$/, '') + ' KB';
  }
  return (n / 1048576).toFixed(1).replace(/\.0$/, '') + ' MB';
}

function getOffsetDateStr(daysAgo) {
  var d = new Date();
  d.setDate(d.getDate() - (Number(daysAgo) || 0));
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}

function parseAspectRatio(ratioStr) {
  var str = String(ratioStr || '').trim();
  var match = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.exec(str);
  if (match) {
    var rw = Number(match[1]);
    var rh = Number(match[2]);
    if (rw > 0 && rh > 0) {
      return { rw: rw, rh: rh, ratio: rw / rh };
    }
  }
  return { rw: 3, rh: 4, ratio: 0.75 };
}

function getRpxHeightForWidth(ratioStr, widthRpx) {
  var w = Number(widthRpx) || 348;
  var parsed = parseAspectRatio(ratioStr);
  return Math.round(w * (parsed.rh / parsed.rw));
}

function normalizeTag(raw) {
  var clean = String(raw || '').trim().replace(/^#+/, '').trim();
  if (!clean) {
    return '';
  }
  return '#' + clean;
}

module.exports = {
  pad2: pad2,
  parseDateInput: parseDateInput,
  formatDate: formatDate,
  formatShortDateTime: formatShortDateTime,
  formatDateTime: formatDateTime,
  formatRelativeTime: formatRelativeTime,
  formatDuration: formatDuration,
  formatCompactCount: formatCompactCount,
  formatFileSize: formatFileSize,
  getOffsetDateStr: getOffsetDateStr,
  parseAspectRatio: parseAspectRatio,
  getRpxHeightForWidth: getRpxHeightForWidth,
  normalizeTag: normalizeTag
};
