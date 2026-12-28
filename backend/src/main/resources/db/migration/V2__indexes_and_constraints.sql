-- ============================================================================
-- CampusCircle V2 Security Columns & Query Performance Indexes
-- ============================================================================

ALTER TABLE post
    ADD COLUMN deleted_by_admin TINYINT(1) NOT NULL DEFAULT 0 COMMENT '1 表示管理员删除，禁止作者自行恢复';

ALTER TABLE sys_user
    ADD COLUMN last_login_at DATETIME DEFAULT NULL COMMENT '最近一次登录时间';

CREATE INDEX idx_post_feed ON post (status, visibility, deleted_at, created_at);
CREATE INDEX idx_post_appeal ON post (appeal_status, appealed_at);
CREATE INDEX idx_dm_pair ON direct_message (sender_id, receiver_id, created_at);
CREATE INDEX idx_dm_recv_pair ON direct_message (receiver_id, sender_id, is_read);
CREATE INDEX idx_notif_target_created ON notification (target_user_id, created_at);
CREATE INDEX idx_notif_post ON notification (post_id);
CREATE INDEX idx_comment_user ON comment (user_id, created_at);
CREATE INDEX idx_comment_parent ON comment (parent_id);
CREATE INDEX idx_like_user_created ON like_record (user_id, created_at);
CREATE INDEX idx_fav_user_created ON post_favorite (user_id, created_at);
