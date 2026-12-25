-- MySQL 8，已安装会员中心的博客在本地或升级时单独执行。
-- 每个账号的两项工具各有一份私有状态。版本用于拒绝其他设备的过期写入。
CREATE TABLE IF NOT EXISTS member_tool_state (
    uid BIGINT NOT NULL,
    tool VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    version BIGINT NOT NULL,
    payload MEDIUMTEXT NOT NULL,
    updated BIGINT NOT NULL,
    PRIMARY KEY (uid, tool),
    CONSTRAINT chk_member_tool_name CHECK (tool IN ('ai-skills', 'fault-lab')),
    CONSTRAINT chk_member_tool_payload CHECK (JSON_VALID(payload))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
