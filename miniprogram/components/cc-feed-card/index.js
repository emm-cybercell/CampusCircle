'use strict';

var format = require('../../utils/format');

function resolveRatioClass(ratio) {
  if (ratio === '1:1') return 'ratio-1-1';
  if (ratio === '4:3' || ratio === '16:9') return 'ratio-4-3';
  if (ratio === '4:5') return 'ratio-4-5';
  return 'ratio-3-4';
}

function hashThemeIndex(post) {
  var theme = post && post.editorialTheme;
  if (typeof theme === 'number') {
    return Math.abs(theme) % 3;
  }
  if (theme === 'indigo') return 1;
  if (theme === 'mint' || theme === 'emerald') return 2;
  if (theme === 'rose') return 0;
  var idStr = String((post && post.id) || '0');
  var sum = 0;
  for (var i = 0; i < idStr.length; i += 1) {
    sum += idStr.charCodeAt(i);
  }
  return sum % 3;
}

var componentConfig = {
  options: {
    styleIsolation: 'apply-shared'
  },

  properties: {
    post: {
      type: Object,
      value: {}
    },
    showRateTrigger: {
      type: Boolean,
      value: true
    },
    isDark: {
      type: Boolean,
      value: false
    }
  },

  data: {
    imageLoaded: false,
    isLikePopping: false,
    editorialThemeIndex: 0,
    normalizedType: 'image',
    ratioClass: 'ratio-3-4',
    displayCover: '',
    mediaBadgeText: '',
    transcodeLabel: '',
    transcodeTone: 'warn',
    firstTag: '',
    displayTitle: '',
    excerptText: '',
    authorName: '',
    authorAvatar: '',
    hasRating: false,
    ratingLabel: '评分'
  },

  lifetimes: {
    attached: function () {
      this.syncPostView();
    }
  },

  observers: {
    'post': function () {
      this.syncPostView();
    }
  },

  methods: {
    syncPostView: function () {
      var p = this.data.post || {};
      var rawType = String(p.mediaType || 'TEXT').toLowerCase();
      var normalizedType = rawType === 'images' || rawType === 'image'
        ? 'image'
        : (rawType === 'video' ? 'video' : 'text');

      var images = Array.isArray(p.images) ? p.images : [];
      var imagesCount = p.imagesCount !== undefined ? Number(p.imagesCount) : images.length;
      var video = p.video || null;
      var transcodeStatus = String(
        p.transcodeStatus || (video && (video.transcodeStatus || video.status)) || 'READY'
      ).toUpperCase();
      if (transcodeStatus === 'TRANSCODING') transcodeStatus = 'PROCESSING';

      var displayCover = '';
      if (normalizedType === 'image') {
        displayCover = p.coverUrl || images[0] || '';
      } else if (normalizedType === 'video') {
        displayCover = p.coverUrl || (video && (video.posterUrl || video.posterUri || video.thumbUrl)) || '';
      }

      var mediaBadgeText = '';
      if (normalizedType === 'image' && imagesCount > 1) {
        mediaBadgeText = '1/' + imagesCount;
      } else if (normalizedType === 'video' && transcodeStatus === 'READY') {
        var dur = (video && (video.durationSec !== undefined ? video.durationSec : video.duration)) || 0;
        mediaBadgeText = '▶ ' + format.formatDuration(dur);
      }

      var transcodeLabel = '';
      var transcodeTone = 'warn';
      if (normalizedType === 'video' && transcodeStatus !== 'READY') {
        if (transcodeStatus === 'FAILED') {
          transcodeLabel = '转码失败 · 点此重试';
          transcodeTone = 'error';
        } else {
          transcodeLabel = '转码中 · 5-15s';
          transcodeTone = 'warn';
        }
      }

      var tags = Array.isArray(p.tags) ? p.tags : [];
      var ratingCount = Number(p.ratingCount) || 0;
      var avgRating = Number(p.avgRating) || 0;
      var hasRating = ratingCount > 0 && avgRating > 0;
      var cleanContent = String(p.content || '').trim();
      var displayTitle = String(p.title || '').trim() || cleanContent.replace(/\s+/g, ' ').slice(0, 22) || '校园动态';

      this.setData({
        editorialThemeIndex: hashThemeIndex(p),
        normalizedType: normalizedType,
        ratioClass: resolveRatioClass(p.aspectRatio),
        displayCover: displayCover,
        mediaBadgeText: mediaBadgeText,
        transcodeLabel: transcodeLabel,
        transcodeTone: transcodeTone,
        firstTag: tags[0] || '',
        displayTitle: displayTitle,
        excerptText: cleanContent,
        authorName: p.authorNickname || p.authorName || '同学',
        authorAvatar: p.authorAvatarUrl || p.authorAvatar || '',
        hasRating: hasRating,
        ratingLabel: hasRating ? avgRating.toFixed(1) : '评分'
      });
    },

    onImageLoad: function () {
      this.setData({ imageLoaded: true });
    },

    onImageError: function () {
      this.setData({ imageLoaded: true });
    },

    onCardTap: function () {
      var p = this.data.post || {};
      this.triggerEvent('cardTap', { postId: p.id, post: p });
    },

    onAuthorTap: function () {
      var p = this.data.post || {};
      this.triggerEvent('authorTap', { authorId: p.authorId, post: p });
    },

    onRateTap: function () {
      var p = this.data.post || {};
      this.triggerEvent('rateTap', { postId: p.id, post: p });
    },

    onLikeTap: function () {
      var self = this;
      var p = this.data.post || {};
      this.setData({ isLikePopping: true });
      var t = setTimeout(function () {
        self.setData({ isLikePopping: false });
      }, 260);
      if (t && typeof t.unref === 'function') {
        t.unref();
      }
      this.triggerEvent('likeTap', { postId: p.id, post: p });
    }
  }
};

if (typeof Component === 'function') {
  Component(componentConfig);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = componentConfig;
}
