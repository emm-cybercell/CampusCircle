'use strict';

var env = require('../../config/env');
var api = require('../../services/api');
var auth = require('../../utils/auth');
var format = require('../../utils/format');
var theme = require('../../utils/theme');
var validator = require('../../utils/validator');

function getSafeApp() {
  return typeof getApp === 'function' ? getApp() : null;
}

function countAllComments(list) {
  var total = 0;
  var arr = Array.isArray(list) ? list : [];
  for (var i = 0; i < arr.length; i += 1) {
    total += 1;
    if (Array.isArray(arr[i].replies)) {
      total += arr[i].replies.length;
    }
  }
  return total;
}

var pageConfig = {
  data: {
    isDark: false,
    postId: '',
    loading: true,
    errorMsg: '',
    post: null,
    normalizedType: 'text',
    videoUrl: '',
    videoPoster: '',
    videoDurationText: '00:00',
    transcodeStatus: 'READY',
    currentSlide: 0,
    aiSummaryExpanded: true,
    avgRatingText: '暂无评分',
    riskScoreText: '0.00',
    commentCount: 0,
    authorInitial: '同',
    isOwner: false,
    isFollowingAuthor: false,
    isFavorited: false,
    favoriteCount: 0,
    isMockMode: true,
    showRateSheet: false,
    commentInput: '',
    commentError: '',
    submittingComment: false,
    replyTarget: null
  },

  onLoad: function (options) {
    var opts = options || {};
    var id = opts.id || opts.postId || '';
    this.setData({ postId: id });
    theme.applyPageTheme(this);
  },

  onShow: function () {
    var app = getSafeApp();
    if (app && typeof app.ensureAuth === 'function') {
      var res = app.ensureAuth();
      if (!res.ok) return;
    }
    theme.applyPageTheme(this);
    this.loadDetail();
  },

  applyPostData: function (post) {
    var p = post || {};
    var rawType = String(p.mediaType || 'TEXT').toLowerCase();
    var normalizedType = (rawType === 'image' || rawType === 'images')
      ? 'image'
      : (rawType === 'video' ? 'video' : 'text');
    var video = p.video || null;
    var transcodeStatus = String(
      p.transcodeStatus || (video && (video.transcodeStatus || video.status)) || 'READY'
    ).toUpperCase();
    if (transcodeStatus === 'TRANSCODING') transcodeStatus = 'PROCESSING';

    var videoUrl = (video && video.url) || '';
    var videoPoster = p.coverUrl || (video && (video.posterUri || video.posterUrl || video.thumbUrl)) || '';
    var dur = (video && (video.durationSec !== undefined ? video.durationSec : video.duration)) || 0;
    var ratingCount = Number(p.ratingCount) || 0;
    var avgRating = Number(p.avgRating) || 0;
    var curUser = auth.getCurrentUser();
    var nickname = String(p.authorNickname || '同学');

    var isOwner = Boolean(curUser && p.authorId === curUser.id);
    this.setData({
      post: p,
      normalizedType: normalizedType,
      videoUrl: videoUrl,
      videoPoster: videoPoster,
      videoDurationText: format.formatDuration(dur),
      transcodeStatus: transcodeStatus,
      avgRatingText: ratingCount > 0 && avgRating > 0 ? ('均分 ' + avgRating.toFixed(1)) : '暂无评分',
      riskScoreText: Number(p.riskScore || 0).toFixed(2),
      commentCount: p.commentCount !== undefined ? Number(p.commentCount) : countAllComments(p.comments),
      authorInitial: nickname.slice(0, 1) || '同',
      isOwner: isOwner,
      isFavorited: Boolean(p.isFavorited),
      favoriteCount: Number(p.favoriteCount) || 0,
      isMockMode: env.isMockMode()
    });
  },

  loadDetail: function () {
    var self = this;
    var id = this.data.postId;
    if (!id) {
      this.setData({ loading: false, errorMsg: '缺少动态 ID 参数' });
      return Promise.resolve(null);
    }
    this.setData({ loading: true, errorMsg: '' });
    return api.getPostDetail(id).then(function (post) {
      self.setData({ loading: false });
      self.applyPostData(post);
      if (post && post.authorId && !self.data.isOwner && typeof api.getClassmateDetail === 'function') {
        api.getClassmateDetail(post.authorId, { page: 1, size: 1 }).then(function (prof) {
          if (prof && prof.author) {
            self.setData({ isFollowingAuthor: Boolean(prof.author.isFollowing) });
          }
        }).catch(function () {});
      }
      return post;
    }).catch(function (err) {
      self.setData({
        loading: false,
        errorMsg: (err && err.message) || '动态不存在或无权查看'
      });
      return null;
    });
  },

  onSwiperChange: function (e) {
    var cur = (e && e.detail && Number(e.detail.current)) || 0;
    this.setData({ currentSlide: cur });
  },

  onPreviewImage: function (e) {
    var images = (this.data.post && this.data.post.images) || [];
    if (images.length === 0) return;
    var idx = Number(e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.index) || 0;
    if (typeof wx !== 'undefined' && typeof wx.previewImage === 'function') {
      wx.previewImage({
        current: images[idx] || images[0],
        urls: images
      });
    }
  },

  onToggleVideoPlay: function () {
    this.setData({ isPlayingVideo: !this.data.isPlayingVideo });
  },

  onDemoCompleteTranscode: function () {
    var self = this;
    if (!this.data.post) return Promise.resolve();
    return api.demoAdvanceTranscode(this.data.post.id, 'READY').then(function () {
      return self.loadDetail();
    });
  },

  onDemoRetryTranscode: function () {
    var self = this;
    if (!this.data.post) return Promise.resolve();
    return api.demoAdvanceTranscode(this.data.post.id, 'READY').then(function () {
      return self.loadDetail();
    });
  },

  onToggleAiSummary: function () {
    this.setData({ aiSummaryExpanded: !this.data.aiSummaryExpanded });
  },

  onAuthorTap: function () {
    var authorId = this.data.post && this.data.post.authorId;
    if (!authorId) return;
    if (typeof wx !== 'undefined' && typeof wx.navigateTo === 'function') {
      wx.navigateTo({ url: '/pages/classmate/index?authorId=' + encodeURIComponent(authorId) });
    }
  },

  onToggleFollowAuthor: function () {
    var self = this;
    var post = this.data.post;
    if (!post || !post.authorId || this.data.isOwner) return Promise.resolve();
    var currently = Boolean(this.data.isFollowingAuthor);
    var req = currently ? api.unfollowUser(post.authorId) : api.followUser(post.authorId);
    return req.then(function (res) {
      var next = res ? Boolean(res.isFollowing) : !currently;
      self.setData({ isFollowingAuthor: next });
      if (typeof wx !== 'undefined' && typeof wx.showToast === 'function') {
        wx.showToast({ title: next ? '已关注' : '已取消关注', icon: 'success' });
      }
      return res;
    }).catch(function (err) {
      if (typeof wx !== 'undefined' && typeof wx.showToast === 'function') {
        wx.showToast({ title: (err && err.message) || '操作失败', icon: 'none' });
      }
    });
  },

  onOpenDm: function () {
    var post = this.data.post;
    if (!post || !post.authorId || this.data.isOwner) return;
    if (typeof wx !== 'undefined' && typeof wx.navigateTo === 'function') {
      wx.navigateTo({ url: '/pages/chat/index?peerId=' + encodeURIComponent(post.authorId) });
    }
  },

  onToggleFavorite: function () {
    var self = this;
    var post = this.data.post;
    if (!post) return Promise.resolve();
    var prevFavorited = !!post.isFavorited;
    var prevFavCount = Number(post.favoriteCount || 0);
    var nextFav = !prevFavorited;
    var nextCount = Math.max(0, prevFavCount + (nextFav ? 1 : -1));
    this.setData({
      'post.isFavorited': nextFav,
      'post.favoriteCount': nextCount,
      isFavorited: nextFav,
      favoriteCount: nextCount
    });
    var app = getSafeApp();
    if (app && app.globalData) {
      app.globalData.feedNeedsRefresh = true;
    }

    var req = nextFav ? api.favoritePost(post.id) : api.unfavoritePost(post.id);
    return req.then(function (res) {
      if (res) {
        self.setData({
          'post.isFavorited': Boolean(res.isFavorited),
          'post.favoriteCount': Number(res.favoriteCount) || 0,
          isFavorited: Boolean(res.isFavorited),
          favoriteCount: Number(res.favoriteCount) || 0
        });
      }
      return res;
    }).catch(function () {
      self.setData({
        'post.isFavorited': prevFavorited,
        'post.favoriteCount': prevFavCount,
        isFavorited: prevFavorited,
        favoriteCount: prevFavCount
      });
    });
  },

  onToggleLike: function () {
    var self = this;
    var post = this.data.post;
    if (!post) return Promise.resolve();
    var prevLiked = !!post.isLiked;
    var prevLikeCount = Number(post.likeCount || 0);
    var nextLiked = !prevLiked;
    var nextCount = Math.max(0, prevLikeCount + (nextLiked ? 1 : -1));
    this.setData({
      'post.isLiked': nextLiked,
      'post.likeCount': nextCount
    });
    var app = getSafeApp();
    if (app && app.globalData) {
      app.globalData.feedNeedsRefresh = true;
    }

    var req = nextLiked ? api.likePost(post.id) : api.unlikePost(post.id);
    return req.then(function (res) {
      if (res) {
        self.setData({
          'post.isLiked': Boolean(res.isLiked),
          'post.likeCount': Number(res.likeCount) || 0
        });
      }
      return res;
    }).catch(function () {
      self.setData({
        'post.isLiked': prevLiked,
        'post.likeCount': prevLikeCount
      });
    });
  },

  onOpenRateSheet: function () {
    if (!this.data.post) return;
    this.setData({ showRateSheet: true });
  },

  onCloseRateSheet: function () {
    this.setData({ showRateSheet: false });
  },

  onConfirmRate: function (e) {
    var self = this;
    var score = Number(e && e.detail && e.detail.score) || 0;
    if (!this.data.post || score < 1) return Promise.resolve();
    return api.ratePost(this.data.post.id, score).then(function (res) {
      var updated = Object.assign({}, self.data.post, {
        avgRating: res.avgRating,
        ratingCount: res.ratingCount,
        myScore: res.myScore
      });
      self.setData({ showRateSheet: false });
      self.applyPostData(updated);
      var app = getSafeApp();
      if (app && app.globalData) {
        app.globalData.feedNeedsRefresh = true;
      }
      if (typeof wx !== 'undefined' && typeof wx.showToast === 'function') {
        wx.showToast({ title: '评分已保存', icon: 'success' });
      }
      return res;
    }).catch(function (err) {
      if (typeof wx !== 'undefined' && typeof wx.showToast === 'function') {
        wx.showToast({ title: (err && err.message) || '评分失败', icon: 'none' });
      }
    });
  },

  onSelectReplyTarget: function (e) {
    var ds = (e && e.currentTarget && e.currentTarget.dataset) || {};
    if (!ds.parentId) return;
    this.setData({
      replyTarget: {
        parentId: ds.parentId,
        userId: ds.userId || '',
        nickname: ds.nickname || '同学'
      },
      commentError: ''
    });
  },

  onCancelReply: function () {
    this.setData({ replyTarget: null });
  },

  onCommentInput: function (e) {
    this.setData({
      commentInput: (e.detail && e.detail.value) || '',
      commentError: ''
    });
  },

  onSubmitComment: function () {
    var self = this;
    if (!this.data.post || this.data.submittingComment) return Promise.resolve();
    var check = validator.validateCommentContent(this.data.commentInput);
    if (!check.valid) {
      this.setData({ commentError: check.message });
      return Promise.resolve({ ok: false, message: check.message });
    }
    this.setData({ submittingComment: true, commentError: '' });
    var payload = { content: check.content };
    if (this.data.replyTarget) {
      payload.parentId = this.data.replyTarget.parentId;
      payload.replyToUserId = this.data.replyTarget.userId;
    }

    return api.createComment(this.data.post.id, payload).then(function (res) {
      self.setData({
        submittingComment: false,
        commentInput: '',
        replyTarget: null
      });
      var app = getSafeApp();
      if (app && app.globalData) {
        app.globalData.feedNeedsRefresh = true;
      }
      return self.loadDetail().then(function () {
        if (typeof wx !== 'undefined' && typeof wx.showToast === 'function') {
          wx.showToast({ title: '评论已发布', icon: 'success' });
        }
        return res;
      });
    }).catch(function (err) {
      self.setData({
        submittingComment: false,
        commentError: (err && err.message) || '评论发送失败'
      });
      return { ok: false, message: (err && err.message) || '评论发送失败' };
    });
  },

  onEditPost: function () {
    if (!this.data.post) return;
    if (typeof wx !== 'undefined' && typeof wx.navigateTo === 'function') {
      wx.navigateTo({ url: '/pages/publish/index?editId=' + encodeURIComponent(this.data.post.id) });
    }
  },

  onDeletePost: function () {
    var self = this;
    if (!this.data.post) return Promise.resolve();
    var performDelete = function () {
      return api.deletePost(self.data.post.id).then(function () {
        var app = getSafeApp();
        if (app && app.globalData) {
          app.globalData.feedNeedsRefresh = true;
        }
        if (typeof wx !== 'undefined' && typeof wx.showToast === 'function') {
          wx.showToast({ title: '已移入回收站', icon: 'success' });
        }
        self.onGoBack();
      });
    };

    if (typeof wx !== 'undefined' && typeof wx.showModal === 'function') {
      return new Promise(function (resolve) {
        wx.showModal({
          title: '删除动态',
          content: '删除后其他同学将无法查看该动态。确认删除吗？',
          confirmColor: '#FF3B30',
          success: function (res) {
            if (res && res.confirm) {
              performDelete().then(resolve).catch(function (err) {
                if (typeof wx !== 'undefined' && typeof wx.showToast === 'function') {
                  wx.showToast({ title: (err && err.message) || '删除失败', icon: 'none' });
                }
                resolve();
              });
            } else {
              resolve();
            }
          }
        });
      });
    }
    return performDelete();
  },

  onGoBack: function () {
    if (typeof wx !== 'undefined' && typeof wx.navigateBack === 'function') {
      wx.navigateBack({
        fail: function () {
          if (typeof wx.switchTab === 'function') {
            wx.switchTab({ url: '/pages/feed/index' });
          }
        }
      });
    }
  }
};

if (typeof Page === 'function') {
  Page(pageConfig);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = pageConfig;
}
