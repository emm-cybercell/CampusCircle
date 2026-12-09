'use strict';

var format = require('../utils/format');

var CLASS_NAME = '计算机 2024 级';

var HOT_TAGS = [
  '#学习打卡',
  '#校园生活',
  '#校园美食',
  '#社团日常',
  '#操场夜跑',
  '#摄影打卡',
  '#班级活动'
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
  { id: 'av1', label: '晴空蓝', dataUri: makeAvatarUri('晴空蓝', '夏', '#0071E3', '#38BDF8') },
  { id: 'av2', label: '深海蓝', dataUri: makeAvatarUri('深海蓝', '安', '#2563EB', '#60A5FA') },
  { id: 'av3', label: '琥珀暖', dataUri: makeAvatarUri('琥珀暖', '辰', '#D97706', '#FBBF24') },
  { id: 'av4', label: '松柏绿', dataUri: makeAvatarUri('松柏绿', '行', '#059669', '#34D399') },
  { id: 'av5', label: '曜石黑', dataUri: makeAvatarUri('曜石黑', '悦', '#1D1D1F', '#52525B') },
  { id: 'av6', label: '暮云紫', dataUri: makeAvatarUri('暮云紫', '曦', '#5E5CE6', '#818CF8') }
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
  var tagStr = escapeXml((tags && tags.length ? tags.slice(0, 2).join(' · ') : '#学习打卡'));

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
  return '/assets/covers/stage-concert.jpg';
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
  { id: 'ph1', label: '图书馆自习', aspectRatio: '3:4', width: 360, height: 480, dataUri: '/assets/covers/library-study.jpg' },
  { id: 'ph2', label: '银杏大道', aspectRatio: '1:1', width: 400, height: 400, dataUri: '/assets/covers/ginkgo-campus.jpg' },
  { id: 'ph3', label: '湖畔晚霞', aspectRatio: '3:4', width: 360, height: 480, dataUri: '/assets/covers/lake-sunset.jpg' },
  { id: 'ph4', label: '食堂美食', aspectRatio: '3:4', width: 360, height: 480, dataUri: '/assets/covers/tomato-noodles.jpg' },
  { id: 'ph5', label: '露台聚餐', aspectRatio: '4:5', width: 360, height: 450, dataUri: '/assets/covers/campus-dinner.jpg' },
  { id: 'ph6', label: '夜跑田径场', aspectRatio: '3:4', width: 360, height: 480, dataUri: '/assets/covers/night-track.jpg' }
];

var PRESET_VIDEOS = [
  {
    id: 'vid1',
    label: '十佳歌手后台排练',
    duration: 42,
    durationSec: 42,
    aspectRatio: '16:9',
    sceneKey: 'stage',
    posterUri: '/assets/covers/stage-concert.jpg',
    url: 'https://media.campuscircle.example.edu/demo/singer-vlog.mp4'
  },
  {
    id: 'vid2',
    label: '图书馆傍晚时光',
    duration: 28,
    durationSec: 28,
    aspectRatio: '16:9',
    sceneKey: 'library',
    posterUri: '/assets/covers/library-study.jpg',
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
      bio: '刚加入校园圈的新同学，喜欢阅读与校园摄影。',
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
    '/assets/covers/library-study.jpg',
    '/assets/covers/notebook-desk.jpg',
    '/assets/covers/ginkgo-campus.jpg'
  ];
  var p3Images = [
    '/assets/covers/campus-dinner.jpg',
    '/assets/covers/lake-sunset.jpg',
    '/assets/covers/ginkgo-campus.jpg',
    '/assets/covers/tomato-noodles.jpg'
  ];
  var p4Images = ['/assets/covers/tomato-noodles.jpg'];
  var p6Images = ['/assets/covers/night-track.jpg'];
  var p7Images = ['/assets/covers/notebook-desk.jpg'];

  var p2Poster = '/assets/covers/stage-concert.jpg';
  var p9Poster = '/assets/covers/library-study.jpg';

  var posts = [
    {
      id: 'p1',
      authorId: 'u1',
      createdDate: today,
      createdTime: '09:30',
      editedAt: null,
      mediaType: 'IMAGE',
      aspectRatio: '3:4',
      editorialTheme: 0,
      images: p1Images,
      video: null,
      media: p1Images.map(function (u, idx) {
        return { mediaId: 'm_p1_' + idx, kind: 'IMAGE', url: u, thumbUrl: u, transcodeStatus: 'READY', durationSec: 0, aspectRatio: '3:4' };
      }),
      transcodeStatus: 'READY',
      title: '图书馆三楼靠窗位，整理完期末复习笔记',
      content: '期末图书馆三楼自习打卡！把《软件工程导论》的用例图、时序图和高数重难点笔记全部整理了一遍，顺手拍了窗外银杏和桌面笔记本，欢迎同学们自取对照复习，一起冲刺期末周！',
      aiSummary: '整理了核心课程结构图与复习错题笔记，分享图书馆三楼靠窗自习体验。',
      tags: ['#学习打卡', '#校园生活'],
      visibility: 'PUBLIC',
      likes: ['u2', 'u3', 'u4', 's5', 's6', 's7', 's8', 's9', 's10', 's11', 's12', 's13'],
      favorites: ['u2', 'u3'],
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
      title: '礼堂十佳歌手彩排现场，灯光氛围绝了',
      content: '校园十佳歌手后台排练 vlog！现场大合唱氛围直接拉满，灯光和和声太绝了，点击播放看看高光片段！',
      aiSummary: '',
      tags: ['#班级活动', '#社团日常'],
      visibility: 'PUBLIC',
      likes: ['u1', 'u3', 's5', 's6', 's7', 's8', 's9'],
      favorites: ['u1', 'u3'],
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
      title: '答辩完的露台烧烤聚餐，晚风与落日太温柔',
      content: '期中答辩顺利结束大家一起吃烤肉火锅快乐加倍，饭后还在校园湖畔散步吹晚风拍了好多美食和夕阳照片，留住这学期最开心的一晚～',
      aiSummary: '期中答辩结束后与同学在露台聚餐，散步偶遇校园湖畔日落晚霞。',
      tags: ['#班级活动', '#校园美食'],
      visibility: 'PUBLIC',
      likes: ['u2', 'u4', 's5', 's6', 's7', 's8'],
      favorites: ['u2'],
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
      title: '二食堂新窗番茄肥牛面，加蛋超满足',
      content: '二食堂新开的番茄肥牛面真不错，加颗溏心蛋超满足，下课冲就对了！',
      aiSummary: '',
      tags: ['#校园美食'],
      visibility: 'PUBLIC',
      likes: ['u1', 's5', 's6'],
      favorites: [],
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
      title: '把复杂任务拆成三件小事，专注度高了很多',
      content: '今天把需求规格说明书的用例图和状态图梳理了一遍，结构清晰多了！',
      aiSummary: '',
      tags: ['#学习打卡'],
      visibility: 'PUBLIC',
      likes: ['u2', 'u3'],
      favorites: [],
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
      title: '蓝调时刻的田径场夜跑，五公里配速突破',
      content: '昨晚田径场夜跑 5 公里打卡，晚风很舒服，配速稳步提升中！',
      aiSummary: '',
      tags: ['#摄影打卡', '#校园生活'],
      visibility: 'PUBLIC',
      likes: ['u1', 'u4', 's5', 's6'],
      favorites: ['u1'],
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
      title: '整理出一套九成新高数辅导书，校内自取',
      content: '出闲置高数教材和辅导资料一套，九成新无涂画，需要的同学可以私聊加微信看细节',
      aiSummary: '',
      tags: ['#学习打卡'],
      visibility: 'PUBLIC',
      likes: [],
      favorites: [],
      ratings: {},
      comments: [],
      moderationStatus: 'PENDING_REVIEW',
      dfaLevel: 'DOWNGRADE',
      riskScore: 0.58,
      riskReason: '内容包含校外联系方式或物品转让提示，正在等待管理员复核。',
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
      title: '代抢热门选修课名额快速渠道说明',
      content: '低价代抢选修课名额与有偿预约渠道，有需要请联系。',
      aiSummary: '',
      tags: ['#校园生活'],
      visibility: 'PUBLIC',
      likes: [],
      favorites: [],
      ratings: {},
      comments: [],
      moderationStatus: 'REJECTED',
      dfaLevel: 'BLOCK',
      riskScore: 0.88,
      riskReason: '内容涉及违规代抢或有偿推广，未能通过内容规范审核。',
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
      title: '图书馆傍晚延时摄影，光线缓慢落进窗户',
      content: '刚拍好的图书馆傍晚延时摄影，视频正在处理中，稍等几秒就可以直接播放啦～',
      aiSummary: '',
      tags: ['#摄影打卡', '#校园生活'],
      visibility: 'PUBLIC',
      likes: ['u2'],
      favorites: [],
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
      title: '梳理面向对象的核心概念与笔记',
      content: '正在整理第 4 章面向对象分析笔记，今晚发到校园圈分享。',
      aiSummary: '',
      tags: ['#学习打卡'],
      visibility: 'PUBLIC',
      likes: [],
      favorites: [],
      ratings: {},
      comments: [],
      moderationStatus: 'PENDING_MOD',
      dfaLevel: 'NONE',
      riskScore: 0,
      riskReason: '正在审核中，请稍候查看结果',
      appealStatus: 'NONE',
      appealReason: '',
      appealedAt: null,
      appealReply: '',
      appealCount: 0,
      isDeleted: false,
      deletedAt: null
    },
    {
      id: 'p11',
      authorId: 'u3',
      createdDate: today,
      createdTime: '11:20',
      editedAt: null,
      mediaType: 'IMAGE',
      aspectRatio: '1:1',
      editorialTheme: 0,
      images: ['/assets/covers/ginkgo-campus.jpg'],
      video: null,
      media: [
        { mediaId: 'm_p11_0', kind: 'IMAGE', url: '/assets/covers/ginkgo-campus.jpg', thumbUrl: '/assets/covers/ginkgo-campus.jpg', transcodeStatus: 'READY', durationSec: 0, aspectRatio: '1:1' }
      ],
      transcodeStatus: 'READY',
      title: '北门银杏大道铺满金黄，晨光里的秋意太浓',
      content: '早上八点穿过北门银杏大道去上课，阳光刚好斜斜照在落叶上，踩上去沙沙作响，顺手记录这一帧秋日校园。',
      aiSummary: '记录北门银杏大道晨光落叶景象，展现秋季校园氛围。',
      tags: ['#摄影打卡', '#校园生活'],
      visibility: 'PUBLIC',
      likes: ['u1', 'u2'],
      favorites: ['u1'],
      ratings: { u1: 5, u2: 5 },
      comments: [],
      moderationStatus: 'AUTO_PASS',
      dfaLevel: 'NONE',
      riskScore: 0.05,
      riskReason: '内容符合社区规范，自动放行',
      appealStatus: 'NONE',
      appealReason: '',
      appealedAt: null,
      appealReply: '',
      appealCount: 0,
      isDeleted: false,
      deletedAt: null
    },
    {
      id: 'p12',
      authorId: 'u3',
      createdDate: d1,
      createdTime: '17:50',
      editedAt: null,
      mediaType: 'IMAGE',
      aspectRatio: '3:4',
      editorialTheme: 1,
      images: ['/assets/covers/lake-sunset.jpg'],
      video: null,
      media: [
        { mediaId: 'm_p12_0', kind: 'IMAGE', url: '/assets/covers/lake-sunset.jpg', thumbUrl: '/assets/covers/lake-sunset.jpg', transcodeStatus: 'READY', durationSec: 0, aspectRatio: '3:4' }
      ],
      transcodeStatus: 'READY',
      title: '南湖晚霞把水面染成橘子海，下课散步真治愈',
      content: '实验课结束沿着南湖慢慢走回宿舍，正好赶上漫天粉橘色晚霞倒映在湖面，所有的疲惫一下都被吹散了。',
      aiSummary: '',
      tags: ['#摄影打卡', '#校园生活'],
      visibility: 'PUBLIC',
      likes: ['u1', 'u2', 'u4'],
      favorites: ['u2'],
      ratings: { u1: 5 },
      comments: [],
      moderationStatus: 'AUTO_PASS',
      dfaLevel: 'NONE',
      riskScore: 0.04,
      riskReason: '内容符合社区规范，自动放行',
      appealStatus: 'NONE',
      appealReason: '',
      appealedAt: null,
      appealReply: '',
      appealCount: 0,
      isDeleted: false,
      deletedAt: null
    },
    {
      id: 'p13',
      authorId: 'u2',
      createdDate: d1,
      createdTime: '19:15',
      editedAt: null,
      mediaType: 'IMAGE',
      aspectRatio: '4:5',
      editorialTheme: 2,
      images: ['/assets/covers/night-track.jpg'],
      video: null,
      media: [
        { mediaId: 'm_p13_0', kind: 'IMAGE', url: '/assets/covers/night-track.jpg', thumbUrl: '/assets/covers/night-track.jpg', transcodeStatus: 'READY', durationSec: 0, aspectRatio: '4:5' }
      ],
      transcodeStatus: 'READY',
      title: '操场夜跑三公里打卡，和跑团伙伴一起冲线',
      content: '今晚操场风特别凉爽，跟着校园长跑社一起完成 3 公里间歇跑，拉伸完回宿舍冲个热水澡太舒服了。',
      aiSummary: '',
      tags: ['#操场夜跑', '#社团日常'],
      visibility: 'PUBLIC',
      likes: ['u1', 'u3'],
      favorites: [],
      ratings: { u3: 5 },
      comments: [],
      moderationStatus: 'AUTO_PASS',
      dfaLevel: 'NONE',
      riskScore: 0.06,
      riskReason: '内容符合社区规范，自动放行',
      appealStatus: 'NONE',
      appealReason: '',
      appealedAt: null,
      appealReply: '',
      appealCount: 0,
      isDeleted: false,
      deletedAt: null
    },
    {
      id: 'p14',
      authorId: 'u1',
      createdDate: d2,
      createdTime: '12:40',
      editedAt: null,
      mediaType: 'IMAGE',
      aspectRatio: '3:4',
      editorialTheme: 0,
      images: ['/assets/covers/tomato-noodles.jpg'],
      video: null,
      media: [
        { mediaId: 'm_p14_0', kind: 'IMAGE', url: '/assets/covers/tomato-noodles.jpg', thumbUrl: '/assets/covers/tomato-noodles.jpg', transcodeStatus: 'READY', durationSec: 0, aspectRatio: '3:4' }
      ],
      transcodeStatus: 'READY',
      title: '一食堂滑蛋牛肉饭配冰豆浆，午间能量满分',
      content: '早八连上四节课后直奔一食堂，现炒滑蛋嫩到发光，汤汁拌饭一口接一口根本停不下来！',
      aiSummary: '',
      tags: ['#校园美食', '#校园生活'],
      visibility: 'PUBLIC',
      likes: ['u2', 'u3'],
      favorites: ['u2'],
      ratings: { u2: 4 },
      comments: [],
      moderationStatus: 'AUTO_PASS',
      dfaLevel: 'NONE',
      riskScore: 0.05,
      riskReason: '内容符合社区规范，自动放行',
      appealStatus: 'NONE',
      appealReason: '',
      appealedAt: null,
      appealReply: '',
      appealCount: 0,
      isDeleted: false,
      deletedAt: null
    },
    {
      id: 'p15',
      authorId: 'u4',
      createdDate: d2,
      createdTime: '20:30',
      editedAt: null,
      mediaType: 'TEXT',
      aspectRatio: '4:5',
      editorialTheme: 1,
      images: [],
      video: null,
      media: [],
      transcodeStatus: 'READY',
      title: '算法训练营动态规划专题复盘清单',
      content: '把背包模型、区间 DP 和状态压缩的常见转移方程重新手推了一遍，抓紧把边界条件写进模板库，备战周末校赛。',
      aiSummary: '',
      tags: ['#学习打卡'],
      visibility: 'PUBLIC',
      likes: ['u1', 'u2'],
      favorites: ['u1'],
      ratings: { u1: 5 },
      comments: [],
      moderationStatus: 'AUTO_PASS',
      dfaLevel: 'NONE',
      riskScore: 0.04,
      riskReason: '内容符合社区规范，自动放行',
      appealStatus: 'NONE',
      appealReason: '',
      appealedAt: null,
      appealReply: '',
      appealCount: 0,
      isDeleted: false,
      deletedAt: null
    },
    {
      id: 'p16',
      authorId: 'u2',
      createdDate: d3,
      createdTime: '16:10',
      editedAt: null,
      mediaType: 'VIDEO',
      aspectRatio: '16:9',
      editorialTheme: 0,
      images: [],
      video: {
        title: '吉他社草坪音乐会排练片段',
        duration: 36,
        durationSec: 36,
        status: 'ready',
        transcodeStatus: 'READY',
        sceneKey: 'stage',
        posterUri: '/assets/covers/stage-concert.jpg',
        url: PRESET_VIDEOS[0].url
      },
      media: [
        { mediaId: 'm_p16_0', kind: 'VIDEO', url: PRESET_VIDEOS[0].url, thumbUrl: '/assets/covers/stage-concert.jpg', transcodeStatus: 'READY', durationSec: 36, aspectRatio: '16:9' }
      ],
      transcodeStatus: 'READY',
      title: '吉他社草坪音乐会彩排合奏，周五晚不见不散',
      content: '本周五晚七点南区草坪音乐会，木吉他与箱鼓合奏已经磨合完成，欢迎大家带着荧光棒来听歌！',
      aiSummary: '',
      tags: ['#社团日常', '#班级活动'],
      visibility: 'PUBLIC',
      likes: ['u1', 'u3', 'u4'],
      favorites: ['u3'],
      ratings: { u1: 5, u3: 5 },
      comments: [],
      moderationStatus: 'AUTO_PASS',
      dfaLevel: 'NONE',
      riskScore: 0.06,
      riskReason: '内容符合社区规范，自动放行',
      appealStatus: 'NONE',
      appealReason: '',
      appealedAt: null,
      appealReply: '',
      appealCount: 0,
      isDeleted: false,
      deletedAt: null
    },
    {
      id: 'p17',
      authorId: 'u3',
      createdDate: d3,
      createdTime: '21:00',
      editedAt: null,
      mediaType: 'IMAGE',
      aspectRatio: '3:4',
      editorialTheme: 2,
      images: ['/assets/covers/notebook-desk.jpg'],
      video: null,
      media: [
        { mediaId: 'm_p17_0', kind: 'IMAGE', url: '/assets/covers/notebook-desk.jpg', thumbUrl: '/assets/covers/notebook-desk.jpg', transcodeStatus: 'READY', durationSec: 0, aspectRatio: '3:4' }
      ],
      transcodeStatus: 'READY',
      title: '手帐排版与课程时间轴整理，效率翻倍',
      content: '用康奈尔笔记法重新规划了这周的实验报告与复习进度表，每完成一项打个勾真的超有成就感。',
      aiSummary: '',
      tags: ['#学习打卡', '#校园生活'],
      visibility: 'PUBLIC',
      likes: ['u1'],
      favorites: [],
      ratings: {},
      comments: [],
      moderationStatus: 'AUTO_PASS',
      dfaLevel: 'NONE',
      riskScore: 0.04,
      riskReason: '内容符合社区规范，自动放行',
      appealStatus: 'NONE',
      appealReason: '',
      appealedAt: null,
      appealReply: '',
      appealCount: 0,
      isDeleted: false,
      deletedAt: null
    },
    {
      id: 'p18',
      authorId: 'u1',
      createdDate: d4,
      createdTime: '20:45',
      editedAt: null,
      mediaType: 'IMAGE',
      aspectRatio: '4:5',
      editorialTheme: 0,
      images: ['/assets/covers/campus-dinner.jpg'],
      video: null,
      media: [
        { mediaId: 'm_p18_0', kind: 'IMAGE', url: '/assets/covers/campus-dinner.jpg', thumbUrl: '/assets/covers/campus-dinner.jpg', transcodeStatus: 'READY', durationSec: 0, aspectRatio: '4:5' }
      ],
      transcodeStatus: 'READY',
      title: '班委策划的户外桌游联欢夜，笑声不断',
      content: '周末班级活动全员到齐，从狼人杀到猜词接龙玩到停不下来，零食饮料管够，氛围太棒了。',
      aiSummary: '',
      tags: ['#班级活动', '#校园美食'],
      visibility: 'PUBLIC',
      likes: ['u2', 'u3', 'u4'],
      favorites: ['u2'],
      ratings: { u2: 5 },
      comments: [],
      moderationStatus: 'AUTO_PASS',
      dfaLevel: 'NONE',
      riskScore: 0.05,
      riskReason: '内容符合社区规范，自动放行',
      appealStatus: 'NONE',
      appealReason: '',
      appealedAt: null,
      appealReply: '',
      appealCount: 0,
      isDeleted: false,
      deletedAt: null
    },
    {
      id: 'p19',
      authorId: 'u2',
      createdDate: d6,
      createdTime: '08:30',
      editedAt: null,
      mediaType: 'TEXT',
      aspectRatio: '3:4',
      editorialTheme: 2,
      images: [],
      video: null,
      media: [],
      transcodeStatus: 'READY',
      title: '清晨操场慢跑二十分钟，开启清醒的一天',
      content: '早起半小时在田径场慢跑热身，顺便背了一组英语核心词汇，白天的专注力明显比熬夜更好。',
      aiSummary: '',
      tags: ['#操场夜跑', '#学习打卡'],
      visibility: 'PUBLIC',
      likes: ['u1'],
      favorites: [],
      ratings: {},
      comments: [],
      moderationStatus: 'AUTO_PASS',
      dfaLevel: 'NONE',
      riskScore: 0.04,
      riskReason: '内容符合社区规范，自动放行',
      appealStatus: 'NONE',
      appealReason: '',
      appealedAt: null,
      appealReply: '',
      appealCount: 0,
      isDeleted: false,
      deletedAt: null
    },
    {
      id: 'p20',
      authorId: 'u1',
      createdDate: d3,
      createdTime: '22:15',
      editedAt: null,
      mediaType: 'TEXT',
      aspectRatio: '4:5',
      editorialTheme: 0,
      images: [],
      video: null,
      media: [],
      transcodeStatus: 'READY',
      title: '个人年度成长计划与备忘随笔',
      content: '记录本学期想要完成的三个小目标：坚持每周夜跑三次、完成课程设计完整闭环、系统整理技术博客笔记。',
      aiSummary: '',
      tags: ['#学习打卡'],
      visibility: 'PRIVATE',
      likes: [],
      favorites: [],
      ratings: {},
      comments: [],
      moderationStatus: 'AUTO_PASS',
      dfaLevel: 'NONE',
      riskScore: 0.03,
      riskReason: '内容符合社区规范，已设为仅自己可见',
      appealStatus: 'NONE',
      appealReason: '',
      appealedAt: null,
      appealReply: '',
      appealCount: 0,
      isDeleted: false,
      deletedAt: null
    },
    {
      id: 'p21',
      authorId: 'u1',
      createdDate: d4,
      createdTime: '11:00',
      editedAt: null,
      mediaType: 'IMAGE',
      aspectRatio: '3:4',
      editorialTheme: 1,
      images: ['/assets/covers/library-study.jpg'],
      video: null,
      media: [
        { mediaId: 'm_p21_0', kind: 'IMAGE', url: '/assets/covers/library-study.jpg', thumbUrl: '/assets/covers/library-study.jpg', transcodeStatus: 'READY', durationSec: 0, aspectRatio: '3:4' }
      ],
      transcodeStatus: 'READY',
      title: '旧版自习座位分享记录',
      content: '上个月整理的图书馆四楼自习座位分布说明，因为部分区域改造已暂存回收站。',
      aiSummary: '',
      tags: ['#校园生活'],
      visibility: 'PUBLIC',
      likes: [],
      favorites: [],
      ratings: {},
      comments: [],
      moderationStatus: 'AUTO_PASS',
      dfaLevel: 'NONE',
      riskScore: 0.04,
      riskReason: '内容符合社区规范，自动放行',
      appealStatus: 'NONE',
      appealReason: '',
      appealedAt: null,
      appealReply: '',
      appealCount: 0,
      isDeleted: true,
      deletedAt: d3 + ' 16:40'
    }
  ];

  var follows = [
    { followerId: 'u2', followeeId: 'u1', createdAt: d1 + ' 10:20' },
    { followerId: 'u3', followeeId: 'u1', createdAt: today + ' 08:45' },
    { followerId: 'u1', followeeId: 'u2', createdAt: d2 + ' 14:10' },
    { followerId: 'u1', followeeId: 'u3', createdAt: d1 + ' 19:00' }
  ];

  var notifications = [
    {
      id: 'n1',
      type: 'FOLLOW',
      actorId: 'u3',
      targetUserId: 'u1',
      postId: null,
      postTitle: '',
      snippet: '开始关注你',
      isRead: false,
      createdAt: today + ' 08:45'
    },
    {
      id: 'n2',
      type: 'LIKE',
      actorId: 'u2',
      targetUserId: 'u1',
      postId: 'p1',
      postTitle: '图书馆三楼靠窗位，整理完期末复习笔记',
      snippet: '赞了你的动态',
      isRead: false,
      createdAt: today + ' 09:42'
    },
    {
      id: 'n3',
      type: 'FAVORITE',
      actorId: 'u3',
      targetUserId: 'u1',
      postId: 'p1',
      postTitle: '图书馆三楼靠窗位，整理完期末复习笔记',
      snippet: '收藏了你的动态',
      isRead: false,
      createdAt: today + ' 10:18'
    },
    {
      id: 'n4',
      type: 'COMMENT',
      actorId: 'u2',
      targetUserId: 'u1',
      postId: 'p1',
      postTitle: '图书馆三楼靠窗位，整理完期末复习笔记',
      snippet: '笔记结构太清晰了！下午我也去三楼自习区占座复习。',
      isRead: false,
      createdAt: today + ' 10:05'
    },
    {
      id: 'n5',
      type: 'REPLY',
      actorId: 'u3',
      targetUserId: 'u1',
      postId: 'p1',
      postTitle: '图书馆三楼靠窗位，整理完期末复习笔记',
      snippet: '感谢整理，用例图边界条件部分刚好解答了我的疑惑！',
      isRead: true,
      createdAt: today + ' 10:40'
    },
    {
      id: 'n6',
      type: 'FOLLOW',
      actorId: 'u2',
      targetUserId: 'u1',
      postId: null,
      postTitle: '',
      snippet: '开始关注你',
      isRead: true,
      createdAt: d1 + ' 10:20'
    },
    {
      id: 'n7',
      type: 'FAVORITE',
      actorId: 'u2',
      targetUserId: 'u1',
      postId: 'p3',
      postTitle: '答辩完的露台烧烤聚餐，晚风与落日太温柔',
      snippet: '收藏了你的动态',
      isRead: true,
      createdAt: d2 + ' 20:10'
    }
  ];

  var directMessages = [
    {
      id: 'dm1',
      threadId: 'dm_u1_u2',
      senderId: 'u2',
      receiverId: 'u1',
      content: '知夏，下午图书馆三楼自习一起吗？',
      createdAt: d1 + ' 13:20',
      isRead: true
    },
    {
      id: 'dm2',
      threadId: 'dm_u1_u2',
      senderId: 'u1',
      receiverId: 'u2',
      content: '好呀，我带了软件工程的复习提纲。',
      createdAt: d1 + ' 13:24',
      isRead: true
    },
    {
      id: 'dm3',
      threadId: 'dm_u1_u2',
      senderId: 'u2',
      receiverId: 'u1',
      content: '太棒了，我两点左右到三楼靠窗那排！',
      createdAt: d1 + ' 13:28',
      isRead: true
    },
    {
      id: 'dm4',
      threadId: 'dm_u1_u3',
      senderId: 'u1',
      receiverId: 'u3',
      content: '欢迎加入校园圈，平时也喜欢去南湖拍照吗？',
      createdAt: today + ' 09:05',
      isRead: true
    },
    {
      id: 'dm5',
      threadId: 'dm_u1_u3',
      senderId: 'u3',
      receiverId: 'u1',
      content: '对的！周末银杏大道光线特别好，可以一起约拍交流～',
      createdAt: today + ' 10:30',
      isRead: false
    }
  ];

  var drafts = [
    {
      id: 'draft_1',
      authorId: 'u1',
      title: '计算机体系结构期中错题复盘',
      content: '把流水线冒险和 Cache 映射例题整理成了清单，准备再补两张手写推导图一起发出来。',
      mediaType: 'IMAGE',
      images: ['/assets/covers/notebook-desk.jpg'],
      video: null,
      media: [
        {
          mediaId: 'm_draft_1',
          kind: 'IMAGE',
          url: '/assets/covers/notebook-desk.jpg',
          thumbUrl: '/assets/covers/notebook-desk.jpg',
          transcodeStatus: 'READY',
          durationSec: 0,
          aspectRatio: '3:4'
        }
      ],
      aspectRatio: '3:4',
      tags: ['#学习打卡', '#校园生活'],
      updatedAt: today + ' 11:15'
    },
    {
      id: 'draft_2',
      authorId: 'u1',
      title: '周末校园慢跑路线推荐',
      content: '从北门银杏大道出发绕南湖一圈刚好三公里，傍晚路灯亮起来的时候很适合散步和慢跑。',
      mediaType: 'TEXT',
      images: [],
      video: null,
      media: [],
      aspectRatio: '4:5',
      tags: ['#操场夜跑'],
      updatedAt: d1 + ' 21:40'
    }
  ];

  var uploadedMedia = [
    {
      mediaId: 'm_draft_1',
      kind: 'IMAGE',
      url: '/assets/covers/notebook-desk.jpg',
      thumbUrl: '/assets/covers/notebook-desk.jpg',
      transcodeStatus: 'READY',
      durationSec: 0,
      sizeBytes: 320000,
      aspectRatio: '3:4'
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
    follows: follows,
    notifications: notifications,
    directMessages: directMessages,
    drafts: drafts,
    uploadedMedia: uploadedMedia,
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
    polished: clean + ' 整个氛围感特别在线，欢迎路过的同学一起来评论区聊聊感受～',
    message: '已按「轻松」语气完成润色'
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
      message: '智能推荐暂时超时，已为您匹配常用热门标签'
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
  pushTag('#青春纪念');

  var picked = candidates.slice(0, 4);
  return {
    ok: true,
    fallback: false,
    fallbackUsed: false,
    source: 'LLM',
    tags: picked,
    message: '已智能推荐 ' + picked.length + ' 个话题标签'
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
      riskReason: '检测到不合规词汇「' + dfa.blockHits.join('、') + '」，请修改后再发布',
      fallbackUsed: false,
      hits: dfa.blockHits
    };
  }
  if (simulateTimeout) {
    return {
      dfaLevel: dfa.level,
      status: 'PENDING_REVIEW',
      riskScore: 0.50,
      riskReason: '智能核查暂时超时，发布后将进入人工复核队列',
      fallbackUsed: true,
      hits: dfa.hits
    };
  }
  if (dfa.level === 'DOWNGRADE') {
    return {
      dfaLevel: 'DOWNGRADE',
      status: 'PENDING_REVIEW',
      riskScore: 0.58,
      riskReason: '包含待核查提示词「' + dfa.downgradeHits.join('、') + '」，发布后将进入人工复核',
      fallbackUsed: false,
      hits: dfa.downgradeHits
    };
  }
  if (dfa.level === 'HINT') {
    return {
      dfaLevel: 'HINT',
      status: 'AUTO_PASS',
      riskScore: 0.24,
      riskReason: '内容基本合规，可直接发布',
      fallbackUsed: false,
      hits: dfa.hintHits
    };
  }
  return {
    dfaLevel: 'NONE',
    status: 'AUTO_PASS',
    riskScore: 0.08,
    riskReason: '内容符合社区规范，可直接发布',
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
  return prefix + snippet + (text.length > 34 ? '…' : '');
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
    String((post && post.title) || '') + ' ' +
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
