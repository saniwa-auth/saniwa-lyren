#!/bin/sh
# Needs cargo, clippy, openssl and Docker, and starts its own postgres:16.
set -eu

root=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
container=
export CARGO_BUILD_JOBS=4

cleanup() {
  [ -z "$container" ] || docker rm -f "$container" >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT
trap 'exit 1' INT TERM

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

# Only `shared` is mounted, so that the keys of the CAs never reach the container.
create_certificates() {
  shared="$work/shared"
  mkdir "$shared" "$shared/init"

  for ca in ca other-ca; do
    cat >"$work/$ca.cnf" <<CONFIG
[req]
distinguished_name = name
prompt = no
x509_extensions = extensions
[name]
CN = saniwa test $ca
[extensions]
basicConstraints = critical, CA:TRUE
keyUsage = critical, keyCertSign, cRLSign
subjectKeyIdentifier = hash
CONFIG
    openssl req -x509 -newkey rsa:2048 -nodes -days 1 -config "$work/$ca.cnf" \
      -keyout "$work/$ca.key" -out "$shared/$ca.pem" 2>"$work/openssl.log" ||
      { cat "$work/openssl.log" >&2; fail "the CA $ca was not created"; }
  done

  cat >"$work/server.cnf" <<'CONFIG'
[req]
distinguished_name = name
prompt = no
[name]
CN = localhost
CONFIG
  cat >"$work/server.ext" <<'CONFIG'
basicConstraints = critical, CA:FALSE
keyUsage = critical, digitalSignature, keyEncipherment
extendedKeyUsage = serverAuth
subjectAltName = DNS:localhost
CONFIG
  openssl req -newkey rsa:2048 -nodes -config "$work/server.cnf" \
    -keyout "$shared/server.key" -out "$work/server.csr" 2>"$work/openssl.log" ||
    { cat "$work/openssl.log" >&2; fail "the server key was not created"; }
  openssl x509 -req -in "$work/server.csr" -days 1 -set_serial 1 \
    -CA "$shared/ca.pem" -CAkey "$work/ca.key" -extfile "$work/server.ext" \
    -out "$shared/server.pem" 2>"$work/openssl.log" ||
    { cat "$work/openssl.log" >&2; fail "the server certificate was not signed"; }

  cat >"$shared/init/tls.sh" <<'SCRIPT'
#!/bin/sh
set -eu
cp /shared/server.pem /shared/server.key "$PGDATA/"
chmod 600 "$PGDATA/server.key"
cat >>"$PGDATA/postgresql.conf" <<'CONFIG'
ssl = on
ssl_cert_file = 'server.pem'
ssl_key_file = 'server.key'
CONFIG
SCRIPT

  # The user of PostgreSQL in the container is another one, and this key is only for the test.
  chmod 755 "$shared" "$shared/init" "$shared/init/tls.sh"
  chmod 644 "$shared/server.pem" "$shared/server.key"
}

start_postgres() {
  name="saniwa-lyren-server-pg-$$"
  tries=0
  while [ "$(docker ps --format '{{.Names}}' | grep -cE '^(saniwa-lyren-|lyren-)')" -ge 2 ]; do
    tries=$((tries + 1))
    [ "$tries" -lt 60 ] || fail "two check containers are still running"
    sleep 10
  done
  container=$name
  docker run -d --name "$name" --cpus 1 --memory 1g -p 127.0.0.1::5432 \
    --tmpfs /var/lib/postgresql/data -e POSTGRES_HOST_AUTH_METHOD=trust \
    -v "$work/shared:/shared:ro" -v "$work/shared/init:/docker-entrypoint-initdb.d:ro" \
    postgres:16@sha256:f992505e18f114c1e5102ac4dcf00f791b44462f6a423d899320f0bbf80e386f >/dev/null
  # The initialisation server does not listen on TCP, so a TCP answer means the real one is up.
  tries=0
  until docker exec "$name" pg_isready -q -h 127.0.0.1 -U postgres; do
    tries=$((tries + 1))
    [ "$tries" -lt 60 ] || {
      docker logs "$name" >&2
      fail "PostgreSQL did not start"
    }
    sleep 1
  done
  port=$(docker port "$name" 5432/tcp | sed -n 's/^127\.0\.0\.1://p')
  SANIWA_SERVER_POSTGRES_PORT=$port
  SANIWA_SERVER_POSTGRES_CA="$work/shared/ca.pem"
  SANIWA_SERVER_POSTGRES_OTHER_CA="$work/shared/other-ca.pem"
  export SANIWA_SERVER_POSTGRES_PORT SANIWA_SERVER_POSTGRES_CA SANIWA_SERVER_POSTGRES_OTHER_CA
}

echo "== postgres"
create_certificates
start_postgres

# rustup and cargo read the settings of server/ from the current directory.
cd "$root/server"

echo "== clippy"
cargo clippy --locked --all-targets -- -D warnings

echo "== test"
cargo test --locked

echo "OK"
