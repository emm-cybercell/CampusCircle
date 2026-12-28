-- ============================================================================
-- CampusCircle V1 Baseline Schema (MySQL 8.0 / utf8mb4)
-- Clean production baseline: 15 tables + default topic tags, ZERO demo posts/users.
-- ============================================================================

CREATE TABLE IF NOT EXISTS sys_user (
    id              BIGINT       NOT NULL AUTO_INCREMENT COMMENT '用户ID',
    username        VARCHAR(32)  NOT NULL COMMENT '登录名，唯一',
    student_no      VARCHAR(32)  DEFAULT NULL COMMENT '学号/账号标识，唯一',
    password_hash   VARCHAR(100) NOT NULL COMMENT 'BCrypt 哈希',
    nickname        VARCHAR(32)  NOT NULL COMMENT '昵称',
    avatar_url      VARCHAR(255) DEFAULT NULL COMMENT '头像地址',
    bio             VARCHAR(200) DEFAULT NULL COMMENT '一句话简介',
    class_name      VARCHAR(64)  DEFAULT NULL COMMENT '班级/院系',
    role            VARCHAR(16)  NOT NULL DEFAULT 'USER' COMMENT 'USER / ADMIN',
    status          TINYINT      NOT NULL DEFAULT 1 COMMENT '1 正常，0 禁用',
    must_change_pwd TINYINT(1)   NOT NULL DEFAULT 0 COMMENT '1 首次登录或被重置密码后必须先改密',
    token_version   INT          NOT NULL DEFAULT 1 COMMENT '令牌版本：改密/封禁/登出时 +1',
    created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uk_user_username (username),
    UNIQUE KEY uk_user_student_no (student_no)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci COMMENT = '用户与管理员';

CREATE TABLE IF NOT EXISTS post (
    id               BIGINT        NOT NULL AUTO_INCREMENT COMMENT '动态ID',
    user_id          BIGINT        NOT NULL COMMENT '作者ID',
    title            VARCHAR(80)   DEFAULT NULL COMMENT '动态标题',
    content          VARCHAR(1000) NOT NULL DEFAULT '' COMMENT '正文',
    status           VARCHAR(16)   NOT NULL DEFAULT 'PUBLISHED' COMMENT 'PUBLISHED / PENDING / REJECTED',
    risk_score       DECIMAL(3, 2) NOT NULL DEFAULT 0.00 COMMENT 'AI 风险分 0-1',
    review_note      VARCHAR(255)  DEFAULT NULL COMMENT 'AI 理由或人工审核备注',
    like_count       INT           NOT NULL DEFAULT 0,
    comment_count    INT           NOT NULL DEFAULT 0,
    rating_sum       INT           NOT NULL DEFAULT 0,
    rating_count     INT           NOT NULL DEFAULT 0,
    visibility       VARCHAR(8)    NOT NULL DEFAULT 'PUBLIC' COMMENT 'PUBLIC / PRIVATE',
    dfa_level        VARCHAR(16)   NOT NULL DEFAULT 'NONE' COMMENT 'NONE / HINT / DOWNGRADE / BLOCK',
    appeal_status    VARCHAR(16)   NOT NULL DEFAULT 'NONE' COMMENT 'NONE / PENDING / APPROVED / REJECTED',
    appeal_reason    VARCHAR(300)  DEFAULT NULL COMMENT '申诉理由',
    appealed_at      DATETIME      DEFAULT NULL COMMENT '最近一次申诉时间',
    appeal_reply     VARCHAR(255)  DEFAULT NULL COMMENT '申诉处理回复',
    appeal_count     INT           NOT NULL DEFAULT 0 COMMENT '已申诉次数（最多 2 次）',
    created_at       DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at       DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    deleted_at       DATETIME      DEFAULT NULL COMMENT '软删除时间',
    PRIMARY KEY (id),
    KEY idx_post_user_created (user_id, created_at),
    KEY idx_post_created (created_at),
    KEY idx_post_status_risk (status, risk_score),
    CONSTRAINT fk_post_user FOREIGN KEY (user_id) REFERENCES sys_user (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci COMMENT = '图文/视频动态';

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
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci COMMENT = '动态媒体';

CREATE TABLE IF NOT EXISTS tag (
    id         BIGINT      NOT NULL AUTO_INCREMENT,
    name       VARCHAR(24) NOT NULL COMMENT '标签名，唯一（不带 #）',
    use_count  INT         NOT NULL DEFAULT 0 COMMENT '被引用次数',
    created_at DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uk_tag_name (name),
    KEY idx_tag_use (use_count)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci COMMENT = '标签字典';

CREATE TABLE IF NOT EXISTS post_tag (
    id      BIGINT NOT NULL AUTO_INCREMENT,
    post_id BIGINT NOT NULL,
    tag_id  BIGINT NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_post_tag (post_id, tag_id),
    KEY idx_pt_tag (tag_id),
    CONSTRAINT fk_pt_post FOREIGN KEY (post_id) REFERENCES post (id) ON DELETE CASCADE,
    CONSTRAINT fk_pt_tag FOREIGN KEY (tag_id) REFERENCES tag (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci COMMENT = '动态-标签关联';

CREATE TABLE IF NOT EXISTS comment (
    id               BIGINT       NOT NULL AUTO_INCREMENT,
    post_id          BIGINT       NOT NULL,
    user_id          BIGINT       NOT NULL,
    parent_id        BIGINT       NOT NULL DEFAULT 0 COMMENT '0 为一级评论，否则为所属一级评论ID',
    reply_to_user_id BIGINT       DEFAULT NULL COMMENT '被回复的用户ID',
    content          VARCHAR(500) NOT NULL,
    status           TINYINT      NOT NULL DEFAULT 1 COMMENT '1 正常，0 隐藏',
    created_at       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at       DATETIME     DEFAULT NULL,
    PRIMARY KEY (id),
    KEY idx_comment_post (post_id, created_at),
    CONSTRAINT fk_comment_post FOREIGN KEY (post_id) REFERENCES post (id) ON DELETE CASCADE,
    CONSTRAINT fk_comment_user FOREIGN KEY (user_id) REFERENCES sys_user (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci COMMENT = '评论与回复';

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
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci COMMENT = '点赞记录';

CREATE TABLE IF NOT EXISTS rating (
    id         BIGINT   NOT NULL AUTO_INCREMENT,
    post_id    BIGINT   NOT NULL,
    user_id    BIGINT   NOT NULL,
    score      TINYINT  NOT NULL COMMENT '1-5 分',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uk_rating (post_id, user_id),
    CONSTRAINT fk_rating_post FOREIGN KEY (post_id) REFERENCES post (id) ON DELETE CASCADE,
    CONSTRAINT fk_rating_user FOREIGN KEY (user_id) REFERENCES sys_user (id),
    CONSTRAINT ck_rating_score CHECK (score BETWEEN 1 AND 5)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci COMMENT = '1-5 分评分';

CREATE TABLE IF NOT EXISTS audit_log (
    id            BIGINT       NOT NULL AUTO_INCREMENT,
    admin_id      BIGINT       NOT NULL,
    target_type   VARCHAR(16)  NOT NULL COMMENT 'POST / USER / COMMENT / TAG / APPEAL',
    target_id     BIGINT       NOT NULL,
    action        VARCHAR(32)  NOT NULL,
    reason        VARCHAR(255) DEFAULT NULL,
    before_status VARCHAR(16)  DEFAULT NULL,
    after_status  VARCHAR(16)  DEFAULT NULL,
    created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_audit_target (target_type, target_id),
    KEY idx_audit_created (created_at),
    CONSTRAINT fk_audit_admin FOREIGN KEY (admin_id) REFERENCES sys_user (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci COMMENT = '管理员审核审计日志';

CREATE TABLE IF NOT EXISTS media_asset (
    id               BIGINT       NOT NULL AUTO_INCREMENT,
    uploader_id      BIGINT       NOT NULL,
    kind             VARCHAR(8)   NOT NULL COMMENT 'IMAGE / VIDEO',
    url              VARCHAR(255) NOT NULL,
    thumb_url        VARCHAR(255) DEFAULT NULL,
    transcode_status VARCHAR(16)  NOT NULL DEFAULT 'READY',
    duration_sec     INT          NOT NULL DEFAULT 0,
    size_bytes       BIGINT       DEFAULT NULL,
    aspect_ratio     VARCHAR(16)  DEFAULT NULL,
    created_at       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_asset_uploader (uploader_id, created_at),
    CONSTRAINT fk_asset_uploader FOREIGN KEY (uploader_id) REFERENCES sys_user (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci COMMENT = '上传媒体登记';

CREATE TABLE IF NOT EXISTS post_favorite (
    id         BIGINT   NOT NULL AUTO_INCREMENT,
    post_id    BIGINT   NOT NULL,
    user_id    BIGINT   NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uk_favorite (post_id, user_id),
    KEY idx_favorite_user (user_id),
    CONSTRAINT fk_favorite_post FOREIGN KEY (post_id) REFERENCES post (id) ON DELETE CASCADE,
    CONSTRAINT fk_favorite_user FOREIGN KEY (user_id) REFERENCES sys_user (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci COMMENT = '收藏记录';

CREATE TABLE IF NOT EXISTS draft (
    id           BIGINT        NOT NULL AUTO_INCREMENT,
    user_id      BIGINT        NOT NULL,
    title        VARCHAR(80)   DEFAULT NULL,
    content      VARCHAR(1000) NOT NULL DEFAULT '',
    media_type   VARCHAR(8)    NOT NULL DEFAULT 'TEXT',
    media_json   LONGTEXT      DEFAULT NULL,
    aspect_ratio VARCHAR(16)   DEFAULT NULL,
    tags_json    VARCHAR(512)  DEFAULT NULL,
    created_at   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_draft_user (user_id, updated_at),
    CONSTRAINT fk_draft_user FOREIGN KEY (user_id) REFERENCES sys_user (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci COMMENT = '草稿箱';

CREATE TABLE IF NOT EXISTS user_follow (
    id          BIGINT   NOT NULL AUTO_INCREMENT,
    follower_id BIGINT   NOT NULL,
    followee_id BIGINT   NOT NULL,
    created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uk_follow (follower_id, followee_id),
    KEY idx_follow_followee (followee_id),
    CONSTRAINT fk_follow_follower FOREIGN KEY (follower_id) REFERENCES sys_user (id),
    CONSTRAINT fk_follow_followee FOREIGN KEY (followee_id) REFERENCES sys_user (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci COMMENT = '关注关系';

CREATE TABLE IF NOT EXISTS notification (
    id             BIGINT       NOT NULL AUTO_INCREMENT,
    type           VARCHAR(16)  NOT NULL COMMENT 'LIKE / FAVORITE / COMMENT / REPLY / FOLLOW / AUDIT',
    actor_id       BIGINT       NOT NULL,
    target_user_id BIGINT       NOT NULL,
    post_id        BIGINT       DEFAULT NULL,
    post_title     VARCHAR(120) DEFAULT NULL,
    snippet        VARCHAR(255) DEFAULT NULL,
    is_read        TINYINT(1)   NOT NULL DEFAULT 0,
    created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_notif_target (target_user_id, is_read, created_at),
    KEY idx_notif_actor (actor_id),
    CONSTRAINT fk_notif_actor FOREIGN KEY (actor_id) REFERENCES sys_user (id),
    CONSTRAINT fk_notif_target FOREIGN KEY (target_user_id) REFERENCES sys_user (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci COMMENT = '互动与审核通知';

CREATE TABLE IF NOT EXISTS direct_message (
    id          BIGINT       NOT NULL AUTO_INCREMENT,
    thread_id   VARCHAR(64)  NOT NULL COMMENT 'dm_<小id>_<大id>',
    sender_id   BIGINT       NOT NULL,
    receiver_id BIGINT       NOT NULL,
    content     VARCHAR(500) NOT NULL,
    is_read     TINYINT(1)   NOT NULL DEFAULT 0,
    created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_dm_thread (thread_id, created_at),
    KEY idx_dm_receiver (receiver_id, is_read),
    CONSTRAINT fk_dm_sender FOREIGN KEY (sender_id) REFERENCES sys_user (id),
    CONSTRAINT fk_dm_receiver FOREIGN KEY (receiver_id) REFERENCES sys_user (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci COMMENT = '私信';

-- 基础话题标签字典（零演示内容、零演示用户）
INSERT IGNORE INTO tag (name, use_count) VALUES
    ('校园生活', 0),
    ('学习打卡', 0),
    ('校园美食', 0),
    ('运动健身', 0),
    ('摄影打卡', 0),
    ('社团日常', 0),
    ('班级活动', 0);
