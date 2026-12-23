-- 在 AyeezBlog 专用库执行一次。保留已有文章，首次修改时自动保存旧版。
CREATE TABLE IF NOT EXISTS blog_setting (
    setting_key VARCHAR(64) PRIMARY KEY,
    payload JSON NOT NULL
);

CREATE TABLE IF NOT EXISTS blog_revision (
    revision_id BIGINT AUTO_INCREMENT PRIMARY KEY,
    post_id VARCHAR(64) NOT NULL,
    saved_at TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP(3),
    snapshot JSON NOT NULL,
    INDEX idx_revision_post (post_id, revision_id DESC),
    CONSTRAINT fk_revision_post FOREIGN KEY (post_id) REFERENCES blog_post(id) ON DELETE CASCADE
);

-- 每个页面实例只计一次阅读。累计可见时长支持重复上报，不保存访客身份和完整来源地址。
CREATE TABLE IF NOT EXISTS blog_reading (
    visit_id CHAR(36) PRIMARY KEY,
    post_id VARCHAR(64) NOT NULL,
    source_host VARCHAR(190) NOT NULL,
    seconds INT UNSIGNED NOT NULL,
    visited_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_read_date (visited_at, post_id),
    CONSTRAINT fk_reading_post FOREIGN KEY (post_id) REFERENCES blog_post(id) ON DELETE CASCADE
);
