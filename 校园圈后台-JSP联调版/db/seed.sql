-- 本地验证用测试数据（不含生产数据）
SET FOREIGN_KEY_CHECKS = 0;
DELETE FROM audit_log;
DELETE FROM post_tag;
DELETE FROM post_media;
DELETE FROM comment;
DELETE FROM like_record;
DELETE FROM rating;
DELETE FROM post;
DELETE FROM sys_user;
DELETE FROM tag;
SET FOREIGN_KEY_CHECKS = 1;

INSERT INTO tag (id, name, use_count) VALUES
(1, '班级活动', 0),
(2, '学习打卡', 0),
(3, '校园美食', 0),
(4, '运动健身', 0),
(5, '旅行摄影', 0);

INSERT INTO sys_user (id, username, password_hash, nickname, avatar_url, bio, role, status, created_at)
VALUES
(1, 'admin', '$2b$10$czl5cVGLmZ7vab.BA0hwXull5oSU59aBtSI8pOeEHnKRrWunMlPqO', '内容管理员', NULL, '班级圈管理员', 'ADMIN', 1, NOW() - INTERVAL 10 DAY),
(2, 'linyi', '$2b$10$czl5cVGLmZ7vab.BA0hwXull5oSU59aBtSI8pOeEHnKRrWunMlPqO', '林一', NULL, '爱拍照', 'USER', 1, NOW() - INTERVAL 8 DAY),
(3, 'chenxm', '$2b$10$czl5cVGLmZ7vab.BA0hwXull5oSU59aBtSI8pOeEHnKRrWunMlPqO', '陈小满', NULL, '干饭第一名', 'USER', 1, NOW() - INTERVAL 7 DAY),
(4, 'suwan', '$2b$10$czl5cVGLmZ7vab.BA0hwXull5oSU59aBtSI8pOeEHnKRrWunMlPqO', '苏晚', NULL, '图书馆常驻', 'USER', 1, NOW() - INTERVAL 6 DAY),
(5, 'zhouya', '$2b$10$czl5cVGLmZ7vab.BA0hwXull5oSU59aBtSI8pOeEHnKRrWunMlPqO', '周予安', NULL, '夜跑选手', 'USER', 1, NOW() - INTERVAL 5 DAY),
(6, 'shenxu', '$2b$10$czl5cVGLmZ7vab.BA0hwXull5oSU59aBtSI8pOeEHnKRrWunMlPqO', '沈叙', NULL, '话不多', 'USER', 0, NOW() - INTERVAL 4 DAY);

INSERT INTO post (id, user_id, content, status, risk_score, review_note, like_count, comment_count, rating_sum, rating_count, created_at)
VALUES
(1, 2, '周末班级团建，有人偷偷带了相机，拍到了很多没见过的表情。', 'PENDING', 0.82, 'AI：疑似含他人隐私信息，建议人工复核', 12, 3, 8, 2, NOW() - INTERVAL 2 HOUR),
(2, 4, '图书馆四楼的日落，期末周唯一的光。', 'PENDING', 0.56, 'AI：图片场景需人工确认', 5, 0, 0, 0, NOW() - INTERVAL 5 HOUR),
(3, 3, '食堂新窗口的番茄牛腩面，排了二十分钟，味道对得起等待。', 'PUBLISHED', 0.12, NULL, 28, 2, 13, 3, NOW() - INTERVAL 1 DAY),
(4, 5, '夜跑五公里，配速终于进六了。', 'PUBLISHED', 0.08, NULL, 9, 0, 5, 1, NOW() - INTERVAL 2 DAY),
(5, 2, '关于今晚自习室占座，有些话想说。', 'REJECTED', 0.91, 'AI 预审自动拒绝：语义存在攻击性', 0, 0, 0, 0, NOW() - INTERVAL 3 DAY);

INSERT INTO post_media (post_id, media_type, url, cover_url, sort_no)
VALUES
(1, 'IMAGE', '/media/demo/team-1.jpg', NULL, 0),
(1, 'IMAGE', '/media/demo/team-2.jpg', NULL, 1),
(2, 'IMAGE', '/media/demo/sunset.jpg', NULL, 0),
(3, 'IMAGE', '/media/demo/noodle.jpg', NULL, 0),
(4, 'IMAGE', '/media/demo/run.jpg', NULL, 0);

INSERT INTO post_tag (post_id, tag_id)
VALUES (1,1),(1,2),(2,5),(3,3),(4,4),(5,2);

INSERT INTO comment (id, post_id, user_id, parent_id, content, status, created_at)
VALUES
(1, 3, 4, 0, '这个窗口在哪？明天就去。', 1, NOW() - INTERVAL 20 HOUR),
(2, 3, 5, 1, '三食堂二楼，靠东边。', 1, NOW() - INTERVAL 18 HOUR),
(3, 1, 3, 0, '拍得真好，求原图！', 1, NOW() - INTERVAL 1 HOUR);

INSERT INTO audit_log (admin_id, target_type, target_id, action, reason, before_status, after_status, created_at)
VALUES
(1, 'POST', 5, 'REJECT', 'AI 预审自动拒绝：语义存在攻击性', 'PENDING', 'REJECTED', NOW() - INTERVAL 3 DAY),
(1, 'POST', 3, 'APPROVE', NULL, 'PENDING', 'PUBLISHED', NOW() - INTERVAL 1 DAY);

-- 让 id 从现有最大值继续
ALTER TABLE sys_user AUTO_INCREMENT = 10;
ALTER TABLE post AUTO_INCREMENT = 10;
ALTER TABLE comment AUTO_INCREMENT = 10;

UPDATE post p SET comment_count = (SELECT COUNT(*) FROM comment c WHERE c.post_id = p.id);
