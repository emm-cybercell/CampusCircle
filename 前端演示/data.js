(function (global) {
  'use strict';

  var STORAGE_KEY = 'campuscircle_apple_v3';
  var THEME_KEY = 'campuscircle_theme';

  var HOT_TAGS = [
    '#学习打卡',
    '#校园生活',
    '#校园美食',
    '#社团日常',
    '#操场夜跑',
    '#摄影打卡',
    '#班级活动'
  ];

  var BLOCK_WORDS = [
    '作弊', '代考', '替考', '刷单', '违规广告', '违禁广告',
    '代写论文', '赌博', '诈骗', '包过', '保过', '违禁', '涉黄'
  ];

  var REVIEW_WORDS = [
    '兼职', '代拿', '加微信', '详聊', '转让', '二手', '引流', '二维码', '私聊', '代抢'
  ];

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function getOffsetDateStr(daysAgo) {
    var d = new Date();
    d.setDate(d.getDate() - (daysAgo || 0));
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function nowDateTimeStr() {
    var now = new Date();
    return getOffsetDateStr(0) + ' ' + pad2(now.getHours()) + ':' + pad2(now.getMinutes());
  }

  function makeAvatarSvg(initial, bgHex) {
    var safe = String(initial || '同').replace(/[<>&"']/g, '');
    var svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">' +
      '<rect width="96" height="96" rx="48" fill="' + bgHex + '"/>' +
      '<text x="48" y="57" text-anchor="middle" font-family="-apple-system,PingFang SC,sans-serif" font-size="36" font-weight="600" fill="#FFFFFF">' +
      safe +
      '</text></svg>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  var PRESET_AVATARS = [
    { id: 'av1', label: '晴空蓝', dataUri: makeAvatarSvg('夏', '#0071E3') },
    { id: 'av2', label: '深海蓝', dataUri: makeAvatarSvg('安', '#2563EB') },
    { id: 'av3', label: '琥珀暖', dataUri: makeAvatarSvg('辰', '#D97706') },
    { id: 'av4', label: '松柏绿', dataUri: makeAvatarSvg('行', '#059669') },
    { id: 'av5', label: '曜石黑', dataUri: makeAvatarSvg('悦', '#1D1D1F') },
    { id: 'av6', label: '暮云紫', dataUri: makeAvatarSvg('曦', '#5E5CE6') }
  ];

  var COVERS = {
    library: './assets/covers/library-study.jpg',
    ginkgo: './assets/covers/ginkgo-campus.jpg',
    noodles: './assets/covers/tomato-noodles.jpg',
    dinner: './assets/covers/campus-dinner.jpg',
    track: './assets/covers/night-track.jpg',
    concert: './assets/covers/stage-concert.jpg',
    sunset: './assets/covers/lake-sunset.jpg',
    desk: './assets/covers/notebook-desk.jpg'
  };

  function makeThreadId(uidA, uidB) {
    var pair = [String(uidA || ''), String(uidB || '')].sort();
    return 'dm_' + pair[0] + '_' + pair[1];
  }

  function createSeedDb() {
    var today = getOffsetDateStr(0);
    var d1 = getOffsetDateStr(1);
    var d2 = getOffsetDateStr(2);
    var d3 = getOffsetDateStr(3);
    var d4 = getOffsetDateStr(4);
    var d5 = getOffsetDateStr(5);
    var d6 = getOffsetDateStr(6);
    var d7 = getOffsetDateStr(7);
    var d8 = getOffsetDateStr(8);

    var users = [
      {
        id: 'u1',
        nickname: '林知夏',
        studentNo: '20240801',
        password: '123456',
        circleName: '计算机 2024 级',
        bio: '喜欢在图书馆三楼整理课程笔记，周末常在校园里扫街拍照。',
        avatarUrl: PRESET_AVATARS[0].dataUri,
        mustChangePwd: false
      },
      {
        id: 'u2',
        nickname: '陈予安',
        studentNo: '20240802',
        password: '123456',
        circleName: '计算机 2024 级',
        bio: '吉他社成员、夜跑打卡常客，随手记录热气腾腾的校园日常。',
        avatarUrl: PRESET_AVATARS[1].dataUri,
        mustChangePwd: false
      },
      {
        id: 'u3',
        nickname: '周亦辰',
        studentNo: '20240803',
        password: '123456',
        circleName: '计算机 2024 级',
        bio: '偏好安静阅读与摄影构图，正在探索校园建筑光影。',
        avatarUrl: PRESET_AVATARS[2].dataUri,
        mustChangePwd: false
      },
      {
        id: 'u4',
        nickname: '陆景行',
        studentNo: '20240804',
        password: '123456',
        circleName: '计算机 2024 级',
        bio: '算法与系统方向学习中，平时爱去操场跑五公里放松。',
        avatarUrl: PRESET_AVATARS[3].dataUri,
        mustChangePwd: true
      }
    ];

    var posts = [
      {
        id: 'p1',
        authorId: 'u1',
        createdDate: today,
        createdTime: '09:30',
        editedAt: null,
        mediaType: 'IMAGE',
        aspectRatio: '3:4',
        images: [COVERS.library, COVERS.desk, COVERS.ginkgo],
        video: null,
        title: '图书馆三楼靠窗位，整理完期末复习笔记',
        content: '上午九点的阳光正好照进图书馆三楼自习区。把这学期的核心概念、结构图谱和错题集全部誊清了一遍，顺手带了一杯热美式。\n\n靠窗这排电源充足又安静，窗外银杏叶子也黄透了，复习累了抬头看一会儿风景特别治愈，祝大家期末周都能稳稳发挥！',
        summary: '整理了核心课程结构图与复习错题笔记，分享图书馆三楼靠窗自习座位体验。',
        tags: ['#学习打卡', '#校园生活'],
        likes: ['u2', 'u3', 'u4', 's5', 's6', 's7', 's8', 's9'],
        favorites: ['u2', 'u3'],
        ratings: { u2: 5, u3: 5, u4: 4 },
        comments: [
          {
            id: 'c1',
            authorId: 'u2',
            content: '靠窗的光线真舒服，下午我也去三楼抢个位置复习。',
            createdAt: today + ' 10:05',
            replies: [
              {
                id: 'r1',
                authorId: 'u1',
                replyToUserId: 'u2',
                replyToNickname: '陈予安',
                content: '第三排靠右还有两个空位，需要帮你留一下吗？',
                createdAt: today + ' 10:12'
              }
            ]
          },
          {
            id: 'c2',
            authorId: 'u3',
            content: '笔记排版好工整，图谱部分正好帮我理顺了知识点！',
            createdAt: today + ' 10:40',
            replies: []
          }
        ],
        visibility: 'PUBLIC',
        status: 'PUBLISHED',
        reviewNote: '',
        appealStatus: 'NONE',
        appealReason: '',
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
        images: [],
        video: {
          posterUrl: COVERS.concert,
          durationSec: 42,
          url: ''
        },
        title: '礼堂十佳歌手彩排现场，灯光氛围绝了',
        content: '昨晚在礼堂后台跟着乐队走了一遍全流程彩排。木吉他进场那一刻冷暖光束同时打下来，台下试音的回声特别抓耳。\n\n正式演出这周六晚上七点半开场，欢迎大家来前排听歌！',
        summary: '记录十佳歌手礼堂舞台彩排瞬间，预告周六晚七点半正式开唱。',
        tags: ['#社团日常', '#班级活动'],
        likes: ['u1', 'u3', 's5', 's6', 's7'],
        favorites: ['u1', 'u3'],
        ratings: { u1: 5, u3: 4 },
        comments: [
          {
            id: 'c3',
            authorId: 'u1',
            content: '舞美和灯光比去年更有质感，周六一定去现场支持！',
            createdAt: d1 + ' 21:00',
            replies: []
          }
        ],
        visibility: 'PUBLIC',
        status: 'PUBLISHED',
        reviewNote: '',
        appealStatus: 'NONE',
        appealReason: '',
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
        aspectRatio: '3:4',
        images: [COVERS.dinner, COVERS.sunset, COVERS.ginkgo],
        video: null,
        title: '答辩完的露台烧烤聚餐，晚风与落日太温柔',
        content: '忙完期中阶段性答辩，大家约在南门天台小馆一起吃炭烤和牛和热饮。\n\n吃完沿着湖畔散步回宿舍，刚好赶上橘粉色的晚霞映在水面上，算是这学期最松弛快乐的一个傍晚。',
        summary: '期中答辩结束后与同学在露台聚餐，散步偶遇校园湖畔日落晚霞。',
        tags: ['#班级活动', '#校园美食'],
        likes: ['u2', 'u4', 's5', 's6', 's7', 's8'],
        favorites: ['u2', 'u4'],
        ratings: { u2: 5, u3: 5 },
        comments: [],
        visibility: 'PUBLIC',
        status: 'PUBLISHED',
        reviewNote: '',
        appealStatus: 'NONE',
        appealReason: '',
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
        images: [COVERS.noodles],
        video: null,
        title: '二食堂新窗番茄肥牛面，加蛋超满足',
        content: '中午下课直接冲了二食堂一楼最里面的现煮面档。汤底是用新鲜番茄现炒熬出来的，酸甜浓稠，肥牛卷给得很足，再单加一颗溏心蛋拌进面里，十二块钱吃得暖呼呼的。',
        summary: '',
        tags: ['#校园美食'],
        likes: ['u1', 's5', 's6'],
        favorites: ['u1'],
        ratings: { u1: 4, u3: 5 },
        comments: [],
        visibility: 'PUBLIC',
        status: 'PUBLISHED',
        reviewNote: '',
        appealStatus: 'NONE',
        appealReason: '',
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
        aspectRatio: '1:1',
        images: [],
        video: null,
        title: '把本周复杂任务拆成三件小事，焦虑少了一半',
        content: '以前总习惯把所有待办事项堆在一页里，越看越不想动。\n\n今天试着只留三张白纸写下当天必须推进的三件小事，完成一件就划掉一件，专注度比平时高了很多，晚上还能留出一小时去操场散步。',
        summary: '',
        tags: ['#校园生活', '#学习打卡'],
        likes: ['u2', 'u3'],
        favorites: ['u3'],
        ratings: { u2: 5, u4: 4 },
        comments: [],
        visibility: 'PUBLIC',
        status: 'PUBLISHED',
        reviewNote: '',
        appealStatus: 'NONE',
        appealReason: '',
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
        images: [COVERS.track, COVERS.sunset],
        video: null,
        title: '蓝调时刻的田径场夜跑，五公里配速突破',
        content: '傍晚七点半的天空刚染上深蓝色，体育场高杆灯亮起来的时候跑道特别出片。今天维持五分十秒配速稳稳跑完五公里，晚风吹过来整个人都很通透。',
        summary: '',
        tags: ['#操场夜跑', '#摄影打卡'],
        likes: ['u1', 'u4', 's5', 's6'],
        favorites: ['u4'],
        ratings: { u1: 5 },
        comments: [],
        visibility: 'PUBLIC',
        status: 'PUBLISHED',
        reviewNote: '',
        appealStatus: 'NONE',
        appealReason: '',
        appealReply: '',
        appealCount: 0,
        isDeleted: false,
        deletedAt: null
      },
      {
        id: 'p7',
        authorId: 'u3',
        createdDate: d1,
        createdTime: '16:10',
        editedAt: null,
        mediaType: 'IMAGE',
        aspectRatio: '3:4',
        images: [COVERS.ginkgo],
        video: null,
        title: '银杏大道迎来最佳观赏期，晴天随手拍',
        content: '从教三到北门这段石板路两排银杏全部金黄了，午后三点左右的侧逆光拍叶片通透感最好，周末路过可以顺便留几张照片。',
        summary: '',
        tags: ['#摄影打卡', '#校园生活'],
        likes: ['u1', 'u2', 's5'],
        favorites: ['u1', 'u2'],
        ratings: { u1: 5, u2: 5 },
        comments: [],
        visibility: 'PUBLIC',
        status: 'PUBLISHED',
        reviewNote: '',
        appealStatus: 'NONE',
        appealReason: '',
        appealReply: '',
        appealCount: 0,
        isDeleted: false,
        deletedAt: null
      },
      {
        id: 'p11',
        authorId: 'u4',
        createdDate: today,
        createdTime: '11:05',
        editedAt: null,
        mediaType: 'IMAGE',
        aspectRatio: '3:4',
        images: [COVERS.desk, COVERS.library],
        video: null,
        title: '操作系统实验二调通纪念，整理一份排查清单',
        content: '把页表映射与缺页中断的边界条件逐行核对了一遍，终于跑通全部基准测试。顺手在桌面上归纳了三个常见排查点，希望帮到还在调试的同学。',
        summary: '总结操作系统实验调试中页表映射与中断处理的三项常见排查方法。',
        tags: ['#学习打卡'],
        likes: ['u1', 'u2', 'u3'],
        favorites: ['u1'],
        ratings: { u1: 5, u2: 4 },
        comments: [
          {
            id: 'c4',
            authorId: 'u1',
            content: '太及时了，刚好卡在缺页异常处理这一步，马上去对照看看。',
            createdAt: today + ' 11:30',
            replies: []
          }
        ],
        visibility: 'PUBLIC',
        status: 'PUBLISHED',
        reviewNote: '',
        appealStatus: 'NONE',
        appealReason: '',
        appealReply: '',
        appealCount: 0,
        isDeleted: false,
        deletedAt: null
      },
      {
        id: 'p12',
        authorId: 'u3',
        createdDate: d2,
        createdTime: '17:55',
        editedAt: null,
        mediaType: 'IMAGE',
        aspectRatio: '3:4',
        images: [COVERS.sunset],
        video: null,
        title: '未名湖畔五点半的橘色暮光，静静吹了会风',
        content: '下完专业课沿着湖边慢慢走了一圈，水面把整片落日余晖铺开，几只水鸟划过涟漪，按下快门的那一刻觉得整个校园都安静了下来。',
        summary: '',
        tags: ['#摄影打卡', '#校园生活'],
        likes: ['u1', 'u2', 'u4'],
        favorites: ['u1'],
        ratings: { u1: 5, u2: 5 },
        comments: [],
        visibility: 'PUBLIC',
        status: 'PUBLISHED',
        reviewNote: '',
        appealStatus: 'NONE',
        appealReason: '',
        appealReply: '',
        appealCount: 0,
        isDeleted: false,
        deletedAt: null
      },
      {
        id: 'p13',
        authorId: 'u4',
        createdDate: d3,
        createdTime: '20:45',
        editedAt: null,
        mediaType: 'IMAGE',
        aspectRatio: '3:4',
        images: [COVERS.track],
        video: null,
        title: '周三晚间十圈打卡，配速稳定在四分五十五',
        content: '写完实验报告出来活动一下筋骨。晚上的跑道比白天凉爽很多，和同宿舍两个兄弟一起跟跑，最后一圈冲刺特别痛快。',
        summary: '',
        tags: ['#操场夜跑'],
        likes: ['u2', 'u3'],
        favorites: [],
        ratings: { u2: 4 },
        comments: [],
        visibility: 'PUBLIC',
        status: 'PUBLISHED',
        reviewNote: '',
        appealStatus: 'NONE',
        appealReason: '',
        appealReply: '',
        appealCount: 0,
        isDeleted: false,
        deletedAt: null
      },
      {
        id: 'p14',
        authorId: 'u2',
        createdDate: d4,
        createdTime: '18:20',
        editedAt: null,
        mediaType: 'IMAGE',
        aspectRatio: '1:1',
        images: [COVERS.dinner],
        video: null,
        title: '社团招新百团大战收官庆功夜宵',
        content: '忙活了整整两天布展与现场弹唱，今年吉他社又迎来了三十多位新成员。晚上大家围坐在一起吃热气腾腾的烤串，聊着下个月专场歌单。',
        summary: '',
        tags: ['#社团日常', '#校园美食'],
        likes: ['u1', 'u3', 'u4'],
        favorites: ['u3'],
        ratings: { u1: 5, u3: 4 },
        comments: [],
        visibility: 'PUBLIC',
        status: 'PUBLISHED',
        reviewNote: '',
        appealStatus: 'NONE',
        appealReason: '',
        appealReply: '',
        appealCount: 0,
        isDeleted: false,
        deletedAt: null
      },
      {
        id: 'p15',
        authorId: 'u3',
        createdDate: d5,
        createdTime: '10:30',
        editedAt: null,
        mediaType: 'TEXT',
        aspectRatio: '1:1',
        images: [],
        video: null,
        title: '自习室效率提升小习惯：手机放到书包外侧袋',
        content: '这两周尝试进自习室就把手机静音放进书包外侧袋，只用纸质笔记和电脑离线文档。\n\n前三天还会习惯性想看屏幕，到了第五天已经能连续专注九十分钟不走神，推荐给容易分心的同学试试。',
        summary: '',
        tags: ['#学习打卡', '#校园生活'],
        likes: ['u1', 'u4'],
        favorites: ['u2'],
        ratings: { u1: 4, u4: 5 },
        comments: [],
        visibility: 'PUBLIC',
        status: 'PUBLISHED',
        reviewNote: '',
        appealStatus: 'NONE',
        appealReason: '',
        appealReply: '',
        appealCount: 0,
        isDeleted: false,
        deletedAt: null
      },
      {
        id: 'p16',
        authorId: 'u1',
        createdDate: d5,
        createdTime: '19:15',
        editedAt: null,
        mediaType: 'IMAGE',
        aspectRatio: '3:4',
        images: [COVERS.concert],
        video: null,
        title: '戏剧社秋日专场开放麦，笑声从头响到尾',
        content: '周五晚去小剧场看戏剧社同学排练的新剧片段，几位主创把宿舍日常写进了台词里，全场共鸣感拉满，期待下周正式公演。',
        summary: '',
        tags: ['#社团日常', '#校园生活'],
        likes: ['u2', 'u3'],
        favorites: [],
        ratings: { u2: 5 },
        comments: [],
        visibility: 'PUBLIC',
        status: 'PUBLISHED',
        reviewNote: '',
        appealStatus: 'NONE',
        appealReason: '',
        appealReply: '',
        appealCount: 0,
        isDeleted: false,
        deletedAt: null
      },
      {
        id: 'p17',
        authorId: 'u4',
        createdDate: d6,
        createdTime: '12:50',
        editedAt: null,
        mediaType: 'IMAGE',
        aspectRatio: '3:4',
        images: [COVERS.noodles, COVERS.dinner],
        video: null,
        title: '一食堂三楼砂锅土豆粉配冰豆花，午间绝配',
        content: '刚下第四节专业课直奔三楼，赶上刚出锅的麻辣砂锅粉，微麻鲜香加上一碗清凉豆花解辣，性价比很高。',
        summary: '',
        tags: ['#校园美食'],
        likes: ['u1', 'u2'],
        favorites: [],
        ratings: { u2: 4 },
        comments: [],
        visibility: 'PUBLIC',
        status: 'PUBLISHED',
        reviewNote: '',
        appealStatus: 'NONE',
        appealReason: '',
        appealReply: '',
        appealCount: 0,
        isDeleted: false,
        deletedAt: null
      },
      {
        id: 'p18',
        authorId: 'u3',
        createdDate: d7,
        createdTime: '14:40',
        editedAt: null,
        mediaType: 'VIDEO',
        aspectRatio: '16:9',
        images: [],
        video: {
          posterUrl: COVERS.ginkgo,
          durationSec: 28,
          url: ''
        },
        title: '秋日校园慢行短片：从图书馆到银杏道',
        content: '用稳定器录了一段从教学楼穿过银杏大道去南门咖啡角的步行视角，风吹落叶的声音录得很清晰，分享给想散心的你。',
        summary: '',
        tags: ['#摄影打卡', '#校园生活'],
        likes: ['u1', 'u2', 'u4'],
        favorites: ['u1', 'u4'],
        ratings: { u1: 5, u2: 5 },
        comments: [],
        visibility: 'PUBLIC',
        status: 'PUBLISHED',
        reviewNote: '',
        appealStatus: 'NONE',
        appealReason: '',
        appealReply: '',
        appealCount: 0,
        isDeleted: false,
        deletedAt: null
      },
      {
        id: 'p19',
        authorId: 'u2',
        createdDate: d8,
        createdTime: '16:30',
        editedAt: null,
        mediaType: 'TEXT',
        aspectRatio: '1:1',
        images: [],
        video: null,
        title: '计算机 2024 级周末绿道骑行活动报名接龙',
        content: '这周日下午两点在南门集合，沿东湖绿道骑行十二公里，途中会在观景亭休息拍照并准备补给矿泉水。想一起放松吹风的同学欢迎评论报名！',
        summary: '',
        tags: ['#班级活动', '#校园生活'],
        likes: ['u1', 'u3', 'u4'],
        favorites: ['u1'],
        ratings: { u1: 5, u3: 5 },
        comments: [],
        visibility: 'PUBLIC',
        status: 'PUBLISHED',
        reviewNote: '',
        appealStatus: 'NONE',
        appealReason: '',
        appealReply: '',
        appealCount: 0,
        isDeleted: false,
        deletedAt: null
      },
      {
        id: 'p20',
        authorId: 'u1',
        createdDate: d3,
        createdTime: '23:10',
        editedAt: null,
        mediaType: 'TEXT',
        aspectRatio: '1:1',
        images: [],
        video: null,
        title: '仅自己可见：下学期科研竞赛与实习时间规划',
        content: '记录下寒假前的三个核心节点：一月中旬完成项目报告整理，二月初开始刷系统设计与算法高频题，三月中旬投递暑期实习简历。',
        summary: '',
        tags: ['#校园生活'],
        likes: [],
        favorites: [],
        ratings: {},
        comments: [],
        visibility: 'PRIVATE',
        status: 'PUBLISHED',
        reviewNote: '',
        appealStatus: 'NONE',
        appealReason: '',
        appealReply: '',
        appealCount: 0,
        isDeleted: false,
        deletedAt: null
      },
      {
        id: 'p8',
        authorId: 'u1',
        createdDate: d2,
        createdTime: '14:15',
        editedAt: null,
        mediaType: 'IMAGE',
        aspectRatio: '1:1',
        images: [COVERS.desk],
        video: null,
        title: '整理出一套九成新高数辅导书，校内自取',
        content: '大一上学期用的高数和线性代数配套辅导书几乎没写过笔记，书角都很平整。想要的同学可以留言或私聊看书况细节，教学楼下自取就好。',
        summary: '',
        tags: ['#学习打卡'],
        likes: [],
        favorites: [],
        ratings: {},
        comments: [],
        visibility: 'PUBLIC',
        status: 'PENDING_REVIEW',
        reviewNote: '内容包含校外联系方式或物品转让提示，正在等待管理员复核。',
        appealStatus: 'NONE',
        appealReason: '',
        appealReply: '',
        appealCount: 0,
        isDeleted: false,
        deletedAt: null
      },
      {
        id: 'p9',
        authorId: 'u1',
        createdDate: d4,
        createdTime: '18:05',
        editedAt: null,
        mediaType: 'TEXT',
        aspectRatio: '1:1',
        images: [],
        video: null,
        title: '代抢热门选修课名额快速渠道说明',
        content: '提供跨学期热门通识选修课代抢名额与付费预约服务，需要请尽快联系。',
        summary: '',
        tags: ['#校园生活'],
        likes: [],
        favorites: [],
        ratings: {},
        comments: [],
        visibility: 'PUBLIC',
        status: 'REJECTED',
        reviewNote: '内容涉及违规代抢/有偿推广，未能通过内容规范审核。',
        appealStatus: 'NONE',
        appealReason: '',
        appealReply: '',
        appealCount: 0,
        isDeleted: false,
        deletedAt: null
      },
      {
        id: 'p21',
        authorId: 'u1',
        createdDate: d5,
        createdTime: '08:40',
        editedAt: null,
        mediaType: 'IMAGE',
        aspectRatio: '3:4',
        images: [COVERS.library],
        video: null,
        title: '上周早八前在北门早餐亭买到的热豆浆油条',
        content: '早八赶课前买了一杯现磨无糖热豆浆，暖手又顶饱，下周再试一下新出的南瓜粥。',
        summary: '',
        tags: ['#校园美食'],
        likes: ['u2'],
        favorites: [],
        ratings: {},
        comments: [],
        visibility: 'PUBLIC',
        status: 'PUBLISHED',
        reviewNote: '',
        appealStatus: 'NONE',
        appealReason: '',
        appealReply: '',
        appealCount: 0,
        isDeleted: true,
        deletedAt: d1 + ' 11:20'
      }
    ];

    var drafts = [
      {
        id: 'draft_1',
        authorId: 'u1',
        title: '秋末未名湖光影收集',
        content: '下午四点半绕着湖岸散步拍了几张倒影，想再挑两张细节图一起拼成九宫格发出来。',
        mediaType: 'IMAGE',
        images: [COVERS.sunset],
        video: null,
        aspectRatio: '3:4',
        tags: ['#摄影打卡', '#校园生活'],
        updatedAt: today + ' 15:20'
      },
      {
        id: 'draft_2',
        authorId: 'u1',
        title: '高数错题复盘清单（待补充例题）',
        content: '把中值定理和定积分换元的两道典型错题整理了一下思路，等晚上自习再补上具体步骤。',
        mediaType: 'TEXT',
        images: [],
        video: null,
        aspectRatio: '1:1',
        tags: ['#学习打卡'],
        updatedAt: d1 + ' 22:05'
      }
    ];

    var follows = [
      { followerId: 'u2', followeeId: 'u1', createdAt: d2 + ' 18:00' },
      { followerId: 'u3', followeeId: 'u1', createdAt: d1 + ' 12:30' },
      { followerId: 'u4', followeeId: 'u1', createdAt: today + ' 09:15' },
      { followerId: 'u1', followeeId: 'u2', createdAt: d2 + ' 19:20' }
    ];

    var notifications = [
      {
        id: 'n_1',
        type: 'FOLLOW',
        actorId: 'u4',
        targetUserId: 'u1',
        postId: null,
        postTitle: '',
        snippet: '开始关注你了，快去看看 TA 的动态吧',
        isRead: false,
        createdAt: today + ' 09:15'
      },
      {
        id: 'n_2',
        type: 'COMMENT',
        actorId: 'u3',
        targetUserId: 'u1',
        postId: 'p1',
        postTitle: '图书馆三楼靠窗位，整理完期末复习笔记',
        snippet: '笔记排版好工整，图谱部分正好帮我理顺了知识点！',
        isRead: false,
        createdAt: today + ' 10:40'
      },
      {
        id: 'n_3',
        type: 'LIKE',
        actorId: 'u2',
        targetUserId: 'u1',
        postId: 'p1',
        postTitle: '图书馆三楼靠窗位，整理完期末复习笔记',
        snippet: '觉得这条动态很赞',
        isRead: false,
        createdAt: today + ' 10:02'
      },
      {
        id: 'n_4',
        type: 'FAVORITE',
        actorId: 'u3',
        targetUserId: 'u1',
        postId: 'p5',
        postTitle: '把本周复杂任务拆成三件小事，焦虑少了一半',
        snippet: '收藏了你的校园动态',
        isRead: true,
        createdAt: d1 + ' 16:40'
      },
      {
        id: 'n_5',
        type: 'FOLLOW',
        actorId: 'u3',
        targetUserId: 'u1',
        postId: null,
        postTitle: '',
        snippet: '开始关注你了',
        isRead: true,
        createdAt: d1 + ' 12:30'
      },
      {
        id: 'n_6',
        type: 'REPLY',
        actorId: 'u2',
        targetUserId: 'u1',
        postId: 'p1',
        postTitle: '图书馆三楼靠窗位，整理完期末复习笔记',
        snippet: '靠窗的光线真舒服，下午我也去三楼抢个位置复习。',
        isRead: true,
        createdAt: d1 + ' 10:05'
      }
    ];

    var directMessages = [
      {
        id: 'msg_1',
        threadId: makeThreadId('u1', 'u2'),
        senderId: 'u2',
        receiverId: 'u1',
        content: '周六礼堂十佳歌手彩排结束啦，晚上要不要一起去二食堂吃面？',
        createdAt: d1 + ' 18:30',
        isRead: true
      },
      {
        id: 'msg_2',
        threadId: makeThreadId('u1', 'u2'),
        senderId: 'u1',
        receiverId: 'u2',
        content: '好呀，我正好在图书馆三楼收尾笔记，六点半二食堂门口见！',
        createdAt: d1 + ' 18:36',
        isRead: true
      },
      {
        id: 'msg_3',
        threadId: makeThreadId('u1', 'u2'),
        senderId: 'u2',
        receiverId: 'u1',
        content: '收到，那我提前帮你抢两个窗边位置。',
        createdAt: d1 + ' 18:40',
        isRead: true
      },
      {
        id: 'msg_4',
        threadId: makeThreadId('u1', 'u3'),
        senderId: 'u1',
        receiverId: 'u3',
        content: '银杏大道那组侧逆光照片调色好干净，用的什么焦段呀？',
        createdAt: today + ' 09:50',
        isRead: true
      },
      {
        id: 'msg_5',
        threadId: makeThreadId('u1', 'u3'),
        senderId: 'u3',
        receiverId: 'u1',
        content: '用的是 50mm 定焦，下午三点半光影最柔和，周末可以一起去拍几张。',
        createdAt: today + ' 10:15',
        isRead: false
      }
    ];

    return {
      currentUserId: 'u1',
      users: users,
      posts: posts,
      drafts: drafts,
      follows: follows,
      notifications: notifications,
      directMessages: directMessages
    };
  }

  function ensureDbShape(parsed) {
    var seed = createSeedDb();
    if (!parsed || typeof parsed !== 'object') return seed;
    if (!Array.isArray(parsed.users) || parsed.users.length === 0) parsed.users = seed.users;
    if (!Array.isArray(parsed.posts)) parsed.posts = seed.posts;
    if (!Array.isArray(parsed.drafts)) parsed.drafts = seed.drafts;
    if (!Array.isArray(parsed.follows)) parsed.follows = seed.follows;
    if (!Array.isArray(parsed.notifications)) parsed.notifications = seed.notifications;
    if (!Array.isArray(parsed.directMessages)) parsed.directMessages = seed.directMessages;
    for (var i = 0; i < parsed.posts.length; i += 1) {
      if (!parsed.posts[i].visibility) parsed.posts[i].visibility = 'PUBLIC';
      if (!Array.isArray(parsed.posts[i].favorites)) parsed.posts[i].favorites = [];
      if (!Array.isArray(parsed.posts[i].likes)) parsed.posts[i].likes = [];
    }
    return parsed;
  }

  function loadDb() {
    try {
      var raw = global.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.posts)) {
          return ensureDbShape(parsed);
        }
      }
    } catch (e) {
      // fallback
    }
    var seeded = createSeedDb();
    saveDb(seeded);
    return seeded;
  }

  function saveDb(db) {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch (e) {
      // ignore quota
    }
  }

  function getUserById(db, id) {
    for (var i = 0; i < db.users.length; i += 1) {
      if (db.users[i].id === id) return db.users[i];
    }
    return null;
  }

  function getPostById(db, id) {
    for (var i = 0; i < db.posts.length; i += 1) {
      if (db.posts[i].id === id) return db.posts[i];
    }
    return null;
  }

  function getDraftById(db, id) {
    for (var i = 0; i < db.drafts.length; i += 1) {
      if (db.drafts[i].id === id) return db.drafts[i];
    }
    return null;
  }

  function nextId(prefix) {
    return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
  }

  function computeRating(ratingsMap, viewerId) {
    var r = ratingsMap || {};
    var keys = Object.keys(r);
    var sum = 0;
    var count = 0;
    var dist = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (var i = 0; i < keys.length; i += 1) {
      var s = Number(r[keys[i]]);
      if (s >= 1 && s <= 5) {
        sum += s;
        count += 1;
        dist[s] += 1;
      }
    }
    var avg = count > 0 ? Number((sum / count).toFixed(1)) : 0;
    var myScore = (viewerId && r[viewerId]) ? Number(r[viewerId]) : 0;
    return { avgRating: avg, ratingCount: count, myScore: myScore, dist: dist };
  }

  function countComments(list) {
    var arr = Array.isArray(list) ? list : [];
    var total = 0;
    for (var i = 0; i < arr.length; i += 1) {
      total += 1 + (Array.isArray(arr[i].replies) ? arr[i].replies.length : 0);
    }
    return total;
  }

  function hasFollowRecord(db, followerId, followeeId) {
    if (!followerId || !followeeId) return false;
    for (var i = 0; i < db.follows.length; i += 1) {
      if (db.follows[i].followerId === followerId && db.follows[i].followeeId === followeeId) {
        return true;
      }
    }
    return false;
  }

  function pushNotification(db, params) {
    if (!params || !params.actorId || !params.targetUserId) return;
    if (params.actorId === params.targetUserId) return;
    var target = getUserById(db, params.targetUserId);
    if (!target) return;
    db.notifications.unshift({
      id: nextId('n'),
      type: params.type,
      actorId: params.actorId,
      targetUserId: params.targetUserId,
      postId: params.postId || null,
      postTitle: params.postTitle || '',
      snippet: params.snippet || '',
      isRead: false,
      createdAt: nowDateTimeStr()
    });
  }

  function isPostVisibleToViewer(post, viewerId) {
    if (!post) return false;
    if (post.authorId === viewerId) return true;
    if (post.isDeleted || post.status !== 'PUBLISHED') return false;
    if (post.visibility === 'PRIVATE') return false;
    return true;
  }

  function decoratePost(post, db, viewerId) {
    var author = getUserById(db, post.authorId) || {
      id: post.authorId,
      nickname: '校园同学',
      avatarUrl: PRESET_AVATARS[0].dataUri,
      circleName: '计算机 2024 级'
    };
    var rating = computeRating(post.ratings, viewerId);
    var comments = (post.comments || []).map(function (c) {
      var cu = getUserById(db, c.authorId);
      var reps = (c.replies || []).map(function (rep) {
        var ru = getUserById(db, rep.authorId);
        return {
          id: rep.id,
          authorId: rep.authorId,
          authorNickname: (ru && ru.nickname) || '同学',
          authorAvatarUrl: (ru && ru.avatarUrl) || PRESET_AVATARS[0].dataUri,
          replyToNickname: rep.replyToNickname || '',
          content: rep.content,
          createdAt: rep.createdAt
        };
      });
      return {
        id: c.id,
        authorId: c.authorId,
        authorNickname: (cu && cu.nickname) || '同学',
        authorAvatarUrl: (cu && cu.avatarUrl) || PRESET_AVATARS[0].dataUri,
        content: c.content,
        createdAt: c.createdAt,
        replies: reps
      };
    });

    var derivedTitle = String(post.title || '').trim();
    if (!derivedTitle) {
      derivedTitle = String(post.content || '').replace(/\s+/g, ' ').trim().slice(0, 22) || '校园动态';
    }

    var favs = Array.isArray(post.favorites) ? post.favorites : [];

    return {
      id: post.id,
      authorId: post.authorId,
      authorNickname: author.nickname,
      authorAvatarUrl: author.avatarUrl,
      authorCircle: author.circleName || '计算机 2024 级',
      authorIsFollowing: hasFollowRecord(db, viewerId, post.authorId),
      createdDate: post.createdDate,
      createdTime: post.createdTime,
      editedAt: post.editedAt,
      mediaType: post.mediaType,
      aspectRatio: post.aspectRatio || '3:4',
      images: (post.images || []).slice(),
      video: post.video ? Object.assign({}, post.video) : null,
      title: derivedTitle,
      content: post.content || '',
      summary: post.summary || '',
      tags: (post.tags || []).slice(),
      likeCount: (post.likes || []).length,
      isLiked: Boolean(viewerId && (post.likes || []).indexOf(viewerId) !== -1),
      favoriteCount: favs.length,
      isFavorited: Boolean(viewerId && favs.indexOf(viewerId) !== -1),
      avgRating: rating.avgRating,
      ratingCount: rating.ratingCount,
      myScore: rating.myScore,
      ratingDist: rating.dist,
      commentCount: countComments(post.comments),
      comments: comments,
      visibility: post.visibility || 'PUBLIC',
      status: post.status,
      reviewNote: post.reviewNote || '',
      appealStatus: post.appealStatus || 'NONE',
      appealReason: post.appealReason || '',
      appealReply: post.appealReply || '',
      appealCount: post.appealCount || 0,
      isDeleted: Boolean(post.isDeleted),
      deletedAt: post.deletedAt
    };
  }

  function checkSensitive(text) {
    var s = String(text || '');
    var blocks = [];
    var reviews = [];
    for (var i = 0; i < BLOCK_WORDS.length; i += 1) {
      if (s.indexOf(BLOCK_WORDS[i]) !== -1) blocks.push(BLOCK_WORDS[i]);
    }
    for (var j = 0; j < REVIEW_WORDS.length; j += 1) {
      if (s.indexOf(REVIEW_WORDS[j]) !== -1) reviews.push(REVIEW_WORDS[j]);
    }
    return { blocks: blocks, reviews: reviews };
  }

  var SYNONYM_GROUPS = [
    ['图书馆', '自习', '复习', '高数', '笔记', '期末', '学习', '书桌'],
    ['美食', '食堂', '番茄', '面', '聚餐', '烧烤', '烤肉', '火锅', '吃'],
    ['夜跑', '操场', '跑步', '田径场', '运动', '晚风'],
    ['歌手', '排练', '舞台', '礼堂', '吉他', '社团', '音乐'],
    ['银杏', '晚霞', '落日', '湖畔', '摄影', '照片']
  ];

  function matchesQuery(post, rawQ, authorNickname) {
    var q = String(rawQ || '').trim().toLowerCase();
    if (!q) return true;
    var corpus = (
      String(post.title || '') + ' ' +
      String(post.content || '') + ' ' +
      String(post.summary || '') + ' ' +
      (post.tags || []).join(' ') + ' ' +
      String(authorNickname || '')
    ).toLowerCase();

    if (corpus.indexOf(q) !== -1) return true;

    for (var g = 0; g < SYNONYM_GROUPS.length; g += 1) {
      var grp = SYNONYM_GROUPS[g];
      var hit = false;
      for (var k = 0; k < grp.length; k += 1) {
        if (q.indexOf(grp[k]) !== -1) {
          hit = true;
          break;
        }
      }
      if (hit) {
        for (var m = 0; m < grp.length; m += 1) {
          if (corpus.indexOf(grp[m]) !== -1) return true;
        }
      }
    }

    var stripped = q.replace(/[^\u4e00-\u9fa5a-z0-9]/gi, '');
    for (var i = 0; i < stripped.length - 1; i += 1) {
      if (corpus.indexOf(stripped.slice(i, i + 2)) !== -1) return true;
    }
    return false;
  }

  function matchesDate(postDate, preset, fromDate, toDate) {
    if (!postDate) return true;
    if (fromDate && postDate < fromDate) return false;
    if (toDate && postDate > toDate) return false;
    if (preset === 'today') return postDate === getOffsetDateStr(0);
    if (preset === 'week') return postDate >= getOffsetDateStr(6);
    if (preset === 'month') return postDate >= getOffsetDateStr(29);
    return true;
  }

  function buildThreadDto(db, uid, peerId) {
    var peer = getUserById(db, peerId);
    if (!peer) return null;
    var tid = makeThreadId(uid, peerId);
    var msgs = db.directMessages.filter(function (m) {
      return m.threadId === tid;
    });
    if (msgs.length === 0) return null;
    msgs.sort(function (a, b) {
      return a.createdAt < b.createdAt ? -1 : (a.createdAt > b.createdAt ? 1 : 0);
    });
    var last = msgs[msgs.length - 1];
    var unread = 0;
    for (var i = 0; i < msgs.length; i += 1) {
      if (msgs[i].receiverId === uid && !msgs[i].isRead) unread += 1;
    }
    return {
      threadId: tid,
      peerId: peer.id,
      peerNickname: peer.nickname,
      peerAvatarUrl: peer.avatarUrl,
      peerCircle: peer.circleName || '计算机 2024 级',
      lastMessage: last.content,
      lastSenderId: last.senderId,
      updatedAt: last.createdAt,
      unreadCount: unread
    };
  }

  var Store = {
    getTheme: function () {
      try {
        var t = global.localStorage.getItem(THEME_KEY);
        return t === 'dark' ? 'dark' : 'light';
      } catch (e) {
        return 'light';
      }
    },

    setTheme: function (theme) {
      var next = theme === 'dark' ? 'dark' : 'light';
      try {
        global.localStorage.setItem(THEME_KEY, next);
      } catch (e) {
        // ignore
      }
      return next;
    },

    getCurrentUser: function () {
      var db = loadDb();
      if (!db.currentUserId) return null;
      return getUserById(db, db.currentUserId);
    },

    login: function (studentNo, password) {
      var db = loadDb();
      var sno = String(studentNo || '').trim();
      var pwd = String(password || '');
      if (!sno) return { ok: false, message: '请输入学号' };
      if (!pwd) return { ok: false, message: '请输入登录密码' };
      var user = null;
      for (var i = 0; i < db.users.length; i += 1) {
        if (db.users[i].studentNo === sno) {
          user = db.users[i];
          break;
        }
      }
      if (!user || user.password !== pwd) {
        return { ok: false, message: '学号或密码不正确' };
      }
      db.currentUserId = user.id;
      saveDb(db);
      return { ok: true, user: user, mustChangePwd: Boolean(user.mustChangePwd) };
    },

    logout: function () {
      var db = loadDb();
      db.currentUserId = '';
      saveDb(db);
    },

    changePassword: function (oldPwd, newPwd, confirmPwd) {
      var db = loadDb();
      var user = getUserById(db, db.currentUserId);
      if (!user) return { ok: false, message: '请先登录账号' };
      if (!oldPwd || user.password !== oldPwd) return { ok: false, message: '原密码不正确' };
      if (!newPwd || newPwd.length < 6) return { ok: false, message: '新密码至少需要 6 位字符' };
      if (newPwd === oldPwd) return { ok: false, message: '新密码不能与原密码相同' };
      if (newPwd !== confirmPwd) return { ok: false, message: '两次输入的新密码不一致' };
      user.password = newPwd;
      user.mustChangePwd = false;
      saveDb(db);
      return { ok: true, user: user };
    },

    updateProfile: function (nickname, bio, avatarUrl) {
      var db = loadDb();
      var user = getUserById(db, db.currentUserId);
      if (!user) return { ok: false, message: '请先登录账号' };
      var cleanNick = String(nickname || '').trim();
      var cleanBio = String(bio || '').trim();
      if (!cleanNick) return { ok: false, message: '昵称不能为空' };
      if (cleanNick.length > 20) return { ok: false, message: '昵称不能超过 20 个字' };
      if (cleanBio.length > 120) return { ok: false, message: '个人简介不能超过 120 个字' };
      user.nickname = cleanNick;
      user.bio = cleanBio;
      if (avatarUrl) user.avatarUrl = avatarUrl;
      saveDb(db);
      return { ok: true, user: user };
    },

    getHotTags: function () {
      return HOT_TAGS.slice();
    },

    getPresetAvatars: function () {
      return PRESET_AVATARS.slice();
    },

    getFeedPosts: function (filters) {
      var db = loadDb();
      var f = filters || {};
      var tags = Array.isArray(f.tags) ? f.tags : [];
      var list = db.posts.filter(function (p) {
        if (p.isDeleted || p.status !== 'PUBLISHED' || p.visibility === 'PRIVATE') return false;
        if (f.authorId && p.authorId !== f.authorId) return false;
        for (var i = 0; i < tags.length; i += 1) {
          if ((p.tags || []).indexOf(tags[i]) === -1) return false;
        }
        if (!matchesDate(p.createdDate, f.datePreset || 'all', f.startDate, f.endDate)) return false;
        var author = getUserById(db, p.authorId);
        if (!matchesQuery(p, f.query, author ? author.nickname : '')) return false;
        return true;
      });
      return list.map(function (p) {
        return decoratePost(p, db, db.currentUserId);
      });
    },

    getMyPosts: function (statusFilter) {
      var db = loadDb();
      if (!db.currentUserId) return [];
      var st = statusFilter || 'ALL';
      return db.posts.filter(function (p) {
        if (p.authorId !== db.currentUserId) return false;
        if (st === 'ALL') return true;
        if (st === 'DELETED') return Boolean(p.isDeleted);
        if (p.isDeleted) return false;
        if (st === 'PRIVATE') return p.visibility === 'PRIVATE';
        if (st === 'APPEALING') return p.appealStatus === 'PENDING';
        return p.status === st;
      }).map(function (p) {
        return decoratePost(p, db, db.currentUserId);
      });
    },

    getPostDetail: function (postId) {
      var db = loadDb();
      var post = getPostById(db, postId);
      if (!post) return null;
      if (!isPostVisibleToViewer(post, db.currentUserId)) {
        return null;
      }
      return decoratePost(post, db, db.currentUserId);
    },

    getClassmates: function () {
      var db = loadDb();
      return db.users.map(function (u) {
        var userPosts = db.posts.filter(function (p) {
          return !p.isDeleted && p.status === 'PUBLISHED' && p.visibility !== 'PRIVATE' && p.authorId === u.id;
        });
        var sum = 0;
        var cnt = 0;
        var likes = 0;
        for (var i = 0; i < userPosts.length; i += 1) {
          likes += (userPosts[i].likes || []).length;
          var r = computeRating(userPosts[i].ratings);
          if (r.ratingCount > 0) {
            sum += r.avgRating * r.ratingCount;
            cnt += r.ratingCount;
          }
        }
        var followerCount = 0;
        var followingCount = 0;
        for (var f = 0; f < db.follows.length; f += 1) {
          if (db.follows[f].followeeId === u.id) followerCount += 1;
          if (db.follows[f].followerId === u.id) followingCount += 1;
        }
        return {
          id: u.id,
          nickname: u.nickname,
          studentNo: u.studentNo,
          circleName: u.circleName,
          bio: u.bio,
          avatarUrl: u.avatarUrl,
          postCount: userPosts.length,
          likeCount: likes,
          avgRatingText: cnt > 0 ? (sum / cnt).toFixed(1) : '暂无',
          followerCount: followerCount,
          followingCount: followingCount,
          isFollowing: hasFollowRecord(db, db.currentUserId, u.id)
        };
      });
    },

    getFollowCounts: function (userId) {
      var db = loadDb();
      var uid = userId || db.currentUserId;
      var followers = 0;
      var following = 0;
      for (var i = 0; i < db.follows.length; i += 1) {
        if (db.follows[i].followeeId === uid) followers += 1;
        if (db.follows[i].followerId === uid) following += 1;
      }
      return { followers: followers, following: following };
    },

    toggleFollow: function (targetUserId) {
      var db = loadDb();
      if (!db.currentUserId) return { ok: false, needAuth: true, message: '请先登录后再关注同学' };
      if (!targetUserId || targetUserId === db.currentUserId) {
        return { ok: false, message: '不能关注自己' };
      }
      var target = getUserById(db, targetUserId);
      if (!target) return { ok: false, message: '该用户不存在' };

      var idx = -1;
      for (var i = 0; i < db.follows.length; i += 1) {
        if (db.follows[i].followerId === db.currentUserId && db.follows[i].followeeId === targetUserId) {
          idx = i;
          break;
        }
      }
      var isFollowing = false;
      if (idx === -1) {
        db.follows.unshift({
          followerId: db.currentUserId,
          followeeId: targetUserId,
          createdAt: nowDateTimeStr()
        });
        isFollowing = true;
        pushNotification(db, {
          type: 'FOLLOW',
          actorId: db.currentUserId,
          targetUserId: targetUserId,
          snippet: '开始关注你了'
        });
      } else {
        db.follows.splice(idx, 1);
        isFollowing = false;
      }
      saveDb(db);
      var counts = Store.getFollowCounts(targetUserId);
      return {
        ok: true,
        isFollowing: isFollowing,
        followerCount: counts.followers,
        followingCount: counts.following
      };
    },

    getFollowList: function (userId, type) {
      var db = loadDb();
      var uid = userId || db.currentUserId;
      if (!uid) return [];
      var list = [];
      for (var i = 0; i < db.follows.length; i += 1) {
        var rec = db.follows[i];
        var peerId = '';
        if (type === 'following' && rec.followerId === uid) peerId = rec.followeeId;
        else if (type !== 'following' && rec.followeeId === uid) peerId = rec.followerId;
        if (!peerId) continue;
        var u = getUserById(db, peerId);
        if (!u) continue;
        list.push({
          id: u.id,
          nickname: u.nickname,
          circleName: u.circleName || '计算机 2024 级',
          bio: u.bio || '',
          avatarUrl: u.avatarUrl,
          createdAt: rec.createdAt,
          isFollowing: hasFollowRecord(db, db.currentUserId, u.id)
        });
      }
      return list;
    },

    toggleLike: function (postId) {
      var db = loadDb();
      if (!db.currentUserId) return { ok: false, needAuth: true, message: '请先登录后再点赞' };
      var post = getPostById(db, postId);
      if (!post || !isPostVisibleToViewer(post, db.currentUserId)) {
        return { ok: false, message: '动态不存在或不可操作' };
      }
      if (!Array.isArray(post.likes)) post.likes = [];
      var idx = post.likes.indexOf(db.currentUserId);
      if (idx === -1) {
        post.likes.push(db.currentUserId);
        pushNotification(db, {
          type: 'LIKE',
          actorId: db.currentUserId,
          targetUserId: post.authorId,
          postId: post.id,
          postTitle: post.title,
          snippet: '觉得这条动态很赞'
        });
      } else {
        post.likes.splice(idx, 1);
      }
      saveDb(db);
      return { ok: true, isLiked: idx === -1, likeCount: post.likes.length };
    },

    toggleFavorite: function (postId) {
      var db = loadDb();
      if (!db.currentUserId) return { ok: false, needAuth: true, message: '请先登录后再收藏' };
      var post = getPostById(db, postId);
      if (!post || !isPostVisibleToViewer(post, db.currentUserId)) {
        return { ok: false, message: '动态不存在或不可操作' };
      }
      if (!Array.isArray(post.favorites)) post.favorites = [];
      var idx = post.favorites.indexOf(db.currentUserId);
      if (idx === -1) {
        post.favorites.push(db.currentUserId);
        pushNotification(db, {
          type: 'FAVORITE',
          actorId: db.currentUserId,
          targetUserId: post.authorId,
          postId: post.id,
          postTitle: post.title,
          snippet: '收藏了你的校园动态'
        });
      } else {
        post.favorites.splice(idx, 1);
      }
      saveDb(db);
      return { ok: true, isFavorited: idx === -1, favoriteCount: post.favorites.length };
    },

    ratePost: function (postId, score) {
      var db = loadDb();
      if (!db.currentUserId) return { ok: false, needAuth: true, message: '请先登录后再评分' };
      var post = getPostById(db, postId);
      if (!post || !isPostVisibleToViewer(post, db.currentUserId)) {
        return { ok: false, message: '动态不存在或不可评分' };
      }
      var n = Number(score);
      if (!(n >= 1 && n <= 5)) return { ok: false, message: '请选择 1 到 5 星' };
      if (!post.ratings) post.ratings = {};
      post.ratings[db.currentUserId] = n;
      saveDb(db);
      return { ok: true, rating: computeRating(post.ratings, db.currentUserId) };
    },

    addComment: function (postId, content, replyTarget) {
      var db = loadDb();
      if (!db.currentUserId) return { ok: false, needAuth: true, message: '请先登录后再评论' };
      var post = getPostById(db, postId);
      if (!post || !isPostVisibleToViewer(post, db.currentUserId)) {
        return { ok: false, message: '动态不存在或不可评论' };
      }
      var clean = String(content || '').trim();
      if (!clean) return { ok: false, message: '请输入评论内容' };
      if (clean.length > 500) return { ok: false, message: '评论不能超过 500 字' };
      var sens = checkSensitive(clean);
      if (sens.blocks.length > 0) {
        return { ok: false, message: '评论包含不合规词汇（' + sens.blocks.join('、') + '），请修改后再发送' };
      }

      var timeStr = nowDateTimeStr();
      if (!Array.isArray(post.comments)) post.comments = [];

      if (replyTarget && replyTarget.parentId) {
        for (var i = 0; i < post.comments.length; i += 1) {
          if (post.comments[i].id === replyTarget.parentId) {
            if (!Array.isArray(post.comments[i].replies)) post.comments[i].replies = [];
            post.comments[i].replies.push({
              id: nextId('r'),
              authorId: db.currentUserId,
              replyToUserId: replyTarget.userId || null,
              replyToNickname: replyTarget.nickname || '',
              content: clean,
              createdAt: timeStr
            });
            if (replyTarget.userId && replyTarget.userId !== db.currentUserId) {
              pushNotification(db, {
                type: 'REPLY',
                actorId: db.currentUserId,
                targetUserId: replyTarget.userId,
                postId: post.id,
                postTitle: post.title,
                snippet: clean
              });
            }
            if (post.authorId !== db.currentUserId && post.authorId !== replyTarget.userId) {
              pushNotification(db, {
                type: 'COMMENT',
                actorId: db.currentUserId,
                targetUserId: post.authorId,
                postId: post.id,
                postTitle: post.title,
                snippet: clean
              });
            }
            saveDb(db);
            return { ok: true, post: decoratePost(post, db, db.currentUserId) };
          }
        }
      }

      post.comments.push({
        id: nextId('c'),
        authorId: db.currentUserId,
        content: clean,
        createdAt: timeStr,
        replies: []
      });
      pushNotification(db, {
        type: 'COMMENT',
        actorId: db.currentUserId,
        targetUserId: post.authorId,
        postId: post.id,
        postTitle: post.title,
        snippet: clean
      });
      saveDb(db);
      return { ok: true, post: decoratePost(post, db, db.currentUserId) };
    },

    getMyInteractions: function (type) {
      var db = loadDb();
      var uid = db.currentUserId;
      if (!uid) return [];
      var kind = type || 'liked';
      var out = [];

      for (var i = 0; i < db.posts.length; i += 1) {
        var p = db.posts[i];
        if (p.isDeleted) continue;
        if (p.visibility === 'PRIVATE' && p.authorId !== uid) continue;
        if (p.status !== 'PUBLISHED' && p.authorId !== uid) continue;

        if (kind === 'liked') {
          if ((p.likes || []).indexOf(uid) !== -1) {
            out.push(decoratePost(p, db, uid));
          }
        } else if (kind === 'favorited') {
          if ((p.favorites || []).indexOf(uid) !== -1) {
            out.push(decoratePost(p, db, uid));
          }
        } else if (kind === 'commented') {
          var latestCmt = '';
          var latestAt = '';
          var comments = p.comments || [];
          for (var c = 0; c < comments.length; c += 1) {
            if (comments[c].authorId === uid) {
              if (!latestAt || comments[c].createdAt >= latestAt) {
                latestAt = comments[c].createdAt;
                latestCmt = comments[c].content;
              }
            }
            var reps = comments[c].replies || [];
            for (var r = 0; r < reps.length; r += 1) {
              if (reps[r].authorId === uid) {
                if (!latestAt || reps[r].createdAt >= latestAt) {
                  latestAt = reps[r].createdAt;
                  latestCmt = reps[r].content;
                }
              }
            }
          }
          if (latestCmt) {
            var dto = decoratePost(p, db, uid);
            dto.myLatestComment = latestCmt;
            dto.myCommentedAt = latestAt;
            out.push(dto);
          }
        }
      }
      return out;
    },

    savePost: function (payload, editId) {
      var db = loadDb();
      if (!db.currentUserId) return { ok: false, needAuth: true, message: '请先登录' };
      var p = payload || {};
      var title = String(p.title || '').trim();
      var content = String(p.content || '').trim();
      var tags = Array.isArray(p.tags) ? p.tags.slice(0, 5) : [];
      var mediaType = p.mediaType || 'TEXT';
      var images = Array.isArray(p.images) ? p.images.slice(0, 9) : [];
      var video = p.video || null;

      if (!title) return { ok: false, message: '请填写动态标题（最多 40 字）' };
      if (title.length > 40) return { ok: false, message: '动态标题不能超过 40 字' };
      if (!content && images.length === 0 && !video) {
        return { ok: false, message: '请填写动态正文或添加图片/视频' };
      }

      var sens = checkSensitive(title + ' ' + content + ' ' + tags.join(' '));
      if (sens.blocks.length > 0) {
        return { ok: false, message: '内容包含不合规词汇（' + sens.blocks.join('、') + '），请修改后再发布' };
      }

      var status = sens.reviews.length > 0 ? 'PENDING_REVIEW' : 'PUBLISHED';
      var reviewNote = sens.reviews.length > 0
        ? '内容包含待核查提示（' + sens.reviews.join('、') + '），已提交管理员人工复核。'
        : '';

      if (editId) {
        var existing = getPostById(db, editId);
        if (!existing || existing.authorId !== db.currentUserId) {
          return { ok: false, message: '只能编辑自己发布的动态' };
        }
        var nowEdit = new Date();
        existing.title = title;
        existing.content = content;
        existing.tags = tags;
        existing.mediaType = mediaType;
        existing.images = images;
        existing.video = video;
        existing.editedAt = pad2(nowEdit.getMonth() + 1) + '-' + pad2(nowEdit.getDate()) + ' ' + pad2(nowEdit.getHours()) + ':' + pad2(nowEdit.getMinutes());
        existing.status = status;
        existing.reviewNote = reviewNote;
        // Preserve existing visibility on edit unless explicitly overridden
        if (p.visibility === 'PUBLIC' || p.visibility === 'PRIVATE') {
          existing.visibility = p.visibility;
        }
        saveDb(db);
        return { ok: true, post: decoratePost(existing, db, db.currentUserId) };
      }

      var now = new Date();
      var created = {
        id: nextId('p'),
        authorId: db.currentUserId,
        createdDate: getOffsetDateStr(0),
        createdTime: pad2(now.getHours()) + ':' + pad2(now.getMinutes()),
        editedAt: null,
        mediaType: mediaType,
        aspectRatio: mediaType === 'VIDEO' ? '16:9' : (images.length ? '3:4' : '1:1'),
        images: images,
        video: video,
        title: title,
        content: content,
        summary: content.length >= 70 ? ('要点：' + content.replace(/\s+/g, ' ').slice(0, 36) + '…') : '',
        tags: tags,
        likes: [],
        favorites: [],
        ratings: {},
        comments: [],
        visibility: p.visibility === 'PRIVATE' ? 'PRIVATE' : 'PUBLIC',
        status: status,
        reviewNote: reviewNote,
        appealStatus: 'NONE',
        appealReason: '',
        appealReply: '',
        appealCount: 0,
        isDeleted: false,
        deletedAt: null
      };
      db.posts.unshift(created);
      saveDb(db);
      return { ok: true, post: decoratePost(created, db, db.currentUserId) };
    },

    setPostVisibility: function (postId, visibility) {
      var db = loadDb();
      if (!db.currentUserId) return { ok: false, needAuth: true, message: '请先登录' };
      var post = getPostById(db, postId);
      if (!post || post.authorId !== db.currentUserId) {
        return { ok: false, message: '无权修改该动态可见范围' };
      }
      if (post.isDeleted || post.status === 'REJECTED') {
        return { ok: false, message: '已删除或未通过审核的动态无法切换为公开' };
      }
      var nextVis = visibility === 'PRIVATE' ? 'PRIVATE' : 'PUBLIC';
      post.visibility = nextVis;
      saveDb(db);
      return { ok: true, post: decoratePost(post, db, db.currentUserId) };
    },

    deletePost: function (postId) {
      var db = loadDb();
      var post = getPostById(db, postId);
      if (!post || post.authorId !== db.currentUserId) {
        return { ok: false, message: '无权删除此动态' };
      }
      post.isDeleted = true;
      post.deletedAt = nowDateTimeStr();
      saveDb(db);
      return { ok: true };
    },

    restorePost: function (postId) {
      var db = loadDb();
      if (!db.currentUserId) return { ok: false, needAuth: true, message: '请先登录' };
      var post = getPostById(db, postId);
      if (!post || post.authorId !== db.currentUserId || !post.isDeleted) {
        return { ok: false, message: '未找到可恢复的动态' };
      }
      post.isDeleted = false;
      post.deletedAt = null;
      saveDb(db);
      return { ok: true, post: decoratePost(post, db, db.currentUserId) };
    },

    getDrafts: function () {
      var db = loadDb();
      if (!db.currentUserId) return [];
      return db.drafts.filter(function (d) {
        return d.authorId === db.currentUserId;
      }).map(function (d) {
        return Object.assign({}, d, {
          images: (d.images || []).slice(),
          tags: (d.tags || []).slice(),
          video: d.video ? Object.assign({}, d.video) : null
        });
      });
    },

    getDraftById: function (draftId) {
      var db = loadDb();
      if (!db.currentUserId) return null;
      var d = getDraftById(db, draftId);
      if (!d || d.authorId !== db.currentUserId) return null;
      return Object.assign({}, d, {
        images: (d.images || []).slice(),
        tags: (d.tags || []).slice(),
        video: d.video ? Object.assign({}, d.video) : null
      });
    },

    saveDraft: function (payload, draftId) {
      var db = loadDb();
      if (!db.currentUserId) return { ok: false, needAuth: true, message: '请先登录后再保存草稿' };
      var p = payload || {};
      var title = String(p.title || '').trim().slice(0, 40);
      var content = String(p.content || '').trim().slice(0, 1000);
      var mediaType = p.mediaType || 'TEXT';
      var images = Array.isArray(p.images) ? p.images.slice(0, 9) : [];
      var video = p.video || null;
      var tags = Array.isArray(p.tags) ? p.tags.slice(0, 5) : [];

      if (!title && !content && images.length === 0 && !video) {
        return { ok: false, message: '请至少填写标题、正文或添加图片视频后再存草稿' };
      }

      if (draftId) {
        var existing = getDraftById(db, draftId);
        if (existing && existing.authorId === db.currentUserId) {
          existing.title = title;
          existing.content = content;
          existing.mediaType = mediaType;
          existing.images = images;
          existing.video = video;
          existing.aspectRatio = mediaType === 'VIDEO' ? '16:9' : (images.length ? '3:4' : '1:1');
          existing.tags = tags;
          existing.updatedAt = nowDateTimeStr();
          saveDb(db);
          return { ok: true, draft: existing };
        }
      }

      var created = {
        id: nextId('draft'),
        authorId: db.currentUserId,
        title: title,
        content: content,
        mediaType: mediaType,
        images: images,
        video: video,
        aspectRatio: mediaType === 'VIDEO' ? '16:9' : (images.length ? '3:4' : '1:1'),
        tags: tags,
        updatedAt: nowDateTimeStr()
      };
      db.drafts.unshift(created);
      saveDb(db);
      return { ok: true, draft: created };
    },

    deleteDraft: function (draftId) {
      var db = loadDb();
      if (!db.currentUserId) return { ok: false, needAuth: true, message: '请先登录' };
      for (var i = 0; i < db.drafts.length; i += 1) {
        if (db.drafts[i].id === draftId && db.drafts[i].authorId === db.currentUserId) {
          db.drafts.splice(i, 1);
          saveDb(db);
          return { ok: true };
        }
      }
      return { ok: false, message: '草稿不存在' };
    },

    publishDraft: function (draftId, overridePayload) {
      var db = loadDb();
      if (!db.currentUserId) return { ok: false, needAuth: true, message: '请先登录' };
      var d = getDraftById(db, draftId);
      if (!d || d.authorId !== db.currentUserId) {
        return { ok: false, message: '草稿不存在' };
      }
      var payload = overridePayload || {
        title: d.title,
        content: d.content,
        mediaType: d.mediaType,
        images: d.images,
        video: d.video,
        tags: d.tags
      };
      var res = Store.savePost(payload, '');
      if (!res.ok) return res;
      var latestDb = loadDb();
      for (var i = 0; i < latestDb.drafts.length; i += 1) {
        if (latestDb.drafts[i].id === draftId) {
          latestDb.drafts.splice(i, 1);
          break;
        }
      }
      saveDb(latestDb);
      return res;
    },

    appealPost: function (postId, reason) {
      var db = loadDb();
      var post = getPostById(db, postId);
      if (!post || post.authorId !== db.currentUserId) {
        return { ok: false, message: '无权申诉此动态' };
      }
      var clean = String(reason || '').trim();
      if (clean.length < 10) return { ok: false, message: '申诉说明至少填写 10 个字' };
      if (clean.length > 300) return { ok: false, message: '申诉说明不能超过 300 个字' };
      post.appealStatus = 'PENDING';
      post.appealReason = clean;
      post.appealCount = (post.appealCount || 0) + 1;
      saveDb(db);
      return { ok: true };
    },

    getUnreadSummary: function () {
      var db = loadDb();
      var uid = db.currentUserId;
      if (!uid) return { notificationUnread: 0, dmUnread: 0, totalUnread: 0 };
      var notifUnread = 0;
      for (var i = 0; i < db.notifications.length; i += 1) {
        if (db.notifications[i].targetUserId === uid && !db.notifications[i].isRead) {
          notifUnread += 1;
        }
      }
      var dmUnread = 0;
      for (var j = 0; j < db.directMessages.length; j += 1) {
        if (db.directMessages[j].receiverId === uid && !db.directMessages[j].isRead) {
          dmUnread += 1;
        }
      }
      return {
        notificationUnread: notifUnread,
        dmUnread: dmUnread,
        totalUnread: notifUnread + dmUnread
      };
    },

    getNotifications: function (typeFilter) {
      var db = loadDb();
      var uid = db.currentUserId;
      if (!uid) return [];
      var filter = typeFilter || 'ALL';
      return db.notifications.filter(function (n) {
        if (n.targetUserId !== uid) return false;
        if (filter === 'FOLLOW') return n.type === 'FOLLOW';
        if (filter === 'INTERACT') return n.type !== 'FOLLOW';
        return true;
      }).map(function (n) {
        var actor = getUserById(db, n.actorId) || {
          id: n.actorId,
          nickname: '校园同学',
          avatarUrl: PRESET_AVATARS[0].dataUri
        };
        return {
          id: n.id,
          type: n.type,
          actorId: n.actorId,
          actorNickname: actor.nickname,
          actorAvatarUrl: actor.avatarUrl,
          postId: n.postId || null,
          postTitle: n.postTitle || '',
          snippet: n.snippet || '',
          isRead: Boolean(n.isRead),
          createdAt: n.createdAt
        };
      });
    },

    markAllNotificationsRead: function () {
      var db = loadDb();
      var uid = db.currentUserId;
      if (!uid) return { ok: false, needAuth: true };
      for (var i = 0; i < db.notifications.length; i += 1) {
        if (db.notifications[i].targetUserId === uid) {
          db.notifications[i].isRead = true;
        }
      }
      for (var j = 0; j < db.directMessages.length; j += 1) {
        if (db.directMessages[j].receiverId === uid) {
          db.directMessages[j].isRead = true;
        }
      }
      saveDb(db);
      return { ok: true };
    },

    markNotificationRead: function (id) {
      var db = loadDb();
      var uid = db.currentUserId;
      if (!uid) return;
      for (var i = 0; i < db.notifications.length; i += 1) {
        if (db.notifications[i].id === id && db.notifications[i].targetUserId === uid) {
          db.notifications[i].isRead = true;
          saveDb(db);
          break;
        }
      }
    },

    getConversations: function () {
      var db = loadDb();
      var uid = db.currentUserId;
      if (!uid) return [];
      var peers = {};
      for (var i = 0; i < db.directMessages.length; i += 1) {
        var m = db.directMessages[i];
        if (m.senderId === uid) peers[m.receiverId] = true;
        else if (m.receiverId === uid) peers[m.senderId] = true;
      }
      var threads = [];
      Object.keys(peers).forEach(function (pid) {
        var dto = buildThreadDto(db, uid, pid);
        if (dto) threads.push(dto);
      });
      threads.sort(function (a, b) {
        return a.updatedAt > b.updatedAt ? -1 : (a.updatedAt < b.updatedAt ? 1 : 0);
      });
      return threads;
    },

    getConversationMessages: function (peerId) {
      var db = loadDb();
      var uid = db.currentUserId;
      if (!uid) return { ok: false, needAuth: true, message: '请先登录' };
      if (!peerId || peerId === uid) {
        return { ok: false, status: 400, message: '不能给自己发送私信' };
      }
      var peer = getUserById(db, peerId);
      if (!peer) {
        return { ok: false, status: 404, message: '对方用户不存在' };
      }
      var tid = makeThreadId(uid, peerId);
      var changed = false;
      var msgs = [];
      for (var i = 0; i < db.directMessages.length; i += 1) {
        var m = db.directMessages[i];
        if (m.threadId === tid) {
          if (m.receiverId === uid && !m.isRead) {
            m.isRead = true;
            changed = true;
          }
          msgs.push(Object.assign({}, m));
        }
      }
      if (changed) saveDb(db);
      msgs.sort(function (a, b) {
        return a.createdAt < b.createdAt ? -1 : (a.createdAt > b.createdAt ? 1 : 0);
      });
      return {
        ok: true,
        peer: {
          id: peer.id,
          nickname: peer.nickname,
          avatarUrl: peer.avatarUrl,
          circleName: peer.circleName || '计算机 2024 级',
          isFollowing: hasFollowRecord(db, uid, peer.id)
        },
        messages: msgs
      };
    },

    sendDirectMessage: function (peerId, content) {
      var db = loadDb();
      var uid = db.currentUserId;
      if (!uid) return { ok: false, needAuth: true, message: '请先登录后再发送私信' };
      if (!peerId || peerId === uid) {
        return { ok: false, status: 400, message: '不能给自己发送私信' };
      }
      var peer = getUserById(db, peerId);
      if (!peer) {
        return { ok: false, status: 404, message: '对方用户不存在' };
      }
      var clean = String(content || '').trim();
      if (!clean) return { ok: false, message: '请输入私信内容' };
      if (clean.length > 500) return { ok: false, message: '私信不能超过 500 字' };
      var sens = checkSensitive(clean);
      if (sens.blocks.length > 0) {
        return { ok: false, message: '私信包含不合规词汇（' + sens.blocks.join('、') + '），请修改后再发送' };
      }

      var tid = makeThreadId(uid, peerId);
      var msg = {
        id: nextId('msg'),
        threadId: tid,
        senderId: uid,
        receiverId: peerId,
        content: clean,
        createdAt: nowDateTimeStr(),
        isRead: false
      };
      db.directMessages.push(msg);
      saveDb(db);
      return {
        ok: true,
        message: Object.assign({}, msg),
        thread: buildThreadDto(db, uid, peerId)
      };
    },

    aiPolish: function (title, content, tone) {
      var cleanTitle = String(title || '').trim();
      var cleanBody = String(content || '').trim();
      if (!cleanBody && !cleanTitle) {
        return { ok: false, message: '请先输入标题或简单描述，再使用 AI 润色' };
      }
      var base = cleanBody || cleanTitle;
      if (tone === 'minimal') {
        return {
          ok: true,
          title: cleanTitle || (base.slice(0, 18) + (base.length > 18 ? '…' : '')),
          content: '记录此刻：' + base + '。条理清晰，把这段校园日常稳稳留存下来。',
          note: '已按「简约」语气润色，可对比后一键采纳'
        };
      }
      return {
        ok: true,
        title: cleanTitle || (base.slice(0, 18) + (base.length > 18 ? '…' : '')),
        content: base + ' 整个氛围感特别在线，欢迎路过的同学一起来评论区聊聊感受～',
        note: '已按「轻松」语气润色，可对比后一键采纳'
      };
    },

    aiSuggestTags: function (title, content, mediaType) {
      var txt = (String(title || '') + ' ' + String(content || '')).trim();
      if (!txt && mediaType === 'TEXT') {
        return { ok: false, message: '请先填写标题、正文或添加图片视频' };
      }
      var picked = [];
      function push(t) {
        if (picked.indexOf(t) === -1 && picked.length < 4) picked.push(t);
      }
      if (/图书馆|自习|复习|高数|笔记|学习|课程|书/.test(txt)) push('#学习打卡');
      if (/食堂|美食|面|火锅|烤肉|吃|奶茶|聚餐/.test(txt)) push('#校园美食');
      if (/夜跑|操场|跑步|田径|运动/.test(txt)) push('#操场夜跑');
      if (/歌手|彩排|演出|社团|团建|班级/.test(txt)) push('#班级活动');
      if (/银杏|晚霞|落日|拍照|风景|摄影/.test(txt) || mediaType === 'IMAGE') push('#摄影打卡');
      push('#校园生活');
      return { ok: true, tags: picked };
    },

    aiPrecheck: function (title, content, tags) {
      var full = String(title || '') + ' ' + String(content || '') + ' ' + (tags || []).join(' ');
      var sens = checkSensitive(full);
      if (sens.blocks.length > 0) {
        return {
          level: 'block',
          title: '暂不符合发布规范',
          desc: '检测到不合规词汇（' + sens.blocks.join('、') + '），请修改后再提交。'
        };
      }
      if (sens.reviews.length > 0) {
        return {
          level: 'warn',
          title: '发布后将进入人工复核',
          desc: '内容包含敏感提示词（' + sens.reviews.join('、') + '），提交后将由管理员核验后展示。'
        };
      }
      return {
        level: 'pass',
        title: '内容检测通过',
        desc: '标题、正文与标签均符合社区规范，可直接发布。'
      };
    }
  };

  global.CampusStore = Store;
})(window);
