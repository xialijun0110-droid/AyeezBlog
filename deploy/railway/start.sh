#!/bin/bash
set -eu
umask 077
# Railway 仅对外转发 8080；Java 只侦听同容器内的回环地址。
export SERVER_ADDRESS=127.0.0.1 SERVER_PORT=18091
export SPRING_PROFILES_ACTIVE=dev RUNTIME_CONFIG_PATH=/app/runtime-config.yml
export SPRING_DATASOURCE_HIKARI_MINIMUM_IDLE=0 SPRING_DATASOURCE_HIKARI_MAXIMUM_POOL_SIZE=4
export SPRING_DATASOURCE_HIKARI_IDLE_TIMEOUT=60000 SERVER_TOMCAT_THREADS_MAX=24 SERVER_TOMCAT_THREADS_MIN_SPARE=2
export HM_ADMIN_REQUIRE_MFA=true HM_ADMIN_SESSION_DIRECTORY=/app/admin-sessions
export HM_TRUSTED_PROXY_PATTERN='127[.]0[.]0[.]1'
export HM_ADMIN_ORIGIN="https://${RAILWAY_PUBLIC_DOMAIN:?Missing Railway domain}"
export BLOG_SITE_URL="$HM_ADMIN_ORIGIN"
nginx -t -c /app/nginx.conf
nginx -c /app/nginx.conf -g 'daemon off;' &
proxy=$!
java -Xms48m -Xmx206m -Xss512k -XX:+UseSerialGC -XX:MaxMetaspaceSize=130m -XX:ReservedCodeCacheSize=36m -XX:MaxDirectMemorySize=32m -XX:ActiveProcessorCount=1 -XX:+ExitOnOutOfMemoryError -jar /app/app.jar &
backend=$!
stop() {
  kill -TERM "$proxy" "$backend" 2>/dev/null || true
  wait || true
}
trap 'stop; exit 0' TERM INT
wait -n || true
stop
exit 1
