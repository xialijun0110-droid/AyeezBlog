ARG AYEEZ_MYSQL_VERSION=9.6.0
FROM mysql:${AYEEZ_MYSQL_VERSION}
COPY schema.sql /docker-entrypoint-initdb.d/01-schema.sql
COPY --chmod=0644 admin.sh /docker-entrypoint-initdb.d/02-admin.sh
CMD ["mysqld", "--character-set-server=utf8mb4", "--collation-server=utf8mb4_unicode_ci", "--innodb-buffer-pool-size=64M", "--performance-schema=OFF", "--innodb-redo-log-capacity=32M", "--innodb-log-buffer-size=8M", "--max-connections=20", "--table-open-cache=128", "--table-definition-cache=400", "--temptable-max-ram=16M", "--skip-log-bin"]
