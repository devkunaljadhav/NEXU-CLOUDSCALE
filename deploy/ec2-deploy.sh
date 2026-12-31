#!/usr/bin/env bash
set -Eeuo pipefail

: "${API_IMAGE:?API_IMAGE is required}"
: "${MIGRATE_IMAGE:?MIGRATE_IMAGE is required}"
: "${AWS_REGION:?AWS_REGION is required}"

RELEASE_DIR="${RELEASE_DIR:?RELEASE_DIR is required}"
INSTALL_DIR="${INSTALL_DIR:-/opt/nexu}"
ENV_FILE="${ENV_FILE:-$INSTALL_DIR/.env}"
COMPOSE_FILE="$RELEASE_DIR/docker-compose.yml"
NGINX_CONFIG_PATH="$INSTALL_DIR/nginx.conf"

if [[ ! -f "$ENV_FILE" || ! -f "$COMPOSE_FILE" ]]; then
  echo "Missing deployment environment or Compose file" >&2
  exit 1
fi

export API_IMAGE1="$API_IMAGE"
export API_IMAGE2="$API_IMAGE"
export MIGRATE_IMAGE
export NGINX_CONFIG_PATH

compose() {
  docker compose -p nexu --env-file "$ENV_FILE" -f "$COMPOSE_FILE" "$@"
}

wait_healthy() {
  local container="$1"
  local attempt
  local status
  for attempt in $(seq 1 36); do
    status="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$container" 2>/dev/null || true)"
    if [[ "$status" == "healthy" ]]; then
      return 0
    fi
    if [[ "$status" == "exited" || "$status" == "dead" ]]; then
      break
    fi
    sleep 5
  done
  docker logs --tail 100 "$container" >&2 || true
  echo "Container failed health check: $container ($status)" >&2
  return 1
}

reload_nginx() {
  docker exec nexu-nginx nginx -t
  docker exec nexu-nginx nginx -s reload
  wait_healthy nexu-nginx
}

REGISTRY="${API_IMAGE%%/*}"
aws ecr get-login-password --region "$AWS_REGION" |
  docker login --username AWS --password-stdin "$REGISTRY"
docker pull "$API_IMAGE"
docker pull "$MIGRATE_IMAGE"

if ! docker inspect nexu-api1 >/dev/null 2>&1 || ! docker inspect nexu-api2 >/dev/null 2>&1; then
  mkdir -p "$INSTALL_DIR"
  cat "$RELEASE_DIR/nginx.conf" > "$NGINX_CONFIG_PATH"
  compose up -d --no-build
  wait_healthy nexu-api1
  wait_healthy nexu-api2
  wait_healthy nexu-worker
  wait_healthy nexu-nginx
  printf '%s\n' "$API_IMAGE" > "$INSTALL_DIR/current-image"
  exit 0
fi

OLD_API1="$(docker inspect --format '{{.Config.Image}}' nexu-api1)"
OLD_API2="$(docker inspect --format '{{.Config.Image}}' nexu-api2)"
NGINX_BACKUP="$INSTALL_DIR/nginx.conf.previous"
cp "$NGINX_CONFIG_PATH" "$NGINX_BACKUP"

rollback() {
  local failed_step="$1"
  echo "Deployment failed at $failed_step; restoring previous API images" >&2
  if [[ -f "$NGINX_BACKUP" ]]; then
    cat "$NGINX_BACKUP" > "$NGINX_CONFIG_PATH"
    docker exec nexu-nginx nginx -t && docker exec nexu-nginx nginx -s reload || true
  fi

  restore_api1() {
    export API_IMAGE1="$OLD_API1"
    export API_IMAGE2="$OLD_API2"
    local current_image
    current_image="$(docker inspect --format '{{.Config.Image}}' nexu-api1 2>/dev/null || true)"
    if [[ "$current_image" != "$OLD_API1" ]]; then
      compose up -d --no-deps --no-build --force-recreate api1 || true
    fi
    wait_healthy nexu-api1 || true
    reload_nginx || true
  }
  restore_api2() {
    export API_IMAGE1="$OLD_API1"
    export API_IMAGE2="$OLD_API2"
    local current_image
    current_image="$(docker inspect --format '{{.Config.Image}}' nexu-api2 2>/dev/null || true)"
    if [[ "$current_image" != "$OLD_API2" ]]; then
      compose up -d --no-deps --no-build --force-recreate api2 || true
    fi
    wait_healthy nexu-api2 || true
    reload_nginx || true
  }

  if [[ "$failed_step" == "api2" ]]; then
    restore_api2
    restore_api1
  else
    restore_api1
    restore_api2
  fi

  export API_IMAGE1="$OLD_API1"
  export API_IMAGE2="$OLD_API2"
  compose up -d --no-deps --no-build --force-recreate worker || true
  wait_healthy nexu-api1 || true
  wait_healthy nexu-api2 || true
  wait_healthy nexu-worker || true
  wait_healthy nexu-nginx || true
}

compose config --quiet
compose run --rm --no-deps migrate

cat "$RELEASE_DIR/nginx.conf" > "$NGINX_CONFIG_PATH"
if ! reload_nginx; then
  cat "$NGINX_BACKUP" > "$NGINX_CONFIG_PATH"
  docker exec nexu-nginx nginx -t && docker exec nexu-nginx nginx -s reload
  exit 1
fi

export API_IMAGE1="$API_IMAGE"
export API_IMAGE2="$OLD_API2"
if ! compose up -d --no-deps --no-build --force-recreate api1 || ! wait_healthy nexu-api1 || ! reload_nginx; then
  rollback "api1"
  exit 1
fi

export API_IMAGE1="$API_IMAGE"
export API_IMAGE2="$API_IMAGE"
if ! compose up -d --no-deps --no-build --force-recreate api2 || ! wait_healthy nexu-api2 || ! reload_nginx; then
  rollback "api2"
  exit 1
fi

if ! compose up -d --no-deps --no-build --force-recreate worker || ! wait_healthy nexu-worker; then
  rollback "worker"
  exit 1
fi

printf '%s\n' "$API_IMAGE" > "$INSTALL_DIR/current-image"
rm -f "$NGINX_BACKUP"
echo "Deployment healthy: $API_IMAGE"
