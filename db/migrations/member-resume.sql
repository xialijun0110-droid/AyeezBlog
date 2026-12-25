-- MySQL 8，先完成 xia-auth.sql 和 member-center.sql。草稿和分享快照与公开站点资料隔离。
CREATE TABLE IF NOT EXISTS member_resume (
    id CHAR(36) CHARACTER SET ascii PRIMARY KEY,
    uid BIGINT NOT NULL,
    title VARCHAR(80) NOT NULL,
    body MEDIUMTEXT NOT NULL,
    layout JSON NOT NULL,
    page_count INT NOT NULL,
    version BIGINT NOT NULL,
    updated BIGINT NOT NULL,
    trashed BOOLEAN NOT NULL DEFAULT FALSE,
    share_digest CHAR(64) CHARACTER SET ascii,
    share_hash VARCHAR(100),
    share_until BIGINT,
    share_download BOOLEAN NOT NULL DEFAULT FALSE,
    snapshot MEDIUMTEXT,
    UNIQUE KEY uk_resume_digest (share_digest),
    INDEX ix_resume_owner (uid, updated, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS member_resume_revision (
    resume_id CHAR(36) CHARACTER SET ascii NOT NULL,
    version BIGINT NOT NULL,
    saved BIGINT NOT NULL,
    document MEDIUMTEXT NOT NULL,
    PRIMARY KEY (resume_id, version),
    CONSTRAINT fk_resume_version FOREIGN KEY (resume_id) REFERENCES member_resume(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS member_resume_favorite (
    uid BIGINT NOT NULL,
    template VARCHAR(32) NOT NULL,
    PRIMARY KEY (uid, template)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
