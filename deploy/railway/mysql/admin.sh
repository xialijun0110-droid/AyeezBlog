# 仅在首次初始化空卷时由 MySQL 官方入口加载。只接收 BCrypt 哈希。
if [[ ! ${BLOG_ADMIN_HASH:-} =~ ^\$2[aby]\$12\$[A-Za-z0-9./]{53}$ ]]; then
    echo '需要配置管理员 BCrypt 哈希' >&2
    exit 1
fi
docker_process_sql --database=ayeezblog <<SQL
INSERT INTO \`user\` (username, nickname, password, role, status)
VALUES ('admin', 'XIA', '${BLOG_ADMIN_HASH}', 1, 1);
SQL
