'use strict';

var componentConfig = {
  options: {
    styleIsolation: 'apply-shared'
  },

  properties: {
    visible: {
      type: Boolean,
      value: false
    },
    postId: {
      type: String,
      value: ''
    },
    postExcerpt: {
      type: String,
      value: ''
    },
    avgRating: {
      type: Number,
      value: 0
    },
    ratingCount: {
      type: Number,
      value: 0
    },
    myScore: {
      type: Number,
      value: 0
    },
    isDark: {
      type: Boolean,
      value: false
    }
  },

  data: {
    stars: [1, 2, 3, 4, 5],
    draftScore: 0,
    avgText: '暂无',
    scoreLabels: ['很差', '较差', '一般', '推荐', '超赞']
  },

  lifetimes: {
    attached: function () {
      this.syncState();
    }
  },

  observers: {
    'visible, myScore, avgRating, ratingCount': function () {
      this.syncState();
    }
  },

  methods: {
    noop: function () {},

    syncState: function () {
      var avg = Number(this.data.avgRating) || 0;
      var cnt = Number(this.data.ratingCount) || 0;
      var my = Number(this.data.myScore) || 0;
      this.setData({
        draftScore: my,
        avgText: cnt > 0 && avg > 0 ? avg.toFixed(1) : '暂无'
      });
    },

    onSelectStar: function (e) {
      var score = Number(e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.score) || 0;
      if (score >= 1 && score <= 5) {
        this.setData({ draftScore: score });
      }
    },

    onConfirmTap: function () {
      if (this.data.draftScore < 1) {
        return;
      }
      this.triggerEvent('confirm', {
        postId: this.data.postId,
        score: this.data.draftScore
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
