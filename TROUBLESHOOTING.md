# NEXU CloudScale Troubleshooting Guide

## How to use this guide

Identify the layer: local application, Docker, EC2, ALB, MongoDB Atlas, Terraform, GitHub Actions, or monitoring. Begin with health and logs, then narrow the network or configuration.

## Local application

### Frontend fails to start

**Symptoms:** Vite exits or page cannot be reached.

**Identify:**

```powershell
cd frontend
npm ci
npm run dev
```

**Fix:** Install dependencies, verify Node 20, and confirm `.env.example` is copied to `.env`.

**Verify:** Open `http://localhost:5173`.

**Prevent:** Keep lockfile and Node version consistent.

### Backend fails to start

**Identify:**

```powershell
cd backend
npm ci
npm run dev
```

**Likely causes:** unsupported database mode, missing Atlas URI, port conflict.

**Fix:** Use `DATABASE_MODE=mock` for local startup or set a valid Atlas URI.

**Verify:**

```powershell
Invoke-RestMethod http://localhost:5000/health
```

### Port already in use

**Identify:**

```powershell
Get-NetTCPConnection -LocalPort 5000
Get-NetTCPConnection -LocalPort 5173
Get-NetTCPConnection -LocalPort 8080
```

**Fix:** Stop the conflicting process or change `PORT`/Vite port. Restart only the known process.

### Missing npm dependencies

**Fix:**

```powershell
Set-Location backend
npm ci
Set-Location ../frontend
npm ci
```

### API connection refused

**Identify:**

```powershell
Invoke-RestMethod http://localhost:5000/health
```

**Fix:** Start backend and confirm `VITE_API_BASE_URL`.

### CORS error

**Check:** `FRONTEND_URL` in backend `.env`.

**Fix:** Set exact origin(s), comma-separated if needed. CORS does not replace authentication or network security.

**Verify:** Refresh browser and inspect Network response headers.

### Environment variable not loading

**Check:** `.env` location, variable spelling, process restart.

**Fix:**

```powershell
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
```

Do not copy real secrets.

### Booking API 400

**Likely cause:** invalid name, email, phone, event ID, seats, or more than 10 seats.

**Fix:** Use valid 10-digit Indian mobile format, 1-10 valid seat IDs, and no duplicate seats.

**Verify:** Run backend tests.

### Duplicate seat 409

**Meaning:** A seat is already reserved or the database unique index detected a race.

**Fix:** Refresh event availability and select another seat.

**Prevent:** Unique index and database transaction.

### Frontend blank page

**Check:** browser console, API URL, Nginx routing, SPA fallback.

**Fix:** Build frontend, verify `/` and `/api/`, and inspect Vite/browser errors.

## Docker

### Docker daemon not running

```powershell
docker version
```

Start Docker Desktop and wait until Linux containers are ready.

### Docker build failure

Build from repository root:

```powershell
docker build --file backend/Dockerfile --tag nexu-backend:test .
docker build --file frontend/Dockerfile --build-arg VITE_API_BASE_URL=/api --tag nexu-frontend:test .
```

Check package-lock and context paths.

### Image pull failure

```powershell
docker pull <image-url>:<tag>
aws ecr get-login-password --region ap-south-1 |
  docker login --username AWS --password-stdin <registry>
```

### Container exits immediately

```powershell
docker ps -a
docker logs nexu-api
docker inspect nexu-api
```

Common causes: missing MongoDB URI, invalid DATABASE_MODE, startup exception.

### Port mapping issue

```powershell
docker ps
docker port nexu-web
```

The EC2 pattern maps host 8080 to container 80.

### Container communication failure

```powershell
docker network inspect nexu
docker exec nexu-api getent hosts nexu-backend
```

Nginx uses `nexu-backend` as the Docker network alias.

### Missing environment variables

```powershell
docker inspect nexu-api --format '{{json .Config.Env}}'
```

Do not share output containing secrets.

### Health check failure

```powershell
docker inspect nexu-api --format '{{json .State.Health}}'
docker exec nexu-api wget -qO- http://127.0.0.1:5000/health/ready
```

### Disk space exhausted

```powershell
docker system df
docker system prune
df -h
```

Review before pruning volumes. Do not delete named data volumes without a backup.

## EC2

### SSH connection timeout

The Terraform design does not expose SSH. Use Systems Manager Session Manager:

```powershell
aws ssm start-session --target <instance-id>
```

If a separate assessment instance uses SSH, verify Security Group source IP and key permissions.

### Permission denied for SSH

Check private key, username (`ec2-user` for Amazon Linux 2023), and key pair ownership.

### Status checks fail

```powershell
aws ec2 describe-instance-status --instance-id <instance-id>
```

Stop/restart or let ASG replace the instance.

### Application unreachable

Check ALB DNS, listener, target health, and port 8080.

### Security Group issue

Instance inbound must be TCP 8080 from the ALB security group. ALB inbound must be 80/443.

### Docker permission issue

Amazon Linux user data runs Docker through systemd/root; do not add an operator user solely for deployment. Use SSM.

### Disk full

```bash
df -h
sudo du -xh /var/lib/docker 2>/dev/null | sort -h | tail
sudo docker system df
sudo docker system prune -f
```

### Out of memory

```bash
free -m
sudo docker stats --no-stream
```

Reduce image/container size or increase instance type.

### Incorrect user data

```bash
sudo cat /var/log/cloud-init-output.log
sudo systemctl status nexu-deploy.service
sudo journalctl -u nexu-deploy.service
```

### Container not starting

Check SSM parameter, secret, ECR login, Docker network, image tag and IAM permissions.

## ALB

### Target unhealthy

```powershell
aws elbv2 describe-target-health --target-group-arn <target-group-arn>
```

Check `/health/ready`, port 8080, and instance security group.

### HTTP 502

Likely backend unavailable or Nginx upstream failure.

```bash
sudo docker logs nexu-web
sudo docker logs nexu-api
curl -v http://127.0.0.1:8080/health/ready
```

### HTTP 503

No healthy target or ASG at zero.

### HTTP 504

Backend timeout or downstream database unavailable.

Check MongoDB connection and 30-second Nginx timeout.

### Incorrect target port

Target group port must be 8080. The EC2 host publishes frontend container 80 on host 8080.

### Health check path wrong

The target group path is `/health/ready`.

### ALB cannot reach EC2

Verify instance SG source is the ALB SG and target is in a private subnet route reachable from ALB.

## MongoDB Atlas

### Authentication failed

- Verify database user.
- Verify password and URI encoding.
- Rotate the secret and re-run instance deployment.

### Network access denied

Verify NAT Elastic IP exactly and `/32`.

### Connection timeout

Check VPC route to NAT, DNS, TLS, NAT public access and Atlas cluster status.

### Invalid connection string

Use SRV URI and append database name/options correctly. No quotes or shell escaping in the secret.

### Database user permission issue

Grant read/write access only to the intended application database.

### Duplicate key

Expected HTTP 409 for active seat reservation. Confirm partial unique index:

```javascript
{ eventId: 1, seatNumber: 1 }
unique: true
partialFilterExpression: { active: true }
```

### Database unavailable

Check cluster health, project, replica state, maintenance, and VPC connectivity.

### Connection lost

Check EC2/container logs, Mongoose reconnect behavior, Atlas outage, and NAT/DNS issues.

## Terraform

### Provider authentication failure

```powershell
aws sts get-caller-identity
aws configure list
terraform validate
```

### Invalid configuration

```powershell
terraform fmt -check -recursive
terraform validate
terraform plan
```

### Resource already exists

Import only after ownership and state are clear.

### State lock

Do not overwrite a lock. Identify active operator/run and verify backend locking support.

### Dependency errors

Run `terraform plan -refresh=true` and inspect module resource references.

### Insufficient IAM

Review denied action in CloudTrail and grant least-privilege only as required.

### Terraform destroy safety

Always use `plan -destroy`, review deletions, back up data, and never destroy production resources on an unreviewed plan.

## GitHub Actions

### Workflow not triggered

Use manual dispatch or verify branch/PR trigger.

### Test failure

Run:

```powershell
cd backend
npm ci
npm test
```

### Docker build failure

Build locally from repository root.

### AWS authentication failure

Check OIDC provider, role ARN, repository/branch trust conditions.

### ECR permission denied

Verify role policy and repository ARNs.

### Deployment failure

Review instance refresh status and EC2/user-data logs.

### Rollback failure

Verify prior tag exists and is in ECR, then start a new refresh.

## Monitoring

### Logs missing

Check CloudWatch log group, EC2 IAM policy, Docker awslogs options and instance role.

### Metrics unavailable

Wait for metric delay and confirm dimensions, ASG name and ALB ARN.

### Alarm not triggering

Check thresholds, periods, actions and data points. Confirm SNS subscription.

### SNS notification not received

Confirm email subscription, spam filters and topic/subscription status.

## Useful commands

```text
docker ps
docker logs
docker inspect
docker compose logs
sudo systemctl status docker
sudo systemctl status nexu-deploy.service
sudo journalctl
df -h
free -m
curl
aws sts get-caller-identity
aws ec2 describe-instances
aws autoscaling describe-auto-scaling-groups
aws elbv2 describe-target-health
terraform validate
terraform plan
```
