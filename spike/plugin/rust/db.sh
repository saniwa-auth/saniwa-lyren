#!/bin/sh
set -eu

cd "$(dirname "$0")"
name=saniwa-lyren-plugin-pg
running=$(docker ps --format '{{.Names}}' | grep -c '^saniwa-lyren-' || true)
if [ "$running" -ge 2 ]; then
  echo "$running saniwa-lyren containers are running; try later" >&2
  exit 1
fi

docker run -d --rm --pull never --name "$name" --cpus 1 --memory 1g \
  -p 127.0.0.1::5432 --tmpfs /var/lib/postgresql/data \
  -e POSTGRES_HOST_AUTH_METHOD=trust postgres:16 >/dev/null
trap 'docker stop "$name" >/dev/null' EXIT

# The initialisation server does not listen on TCP, so a TCP answer means the real one is up.
tries=0
until docker exec "$name" pg_isready -q -h 127.0.0.1 -U postgres; do
  tries=$((tries + 1))
  [ "$tries" -lt 60 ] || { echo "PostgreSQL did not start" >&2; exit 1; }
  sleep 1
done

port=$(docker port "$name" 5432/tcp | sed -n 's/^127\.0\.0\.1://p')
SANIWA_PG_PORT=$port timeout 600 cargo test --locked -j 4 --test database -- \
  --ignored --test-threads=1 --nocapture
