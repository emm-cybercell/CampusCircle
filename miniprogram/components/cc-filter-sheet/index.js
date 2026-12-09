'use strict';

var DATE_PRESETS = [
  { key: 'all', label: '全部' },
  { key: 'today', label: '今天' },
  { key: 'week', label: '近 7 天' },
  { key: 'month', label: '本月' }
];

var componentConfig = {
  options: {
    styleIsolation: 'apply-shared'
  },

  properties: {
    visible: {
      type: Boolean,
      value: false
    },
    hotTags: {
      type: Array,
      value: []
    },
    selectedTags: {
      type: Array,
      value: []
    },
    datePreset: {
      type: String,
      value: 'all'
    },
    startDate: {
      type: String,
      value: ''
    },
    endDate: {
      type: String,
      value: ''
    },
    semanticQuery: {
      type: String,
      value: ''
    },
    resultCount: {
      type: Number,
      value: 0
    },
    isDark: {
      type: Boolean,
      value: false
    }
  },

  data: {
    datePresets: DATE_PRESETS,
    draftTags: [],
    draftDatePreset: 'all',
    draftStartDate: '',
    draftEndDate: '',
    tagItems: [],
    dateSwappedNotice: ''
  },

  lifetimes: {
    attached: function () {
      this.syncDraftFromProps();
    }
  },

  observers: {
    'visible, hotTags, selectedTags, datePreset, startDate, endDate': function () {
      this.syncDraftFromProps();
    }
  },

  methods: {
    noop: function () {},

    syncDraftFromProps: function () {
      var tags = Array.isArray(this.data.selectedTags) ? this.data.selectedTags.slice() : [];
      var allTags = Array.isArray(this.data.hotTags) ? this.data.hotTags : [];
      this.setData({
        draftTags: tags,
        draftDatePreset: this.data.datePreset || 'all',
        draftStartDate: this.data.startDate || '',
        draftEndDate: this.data.endDate || '',
        dateSwappedNotice: '',
        tagItems: this.buildTagItems(allTags, tags)
      });
    },

    buildTagItems: function (allTags, activeTags) {
      return (allTags || []).map(function (t) {
        return {
          tag: t,
          active: activeTags.indexOf(t) !== -1
        };
      });
    },

    emitDraftChange: function () {
      this.triggerEvent('change', {
        tags: this.data.draftTags.slice(),
        datePreset: this.data.draftDatePreset,
        startDate: this.data.draftStartDate,
        endDate: this.data.draftEndDate
      });
    },

    onToggleTag: function (e) {
      var tag = e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.tag;
      if (!tag) return;
      var next = this.data.draftTags.slice();
      var idx = next.indexOf(tag);
      if (idx === -1) {
        next.push(tag);
      } else {
        next.splice(idx, 1);
      }
      this.setData({
        draftTags: next,
        tagItems: this.buildTagItems(this.data.hotTags, next)
      });
      this.emitDraftChange();
    },

    onSelectPreset: function (e) {
      var preset = (e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.preset) || 'all';
      this.setData({
        draftDatePreset: preset,
        draftStartDate: '',
        draftEndDate: '',
        dateSwappedNotice: ''
      });
      this.emitDraftChange();
    },

    normalizeDateRange: function (startVal, endVal) {
      if (startVal && endVal && startVal > endVal) {
        return {
          start: endVal,
          end: startVal,
          notice: '开始日期晚于结束日期，已自动调整为合理区间'
        };
      }
      return {
        start: startVal,
        end: endVal,
        notice: ''
      };
    },

    onStartDateChange: function (e) {
      var val = (e.detail && e.detail.value) || '';
      var norm = this.normalizeDateRange(val, this.data.draftEndDate);
      this.setData({
        draftDatePreset: 'all',
        draftStartDate: norm.start,
        draftEndDate: norm.end,
        dateSwappedNotice: norm.notice
      });
      this.emitDraftChange();
    },

    onEndDateChange: function (e) {
      var val = (e.detail && e.detail.value) || '';
      var norm = this.normalizeDateRange(this.data.draftStartDate, val);
      this.setData({
        draftDatePreset: 'all',
        draftStartDate: norm.start,
        draftEndDate: norm.end,
        dateSwappedNotice: norm.notice
      });
      this.emitDraftChange();
    },

    onResetTap: function () {
      this.setData({
        draftTags: [],
        draftDatePreset: 'all',
        draftStartDate: '',
        draftEndDate: '',
        dateSwappedNotice: '',
        tagItems: this.buildTagItems(this.data.hotTags, [])
      });
      this.triggerEvent('reset', {});
      this.emitDraftChange();
    },

    onApplyTap: function () {
      this.triggerEvent('apply', {
        tags: this.data.draftTags.slice(),
        datePreset: this.data.draftDatePreset,
        startDate: this.data.draftStartDate,
        endDate: this.data.draftEndDate
      });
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
