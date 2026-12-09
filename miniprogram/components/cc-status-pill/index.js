'use strict';

var STATUS_MAP = {
  SOFT_DELETED: { label: '已删除', tone: 'muted' },
  PRIVATE: { label: '仅私密', tone: 'muted' },
  DRAFT: { label: '草稿', tone: 'indigo' },
  APPEAL_PENDING: { label: '申诉复核中', tone: 'appeal' },
  APPEAL_APPROVED: { label: '申诉通过 · 已恢复', tone: 'pass' },
  APPEAL_REJECTED: { label: '申诉已驳回', tone: 'reject' },
  AUTO_PASS: { label: '已发布', tone: 'pass' },
  PENDING_MOD: { label: '审核中', tone: 'indigo' },
  PENDING_REVIEW: { label: '待人工复核', tone: 'review' },
  REJECTED: { label: '未通过', tone: 'reject' }
};

function resolveBadge(status, moderationStatus, appealStatus, isDeleted) {
  if (isDeleted || status === 'SOFT_DELETED') {
    return STATUS_MAP.SOFT_DELETED;
  }
  if (status && STATUS_MAP[status]) {
    return STATUS_MAP[status];
  }
  if (appealStatus === 'PENDING') {
    return STATUS_MAP.APPEAL_PENDING;
  }
  if (appealStatus === 'APPROVED') {
    return STATUS_MAP.APPEAL_APPROVED;
  }
  if (appealStatus === 'REJECTED') {
    return STATUS_MAP.APPEAL_REJECTED;
  }
  if (moderationStatus && STATUS_MAP[moderationStatus]) {
    return STATUS_MAP[moderationStatus];
  }
  return STATUS_MAP.AUTO_PASS;
}

var componentConfig = {
  options: {
    styleIsolation: 'apply-shared'
  },

  properties: {
    status: {
      type: String,
      value: ''
    },
    moderationStatus: {
      type: String,
      value: ''
    },
    appealStatus: {
      type: String,
      value: ''
    },
    isDeleted: {
      type: Boolean,
      value: false
    },
    size: {
      type: String,
      value: 'md'
    },
    isDark: {
      type: Boolean,
      value: false
    }
  },

  data: {
    label: '已发布',
    tone: 'pass'
  },

  lifetimes: {
    attached: function () {
      this.syncBadge();
    }
  },

  observers: {
    'status, moderationStatus, appealStatus, isDeleted': function () {
      this.syncBadge();
    }
  },

  methods: {
    syncBadge: function () {
      var res = resolveBadge(
        this.data.status,
        this.data.moderationStatus,
        this.data.appealStatus,
        this.data.isDeleted
      );
      this.setData({
        label: res.label,
        tone: res.tone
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
