'use strict';

var format = require('../utils/format');

var CLASS_NAME = '软工2401';

var HOT_TAGS = [
  '#学习打卡',
  '#班级活动',
  '#校园生活',
  '#校园美食',
  '#社团日常',
  '#操场夜跑',
  '#摄影打卡',
  '#软件工程'
];

var DFA_BLOCK_WORDS = [
  '作弊',
  '代考',
  '替考',
  '刷单',
  '违规广告',
  '违禁广告',
  '代写论文',
  '赌博',
  '诈骗',
  '包过',
  '保过',
  '违禁',
  '涉黄',
  '代抢'
];

var DFA_DOWNGRADE_WORDS = [
  '兼职',
  '代拿',
  '加微信',
  '详聊',
  '转让',
  '二手',
  '引流',
  '二维码',
  '私聊'
];

var DFA_HINT_WORDS = [
  '拼单',
  '拼车',
  '求购',
  '出闲置',
  '互助',
  '急出'
];

function toSvgUri(svg) {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function makeAvatarUri(label, initials, c1, c2) {
  var safeInit = escapeXml(initials || 'CC');
  var svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">' +
    '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">' +
    '<stop offset="0%" stop-color="' + c1 + '"/>' +
    '<stop offset="100%" stop-color="' + c2 + '"/>' +
    '</linearGradient></defs>' +
    '<rect width="120" height="120" rx="60" fill="url(#g)"/>' +
    '<circle cx="60" cy="60" r="52" fill="none" stroke="rgba(255,255,255,0.35)" stroke-width="3"/>' +
    '<text x="60" y="69" text-anchor="middle" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="36" font-weight="700" fill="#FFFFFF">' +
    safeInit +
    '</text>' +
    '</svg>';
  return toSvgUri(svg);
}

var PRESET_AVATARS = [
  { id: 'av1', label: '绯红朝霞', dataUri: makeAvatarUri('绯红朝霞', '夏', '#E11D48', '#FB7185') },
  { id: 'av2', label: '靛蓝星夜', dataUri: makeAvatarUri('靛蓝星夜', '安', '#4F46E5', '#818CF8') },
  { id: 'av3', label: '琥珀暖阳', dataUri: makeAvatarUri('琥珀暖阳', '辰', '#D97706', '#FBBF24') },
  { id: 'av4', label: '翡翠书院', dataUri: makeAvatarUri('翡翠书院', '行', '#059669', '#34D399') },
  { id: 'av5', label: '晴空海洋', dataUri: makeAvatarUri('晴空海洋', '悦', '#0284C7', '#38BDF8') },
  { id: 'av6', label: '暮紫星云', dataUri: makeAvatarUri('暮紫星云', '亮', '#7C3AED', '#C084FC') }
];

function getDimensionsForRatio(ratio) {
  if (ratio === '1:1') return { w: 400, h: 400 };
  if (ratio === '4:3') return { w: 400, h: 300 };
  if (ratio === '16:9') return { w: 480, h: 270 };
  if (ratio === '4:5') return { w: 360, h: 450 };
  return { w: 360, h: 480 };
}

function makeCampusPhotoUri(sceneKey, aspectRatio, titleHint) {
  var dim = getDimensionsForRatio(aspectRatio || '3:4');
  var w = dim.w;
  var h = dim.h;
  var hint = escapeXml(titleHint || 'CampusCircle');
  var body = '';

  if (sceneKey === 'library') {
    body =
      '<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0%" stop-color="#EEF2FF"/><stop offset="100%" stop-color="#E0E7FF"/>' +
      '</linearGradient></defs>' +
      '<rect width="' + w + '" height="' + h + '" fill="url(#bg)"/>' +
      '<path d="M50 ' + (h * 0.65) + ' Q ' + (w * 0.5) + ' 30 ' + (w - 50) + ' ' + (h * 0.65) + ' Z" fill="#FFFFFF" opacity="0.72"/>' +
      '<rect x="48" y="' + (h * 0.62) + '" width="' + (w - 96) + '" height="18" rx="6" fill="#C7D2FE"/>' +
      '<rect x="76" y="' + (h * 0.48) + '" width="110" height="64" rx="8" fill="#FFFFFF" stroke="#6366F1" stroke-width="3"/>' +
      '<line x1="92" y1="' + (h * 0.53) + '" x2="168" y2="' + (h * 0.53) + '" stroke="#818CF8" stroke-width="4" stroke-linecap="round"/>' +
      '<line x1="92" y1="' + (h * 0.57) + '" x2="152" y2="' + (h * 0.57) + '" stroke="#A5B4FC" stroke-width="4" stroke-linecap="round"/>' +
      '<circle cx="' + (w - 104) + '" cy="' + (h * 0.54) + '" r="24" fill="#FDE68A" stroke="#D97706" stroke-width="3"/>' +
      '<circle cx="' + (w * 0.72) + '" cy="78" r="34" fill="#FDE68A" opacity="0.6"/>';
  } else if (sceneKey === 'ginkgo') {
    body =
      '<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="#FEF3C7"/><stop offset="100%" stop-color="#FDE68A"/>' +
      '</linearGradient></defs>' +
      '<rect width="' + w + '" height="' + h + '" fill="url(#bg)"/>' +
      '<circle cx="' + (w * 0.78) + '" cy="84" r="42" fill="#F59E0B" opacity="0.5"/>' +
      '<path d="M0 ' + (h * 0.78) + ' L' + w + ' ' + (h * 0.68) + ' L' + w + ' ' + h + ' L0 ' + h + ' Z" fill="#D97706" opacity="0.25"/>' +
      '<rect x="' + (w * 0.42) + '" y="' + (h * 0.25) + '" width="56" height="' + (h * 0.48) + '" rx="6" fill="#78350F" opacity="0.3"/>' +
      '<circle cx="90" cy="' + (h * 0.34) + '" r="54" fill="#F59E0B" opacity="0.78"/>' +
      '<circle cx="' + (w - 88) + '" cy="' + (h * 0.38) + '" r="62" fill="#D97706" opacity="0.72"/>' +
      '<circle cx="' + (w * 0.52) + '" cy="' + (h * 0.26) + '" r="48" fill="#FBBF24" opacity="0.85"/>';
  } else if (sceneKey === 'bento') {
    body =
      '<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0%" stop-color="#FFF1F2"/><stop offset="100%" stop-color="#FFE4E6"/>' +
      '</linearGradient></defs>' +
      '<rect width="' + w + '" height="' + h + '" fill="url(#bg)"/>' +
      '<circle cx="' + (w / 2) + '" cy="' + (h * 0.52) + '" r="' + (w * 0.33) + '" fill="#FFFFFF" stroke="#FDA4AF" stroke-width="6"/>' +
      '<circle cx="' + (w / 2) + '" cy="' + (h * 0.52) + '" r="' + (w * 0.25) + '" fill="#EF4444" opacity="0.82"/>' +
      '<circle cx="' + (w * 0.58) + '" cy="' + (h * 0.46) + '" r="28" fill="#FFFFFF"/>' +
      '<circle cx="' + (w * 0.58) + '" cy="' + (h * 0.46) + '" r="14" fill="#F59E0B"/>' +
      '<rect x="' + (w * 0.25) + '" y="' + (h * 0.54) + '" width="68" height="26" rx="10" fill="#92400E" opacity="0.82"/>' +
      '<line x1="' + (w * 0.18) + '" y1="' + (h * 0.22) + '" x2="' + (w * 0.42) + '" y2="' + (h * 0.44) + '" stroke="#78350F" stroke-width="6" stroke-linecap="round"/>' +
      '<line x1="' + (w * 0.24) + '" y1="' + (h * 0.18) + '" x2="' + (w * 0.48) + '" y2="' + (h * 0.40) + '" stroke="#78350F" stroke-width="6" stroke-linecap="round"/>';
  } else if (sceneKey === 'dinner') {
    body =
      '<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0%" stop-color="#FFF7ED"/><stop offset="100%" stop-color="#FFEDD5"/>' +
      '</linearGradient></defs>' +
      '<rect width="' + w + '" height="' + h + '" fill="url(#bg)"/>' +
      '<circle cx="' + (w * 0.5) + '" cy="' + (h * 0.52) + '" r="88" fill="#FFFFFF" stroke="#FB923C" stroke-width="6"/>' +
      '<circle cx="' + (w * 0.5) + '" cy="' + (h * 0.52) + '" r="66" fill="#EA580C" opacity="0.85"/>' +
      '<circle cx="' + (w * 0.2) + '" cy="' + (h * 0.25) + '" r="28" fill="#FDE68A"/>' +
      '<circle cx="' + (w * 0.8) + '" cy="' + (h * 0.25) + '" r="28" fill="#FECDD3"/>' +
      '<circle cx="' + (w * 0.24) + '" cy="' + (h * 0.78) + '" r="24" fill="#A7F3D0"/>' +
      '<circle cx="' + (w * 0.76) + '" cy="' + (h * 0.78) + '" r="24" fill="#C7D2FE"/>';
  } else if (sceneKey === 'nightrun') {
    body =
      '<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="#1E1B4B"/><stop offset="100%" stop-color="#312E81"/>' +
      '</linearGradient></defs>' +
      '<rect width="' + w + '" height="' + h + '" fill="url(#bg)"/>' +
      '<circle cx="' + (w * 0.78) + '" cy="72" r="24" fill="#FEF3C7"/>' +
      '<circle cx="72" cy="64" r="3" fill="#FFFFFF"/><circle cx="150" cy="48" r="2.5" fill="#FFFFFF"/><circle cx="230" cy="90" r="3" fill="#FFFFFF"/>' +
      '<path d="M0 ' + (h * 0.65) + ' Q ' + (w * 0.5) + ' ' + (h * 0.52) + ' ' + w + ' ' + (h * 0.68) + ' L ' + w + ' ' + h + ' L 0 ' + h + ' Z" fill="#BE123C" opacity="0.88"/>' +
      '<path d="M0 ' + (h * 0.74) + ' Q ' + (w * 0.5) + ' ' + (h * 0.61) + ' ' + w + ' ' + (h * 0.77) + '" fill="none" stroke="rgba(255,255,255,0.65)" stroke-width="3"/>' +
      '<path d="M0 ' + (h * 0.84) + ' Q ' + (w * 0.5) + ' ' + (h * 0.71) + ' ' + w + ' ' + (h * 0.87) + '" fill="none" stroke="rgba(255,255,255,0.45)" stroke-width="2.5"/>';
  } else if (sceneKey === 'stage') {
    body =
      '<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0%" stop-color="#18181B"/><stop offset="100%" stop-color="#4C1D95"/>' +
      '</linearGradient></defs>' +
      '<rect width="' + w + '" height="' + h + '" fill="url(#bg)"/>' +
      '<polygon points="90,0 210,' + h + ' 40,' + h + '" fill="rgba(244,63,94,0.32)"/>' +
      '<polygon points="' + (w - 90) + ',0 ' + (w - 40) + ',' + h + ' ' + (w - 210) + ',' + h + '" fill="rgba(129,140,248,0.32)"/>' +
      '<circle cx="' + (w / 2) + '" cy="' + (h * 0.45) + '" r="34" fill="#F43F5E" opacity="0.9"/>' +
      '<rect x="' + (w / 2 - 5) + '" y="' + (h * 0.55) + '" width="10" height="60" rx="5" fill="#E4E4E7"/>';
  } else if (sceneKey === 'whiteboard') {
    body =
      '<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0%" stop-color="#F8FAFC"/><stop offset="100%" stop-color="#E2E8F0"/>' +
      '</linearGradient></defs>' +
      '<rect width="' + w + '" height="' + h + '" fill="url(#bg)"/>' +
      '<rect x="34" y="48" width="' + (w - 68) + '" height="' + (h - 110) + '" rx="14" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="4"/>' +
      '<rect x="64" y="88" width="96" height="44" rx="8" fill="#EEF2FF" stroke="#4F46E5" stroke-width="2.5"/>' +
      '<rect x="' + (w - 160) + '" y="88" width="96" height="44" rx="8" fill="#FFF1F2" stroke="#E11D48" stroke-width="2.5"/>' +
      '<rect x="' + (w * 0.34) + '" y="' + (h * 0.5) + '" width="112" height="48" rx="8" fill="#ECFDF5" stroke="#047857" stroke-width="2.5"/>' +
      '<line x1="160" y1="110" x2="' + (w - 160) + '" y2="110" stroke="#64748B" stroke-width="3"/>';
  } else {
    body =
      '<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="#FB7185"/><stop offset="55%" stop-color="#FDBA74"/><stop offset="100%" stop-color="#312E81"/>' +
      '</linearGradient></defs>' +
      '<rect width="' + w + '" height="' + h + '" fill="url(#bg)"/>' +
      '<circle cx="' + (w * 0.5) + '" cy="' + (h * 0.45) + '" r="46" fill="#FEF3C7" opacity="0.88"/>' +
      '<path d="M0 ' + (h * 0.72) + ' L80 ' + (h * 0.62) + ' L160 ' + (h * 0.66) + ' L240 ' + (h * 0.58) + ' L' + w + ' ' + (h * 0.70) + ' L' + w + ' ' + h + ' L0 ' + h + ' Z" fill="#18181B" opacity="0.82"/>';
  }

  var svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + h + '">' +
    body +
    '<rect x="18" y="' + (h - 52) + '" width="' + (w - 36) + '" height="34" rx="10" fill="rgba(24,24,27,0.52)"/>' +
    '<text x="30" y="' + (h - 30) + '" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="14" font-weight="600" fill="#FFFFFF">' +
    hint.slice(0, 22) +
    '</text>' +
    '</svg>';
  return toSvgUri(svg);
}

function makeQuotePosterUri(title, excerpt, tags, themeIdx, aspectRatio) {
  var dim = getDimensionsForRatio(aspectRatio || '4:5');
  var w = dim.w;
  var h = dim.h;
  var palettes = [
    { c1: '#FFF1F2', c2: '#EEF2FF', accent: '#BE123C' },
    { c1: '#EEF2FF', c2: '#ECFDF5', accent: '#4F46E5' },
    { c1: '#FEF3C7', c2: '#FFF1F2', accent: '#92400E' }
  ];
  var p = palettes[(themeIdx || 0) % palettes.length];
  var cleanTitle = escapeXml((title || '校园笔记').slice(0, 18));
  var raw = String(excerpt || '').trim();
  var line1 = escapeXml(raw.slice(0, 16));
  var line2 = escapeXml(raw.slice(16, 32));
  var tagStr = escapeXml((tags && tags.length ? tags.slice(0, 2).join(' · ') : '#软工2401'));

  var svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + h + '">' +
    '<defs><linearGradient id="qp" x1="0" y1="0" x2="1" y2="1">' +
    '<stop offset="0%" stop-color="' + p.c1 + '"/><stop offset="100%" stop-color="' + p.c2 + '"/>' +
    '</linearGradient></defs>' +
    '<rect width="' + w + '" height="' + h + '" fill="url(#qp)"/>' +
    '<rect x="24" y="24" width="' + (w - 48) + '" height="' + (h - 48) + '" rx="20" fill="#FFFFFF" opacity="0.9"/>' +
    '<text x="44" y="88" font-family="Georgia, serif" font-size="56" font-weight="700" fill="' + p.accent + '" opacity="0.35">“</text>' +
    '<text x="44" y="136" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="22" font-weight="700" fill="#18181B">' + cleanTitle + '</text>' +
    '<text x="44" y="182" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="16" fill="#52525B">' + line1 + '</text>' +
    '<text x="44" y="212" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="16" fill="#52525B">' + line2 + '</text>' +
    '<rect x="44" y="' + (h - 86) + '" width="170" height="30" rx="15" fill="' + p.c1 + '"/>' +
    '<text x="60" y="' + (h - 66) + '" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="13" font-weight="600" fill="' + p.accent + '">' + tagStr + '</text>' +
    '</svg>';
  return toSvgUri(svg);
}

function makeVideoPosterUri(title) {
  return makeCampusPhotoUri('stage', '16:9', title || '校园短视频');
}

function makeEmptySvgMarkup() {
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 130">' +
    '<rect x="20" y="18" width="140" height="94" rx="16" fill="#EEF2FF" stroke="#C7D2FE" stroke-width="2"/>' +
    '<circle cx="78" cy="58" r="22" fill="#FFFFFF" stroke="#4F46E5" stroke-width="3"/>' +
    '<line x1="94" y1="74" x2="114" y2="94" stroke="#4F46E5" stroke-width="4" stroke-linecap="round"/>' +
    '<rect x="40" y="96" width="100" height="8" rx="4" fill="#C7D2FE"/>' +
    '</svg>'
  );
}

var PRESET_PHOTOS = [
  { id: 'ph1', label: '图书馆自习', aspectRatio: '3:4', width: 360, height: 480, dataUri: makeCampusPhotoUri('library', '3:4', '图书馆三楼自习') },
  { id: 'ph2', label: '银杏大道', aspectRatio: '1:1', width: 400, height: 400, dataUri: makeCampusPhotoUri('ginkgo', '1:1', '校园银杏大道') },
  { id: 'ph3', label: '教学楼晚霞', aspectRatio: '3:4', width: 360, height: 480, dataUri: makeCampusPhotoUri('sunset', '3:4', '教学楼晚霞') },
  { id: 'ph4', label: '食堂美食', aspectRatio: '3:4', width: 360, height: 480, dataUri: makeCampusPhotoUri('bento', '3:4', '二食堂番茄肥牛面') },
  { id: 'ph5', label: '班级团建', aspectRatio: '4:5', width: 360, height: 450, dataUri: makeCampusPhotoUri('dinner', '4:5', '软工2401 聚餐团建') },
  { id: 'ph6', label: '夜跑田径场', aspectRatio: '3:4', width: 360, height: 480, dataUri: makeCampusPhotoUri('nightrun', '3:4', '田径场夜跑打卡') }
];

var PRESET_VIDEOS = [
  {
    id: 'vid1',
    label: '十佳歌手后台排练 vlog',
    duration: 42,
    durationSec: 42,
    aspectRatio: '16:9',
    sceneKey: 'stage',
    posterUri: makeVideoPosterUri('十佳歌手后台排练 vlog'),
    url: 'https://media.campuscircle.example.edu/demo/singer-vlog.mp4'
  },
  {
    id: 'vid2',
    label: '软件工程小组答辩现场',
    duration: 28,
    durationSec: 28,
    aspectRatio: '16:9',
    sceneKey: 'library',
    posterUri: makeCampusPhotoUri('library', '16:9', '软件工程小组答辩现场'),
    url: 'https://media.campuscircle.example.edu/demo/defense-vlog.mp4'
  }
];

function createInitialDatabase() {
  var today = format.getOffsetDateStr(0);
  var d1 = format.getOffsetDateStr(1);
  var d2 = format.getOffsetDateStr(2);
  var d3 = format.getOffsetDateStr(3);
  var d4 = format.getOffsetDateStr(4);
  var d6 = format.getOffsetDateStr(6);

  var users = [
    {
      id: 'u1',
      nickname: '林知夏',
      name: '林知夏',
      studentNo: '20240801',
      password: '123456',
      className: CLASS_NAME,
      bio: '热爱校园摄影与软件工程架构设计，欢迎交流期末复习资料。',
      avatarUrl: PRESET_AVATARS[0].dataUri,
      avatar: PRESET_AVATARS[0].dataUri,
      role: 'STUDENT',
      status: 'ACTIVE',
      mustChangePwd: false,
      tokenVersion: 1
    },
    {
      id: 'u2',
      nickname: '陈予安',
      name: '陈予安',
      studentNo: '20240802',
      password: '123456',
      className: CLASS_NAME,
      bio: '吉他社成员 & 长跑爱好者，记录热气腾腾的校园日常。',
      avatarUrl: PRESET_AVATARS[1].dataUri,
      avatar: PRESET_AVATARS[1].dataUri,
      role: 'STUDENT',
      status: 'ACTIVE',
      mustChangePwd: false,
      tokenVersion: 1
    },
    {
      id: 'u3',
      nickname: '周亦辰',
      name: '周亦辰',
      studentNo: '20240803',
      password: '123456',
      className: CLASS_NAME,
      bio: '刚加入校园圈的新同学，擅长前端动效与交互体验（零发帖演示账号）。',
      avatarUrl: PRESET_AVATARS[2].dataUri,
      avatar: PRESET_AVATARS[2].dataUri,
      role: 'STUDENT',
      status: 'ACTIVE',
      mustChangePwd: false,
      tokenVersion: 1
    },
    {
      id: 'u4',
      nickname: '陆景行',
      name: '陆景行',
      studentNo: '20240804',
      password: '123456',
      className: CLASS_NAME,
      bio: '算法竞赛与系统开发方向，首次登录需完成密码修改。',
      avatarUrl: PRESET_AVATARS[3].dataUri,
      avatar: PRESET_AVATARS[3].dataUri,
      role: 'STUDENT',
      status: 'ACTIVE',
      mustChangePwd: true,
      tokenVersion: 1
    }
  ];

  var p1Images = [
    makeCampusPhotoUri('library', '1:1', '图书馆三楼自习笔记'),
    makeCampusPhotoUri('whiteboard', '1:1', '软件工程 UML 用例图'),
    makeCampusPhotoUri('ginkgo', '1:1', '窗外金色银杏')
  ];
  var p3Images = [
    makeCampusPhotoUri('dinner', '4:5', '软工2401 班级聚餐'),
    makeCampusPhotoUri('sunset', '4:5', '傍晚校园湖畔晚霞'),
    makeCampusPhotoUri('ginkgo', '4:5', '秋日银杏合影'),
    makeCampusPhotoUri('bento', '4:5', '聚餐招牌美味')
  ];
  var p4Images = [makeCampusPhotoUri('bento', '3:4', '二食堂番茄肥牛面')];
  var p6Images = [makeCampusPhotoUri('nightrun', '3:4', '田径场夜跑 5 公里')];
  var p7Images = [makeCampusPhotoUri('whiteboard', '1:1', '闲置教材与辅导资料')];

  var p2Poster = makeVideoPosterUri('校园十佳歌手后台排练 vlog');
  var p9Poster = makeCampusPhotoUri('library', '16:9', '图书馆傍晚延时摄影 vlog');

  var posts = [
    {
      id: 'p1',
      authorId: 'u1',
      createdDate: today,
      createdTime: '09:30',
      editedAt: null,
      mediaType: 'IMAGE',
      aspectRatio: '1:1',
      editorialTheme: 0,
      images: p1Images,
      video: null,
      media: p1Images.map(function (u, idx) {
        return { mediaId: 'm_p1_' + idx, kind: 'IMAGE', url: u, thumbUrl: u, transcodeStatus: 'READY', durationSec: 0, aspectRatio: '1:1' };
      }),
      transcodeStatus: 'READY',
      content: '期末图书馆三楼自习打卡！把《软件工程导论》的用例图、时序图和高数重难点笔记全部整理了一遍，顺手拍了窗外银杏和白板草图，欢迎同学们自取对照复习，一起冲刺期末周！',
      aiSummary: 'AI 摘要：林知夏分享期末图书馆三楼复习打卡与软工高数重点笔记。',
      tags: ['#学习打卡', '#校园生活'],
      likes: ['u2', 'u3', 'u4', 's5', 's6', 's7', 's8', 's9', 's10', 's11', 's12', 's13'],
      ratings: { u2: 5, u3: 5, u4: 4, s5: 5, s6: 5 },
      comments: [
        {
          id: 'c1',
          authorId: 'u2',
          authorNickname: '陈予安',
          authorAvatarUrl: PRESET_AVATARS[1].dataUri,
          parentId: null,
          replyToUserId: null,
          replyToNickname: '',
          content: '笔记结构太清晰了！下午我也去三楼自习区占座复习。',
          createdAt: today + ' 10:05',
          replies: [
            {
              id: 'r1',
              authorId: 'u1',
              authorNickname: '林知夏',
              authorAvatarUrl: PRESET_AVATARS[0].dataUri,
              parentId: 'c1',
              replyToUserId: 'u2',
              replyToNickname: '陈予安',
              content: '好呀，靠窗第三排插座还空着两个位置～',
              createdAt: today + ' 10:12'
            }
          ]
        },
        {
          id: 'c2',
          authorId: 'u3',
          authorNickname: '周亦辰',
          authorAvatarUrl: PRESET_AVATARS[2].dataUri,
          parentId: null,
          replyToUserId: null,
          replyToNickname: '',
          content: '感谢整理，用例图边界条件部分刚好解答了我的疑惑！',
          createdAt: today + ' 10:40',
          replies: []
        }
      ],
      moderationStatus: 'AUTO_PASS',
      dfaLevel: 'NONE',
      riskScore: 0.08,
      riskReason: 'Gate 1 & Gate 2 双闸门通过（风险分 0.08 < 0.40），自动放行',
      appealStatus: 'NONE',
      appealReason: '',
      appealedAt: null,
      appealReply: '',
      appealCount: 0,
      isDeleted: false,
      deletedAt: null
    },
    {
      id: 'p2',
      authorId: 'u2',
      createdDate: d1,
      createdTime: '20:15',
      editedAt: null,
      mediaType: 'VIDEO',
      aspectRatio: '16:9',
      editorialTheme: 1,
      images: [],
      video: {
        title: '校园十佳歌手后台排练 vlog',
        duration: 42,
        durationSec: 42,
        status: 'ready',
        transcodeStatus: 'READY',
        sceneKey: 'stage',
        posterUri: p2Poster,
        url: PRESET_VIDEOS[0].url
      },
      media: [
        {
          mediaId: 'm_p2_0',
          kind: 'VIDEO',
          url: PRESET_VIDEOS[0].url,
          thumbUrl: p2Poster,
          transcodeStatus: 'READY',
          durationSec: 42,
          aspectRatio: '16:9'
        }
      ],
      transcodeStatus: 'READY',
      content: '校园十佳歌手后台排练 vlog！现场大合唱氛围直接拉满，灯光和和声太绝了，点击播放看看高光片段！',
      aiSummary: '',
      tags: ['#班级活动', '#社团日常'],
      likes: ['u1', 'u3', 's5', 's6', 's7', 's8', 's9'],
      ratings: { u1: 5, u3: 4, s5: 5, s6: 4 },
      comments: [
        {
          id: 'c3',
          authorId: 'u1',
          authorNickname: '林知夏',
          authorAvatarUrl: PRESET_AVATARS[0].dataUri,
          parentId: null,
          replyToUserId: null,
          replyToNickname: '',
          content: '舞台灯光效果超赞，决赛一定去前排打call！',
          createdAt: d1 + ' 21:00',
          replies: []
        }
      ],
      moderationStatus: 'AUTO_PASS',
      dfaLevel: 'NONE',
      riskScore: 0.10,
      riskReason: 'Gate 1 & Gate 2 双闸门通过（风险分 0.10 < 0.40），自动放行',
      appealStatus: 'NONE',
      appealReason: '',
      appealedAt: null,
      appealReply: '',
      appealCount: 0,
      isDeleted: false,
      deletedAt: null
    },
    {
      id: 'p3',
      authorId: 'u1',
      createdDate: d2,
      createdTime: '19:40',
      editedAt: null,
      mediaType: 'IMAGE',
      aspectRatio: '4:5',
      editorialTheme: 0,
      images: p3Images,
      video: null,
      media: p3Images.map(function (u, idx) {
        return { mediaId: 'm_p3_' + idx, kind: 'IMAGE', url: u, thumbUrl: u, transcodeStatus: 'READY', durationSec: 0, aspectRatio: '4:5' };
      }),
      transcodeStatus: 'READY',
      content: '软工2401 班级聚餐团建合照来啦！期中答辩顺利结束大家一起吃烤肉火锅快乐加倍，饭后还在校园湖畔散步吹晚风拍了好多美食和夕阳照片，留住这学期最开心的一晚～',
      aiSummary: 'AI 摘要：软工2401 班级聚餐团建合照，记录期中答辩后欢聚美食的温馨时刻。',
      tags: ['#班级活动', '#校园美食'],
      likes: ['u2', 'u4', 's5', 's6', 's7', 's8'],
      ratings: { u2: 5, u3: 5, s5: 5 },
      comments: [],
      moderationStatus: 'AUTO_PASS',
      dfaLevel: 'NONE',
      riskScore: 0.06,
      riskReason: 'Gate 1 & Gate 2 双闸门通过（风险分 0.06 < 0.40），自动放行',
      appealStatus: 'NONE',
      appealReason: '',
      appealedAt: null,
      appealReply: '',
      appealCount: 0,
      isDeleted: false,
      deletedAt: null
    },
    {
      id: 'p4',
      authorId: 'u2',
      createdDate: d3,
      createdTime: '12:20',
      editedAt: null,
      mediaType: 'IMAGE',
      aspectRatio: '3:4',
      editorialTheme: 0,
      images: p4Images,
      video: null,
      media: p4Images.map(function (u, idx) {
        return { mediaId: 'm_p4_' + idx, kind: 'IMAGE', url: u, thumbUrl: u, transcodeStatus: 'READY', durationSec: 0, aspectRatio: '3:4' };
      }),
      transcodeStatus: 'READY',
      content: '二食堂新开的番茄肥牛面真不错，加颗溏心蛋超满足，下课冲就对了！',
      aiSummary: '',
      tags: ['#校园美食'],
      likes: ['u1', 's5', 's6'],
      ratings: { u1: 4, u3: 5, s5: 4 },
      comments: [],
      moderationStatus: 'AUTO_PASS',
      dfaLevel: 'NONE',
      riskScore: 0.05,
      riskReason: 'Gate 1 & Gate 2 双闸门通过（风险分 0.05 < 0.40），自动放行',
      appealStatus: 'NONE',
      appealReason: '',
      appealedAt: null,
      appealReply: '',
      appealCount: 0,
      isDeleted: false,
      deletedAt: null
    },
    {
      id: 'p5',
      authorId: 'u1',
      createdDate: d4,
      createdTime: '15:10',
      editedAt: null,
      mediaType: 'TEXT',
      aspectRatio: '4:5',
      editorialTheme: 1,
      images: [],
      video: null,
      media: [],
      transcodeStatus: 'READY',
      content: '今天把需求规格说明书的用例图和状态图梳理了一遍，结构清晰多了！',
      aiSummary: '',
      tags: ['#学习打卡'],
      likes: ['u2', 'u3'],
      ratings: { u2: 5, u4: 4 },
      comments: [],
      moderationStatus: 'AUTO_PASS',
      dfaLevel: 'NONE',
      riskScore: 0.04,
      riskReason: 'Gate 1 & Gate 2 双闸门通过（风险分 0.04 < 0.40），自动放行',
      appealStatus: 'NONE',
      appealReason: '',
      appealedAt: null,
      appealReply: '',
      appealCount: 0,
      isDeleted: false,
      deletedAt: null
    },
    {
      id: 'p6',
      authorId: 'u2',
      createdDate: d6,
      createdTime: '21:50',
      editedAt: null,
      mediaType: 'IMAGE',
      aspectRatio: '3:4',
      editorialTheme: 2,
      images: p6Images,
      video: null,
      media: p6Images.map(function (u, idx) {
        return { mediaId: 'm_p6_' + idx, kind: 'IMAGE', url: u, thumbUrl: u, transcodeStatus: 'READY', durationSec: 0, aspectRatio: '3:4' };
      }),
      transcodeStatus: 'READY',
      content: '昨晚田径场夜跑 5 公里打卡，晚风很舒服，配速稳步提升中！',
      aiSummary: '',
      tags: ['#摄影打卡', '#校园生活'],
      likes: ['u1', 'u4', 's5', 's6'],
      ratings: { u1: 5, s5: 5 },
      comments: [],
      moderationStatus: 'AUTO_PASS',
      dfaLevel: 'NONE',
      riskScore: 0.07,
      riskReason: 'Gate 1 & Gate 2 双闸门通过（风险分 0.07 < 0.40），自动放行',
      appealStatus: 'NONE',
      appealReason: '',
      appealedAt: null,
      appealReply: '',
      appealCount: 0,
      isDeleted: false,
      deletedAt: null
    },
    {
      id: 'p7',
      authorId: 'u1',
      createdDate: d2,
      createdTime: '14:15',
      editedAt: null,
      mediaType: 'IMAGE',
      aspectRatio: '1:1',
      editorialTheme: 0,
      images: p7Images,
      video: null,
      media: p7Images.map(function (u, idx) {
        return { mediaId: 'm_p7_' + idx, kind: 'IMAGE', url: u, thumbUrl: u, transcodeStatus: 'READY', durationSec: 0, aspectRatio: '1:1' };
      }),
      transcodeStatus: 'READY',
      content: '出闲置高数教材和软工辅导资料一套，九成新无涂画，需要的同学可以私聊加微信看细节',
      aiSummary: '',
      tags: ['#学习打卡'],
      likes: [],
      ratings: {},
      comments: [],
      moderationStatus: 'PENDING_REVIEW',
      dfaLevel: 'DOWNGRADE',
      riskScore: 0.58,
      riskReason: 'Gate 2 语义预审风险分 0.58（0.40–0.80 区间），疑似含闲置交易/私聊引流词汇，已转入待人工审核',
      appealStatus: 'NONE',
      appealReason: '',
      appealedAt: null,
      appealReply: '',
      appealCount: 0,
      isDeleted: false,
      deletedAt: null
    },
    {
      id: 'p8',
      authorId: 'u1',
      createdDate: d4,
      createdTime: '18:05',
      editedAt: null,
      mediaType: 'TEXT',
      aspectRatio: '3:4',
      editorialTheme: 0,
      images: [],
      video: null,
      media: [],
      transcodeStatus: 'READY',
      content: '低价代抢选修课名额与测试推广样本展示（仅用于演示违规拦截与申诉闭环）',
      aiSummary: '',
      tags: ['#校园生活'],
      likes: [],
      ratings: {},
      comments: [],
      moderationStatus: 'REJECTED',
      dfaLevel: 'BLOCK',
      riskScore: 0.88,
      riskReason: '命中违规推广高风险语义（风险分 0.88 >= 0.80），系统自动拦截未通过',
      appealStatus: 'NONE',
      appealReason: '',
      appealedAt: null,
      appealReply: '',
      appealCount: 0,
      isDeleted: false,
      deletedAt: null
    },
    {
      id: 'p9',
      authorId: 'u1',
      createdDate: today,
      createdTime: '17:45',
      editedAt: null,
      mediaType: 'VIDEO',
      aspectRatio: '16:9',
      editorialTheme: 2,
      images: [],
      video: {
        title: '图书馆傍晚延时摄影 vlog',
        duration: 28,
        durationSec: 28,
        status: 'transcoding',
        transcodeStatus: 'PROCESSING',
        sceneKey: 'library',
        posterUri: p9Poster,
        url: ''
      },
      media: [
        {
          mediaId: 'm_p9_0',
          kind: 'VIDEO',
          url: '',
          thumbUrl: p9Poster,
          transcodeStatus: 'PROCESSING',
          durationSec: 28,
          aspectRatio: '16:9'
        }
      ],
      transcodeStatus: 'PROCESSING',
      content: '刚拍好的图书馆傍晚延时摄影，正在后台转码中，稍等几秒就可以直接播放啦～',
      aiSummary: '',
      tags: ['#摄影打卡', '#校园生活'],
      likes: ['u2'],
      ratings: {},
      comments: [],
      moderationStatus: 'AUTO_PASS',
      dfaLevel: 'NONE',
      riskScore: 0.05,
      riskReason: 'Gate 1 & Gate 2 双闸门通过（风险分 0.05 < 0.40），自动放行',
      appealStatus: 'NONE',
      appealReason: '',
      appealedAt: null,
      appealReply: '',
      appealCount: 0,
      isDeleted: false,
      deletedAt: null
    },
    {
      id: 'p10',
      authorId: 'u1',
      createdDate: today,
      createdTime: '18:20',
      editedAt: null,
      mediaType: 'TEXT',
      aspectRatio: '3:4',
      editorialTheme: 'rose',
      images: [],
      video: null,
      media: [],
      transcodeStatus: 'READY',
      content: '正在整理软件工程第 4 章面向对象分析笔记，今晚发到班级圈分享。',
      aiSummary: '',
      tags: ['#学习打卡', '#软件工程'],
      likes: [],
      ratings: {},
      comments: [],
      moderationStatus: 'PENDING_MOD',
      dfaLevel: 'NONE',
      riskScore: 0,
      riskReason: 'AI 闸门二异步预审中，请稍候查看结果',
      appealStatus: 'NONE',
      appealReason: '',
      appealedAt: null,
      appealReply: '',
      appealCount: 0,
      isDeleted: false,
      deletedAt: null
    }
  ];

  var auditLogs = [
    {
      id: 'al1',
      targetType: 'POST',
      targetId: 'p1',
      action: 'AI_MOD',
      operatorId: 'system',
      detail: 'Gate 1 NONE + Gate 2 score 0.08 -> AUTO_PASS',
      createdAt: today + ' 09:30'
    },
    {
      id: 'al2',
      targetType: 'POST',
      targetId: 'p7',
      action: 'AI_MOD',
      operatorId: 'system',
      detail: 'Gate 1 DOWNGRADE + Gate 2 score 0.58 -> PENDING_REVIEW',
      createdAt: d2 + ' 14:15'
    },
    {
      id: 'al3',
      targetType: 'POST',
      targetId: 'p8',
      action: 'AI_MOD',
      operatorId: 'system',
      detail: 'Gate 1 BLOCK (代抢) + score 0.88 -> REJECTED',
      createdAt: d4 + ' 18:05'
    },
    {
      id: 'al4',
      targetType: 'POST',
      targetId: 'p10',
      action: 'POST_CREATE',
      operatorId: 'u1',
      detail: 'Created post p10 in PENDING_MOD queue',
      createdAt: today + ' 18:20'
    }
  ];

  return {
    users: users,
    posts: posts,
    uploadedMedia: [],
    auditLogs: auditLogs,
    aiTimeoutSimulated: false,
    simulateTranscodeFail: false
  };
}

function checkDFA(text) {
  var src = String(text || '');
  var blockHits = [];
  var downgradeHits = [];
  var hintHits = [];

  for (var i = 0; i < DFA_BLOCK_WORDS.length; i += 1) {
    if (src.indexOf(DFA_BLOCK_WORDS[i]) !== -1) {
      blockHits.push(DFA_BLOCK_WORDS[i]);
    }
  }
  for (var j = 0; j < DFA_DOWNGRADE_WORDS.length; j += 1) {
    if (src.indexOf(DFA_DOWNGRADE_WORDS[j]) !== -1) {
      downgradeHits.push(DFA_DOWNGRADE_WORDS[j]);
    }
  }
  for (var k = 0; k < DFA_HINT_WORDS.length; k += 1) {
    if (src.indexOf(DFA_HINT_WORDS[k]) !== -1) {
      hintHits.push(DFA_HINT_WORDS[k]);
    }
  }

  var level = 'NONE';
  var hits = [];
  if (blockHits.length > 0) {
    level = 'BLOCK';
    hits = blockHits.slice();
  } else if (downgradeHits.length > 0) {
    level = 'DOWNGRADE';
    hits = downgradeHits.slice();
  } else if (hintHits.length > 0) {
    level = 'HINT';
    hits = hintHits.slice();
  }

  return {
    ok: blockHits.length === 0,
    level: level,
    hits: hits,
    blockHits: blockHits,
    downgradeHits: downgradeHits,
    hintHits: hintHits
  };
}

function runA1Polish(draft, tone, simulateTimeout) {
  var clean = String(draft || '').trim();
  if (!clean) {
    return { ok: false, fallbackUsed: false, polished: '', message: '请先输入动态草稿内容' };
  }
  if (simulateTimeout) {
    return {
      ok: true,
      fallbackUsed: true,
      polished: clean,
      message: 'AI 助手暂忙，已保留原文，您可直接发布'
    };
  }
  var normalizedTone = String(tone || 'lively').toLowerCase();
  if (normalizedTone === 'minimal' || normalizedTone === 'simple') {
    return {
      ok: true,
      fallbackUsed: false,
      tone: 'minimal',
      polished: '【校园纪实】' + clean + '。条理清晰，留存此刻成长足迹。',
      message: '已按「简约」语气完成凝练润色'
    };
  }
  return {
    ok: true,
    fallbackUsed: false,
    tone: 'lively',
    polished: '✨ 校园日常冒泡啦！' + clean + '～氛围感直接拉满，欢迎软工2401的小伙伴们一起来交流打卡！🎉',
    message: '已按「活泼」语气完成扩写润色'
  };
}

function runA2Tags(content, mediaDesc, historyTags, simulateTimeout) {
  var clean = String(content || '').trim();
  var mediaStr = String(mediaDesc || 'TEXT').toUpperCase();
  if (!clean && mediaStr === 'TEXT') {
    return {
      ok: false,
      fallback: false,
      fallbackUsed: false,
      source: 'LLM',
      tags: [],
      message: '请先填写正文或添加媒体'
    };
  }
  if (simulateTimeout) {
    var fallback = (historyTags && historyTags.length >= 3)
      ? historyTags.slice(0, 4)
      : HOT_TAGS.slice(0, 4);
    return {
      ok: true,
      fallback: true,
      fallbackUsed: true,
      source: 'HISTORY_FALLBACK',
      tags: fallback,
      message: 'AI 超时降级：已回退历史高频标签 (HISTORY_FALLBACK)'
    };
  }

  var candidates = [];
  function pushTag(t) {
    if (candidates.indexOf(t) === -1 && candidates.length < 5) {
      candidates.push(t);
    }
  }

  if (/图书馆|自习|复习|高数|软件工程|学习|笔记|代码|课程/.test(clean)) {
    pushTag('#学习打卡');
    pushTag('#软件工程');
  }
  if (/食堂|美食|面|火锅|烤肉|吃|奶茶|盖浇饭/.test(clean)) {
    pushTag('#校园美食');
  }
  if (/跑步|夜跑|操场|运动|健身|田径/.test(clean)) {
    pushTag('#操场夜跑');
  }
  if (/歌手|合唱|团建|聚餐|招新|社团|班级|音乐/.test(clean)) {
    pushTag('#班级活动');
    pushTag('#社团日常');
  }
  if (/摄影|晚霞|银杏|拍照|风景|写真/.test(clean) || mediaStr === 'IMAGE' || mediaStr === 'IMAGES') {
    pushTag('#摄影打卡');
  }
  if (mediaStr === 'VIDEO') {
    pushTag('#校园Vlog');
  }
  pushTag('#校园生活');
  pushTag('#软工2401');
  pushTag('#青春纪念');

  var picked = candidates.slice(0, 4);
  return {
    ok: true,
    fallback: false,
    fallbackUsed: false,
    source: 'LLM',
    tags: picked,
    message: 'A2 已智能生成 ' + picked.length + ' 个候选标签'
  };
}

function runA3Moderation(text, tags, simulateTimeout) {
  var full = String(text || '') + ' ' + (Array.isArray(tags) ? tags.join(' ') : '');
  var dfa = checkDFA(full);
  if (dfa.level === 'BLOCK') {
    return {
      dfaLevel: 'BLOCK',
      status: 'REJECTED',
      riskScore: 0.92,
      riskReason: 'Gate 1 DFA 拦截拒绝 (42201)：命中违规敏感词「' + dfa.blockHits.join('、') + '」',
      fallbackUsed: false,
      hits: dfa.blockHits
    };
  }
  if (simulateTimeout) {
    return {
      dfaLevel: dfa.level,
      status: 'PENDING_REVIEW',
      riskScore: 0.50,
      riskReason: 'AI 预审超时降级：已保留 DFA 结论，转入待人工审核队列',
      fallbackUsed: true,
      hits: dfa.hits
    };
  }
  if (dfa.level === 'DOWNGRADE') {
    return {
      dfaLevel: 'DOWNGRADE',
      status: 'PENDING_REVIEW',
      riskScore: 0.58,
      riskReason: 'Gate 2 语义风险分 0.58（0.40–0.80 区间），疑似包含「' + dfa.downgradeHits.join('、') + '」，转入待人工审核',
      fallbackUsed: false,
      hits: dfa.downgradeHits
    };
  }
  if (dfa.level === 'HINT') {
    return {
      dfaLevel: 'HINT',
      status: 'AUTO_PASS',
      riskScore: 0.24,
      riskReason: 'Gate 1 轻度提示词「' + dfa.hintHits.join('、') + '」（风险分 0.24 < 0.40），自动放行',
      fallbackUsed: false,
      hits: dfa.hintHits
    };
  }
  return {
    dfaLevel: 'NONE',
    status: 'AUTO_PASS',
    riskScore: 0.08,
    riskReason: 'Gate 1 & Gate 2 双闸门通过（风险分 0.08 < 0.40），自动放行',
    fallbackUsed: false,
    hits: []
  };
}

function buildA4Summary(post) {
  var imgCount = (post && post.images && post.images.length) || 0;
  var text = String((post && post.content) || '').trim();
  if (imgCount < 2 && text.length < 80) {
    return '';
  }
  var snippet = text.replace(/\s+/g, ' ').slice(0, 34);
  var prefix = imgCount >= 2 ? ('多图(' + imgCount + '张)精选：') : '长文要点：';
  return 'AI 摘要：' + prefix + snippet + (text.length > 34 ? '…' : '');
}

var SEMANTIC_SYNONYM_GROUPS = [
  ['图书馆', '自习', '复习', '高数', '期末', '学习', '笔记', '软件工程', '用例图', '资料'],
  ['聚餐', '团建', '合照', '烤肉', '火锅', '食堂', '美食', '面', '吃饭', '午餐'],
  ['夜跑', '操场', '跑步', '田径场', '运动', '晚风'],
  ['十佳歌手', '合唱', '排练', '舞台', '社团', 'vlog', '音乐']
];

function scoreSemanticMatch(post, query, authorName, simulateTimeout) {
  var q = String(query || '').trim().toLowerCase();
  if (!q) {
    return { matched: true, mode: 'none' };
  }

  var corpus = (
    String((post && post.content) || '') + ' ' +
    String((post && post.aiSummary) || '') + ' ' +
    (((post && post.tags) || []).join(' ')) + ' ' +
    String(authorName || '')
  ).toLowerCase();

  if (corpus.indexOf(q) !== -1) {
    return { matched: true, mode: simulateTimeout ? '关键词降级匹配' : '语义匹配' };
  }

  var stripped = q.replace(/[^\u4e00-\u9fa5a-z0-9]/gi, '');
  if (!stripped) {
    return { matched: false, mode: simulateTimeout ? '关键词降级匹配' : '语义匹配' };
  }

  if (simulateTimeout) {
    var tokens = stripped.match(/[\u4e00-\u9fa5]{2}|[a-z0-9]{2,}/gi) || [];
    for (var t = 0; t < tokens.length; t += 1) {
      if (corpus.indexOf(tokens[t]) !== -1) {
        return { matched: true, mode: '关键词降级匹配' };
      }
    }
    return { matched: false, mode: '关键词降级匹配' };
  }

  var expanded = [];
  for (var g = 0; g < SEMANTIC_SYNONYM_GROUPS.length; g += 1) {
    var group = SEMANTIC_SYNONYM_GROUPS[g];
    var hitGroup = false;
    for (var k = 0; k < group.length; k += 1) {
      if (q.indexOf(group[k]) !== -1) {
        hitGroup = true;
        break;
      }
    }
    if (hitGroup) {
      for (var m = 0; m < group.length; m += 1) {
        expanded.push(group[m]);
      }
    }
  }

  var biGrams = [];
  for (var i = 0; i < stripped.length - 1; i += 1) {
    biGrams.push(stripped.slice(i, i + 2));
  }
  var allTerms = expanded.concat(biGrams);
  for (var x = 0; x < allTerms.length; x += 1) {
    if (allTerms[x].length >= 2 && corpus.indexOf(allTerms[x]) !== -1) {
      return { matched: true, mode: '语义匹配' };
    }
  }

  return { matched: false, mode: '语义匹配' };
}

module.exports = {
  CLASS_NAME: CLASS_NAME,
  HOT_TAGS: HOT_TAGS,
  DFA_BLOCK_WORDS: DFA_BLOCK_WORDS,
  DFA_DOWNGRADE_WORDS: DFA_DOWNGRADE_WORDS,
  DFA_HINT_WORDS: DFA_HINT_WORDS,
  PRESET_AVATARS: PRESET_AVATARS,
  PRESET_PHOTOS: PRESET_PHOTOS,
  PRESET_VIDEOS: PRESET_VIDEOS,
  SEMANTIC_SYNONYM_GROUPS: SEMANTIC_SYNONYM_GROUPS,
  toSvgUri: toSvgUri,
  escapeXml: escapeXml,
  makeAvatarUri: makeAvatarUri,
  makeCampusPhotoUri: makeCampusPhotoUri,
  makeQuotePosterUri: makeQuotePosterUri,
  makeVideoPosterUri: makeVideoPosterUri,
  makeEmptySvgMarkup: makeEmptySvgMarkup,
  createInitialDatabase: createInitialDatabase,
  checkDFA: checkDFA,
  runA1Polish: runA1Polish,
  runA2Tags: runA2Tags,
  runA3Moderation: runA3Moderation,
  buildA4Summary: buildA4Summary,
  scoreSemanticMatch: scoreSemanticMatch
};
