# NEXU CloudScale Docker Guide

## Docker scope

Docker is used for repeatable frontend/backend packaging. The existing Dockerfiles are production-oriented and are referenced by the EC2 deployment script.

The repository does **not** currently contain a Docker Compose file. Examples in this guide are for future local and EC2 operation.

## Existing backend Dockerfile

Location: `backend/Dockerfile`

```dockerfile
FROM node:20-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY backend/src ./src
USER node
EXPOSE 5000
HEALTHCHECK --interval=20s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:5000/health/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "src/server.js"]
```

Key behaviors:

- Runs as the non-root `node` user.
- Uses production dependencies.
- Exposes backend port 5000.
- Checks `/health/ready`.

## Existing frontend Dockerfile

Location: `frontend/Dockerfile`

```dockerfile
FROM node:20-alpine AS build
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
ARG VITE_API_BASE_URL=/api
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
RUN npm run build

FROM nginx:1.27-alpine
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=20s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q -O - http://127.0.0.1/health/ready >/dev/null || exit 1
```

This is a multi-stage build: Node builds static assets, while Nginx serves the result.

## Build and run locally

From repository root:

```powershell
Set-Location "G:\My Drive\NEXU-CLOUDSCALE"

docker build --file backend/Dockerfile --tag nexu-backend:local .
docker build --file frontend/Dockerfile --build-arg VITE_API_BASE_URL=/api --tag nexu-frontend:local .

docker network create nexu
docker run -d --name nexu-api --network nexu --network-alias nexu-backend `
  --env PORT=5000 `
  --env NODE_ENV=production `
  --env DATABASE_MODE=mock `
  nexu-backend:local

docker run -d --name nexu-web --network nexu --publish 8080:80 nexu-frontend:local
```

Verify:

```powershell
docker ps
docker inspect nexu-api
docker logs --tail 100 nexu-api
docker logs --tail 100 nexu-web
Invoke-RestMethod http://localhost:8080/health
Invoke-RestMethod http://localhost:8080/health/ready
Invoke-RestMethod http://localhost:8080/api/events
```

Open `http://localhost:8080`.

Clean up:

```powershell
docker rm -f nexu-web nexu-api
docker network rm nexu
docker image prune -f
```

## Example Docker Compose

Create `docker-compose.yml` at repository root only when the team chooses Compose for a local/EC2 workflow:

```yaml
services:
  api:
    build:
      context: .
      dockerfile: backend/Dockerfile
    container_name: nexu-api
    restart: unless-stopped
    networks:
      nexu:
        aliases:
          - nexu-backend
    environment:
      PORT: "5000"
      NODE_ENV: "production"
      DATABASE_MODE: "mock"
      FRONTEND_URL: "*"
    expose:
      - "5000"
    healthcheck:
      test:
        - CMD
        - node
        - -e
        - "fetch('http://127.0.0.1:5000/health/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
      interval: 20s
      timeout: 5s
      retries: 3
      start_period: 30s

  web:
    build:
      context: .
      dockerfile: frontend/Dockerfile
      args:
        VITE_API_BASE_URL: /api
    container_name: nexu-web
    restart: unless-stopped
    depends_on:
      api:
        condition: service_healthy
    networks:
      - nexu
    ports:
      - "8080:80"
    healthcheck:
      test: ["CMD-SHELL", "wget -q -O - http://127.0.0.1/health/ready >/dev/null || exit 1"]
      interval: 20s
      timeout: 5s
      retries: 3
      start_period: 10s

networks:
  nexu:
    name: nexu
```

Run:

```powershell
docker compose up --build -d
docker compose ps
docker compose logs --tail=100 api
docker compose logs --tail=100 web
docker compose down
```

Do not include MongoDB in Compose for the Atlas deployment. Atlas is a managed external service.

For a local MongoDB test, replace mock values only in a local `.env` or shell override; never commit Atlas credentials.

## EC2 deployment pattern

The existing `scripts/deploy-instance.sh` is the actual EC2 deployment pattern:

- Reads `/etc/nexu-instance.env`.
- Reads a release tag from SSM.
- Reads the Atlas URI from Secrets Manager.
- Logs in to ECR.
- Creates the `nexu` Docker network.
- Pulls immutable images.
- Removes/recreates containers.
- Uses `unless-stopped`.
- Writes container logs to CloudWatch.
- Publishes readiness only after backend and frontend health checks pass.

No Docker Compose is required because the ASG launch script explicitly starts two containers.

## Image tagging

Use immutable tags:

```text
release-<full-or-short-git-sha>
```

Avoid deploying only `latest` because rollback and auditability become ambiguous.

Example local tagged build:

```powershell
$sha = git rev-parse --short=12 HEAD
docker build --file backend/Dockerfile --tag "nexu-backend:local-$sha" .
docker build --file frontend/Dockerfile --build-arg VITE_API_BASE_URL=/api --tag "nexu-frontend:local-$sha" .
```

## Optional Amazon ECR

Terraform creates two ECR repositories. GitHub Actions pushes:

- `${BACKEND_ECR}:release-<sha>`
- `${FRONTEND_ECR}:release-<sha>`

EC2 logs in through the ECR API and pulls the image matching the SSM parameter.

Recommended lifecycle policy: retain 20-30 recent images and expire untagged images after 7-14 days.

## Container health checks

Backend:

```text
http://127.0.0.1:5000/health/ready
```

Frontend:

```text
http://127.0.0.1/health/ready
```

The frontend health location proxies to `nexu-backend:5000/health/ready`, so frontend health is dependent on backend readiness.

## Logs

Local:

```powershell
docker logs --tail 200 nexu-api
docker logs --tail 200 nexu-web
docker inspect nexu-api
```

EC2:

```bash
sudo docker ps
sudo docker logs nexu-api
sudo docker logs nexu-web
sudo systemctl status nexu-deploy.service
sudo journalctl -u nexu-deploy.service --since "1 hour ago"
```

CloudWatch receives container logs through the Docker `awslogs` driver.
