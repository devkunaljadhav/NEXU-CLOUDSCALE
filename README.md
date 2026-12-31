# NEXU Ticket Booking API

Backend-only Node.js/Express ticket API with PostgreSQL, JWT roles, Redis booking confirmations, S3 banners, Docker Compose, and a GitHub Actions deployment workflow.

## Architecture

```mermaid
flowchart LR
  User -->|HTTPS| ALB[ALB + ACM]
  ALB -->|8080| N[Nginx]
  N --> API1[API 1]
  N --> API2[API 2]
  API1 --> DB[(PostgreSQL)]
  API2 --> DB
  API1 --> Redis[(Redis / BullMQ)]
  API2 --> Redis
  Worker --> DB
  Worker --> Redis
  API1 --> S3[S3 banners]
  API2 --> S3
```

In the current Compose deployment, all containers, including PostgreSQL and Redis, run on one EC2 host. The ALB terminates HTTPS. The diagram does not imply host-level high availability.

## Run locally

Requires Docker Engine and Docker Compose v2.

```powershell
Copy-Item backend/.env.example .env
```

Set unique `JWT_ACCESS_SECRET` and `POSTGRES_PASSWORD`, plus `ADMIN_EMAIL` and `ADMIN_PASSWORD`, in `.env`. Configure S3 before using banner uploads. Start the stack:

```powershell
docker compose up --build
```

Open `http://localhost:8080/health/ready`. Import [the Postman collection](./postman/ticket-booking-api.postman_collection.json) to exercise the API.

## Deployment and operations

- [Application workflow and step-by-step AWS deployment](./AWS_DEPLOYMENT.md)
- [Rollback, backup/restore validation, high availability, and 1,000-user load-test plan](./ROLLBACK_HA_SCALING.md)
- [Cost optimization and post-demo cleanup](./COST_OPTIMIZATION.md)
- [Single-document interview preparation guide](./INTERVIEW_GUIDE.md)

The GitHub workflow tests, scans images with Trivy, pushes SHA-tagged images to ECR, and deploys through SSM when the AWS setup is complete. A failed application health check triggers an attempt to restore the previous API images.

## Not completed / not verified

- No AWS account values, domain, admin credentials, or live URL are configured in this repository.
- Automated PostgreSQL backups to S3, a scheduled restore test, CloudWatch log shipping, and an app-down alert are not configured.
- The deployment is one EC2 host, not multi-AZ high availability. No 1,000-concurrent-user load test has been run.
- Rate limiting and its counters are in memory per API process, not shared globally between instances.
- Image rollback cannot undo a database migration. Use backward-compatible migrations and verify backups separately.
