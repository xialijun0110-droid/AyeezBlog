-- MySQL 8.0.13+，在 xia-auth.sql 后执行一次。使用行格式日志，在无并发注册的窗口执行。
-- 先回填存量行，避免在有数据的表上直接添加非确定性默认值。
ALTER TABLE `user`
    ADD COLUMN public_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NULL,
    ADD UNIQUE KEY uq_user_public_id (public_id);

UPDATE `user` SET public_id = LOWER(HEX(RANDOM_BYTES(16))) WHERE public_id IS NULL;

ALTER TABLE `user`
    MODIFY COLUMN public_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin
        NOT NULL DEFAULT (LOWER(HEX(RANDOM_BYTES(16)))) COMMENT '个人主页公开标识';
