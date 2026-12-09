'use strict';

function mapRatioClass(ratio) {
  if (ratio === '1:1') return 'ratio-1-1';
  if (ratio === '4:3' || ratio === '16:9') return 'ratio-4-3';
  if (ratio === 'text') return 'ratio-text';
  return 'ratio-3-4';
}

var componentConfig = {
  options: {
    styleIsolation: 'apply-shared'
  },

  properties: {
    ratio: {
      type: String,
      value: '3:4'
    },
    count: {
      type: Number,
      value: 1
    },
    compact: {
      type: Boolean,
      value: false
    },
    isDark: {
      type: Boolean,
      value: false
    }
  },

  data: {
    items: [0],
    ratioClass: 'ratio-3-4'
  },

  lifetimes: {
    attached: function () {
      this.syncState();
    }
  },

  observers: {
    'ratio, count': function () {
      this.syncState();
    }
  },

  methods: {
    syncState: function () {
      var n = Math.max(1, Math.min(8, Number(this.data.count) || 1));
      var arr = [];
      for (var i = 0; i < n; i += 1) {
        arr.push(i);
      }
      this.setData({
        items: arr,
        ratioClass: mapRatioClass(this.data.ratio)
      });
    }
  }
};

if (typeof Component === 'function') {
  Component(componentConfig);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = componentConfig;
}
