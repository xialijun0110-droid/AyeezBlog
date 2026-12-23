FROM mysql:9.6.0
COPY schema.sql /docker-entrypoint-initdb.d/01-schema.sql
# 官方镜像初始化 SQL 时，客户端字符集可能与服务端不同。
RUN sed -i '1iSET NAMES utf8mb4;' /docker-entrypoint-initdb.d/01-schema.sql
COPY --chmod=0644 admin.sh /docker-entrypoint-initdb.d/02-admin.sh
CMD ["mysqld", "--character-set-server=utf8mb4", "--collation-server=utf8mb4_unicode_ci", "--innodb-buffer-pool-size=64M", "--performance-schema=OFF", "--innodb-redo-log-capacity=32M", "--innodb-log-buffer-size=8M", "--max-connections=20", "--table-open-cache=128", "--table-definition-cache=400", "--temptable-max-ram=16M", "--skip-log-bin"]
