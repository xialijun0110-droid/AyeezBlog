#!/usr/bin/env bash
set -euo pipefail

# 独立执行，应用启动和部署均不自动迁移。旧库核对完表结构和备份后才能手动 baseline。
case "${1:-info}" in
  info|validate|baseline|migrate) action=${1:-info} ;;
  *) echo "用法: bash db/flyway/run.sh [info|validate|baseline|migrate]" >&2; exit 2 ;;
esac
: "${FLYWAY_HOST:?请指定目标 MySQL 主机}" "${FLYWAY_USER:?请设置数据库用户}" "${FLYWAY_PASSWORD:?请设置数据库密码}"
dir=$(cd "$(dirname "$0")" && pwd)

# 同一份空库定义作为 V1，后续 V2__*.sql 等放在本目录，历史手工脚本不参与扫描。
docker run --rm --platform linux/amd64 --network "${FLYWAY_NETWORK:-bridge}" \
  --mount "type=bind,src=$dir/../schema.sql,dst=/flyway/ayeez/V1__initial_schema.sql,readonly" \
  --mount "type=bind,src=$dir,dst=/flyway/ayeez/versions,readonly" \
  -e FLYWAY_LOCATIONS=filesystem:/flyway/ayeez \
  -e "FLYWAY_URL=jdbc:mysql://${FLYWAY_HOST}:${FLYWAY_PORT:-3306}/ayeezblog" \
  -e FLYWAY_USER -e FLYWAY_PASSWORD \
  -e FLYWAY_CLEAN_DISABLED=true -e FLYWAY_BASELINE_ON_MIGRATE=false \
  -e FLYWAY_BASELINE_VERSION=1 -e FLYWAY_VALIDATE_MIGRATION_NAMING=true \
  redgate/flyway:12.11.0 "$action"
