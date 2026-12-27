#!/usr/bin/env bash
set -euo pipefail

# 只使用本次新建的隔离容器，无宿主机端口、已有卷或外部数据库连接。
export FLYWAY_USER=root FLYWAY_HOST=127.0.0.1
FLYWAY_PASSWORD=$(openssl rand -hex 20)
export FLYWAY_PASSWORD
container=$(docker run --rm -d --network none --tmpfs /var/lib/mysql \
  -e MYSQL_DATABASE=ayeezblog -e MYSQL_ROOT_PASSWORD="$FLYWAY_PASSWORD" "${1:-mysql:9.7}")
trap 'docker stop -t 5 "$container" >/dev/null' EXIT
export FLYWAY_NETWORK="container:$container"
mysql_test() {
  docker exec -i -e MYSQL_PWD="$FLYWAY_PASSWORD" "$container" mysql -h127.0.0.1 -uroot ayeezblog "$@"
}
for attempt in {1..90}; do
  if mysql_test -e 'SELECT VERSION()' 2>/dev/null; then break; fi
  if [[ $attempt == 90 ]]; then docker logs "$container"; exit 1; fi
  sleep 1
done

if [[ ${2:-} == baseline ]]; then
  # 模拟已用快照初始化的完整库，显式接管后不能再执行 V1。
  mysql_test < db/schema.sql
  # 未登记的非空库必须先被拒绝，且不得写入版本历史。
  if refusal=$(bash db/flyway/run.sh migrate 2>&1); then
    echo '错误接管了未登记的非空库' >&2
    exit 1
  elif [[ $refusal != *"Found non-empty schema"* ]]; then
    echo "$refusal" >&2
    exit 1
  fi
  test "$(mysql_test -Nse "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='ayeezblog' AND table_name='flyway_schema_history'")" = 0
  bash db/flyway/run.sh baseline
fi
bash db/flyway/run.sh migrate
bash db/flyway/run.sh validate
mysql_test < db/test/empty-schema.sql
