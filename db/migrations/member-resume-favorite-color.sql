-- MySQL 8，在 member-resume.sql 之后执行。已有收藏保留 NULL，展示模板原色。
ALTER TABLE member_resume_favorite
    ADD COLUMN color CHAR(7) CHARACTER SET ascii NULL COMMENT '收藏时选择的简历主题色 #RRGGBB';
