'use strict';

var format = require('../../utils/format');

var MODE_TITLES = {
  a1: 'AI 文案润色',
  a2: '智能标签推荐',
  a3: '发布前内容检查'
};

var componentConfig = {
  options: {
    styleIsolation: 'apply-shared'
  },

  properties: {
    visible: {
      type: Boolean,
      value: false
    },
    mode: {
      type: String,
      value: 'a1'
    },
    loading: {
      type: Boolean,
      value: false
    },
    tone: {
      type: String,
      value: 'lively'
    },
    originalText: {
      type: String,
      value: ''
    },
    polishedText: {
      type: String,
      value: ''
    },
    candidateTags: {
      type: Array,
      value: []
    },
    selectedTags: {
      type: Array,
      value: []
    },
    a2Source: {
      type: String,
      value: ''
    },
    a3Result: {
      type: Object,
      value: null
    },
    noticeMsg: {
      type: String,
      value: ''
    },
    errorMsg: {
      type: String,
      value: ''
    },
    isDark: {
      type: Boolean,
      value: false
    }
  },

  data: {
    modeTitle: MODE_TITLES.a1,
    candidateItems: [],
    rewriteIndex: -1,
    rewriteValue: '',
    a3Tone: 'pass',
    a3ScoreText: '0.00',
    a3Percent: 0,
    a3StatusLabel: '自动放行'
  },

  lifetimes: {
    attached: function () {
      this.syncView();
    }
  },

  observers: {
    'mode, candidateTags, selectedTags, a3Result': function () {
      this.syncView();
    }
  },

  methods: {
    noop: function () {},

    syncView: function () {
      var mode = this.data.mode || 'a1';
      var cands = Array.isArray(this.data.candidateTags) ? this.data.candidateTags : [];
      var selected = Array.isArray(this.data.selectedTags) ? this.data.selectedTags : [];
      var candItems = cands.map(function (t, idx) {
        return {
          index: idx,
          tag: t,
          checked: selected.indexOf(t) !== -1 || selected.length === 0
        };
      });

      var a3 = this.data.a3Result;
      var score = a3 ? Math.max(0, Math.min(1, Number(a3.riskScore) || 0)) : 0;
      var tone = 'pass';
      var statusLabel = '通过检查，可直接发布';
      if (a3) {
        if (a3.status === 'REJECTED' || a3.dfaLevel === 'BLOCK' || score >= 0.8) {
          tone = 'reject';
          statusLabel = '包含不合规词汇，请修改后再发布';
        } else if (a3.status === 'PENDING_REVIEW' || score >= 0.4) {
          tone = 'review';
          statusLabel = '发布后将进入人工复核';
        }
      }

      this.setData({
        modeTitle: MODE_TITLES[mode] || MODE_TITLES.a1,
        candidateItems: candItems,
        a3Tone: tone,
        a3ScoreText: score.toFixed(2),
        a3Percent: Math.round(score * 100),
        a3StatusLabel: statusLabel
      });
    },

    onSelectTone: function (e) {
      var tone = (e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.tone) || 'lively';
      this.triggerEvent('toneChange', { tone: tone });
    },

    onRunA1: function () {
      this.triggerEvent('runA1', { tone: this.data.tone || 'lively' });
    },

    onAdoptA1: function () {
      this.triggerEvent('adoptA1', { text: this.data.polishedText || this.data.originalText });
    },

    onDiscardA1: function () {
      this.triggerEvent('discardA1', {});
    },

    onRunA2: function () {
      this.triggerEvent('runA2', {});
    },

    onToggleCandidate: function (e) {
      var idx = Number(e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.index);
      var items = this.data.candidateItems.slice();
      if (items[idx]) {
        items[idx] = Object.assign({}, items[idx], { checked: !items[idx].checked });
        this.setData({ candidateItems: items });
      }
    },

    onStartRewrite: function (e) {
      var idx = Number(e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.index);
      var item = this.data.candidateItems[idx];
      if (!item) return;
      this.setData({
        rewriteIndex: idx,
        rewriteValue: String(item.tag || '').replace(/^#+/, '')
      });
    },

    onRewriteInput: function (e) {
      this.setData({
        rewriteValue: (e.detail && e.detail.value) || ''
      });
    },

    onApplyRewrite: function () {
      var idx = this.data.rewriteIndex;
      var norm = format.normalizeTag(this.data.rewriteValue);
      if (idx < 0 || !norm) {
        return;
      }
      var items = this.data.candidateItems.slice();
      if (items[idx]) {
        items[idx] = Object.assign({}, items[idx], { tag: norm, checked: true });
        this.setData({
          candidateItems: items,
          rewriteIndex: -1,
          rewriteValue: ''
        });
        this.triggerEvent('rewriteCandidate', { index: idx, tag: norm });
      }
    },

    onConfirmA2: function () {
      var chosen = [];
      for (var i = 0; i < this.data.candidateItems.length; i += 1) {
        if (this.data.candidateItems[i].checked) {
          chosen.push(this.data.candidateItems[i].tag);
        }
      }
      this.triggerEvent('confirmA2', { tags: chosen });
    },

    onRunA3: function () {
      this.triggerEvent('runA3', {});
    },

    onCloseTap: function () {
      this.triggerEvent('close', {});
    },

    onMaskTap: function () {
      this.triggerEvent('close', {});
    }
  }
};

if (typeof Component === 'function') {
  Component(componentConfig);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = componentConfig;
}
