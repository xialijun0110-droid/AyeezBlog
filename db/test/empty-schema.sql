-- 导入 schema.sql 后，仅在隔离的全新 ayeezblog 库执行。断言失败时 mysql 批处理返回非零。
SET NAMES utf8mb4;
CREATE TEMPORARY TABLE schema_checks (
    scenario VARCHAR(80) PRIMARY KEY,
    passed BOOLEAN NOT NULL CHECK (passed = TRUE)
);

INSERT INTO schema_checks VALUES
    ('empty users', NOT EXISTS (SELECT 1 FROM `user`)),
    ('roles', (SELECT COUNT(*) FROM auth_role WHERE role_id IN (0, 1, 2)) = 3),
    ('admin permission', EXISTS (SELECT 1 FROM auth_permission WHERE role_id = 1 AND permission = 'admin:manage')),
    ('no reader admin permission', NOT EXISTS (SELECT 1 FROM auth_permission WHERE role_id = 0 AND permission <> 'blog:read'));

-- 临时副本覆盖部署脚本创建管理员及第三方无密码注册的列默认值，不向业务表写入。
CREATE TEMPORARY TABLE schema_users LIKE `user`;
INSERT INTO schema_users (username, nickname, password, role, status)
VALUES ('admin', '测试', 'test-hash', 1, 1);
INSERT INTO schema_users (username, nickname, avatar) VALUES ('reader', '读者', '');
INSERT INTO schema_checks
SELECT 'public id and date', COUNT(DISTINCT public_id) = 2
FROM schema_users WHERE public_id REGEXP '^[0-9a-f]{32}$' AND created_at IS NOT NULL;

-- 直接解析关键列和跨表连接，同时验证 post_id 排序规则与 blog_post.id 一致。
SELECT u.email, u.verified_at, u.password_changed_at, u.last_login_at, p.details, s.method
FROM `user` u JOIN member_profile p ON p.uid = u.id JOIN auth_session s ON s.uid = u.id LIMIT 0;
SELECT c.client_id, a.authorization_code_value, g.authorities
FROM oauth2_registered_client c JOIN oauth2_authorization a ON a.registered_client_id = c.id
JOIN oauth2_authorization_consent g ON g.registered_client_id = c.id LIMIT 0;
SELECT p.id, i.saved, n.body, c.created
FROM blog_post p JOIN member_item i ON i.post_id = p.id JOIN member_note n ON n.post_id = p.id
JOIN member_comment c ON c.post_id = p.id LIMIT 0;
SELECT r.share_digest, r.snapshot, v.document, f.color
FROM member_resume r JOIN member_resume_revision v ON v.resume_id = r.id
JOIN member_resume_favorite f ON f.uid = r.uid LIMIT 0;
SELECT local_data, thumbnail, object_key FROM blog_media LIMIT 0;
SELECT tool, version, payload FROM member_tool_state LIMIT 0;
SELECT term, search_count FROM skill_search_daily LIMIT 0;
