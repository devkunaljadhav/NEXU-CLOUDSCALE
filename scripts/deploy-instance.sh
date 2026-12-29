#!/bin/bash
set -euo pipefail

source /etc/nexu-instance.env
exec 9>/run/nexu-deploy.lock
flock -n 9 || exit 0

install -d -m 0700 /run/nexu
aws ssm get-parameter \
  --name "$IMAGE_TAG_PARAMETER" \
  --query 'Parameter.Value' \
  --output text > /run/nexu/image-tag
IMAGE_TAG="$(tr -d '\r\n' </run/nexu/image-tag)"
if [[ ! "$IMAGE_TAG" =~ ^release-[a-f0-9]{7,40}$ ]]; then
  echo "Deployment image tag from Parameter Store is invalid." >&2
  exit 1
fi

aws secretsmanager get-secret-value \
  --secret-id "$ATLAS_SECRET_ARN" \
  --query 'SecretString' \
  --output text | tr -d '\r\n' > /run/nexu/mongodb_uri
chmod 0400 /run/nexu/mongodb_uri
chown 1000:1000 /run/nexu/mongodb_uri

INSTANCE_TOKEN="$(curl -fsS -X PUT \
  http://169.254.169.254/latest/api/token \
  -H 'X-aws-ec2-metadata-token-ttl-seconds: 60')"
INSTANCE_ID="$(curl -fsS \
  -H "X-aws-ec2-metadata-token: ${INSTANCE_TOKEN}" \
  http://169.254.169.254/latest/meta-data/instance-id)"
ECR_REGISTRY="${AWS_ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com"

aws ecr get-login-password --region "$AWS_REGION" |
  docker login --username AWS --password-stdin "$ECR_REGISTRY"
docker network inspect nexu >/dev/null 2>&1 || docker network create nexu
docker pull "${BACKEND_REPOSITORY_URL}:${IMAGE_TAG}"
docker pull "${FRONTEND_REPOSITORY_URL}:${IMAGE_TAG}"

docker rm -f nexu-web nexu-api >/dev/null 2>&1 || true
docker run -d \
  --name nexu-api \
  --restart unless-stopped \
  --network nexu \
  --network-alias nexu-backend \
  --env PORT=5000 \
  --env NODE_ENV=production \
  --env DATABASE_MODE=mongodb \
  --env MONGODB_URI_FILE=/run/secrets/mongodb_uri \
  --mount type=bind,source=/run/nexu/mongodb_uri,target=/run/secrets/mongodb_uri,readonly \
  --log-driver awslogs \
  --log-opt "awslogs-region=${AWS_REGION}" \
  --log-opt "awslogs-group=${LOG_GROUP_NAME}" \
  --log-opt "awslogs-stream=backend-${INSTANCE_ID}" \
  --log-opt awslogs-create-group=false \
  "${BACKEND_REPOSITORY_URL}:${IMAGE_TAG}"

for attempt in $(seq 1 60); do
  state="$(docker inspect --format '{{.State.Health.Status}}' nexu-api 2>/dev/null || true)"
  [[ "$state" == "healthy" ]] && break
  if [[ "$attempt" -eq 60 ]]; then
    docker logs nexu-api >&2
    echo "Backend did not become ready." >&2
    exit 1
  fi
  sleep 5
done

docker run -d \
  --name nexu-web \
  --restart unless-stopped \
  --network nexu \
  --publish 8080:80 \
  --log-driver awslogs \
  --log-opt "awslogs-region=${AWS_REGION}" \
  --log-opt "awslogs-group=${LOG_GROUP_NAME}" \
  --log-opt "awslogs-stream=frontend-${INSTANCE_ID}" \
  --log-opt awslogs-create-group=false \
  "${FRONTEND_REPOSITORY_URL}:${IMAGE_TAG}"

for attempt in $(seq 1 30); do
  if curl -fsS http://127.0.0.1:8080/health/ready >/dev/null; then
    printf '%s\n' "$IMAGE_TAG" >/var/lib/nexu/current-release
    echo "NEXU release ${IMAGE_TAG} is ready."
    exit 0
  fi
  sleep 5
done

docker logs nexu-web >&2
echo "Nginx frontend did not become ready." >&2
exit 1
