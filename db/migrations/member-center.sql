-- 在 xia-auth.sql 之后执行。资料、阅读数据与站点公开设置分开存储。
CREATE TABLE IF NOT EXISTS member_profile (
 uid BIGINT PRIMARY KEY, details JSON, prefs JSON, read_at BIGINT NOT NULL DEFAULT 0,
 closed_at BIGINT, INDEX(closed_at)
);
CREATE TABLE IF NOT EXISTS member_media (
 uid BIGINT NOT NULL, kind VARCHAR(12) NOT NULL, version CHAR(36) NOT NULL,
 image MEDIUMBLOB NOT NULL, PRIMARY KEY(uid,kind), UNIQUE(version)
);
CREATE TABLE IF NOT EXISTS member_item (
 uid BIGINT NOT NULL, post_id VARCHAR(64) NOT NULL,
 folder VARCHAR(40), saved BIGINT, later BIGINT, liked BIGINT,
 visited BIGINT, progress INT NOT NULL DEFAULT 0,
 PRIMARY KEY(uid,post_id), INDEX(uid,saved), INDEX(uid,visited), INDEX(post_id,liked)
);
CREATE TABLE IF NOT EXISTS member_note (
 id BIGINT AUTO_INCREMENT PRIMARY KEY, uid BIGINT NOT NULL, post_id VARCHAR(64) NOT NULL,
 excerpt VARCHAR(1000) NOT NULL, body TEXT NOT NULL, updated BIGINT NOT NULL,
 INDEX(uid,post_id), INDEX(uid,updated)
);
CREATE TABLE IF NOT EXISTS member_follow (
 uid BIGINT NOT NULL, target BIGINT NOT NULL, PRIMARY KEY(uid,target), INDEX(target)
);
CREATE TABLE IF NOT EXISTS member_daily (
 uid BIGINT NOT NULL, day DATE NOT NULL, kind VARCHAR(20) NOT NULL, amount INT NOT NULL DEFAULT 1,
 PRIMARY KEY(uid,day,kind), INDEX(day,uid)
);
CREATE TABLE IF NOT EXISTS member_notice (
 id BIGINT AUTO_INCREMENT PRIMARY KEY, uid BIGINT NOT NULL, body VARCHAR(500) NOT NULL,
 post_id VARCHAR(64), created BIGINT NOT NULL, INDEX(uid,created)
);
CREATE TABLE IF NOT EXISTS member_read (
 uid BIGINT NOT NULL, item VARCHAR(100) NOT NULL, PRIMARY KEY(uid,item)
);
CREATE TABLE IF NOT EXISTS member_token (
 digest CHAR(64) PRIMARY KEY, uid BIGINT NOT NULL, label VARCHAR(50) NOT NULL, scope VARCHAR(24) NOT NULL,
 expires BIGINT NOT NULL, used BIGINT, INDEX(uid)
);
CREATE TABLE IF NOT EXISTS member_comment (
 id BIGINT AUTO_INCREMENT PRIMARY KEY, uid BIGINT NOT NULL, post_id VARCHAR(64) NOT NULL,
 parent BIGINT, body VARCHAR(1000) NOT NULL, created BIGINT NOT NULL, INDEX(uid,id), INDEX(post_id,id)
);
CREATE TABLE IF NOT EXISTS member_passkey (
 credential VARBINARY(1024) PRIMARY KEY, uid BIGINT NOT NULL, public_key BLOB NOT NULL,
 counter BIGINT NOT NULL, label VARCHAR(60) NOT NULL, created BIGINT NOT NULL, UNIQUE(uid,label)
);
CREATE TABLE IF NOT EXISTS member_ceremony (
 digest CHAR(64) PRIMARY KEY, uid BIGINT, kind VARCHAR(12) NOT NULL, options_json TEXT NOT NULL,
 expires BIGINT NOT NULL, INDEX(expires), INDEX(uid)
);
CREATE TABLE IF NOT EXISTS member_visit (
 uid BIGINT NOT NULL, day DATE NOT NULL, post_id VARCHAR(64) NOT NULL, PRIMARY KEY(uid,day,post_id)
);
