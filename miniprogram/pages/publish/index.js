'use strict';

var env = require('../../config/env');
var api = require('../../services/api');
var format = require('../../utils/format');
var validator = require('../../utils/validator');

function getSafeApp() {
  return typeof getApp === 'function' ? getApp() : null;
}

function buildHotTagItems(hotTags, selectedTags) {
  var sel = Array.isArray(selectedTags) ? selectedTags : [];
  return (hotTags || []).map(function (t) {
    return {
      tag: t,
      selected: sel.indexOf(t) !== -1
    };
  });
}

var pageConfig = {
  data: {
    editPostId: '',
    isMockMode: true,
    mediaMode: 'image',
    uploadedImages: [],
    uploadedVideo: null,
    videoDurationText: '00:00',
    content: '',
    tags: [],
    tagInput: '',
    hotTags: [],
    hotTagItems: [],
    submitting: false,
    submitError: '',
    showAiSheet: false,
    aiSheetMode: 'a1',
    aiLoading: false,
    aiTone: 'lively',
    aiPolishedText: '',
    aiCandidateTags: [],
    aiA2Source: '',
    aiA3Result: null,
    aiNoticeMsg: '',
    aiErrorMsg: ''
  },

  onLoad: function (options) {
    var opts = options || {};
    var editId = opts.editId || opts.id || '';
    this.setData({
      editPostId: editId,
      isMockMode: env.isMockMode()
    });
    this.loadHotTags();
    if (editId) {
      this.loadEditPost(editId);
    }
  },

  onShow: function () {
    var app = getSafeApp();
    if (app && typeof app.ensureAuth === 'function') {
      var res = app.ensureAuth();
      if (!res.ok) return;
    }
    this.setData({ isMockMode: env.isMockMode() });
  },

  loadHotTags: function () {
    var self = this;
    return api.getHotTags().then(function (list) {
      var tagsList = Array.isArray(list) ? list : [];
      self.setData({
        hotTags: tagsList,
        hotTagItems: buildHotTagItems(tagsList, self.data.tags)
      });
      return tagsList;
    }).catch(function () {
      return [];
    });
  },

  loadEditPost: function (postId) {
    var self = this;
    return api.getPostDetail(postId).then(function (post) {
      if (!post) return null;
      var mt = String(post.mediaType || 'TEXT').toLowerCase();
      var mediaMode = mt === 'video' ? 'video' : ((mt === 'image' || mt === 'images') ? 'image' : 'text');
      var mediaList = Array.isArray(post.media) ? post.media : [];
      var imgs = [];
      var vid = null;

      if (mediaMode === 'image') {
        if (mediaList.length > 0) {
          imgs = mediaList.filter(function (m) { return m.kind === 'IMAGE'; });
        } else if (Array.isArray(post.images)) {
          imgs = post.images.map(function (u, i) {
            return { mediaId: 'existing_img_' + i, kind: 'IMAGE', url: u, aspectRatio: post.aspectRatio || '3:4' };
          });
        }
      } else if (mediaMode === 'video') {
        var vm = mediaList[0];
        var pv = post.video || {};
        vid = {
          mediaId: (vm && vm.mediaId) || 'existing_vid',
          kind: 'VIDEO',
          thumbUrl: (vm && vm.thumbUrl) || pv.posterUri || pv.posterUrl || post.coverUrl || '',
          title: pv.title || '校园短视频',
          durationSec: pv.durationSec || pv.duration || 24,
          transcodeStatus: post.transcodeStatus || pv.transcodeStatus || 'READY'
        };
      }

      var tagList = Array.isArray(post.tags) ? post.tags.slice() : [];
      self.setData({
        mediaMode: mediaMode,
        uploadedImages: imgs,
        uploadedVideo: vid,
        videoDurationText: vid ? format.formatDuration(vid.durationSec) : '00:00',
        content: post.content || '',
        tags: tagList,
        hotTagItems: buildHotTagItems(self.data.hotTags, tagList)
      });
      return post;
    }).catch(function (err) {
      self.setData({ submitError: (err && err.message) || '加载待编辑动态失败' });
      return null;
    });
  },

  onSwitchMediaMode: function (e) {
    var mode = (e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.mode) || 'image';
    if (mode === this.data.mediaMode) return;
    if (mode === 'video' && this.data.uploadedImages.length > 0) {
      this.setData({ uploadedImages: [] });
    } else if (mode === 'image' && this.data.uploadedVideo) {
      this.setData({ uploadedVideo: null, videoDurationText: '00:00' });
    }
    this.setData({ mediaMode: mode, submitError: '' });
  },

  handlePickedImages: function (files) {
    var self = this;
    var check = validator.validatePostImages(files, this.data.uploadedImages.length);
    if (!check.valid) {
      this.setData({ submitError: check.message });
      return Promise.resolve({ ok: false, message: check.message });
    }
    var jobs = (files || []).map(function (f) {
      return api.uploadMedia(f, 'IMAGE');
    });
    return Promise.all(jobs).then(function (results) {
      var next = self.data.uploadedImages.concat(results);
      self.setData({ uploadedImages: next, submitError: '' });
      return { ok: true, images: next };
    }).catch(function (err) {
      self.setData({ submitError: (err && err.message) || '图片上传失败' });
      return { ok: false, message: (err && err.message) || '图片上传失败' };
    });
  },

  onChooseImages: function () {
    var self = this;
    var remain = Math.max(0, 9 - this.data.uploadedImages.length);
    if (remain <= 0) return;
    if (typeof wx !== 'undefined' && typeof wx.chooseMedia === 'function') {
      wx.chooseMedia({
        count: remain,
        mediaType: ['image'],
        sourceType: ['album', 'camera'],
        success: function (res) {
          if (res && Array.isArray(res.tempFiles) && res.tempFiles.length > 0) {
            self.handlePickedImages(res.tempFiles);
          }
        }
      });
      return;
    }
    this.onAddSampleImage();
  },

  onAddSampleImage: function () {
    var self = this;
    if (this.data.uploadedImages.length >= 9) {
      this.setData({ submitError: '最多上传 9 张图片' });
      return Promise.resolve();
    }
    return api.uploadMedia('', 'IMAGE', { formData: { title: '校园示例图' } }).then(function (rec) {
      var next = self.data.uploadedImages.concat([rec]);
      self.setData({ uploadedImages: next, submitError: '' });
      return rec;
    }).catch(function (err) {
      self.setData({ submitError: (err && err.message) || '添加示例图失败' });
    });
  },

  onRemoveImage: function (e) {
    var idx = Number(e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.index);
    var next = this.data.uploadedImages.slice();
    if (idx >= 0 && idx < next.length) {
      next.splice(idx, 1);
      this.setData({ uploadedImages: next });
    }
  },

  handlePickedVideo: function (fileObj) {
    var self = this;
    var check = validator.validateVideoFile(fileObj);
    if (!check.valid) {
      this.setData({ submitError: check.message });
      return Promise.resolve({ ok: false, message: check.message });
    }
    return api.uploadMedia(fileObj, 'VIDEO', {
      formData: {
        title: (fileObj && fileObj.title) || '校园短视频',
        durationSec: (fileObj && (fileObj.durationSec || fileObj.duration)) || 28
      }
    }).then(function (rec) {
      self.setData({
        uploadedVideo: rec,
        videoDurationText: format.formatDuration(rec.durationSec || 28),
        submitError: ''
      });
      return { ok: true, video: rec };
    }).catch(function (err) {
      self.setData({ submitError: (err && err.message) || '视频上传失败' });
      return { ok: false, message: (err && err.message) || '视频上传失败' };
    });
  },

  onChooseVideo: function () {
    var self = this;
    if (typeof wx !== 'undefined' && typeof wx.chooseMedia === 'function') {
      wx.chooseMedia({
        count: 1,
        mediaType: ['video'],
        sourceType: ['album', 'camera'],
        maxDuration: 60,
        success: function (res) {
          var f = res && res.tempFiles && res.tempFiles[0];
          if (f) {
            self.handlePickedVideo(f);
          }
        }
      });
      return;
    }
    this.onAddSampleVideo();
  },

  onAddSampleVideo: function () {
    var self = this;
    return api.uploadMedia('', 'VIDEO', {
      formData: { title: '校园日常 Vlog', durationSec: 28 }
    }).then(function (rec) {
      self.setData({
        uploadedVideo: rec,
        videoDurationText: format.formatDuration(rec.durationSec || 28),
        submitError: ''
      });
      return rec;
    }).catch(function (err) {
      self.setData({ submitError: (err && err.message) || '添加示例视频失败' });
    });
  },

  onRemoveVideo: function () {
    this.setData({ uploadedVideo: null, videoDurationText: '00:00' });
  },

  onContentInput: function (e) {
    this.setData({
      content: (e.detail && e.detail.value) || '',
      submitError: ''
    });
  },

  onTagInput: function (e) {
    this.setData({ tagInput: (e.detail && e.detail.value) || '', submitError: '' });
  },

  syncTags: function (nextTags) {
    this.setData({
      tags: nextTags,
      hotTagItems: buildHotTagItems(this.data.hotTags, nextTags)
    });
  },

  onAddCustomTag: function () {
    var check = validator.validateTag(this.data.tagInput, this.data.tags);
    if (!check.valid) {
      this.setData({ submitError: check.message });
      return;
    }
    var next = this.data.tags.concat([check.tag]);
    this.setData({ tagInput: '', submitError: '' });
    this.syncTags(next);
  },

  onToggleHotTag: function (e) {
    var tag = e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.tag;
    if (!tag) return;
    var next = this.data.tags.slice();
    var idx = next.indexOf(tag);
    if (idx !== -1) {
      next.splice(idx, 1);
      this.setData({ submitError: '' });
      this.syncTags(next);
      return;
    }
    if (next.length >= validator.LIMITS.TAG_MAX_COUNT) {
      this.setData({ submitError: '单条动态最多添加 5 个标签' });
      return;
    }
    next.push(tag);
    this.setData({ submitError: '' });
    this.syncTags(next);
  },

  onRemoveTag: function (e) {
    var idx = Number(e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.index);
    var next = this.data.tags.slice();
    if (idx >= 0 && idx < next.length) {
      next.splice(idx, 1);
      this.syncTags(next);
    }
  },

  // AI Copilot Sheet (A1 / A2 / A3)
  onOpenAiSheet: function (e) {
    var mode = (e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.mode) || 'a1';
    this.setData({
      showAiSheet: true,
      aiSheetMode: mode,
      aiNoticeMsg: '',
      aiErrorMsg: ''
    });
    if (mode === 'a2' && this.data.aiCandidateTags.length === 0) {
      this.onRunA2();
    } else if (mode === 'a3') {
      this.onRunA3();
    }
  },

  onCloseAiSheet: function () {
    this.setData({ showAiSheet: false });
  },

  onAiToneChange: function (e) {
    var tone = (e && e.detail && e.detail.tone) || 'lively';
    this.setData({ aiTone: tone });
  },

  onRunA1: function (e) {
    var self = this;
    var tone = (e && e.detail && e.detail.tone) || this.data.aiTone || 'lively';
    if (!String(this.data.content || '').trim()) {
      this.setData({ aiErrorMsg: '请先在正文框输入一句话灵感或草稿' });
      return Promise.resolve();
    }
    this.setData({ aiLoading: true, aiErrorMsg: '', aiNoticeMsg: '' });
    return api.polishDraft({ draft: this.data.content, tone: tone }).then(function (res) {
      self.setData({
        aiLoading: false,
        aiPolishedText: (res && res.polished) || self.data.content,
        aiNoticeMsg: (res && res.fallbackUsed)
          ? 'AI 润色服务超时，已降级保留原文，不影响继续发布'
          : ((res && res.message) || '已生成润色文案，可对比采纳')
      });
      return res;
    }).catch(function (err) {
      self.setData({
        aiLoading: false,
        aiErrorMsg: (err && err.message) || 'AI 润色调用失败，已保留原文'
      });
    });
  },

  onAdoptA1: function (e) {
    var txt = (e && e.detail && e.detail.text) || this.data.aiPolishedText;
    if (txt) {
      this.setData({ content: txt, showAiSheet: false });
    }
  },

  onDiscardA1: function () {
    this.setData({ showAiSheet: false });
  },

  onRunA2: function () {
    var self = this;
    var mediaDesc = this.data.mediaMode === 'video'
      ? 'VIDEO'
      : (this.data.uploadedImages.length > 0 ? 'IMAGE' : 'TEXT');
    this.setData({ aiLoading: true, aiErrorMsg: '', aiNoticeMsg: '' });
    return api.suggestTags({ content: this.data.content || '校园生活分享', mediaDesc: mediaDesc }).then(function (res) {
      self.setData({
        aiLoading: false,
        aiCandidateTags: (res && Array.isArray(res.tags)) ? res.tags : [],
        aiA2Source: (res && res.source) || '',
        aiNoticeMsg: (res && res.message) || '已生成候选标签'
      });
      return res;
    }).catch(function (err) {
      self.setData({
        aiLoading: false,
        aiErrorMsg: (err && err.message) || '智能打标失败'
      });
    });
  },

  onRewriteCandidate: function (e) {
    var d = (e && e.detail) || {};
    var cands = this.data.aiCandidateTags.slice();
    if (d.index >= 0 && d.index < cands.length && d.tag) {
      cands[d.index] = d.tag;
      this.setData({ aiCandidateTags: cands });
    }
  },

  onConfirmA2: function (e) {
    var chosen = (e && e.detail && Array.isArray(e.detail.tags)) ? e.detail.tags : [];
    var merged = this.data.tags.slice();
    for (var i = 0; i < chosen.length; i += 1) {
      var nt = format.normalizeTag(chosen[i]);
      if (nt && merged.indexOf(nt) === -1 && merged.length < validator.LIMITS.TAG_MAX_COUNT) {
        merged.push(nt);
      }
    }
    this.syncTags(merged);
    this.setData({ showAiSheet: false });
  },

  onRunA3: function () {
    var self = this;
    this.setData({ aiLoading: true, aiErrorMsg: '', aiNoticeMsg: '' });
    return api.previewModeration({
      content: this.data.content,
      tags: this.data.tags
    }).then(function (res) {
      self.setData({
        aiLoading: false,
        aiA3Result: res
      });
      return res;
    }).catch(function (err) {
      self.setData({
        aiLoading: false,
        aiErrorMsg: (err && err.message) || '预检预览失败'
      });
    });
  },

  onSubmitPost: function () {
    var self = this;
    if (this.data.submitting) return Promise.resolve();

    var text = String(this.data.content || '').trim();
    var hasImages = this.data.mediaMode === 'image' && this.data.uploadedImages.length > 0;
    var hasVideo = this.data.mediaMode === 'video' && Boolean(this.data.uploadedVideo);
    if (!text && !hasImages && !hasVideo) {
      this.setData({ submitError: '请填写正文或添加图片/视频' });
      return Promise.resolve({ ok: false });
    }

    var mediaIds = [];
    if (hasImages) {
      mediaIds = this.data.uploadedImages.map(function (m) { return m.mediaId; });
    } else if (hasVideo) {
      mediaIds = [this.data.uploadedVideo.mediaId];
    }

    var payload = {
      content: text,
      tags: this.data.tags.slice(),
      mediaIds: mediaIds
    };
    if (hasImages && this.data.uploadedImages[0] && this.data.uploadedImages[0].aspectRatio) {
      payload.aspectRatio = this.data.uploadedImages[0].aspectRatio;
    }

    this.setData({ submitting: true, submitError: '' });
    var req = this.data.editPostId
      ? api.updatePost(this.data.editPostId, payload)
      : api.createPost(payload);

    return req.then(function (res) {
      self.setData({ submitting: false });
      var app = getSafeApp();
      if (app && app.globalData) {
        app.globalData.feedNeedsRefresh = true;
      }
      if (typeof wx !== 'undefined' && typeof wx.showToast === 'function') {
        wx.showToast({
          title: self.data.editPostId ? '修改已提交预审' : '动态已提交预审',
          icon: 'success'
        });
      }
      if (typeof wx !== 'undefined' && typeof wx.switchTab === 'function') {
        wx.switchTab({ url: '/pages/my-content/index' });
      }
      return { ok: true, data: res };
    }).catch(function (err) {
      self.setData({
        submitting: false,
        submitError: (err && err.message) || '发布失败，请检查内容后重试'
      });
      return { ok: false, message: (err && err.message) || '发布失败' };
    });
  },

  onGoBack: function () {
    if (typeof wx !== 'undefined' && typeof wx.switchTab === 'function') {
      wx.switchTab({ url: '/pages/feed/index' });
    }
  }
};

if (typeof Page === 'function') {
  Page(pageConfig);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = pageConfig;
}
