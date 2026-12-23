-- 仅索引由博客写入的文件，保留迁移原件以便断网回退。
CREATE TABLE IF NOT EXISTS blog_media (
    id CHAR(36) NOT NULL PRIMARY KEY,
    folder VARCHAR(24) NOT NULL,
    label VARCHAR(160) NOT NULL,
    mime VARCHAR(24) NOT NULL,
    size_bytes INT UNSIGNED NOT NULL,
    sha256 CHAR(64) NOT NULL,
    local_data MEDIUMBLOB,
    thumbnail MEDIUMBLOB,
    bucket VARCHAR(63),
    object_key VARCHAR(240),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_object (bucket,object_key),
    KEY ix_folder_time (folder,created_at),
    KEY ix_time (created_at,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
