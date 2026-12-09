-- 校园圈 9 张核心表（MySQL 8.0 / utf8mb4）
-- 约定：所有时间由数据库 NOW() 或应用层填充；软删除使用 deleted_at IS NULL 判定。

CREATE TABLE IF NOT EXISTS sys_user (
    id            BIGINT       NOT NULL AUTO_INCREMENT COMMENT '用户ID',
    username      VARCHAR(32)  NOT NULL COMMENT '登录名，唯一',
    password_hash VARCHAR(100) NOT NULL COMMENT 'BCrypt 哈希',
    nickname      VARCHAR(32)  NOT NULL COMMENT '昵称',
    avatar_url    VARCHAR(255) DEFAULT NULL COMMENT '头像相对地址',
    bio           VARCHAR(200) DEFAULT NULL COMMENT '一句话简介',
    role          VARCHAR(16)  NOT NULL DEFAULT 'USER' COMMENT 'USER / ADMIN',
    status        TINYINT      NOT NULL DEFAULT 1 COMMENT '1 正常，0 禁用',
    created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uk_user_username (username)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT ='用户与管理员';

CREATE TABLE IF NOT EXISTS post (
    id            BIGINT        NOT NULL AUTO_INCREMENT COMMENT '动态ID',
    user_id       BIGINT        NOT NULL COMMENT '作者ID',
    content       VARCHAR(1000) NOT NULL DEFAULT '' COMMENT '正文',
    status        VARCHAR(16)   NOT NULL DEFAULT 'PUBLISHED' COMMENT 'PUBLISHED / PENDING / REJECTED',
    risk_score    DECIMAL(3, 2) NOT NULL DEFAULT 0.00 COMMENT 'AI 风险分 0-1',
    review_note   VARCHAR(255)  DEFAULT NULL COMMENT 'AI 理由或人工审核备注',
    like_count    INT           NOT NULL DEFAULT 0,
    comment_count INT           NOT NULL DEFAULT 0,
    rating_sum    INT           NOT NULL DEFAULT 0,
    rating_count  INT           NOT NULL DEFAULT 0,
    created_at    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    deleted_at    DATETIME      DEFAULT NULL COMMENT '软删除时间',
    PRIMARY KEY (id),
    KEY idx_post_user_created (user_id, created_at),
    KEY idx_post_created (created_at),
    KEY idx_post_status_risk (status, risk_score),
    CONSTRAINT fk_post_user FOREIGN KEY (user_id) REFERENCES sys_user (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT ='图文/视频动态';

CREATE TABLE IF NOT EXISTS post_media (
    id         BIGINT       NOT NULL AUTO_INCREMENT,
    post_id    BIGINT       NOT NULL,
    media_type VARCHAR(8)   NOT NULL COMMENT 'IMAGE / VIDEO',
    url        VARCHAR(255) NOT NULL,
    cover_url  VARCHAR(255) DEFAULT NULL COMMENT '视频封面',
    duration_s INT          DEFAULT NULL COMMENT '视频时长（秒）',
    width      INT          DEFAULT NULL,
    height     INT          DEFAULT NULL,
    size_bytes BIGINT       DEFAULT NULL,
    sort_no    INT          NOT NULL DEFAULT 0,
    created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_media_post (post_id, sort_no),
    CONSTRAINT fk_media_post FOREIGN KEY (post_id) REFERENCES post (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT ='动态媒体（图/视频）';

CREATE TABLE IF NOT EXISTS tag (
    id         BIGINT      NOT NULL AUTO_INCREMENT,
    name       VARCHAR(24) NOT NULL COMMENT '标签名，唯一',
    use_count  INT         NOT NULL DEFAULT 0 COMMENT '被引用次数',
    created_at DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uk_tag_name (name),
    KEY idx_tag_use (use_count)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT ='标签字典';

CREATE TABLE IF NOT EXISTS post_tag (
    id      BIGINT NOT NULL AUTO_INCREMENT,
    post_id BIGINT NOT NULL,
    tag_id  BIGINT NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_post_tag (post_id, tag_id),
    KEY idx_pt_tag (tag_id),
    CONSTRAINT fk_pt_post FOREIGN KEY (post_id) REFERENCES post (id) ON DELETE CASCADE,
    CONSTRAINT fk_pt_tag FOREIGN KEY (tag_id) REFERENCES tag (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT ='动态-标签关联';

CREATE TABLE IF NOT EXISTS comment (
    id         BIGINT       NOT NULL AUTO_INCREMENT,
    post_id    BIGINT       NOT NULL,
    user_id    BIGINT       NOT NULL,
    parent_id  BIGINT       NOT NULL DEFAULT 0 COMMENT '0 为一级评论，否则为回复的评论ID',
    content    VARCHAR(500) NOT NULL,
    status     TINYINT      NOT NULL DEFAULT 1 COMMENT '1 正常，0 隐藏',
    created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at DATETIME     DEFAULT NULL,
    PRIMARY KEY (id),
    KEY idx_comment_post (post_id, created_at),
    CONSTRAINT fk_comment_post FOREIGN KEY (post_id) REFERENCES post (id) ON DELETE CASCADE,
    CONSTRAINT fk_comment_user FOREIGN KEY (user_id) REFERENCES sys_user (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT ='评论与回复';

CREATE TABLE IF NOT EXISTS like_record (
    id         BIGINT   NOT NULL AUTO_INCREMENT,
    post_id    BIGINT   NOT NULL,
    user_id    BIGINT   NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uk_like (post_id, user_id),
    KEY idx_like_user (user_id),
    CONSTRAINT fk_like_post FOREIGN KEY (post_id) REFERENCES post (id) ON DELETE CASCADE,
    CONSTRAINT fk_like_user FOREIGN KEY (user_id) REFERENCES sys_user (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT ='点赞记录（唯一约束防重复）';

CREATE TABLE IF NOT EXISTS rating (
    id         BIGINT   NOT NULL AUTO_INCREMENT,
    post_id    BIGINT   NOT NULL,
    user_id    BIGINT   NOT NULL,
    score      TINYINT  NOT NULL COMMENT '1-5 分',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uk_rating (post_id, user_id),
    KEY idx_rating_post (post_id),
    CONSTRAINT fk_rating_post FOREIGN KEY (post_id) REFERENCES post (id) ON DELETE CASCADE,
    CONSTRAINT fk_rating_user FOREIGN KEY (user_id) REFERENCES sys_user (id),
    CONSTRAINT ck_rating_score CHECK (score BETWEEN 1 AND 5)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT ='1-5 分评分（一人一帖一条）';

CREATE TABLE IF NOT EXISTS audit_log (
    id            BIGINT      NOT NULL AUTO_INCREMENT,
    admin_id      BIGINT      NOT NULL,
    target_type   VARCHAR(16) NOT NULL COMMENT 'POST / USER / COMMENT',
    target_id     BIGINT      NOT NULL,
    action        VARCHAR(32) NOT NULL COMMENT 'APPROVE / REJECT / DELETE / DISABLE_USER 等',
    reason        VARCHAR(255) DEFAULT NULL,
    before_status VARCHAR(16) DEFAULT NULL,
    after_status  VARCHAR(16) DEFAULT NULL,
    created_at    DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_audit_target (target_type, target_id),
    KEY idx_audit_created (created_at),
    CONSTRAINT fk_audit_admin FOREIGN KEY (admin_id) REFERENCES sys_user (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT ='审核审计日志（唯一事实源）';

INSERT IGNORE INTO tag (id, name, use_count) VALUES
    (1, '班级活动', 0),
    (2, '学习打卡', 0),
    (3, '校园美食', 0),
    (4, '运动健身', 0),
    (5, '旅行摄影', 0);
