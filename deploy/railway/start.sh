#!/bin/bash
set -eu
umask 077
# Railway 仅对外转发 8080；Java 只侦听同容器内的回环地址。
export SERVER_ADDRESS=127.0.0.1 SERVER_PORT=18091
export SPRING_PROFILES_ACTIVE=dev RUNTIME_CONFIG_PATH=/app/runtime-config.yml
export SPRING_DATASOURCE_HIKARI_MINIMUMIDLE=0 SPRING_DATASOURCE_HIKARI_MAXIMUMPOOLSIZE=4
# 不保活数据库。连接池在首个请求时容纳 MySQL 冷启动，单次拨号失败可在池内重试。
export SPRING_DATASOURCE_HIKARI_INITIALIZATIONFAILTIMEOUT=-1
export SPRING_DATASOURCE_HIKARI_CONNECTIONTIMEOUT=18000
export SPRING_DATASOURCE_HIKARI_VALIDATIONTIMEOUT=3000
export SPRING_DATASOURCE_URL="jdbc:mysql://${HM_DB_HOST:?Missing MySQL host}:${HM_DB_PORT:-3306}/ayeezblog?connectTimeout=4000&preserveInstants=true&connectionTimeZone=UTC&forceConnectionTimeZoneToSession=true"
export SPRING_DATASOURCE_HIKARI_IDLETIMEOUT=60000 SERVER_TOMCAT_THREADS_MAX=24 SERVER_TOMCAT_THREADS_MIN_SPARE=2
export HM_ADMIN_REQUIRE_MFA=true HM_ADMIN_SESSION_DIRECTORY=/app/admin-sessions
export HM_TRUSTED_PROXY_PATTERN='127[.]0[.]0[.]1'
export HM_ADMIN_ORIGIN="https://${RAILWAY_PUBLIC_DOMAIN:?Missing Railway domain}"
# 待迁移完成后再开启 XIA_AUTH_ENABLED。签名和主密钥须由环境注入并在重新部署时保留。
export XIA_AUTH_ISSUER="${XIA_AUTH_ISSUER:-$HM_ADMIN_ORIGIN}"
export BLOG_SITE_URL="$HM_ADMIN_ORIGIN"
nginx -t -c /app/nginx.conf
nginx -c /app/nginx.conf -g 'daemon off;' &
proxy=$!
# 单核小内存实例只使用 C1 编译器，缩短从休眠恢复到可处理请求的时间。
java -XX:TieredStopAtLevel=1 -Xms48m -Xmx206m -Xss512k -XX:+UseSerialGC -XX:MaxMetaspaceSize=130m -XX:ReservedCodeCacheSize=36m -XX:MaxDirectMemorySize=32m -XX:ActiveProcessorCount=1 -XX:+ExitOnOutOfMemoryError -jar /app/app.jar &
backend=$!
stop() {
  kill -TERM "$proxy" "$backend" 2>/dev/null || true
  wait || true
}
trap 'stop; exit 0' TERM INT
wait -n || true
stop
exit 1
