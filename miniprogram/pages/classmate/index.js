'use strict';

var api = require('../../services/api');
var auth = require('../../utils/auth');
var format = require('../../utils/format');
var theme = require('../../utils/theme');

function getSafeApp() {
  return typeof getApp === 'function' ? getApp() : null;
}

function estimateCardHeight(post) {
  var mt = String((post && post.mediaType) || 'TEXT').toLowerCase();
  if (mt === 'text') {
    return 240;
  }
  return format.getRpxHeightForWidth((post && post.aspectRatio) || '3:4', 348) + 120;
}

function splitColumns(list) {
  var leftList = [];
  var rightList = [];
  var leftH = 0;
  var rightH = 0;
  for (var i = 0; i < (list || []).length; i += 1) {
    var item = list[i];
    var h = estimateCardHeight(item);
    if (leftH <= rightH) {
      leftList.push(item);
      leftH += h;
    } else {
      rightList.push(item);
      rightH += h;
    }
  }
  return { leftList: leftList, rightList: rightList };
}

var pageConfig = {
  data: {
    isDark: false,
    authorId: '',
    isSelf: false,
    isFollowing: false,
    followersCount: 0,
    followingCount: 0,
    loading: true,
    errorMsg: '',
    classmate: null,
    stats: {
      postCount: 0,
      avgRating: 0,
      avgRatingText: '暂无'
    },
    posts: [],
    leftList: [],
    rightList: [],
    rateSheet: {
      visible: false,
      postId: '',
      postExcerpt: '',
      avgRating: 0,
      ratingCount: 0,
      myScore: 0
    }
  },

  onLoad: function (options) {
    var opts = options || {};
    var cur = auth.getCurrentUser();
    var targetId = opts.authorId || (cur && cur.id) || '';
    this.setData({ authorId: targetId });
    theme.applyPageTheme(this);
  },

  onShow: function () {
    var app = getSafeApp();
    if (app && typeof app.ensureAuth === 'function') {
      var res = app.ensureAuth();
      if (!res.ok) return;
    }
    theme.applyPageTheme(this);
    this.loadClassmateData();
  },

  loadClassmateData: function (options) {
    var self = this;
    var silent = Boolean(options && options.silent);
    var authorId = this.data.authorId;
    if (!authorId) {
      var cur = auth.getCurrentUser();
      authorId = cur && cur.id ? cur.id : '';
      this.setData({ authorId: authorId });
    }
    if (!authorId) {
      this.setData({ loading: false, errorMsg: '缺少同学标识参数' });
      return Promise.resolve();
    }

    if (!silent) {
      this.setData({ loading: true, errorMsg: '' });
    } else {
      this.setData({ errorMsg: '' });
    }
    return api.getClassmateDetail(authorId, { page: 1, size: 50 }).then(function (res) {
      var list = (res && res.list) || [];
      var cols = splitColumns(list);
      var cur = auth.getCurrentUser();
      var author = (res && res.author) || {};
      var stats = (res && res.stats) || { postCount: list.length, avgRatingText: '暂无' };
      self.setData({
        loading: false,
        classmate: res.author,
        isSelf: Boolean(cur && author.id === cur.id),
        isFollowing: Boolean(author.isFollowing || stats.isFollowing),
        followersCount: Number(author.followersCount !== undefined ? author.followersCount : stats.followersCount) || 0,
        followingCount: Number(author.followingCount !== undefined ? author.followingCount : stats.followingCount) || 0,
        stats: stats,
        posts: list,
        leftList: cols.leftList,
        rightList: cols.rightList
      });
      return res;
    }).catch(function (err) {
      if (!silent) {
        self.setData({
          loading: false,
          errorMsg: (err && err.message) || '加载同学主页失败'
        });
      }
    });
  },

  onCardTap: function (e) {
    var postId = e && e.detail && e.detail.postId;
    if (!postId) return;
    if (typeof wx !== 'undefined' && typeof wx.navigateTo === 'function') {
      wx.navigateTo({ url: '/pages/detail/index?id=' + encodeURIComponent(postId) });
    }
  },

  onToggleLike: function (e) {
    var self = this;
    var postId = e && e.detail && e.detail.postId;
    if (!postId) return;
    var target = null;
    for (var i = 0; i < this.data.posts.length; i += 1) {
      if (this.data.posts[i].id === postId) {
        target = this.data.posts[i];
        break;
      }
    }
    if (!target) return;
    var nextLiked = !target.isLiked;
    var nextCount = Math.max(0, (target.likeCount || 0) + (nextLiked ? 1 : -1));
    this.patchPost(postId, { isLiked: nextLiked, likeCount: nextCount });

    var req = nextLiked ? api.likePost(postId) : api.unlikePost(postId);
    return req.then(function (res) {
      if (res) {
        self.patchPost(postId, {
          isLiked: Boolean(res.isLiked),
          likeCount: Number(res.likeCount) || 0
        });
      }
    }).catch(function () {
      self.patchPost(postId, { isLiked: target.isLiked, likeCount: target.likeCount });
    });
  },

  onOpenRateSheet: function (e) {
    var post = (e && e.detail && e.detail.post) || {};
    this.setData({
      rateSheet: {
        visible: true,
        postId: post.id || '',
        postExcerpt: post.content || '',
        avgRating: Number(post.avgRating) || 0,
        ratingCount: Number(post.ratingCount) || 0,
        myScore: Number(post.myScore) || 0
      }
    });
  },

  onCloseRateSheet: function () {
    this.setData({
      'rateSheet.visible': false
    });
  },

  onConfirmRate: function (e) {
    var self = this;
    var detail = (e && e.detail) || {};
    if (!detail.postId || !detail.score) return Promise.resolve();
    return api.ratePost(detail.postId, detail.score).then(function (res) {
      self.patchPost(detail.postId, {
        avgRating: res.avgRating,
        ratingCount: res.ratingCount,
        myScore: res.myScore
      });
      self.setData({ 'rateSheet.visible': false });
      self.loadClassmateData({ silent: true });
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

  patchPost: function (postId, patch) {
    var updated = this.data.posts.map(function (p) {
      return p.id === postId ? Object.assign({}, p, patch) : p;
    });
    var cols = splitColumns(updated);
    this.setData({
      posts: updated,
      leftList: cols.leftList,
      rightList: cols.rightList
    });
  },

  onToggleFollow: function () {
    var self = this;
    var authorId = this.data.authorId;
    if (!authorId || this.data.isSelf) return Promise.resolve();
    var currently = Boolean(this.data.isFollowing);
    var req = currently ? api.unfollowUser(authorId) : api.followUser(authorId);
    return req.then(function (res) {
      var next = res ? Boolean(res.isFollowing) : !currently;
      self.setData({
        isFollowing: next,
        followersCount: res && res.followersCount !== undefined ? Number(res.followersCount) : Math.max(0, self.data.followersCount + (next ? 1 : -1))
      });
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
    var authorId = this.data.authorId;
    if (!authorId || this.data.isSelf) return;
    if (typeof wx !== 'undefined' && typeof wx.navigateTo === 'function') {
      wx.navigateTo({ url: '/pages/chat/index?peerId=' + encodeURIComponent(authorId) });
    }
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
