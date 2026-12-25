-- 技能广场只保存公开搜索词的每日次数，不存用户标识、原始输入或私有技能。
CREATE TABLE IF NOT EXISTS skill_search_daily (
    stat_date DATE NOT NULL,
    term VARCHAR(64) COLLATE utf8mb4_bin NOT NULL,
    search_count BIGINT UNSIGNED NOT NULL,
    PRIMARY KEY (stat_date, term)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
