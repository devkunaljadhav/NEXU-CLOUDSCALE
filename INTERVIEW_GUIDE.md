# NEXU Ticket Booking API — interview guide

Use this as the single study guide for explaining the application and its deployment. Learn the ideas and trade-offs; do not memorize claims that are not true. In particular, this project has **not** been deployed to a real AWS account from this repository, and the 1,000-user target has not been load-tested.

## 1. Two-minute project introduction

> “I built a backend-only ticket-booking API using Node.js, Express, PostgreSQL, Prisma, Redis/BullMQ, and S3. Users authenticate with JWT access tokens and rotating refresh tokens. Admins manage events and upload event banners to S3. Authenticated users book and cancel seats.
>
> The key correctness problem is preventing the same seat from being sold twice when requests arrive concurrently. I use a PostgreSQL transaction, an atomic conditional decrement of the event's available-seat count, and a database unique constraint on event ID plus seat number. Booking confirmation is asynchronous: the booking transaction writes an outbox record, the API publishes it to Redis, and a BullMQ worker confirms it.
>
> The app is containerized with Docker Compose. Nginx routes to two API containers. The GitHub Actions workflow is designed to test, scan images with Trivy, push SHA-tagged images to ECR, and deploy to EC2 through Systems Manager using GitHub OIDC. The current deployment is one EC2 host, so it is not highly available. Scheduled S3 database backups, CloudWatch alerting, and a 1,000-user load test are still unfinished.”

Practice explaining each sentence in your own words. If asked whether a future plan is already running, say clearly that it is not.

## 2. Architecture at a glance

```mermaid
flowchart LR
  User[Postman or API client] -->|HTTPS| ALB[ALB + ACM certificate]
  ALB -->|HTTP 8080 in VPC| N[Nginx on EC2]
  N --> API1[API container 1]
  N --> API2[API container 2]
  API1 <--> PG[(PostgreSQL)]
  API2 <--> PG
  API1 <--> Redis[(Redis / BullMQ)]
  API2 <--> Redis
  API1 --> S3[S3 event banners]
  API2 --> S3
  API1 -->|poll/write outbox| PG
  Redis --> Worker[Booking worker]
  Worker --> PG
  GitHub[GitHub Actions with OIDC] --> ECR[ECR images]
  GitHub -->|bundle in S3 + SSM command| EC2[EC2 host]
```

### What each part does

| Component | Responsibility |
| --- | --- |
| Express API | Authentication, event endpoints, booking/cancellation, validation, authorization |
| PostgreSQL | Durable source of truth for users, events, seats, bookings, refresh tokens, and outbox records |
| Prisma | Typed database client, schema, and versioned migrations |
| Redis | BullMQ queue transport; it is not the authoritative store for tickets/bookings |
| Worker | Processes booking-confirmation jobs away from the HTTP request |
| S3 | Stores uploaded event-banner objects |
| Nginx | Routes API traffic to either local API container and retries an upstream failure |
| ALB + ACM | Public HTTPS endpoint; TLS terminates at the ALB and traffic to Nginx is HTTP inside the VPC |
| GitHub Actions | Test, build, scan, publish, and request deployment |
| SSM | Runs the deployment command on EC2 without opening SSH to the internet |

In the current Compose deployment, all containers—including PostgreSQL and Redis—run on one EC2 host. The two API containers protect against an API-container replacement, not an EC2, disk, or Availability Zone failure.

### Where to show the implementation

| Topic | Main code/config |
| --- | --- |
| Middleware and route mounting | `backend/src/app.js` |
| Auth validation, JWT, refresh rotation | `backend/src/routes/authRoutes.js`, `backend/src/middleware/auth.js`, `backend/src/services/authService.js` |
| Event and booking HTTP endpoints | `backend/src/routes/`, `backend/src/controllers/` |
| Booking transaction, capacity update, cancellation | `backend/src/repositories/postgresRepository.js` |
| Tables, relations, indexes, unique seat constraint | `backend/prisma/schema.prisma`, `backend/prisma/migrations/` |
| Queue connection and defaults | `backend/src/queues/bookingQueue.js` |
| Outbox publisher | `backend/src/server.js` |
| Confirmation worker | `backend/src/worker.js` |
| S3 banner uploads | `backend/src/utils/storage.js` |
| Image and Compose services | `backend/Dockerfile`, `docker-compose.yml`, `nginx.conf` |
| CI/CD and host rollout | `.github/workflows/deploy.yml`, `deploy/ec2-deploy.sh` |

## 3. Application flow

### Authentication and roles

1. Registration validates the name, email, and password and hashes the password with bcrypt (cost factor 12).
2. Login compares the supplied password with the stored hash.
3. The API returns a signed JWT access token and a random refresh token.
4. PostgreSQL stores a SHA-256 hash of each refresh token, not the raw refresh token. Refresh rotates the token in a transaction; logout revokes it.
5. Authentication middleware validates the access token. Authorization middleware checks the `ADMIN` role for event-management routes.

Access tokens are short-lived by configuration. Logging out revokes the refresh token, but an already-issued access token remains valid until it expires. Do not claim immediate access-token revocation.

### Events and banners

- Public clients can list and read events.
- Admin clients can create, edit, and delete events.
- Admin banner uploads are sent to S3. The current endpoint holds a file in memory and caps its size at 5 MB.
- The app returns the configured CDN base URL plus the S3 object key when `S3_PUBLIC_BASE_URL` is set. For a private bucket, configure a CDN or the URL will not be publicly readable.
- Production hardening still needs strict file-type/signature validation and a clear bucket/CDN access policy.

### Booking and duplicate-seat protection

The booking endpoint requires an authenticated user and validates the event ID, customer fields, phone number, and one to ten seat numbers.

Within one PostgreSQL transaction, the repository:

1. Loads the event and rejects missing/past events.
2. Rejects duplicate seats in the same request.
3. Atomically decrements `availableSeats` only if enough capacity remains and the event is published.
4. Creates the `PENDING` booking and its seat rows.
5. Writes a `booking.confirm` outbox record.

The database has a unique constraint on `(eventId, seatNumber)`. If two transactions race for the same seat, only one can commit that seat reservation; the other receives a conflict. The transaction also keeps the capacity decrement, booking, seats, and outbox write consistent.

Cancellation checks that the caller owns the booking or is an admin. In a transaction it conditionally changes the booking status, removes its reserved seat rows, and returns those seats to event capacity. A repeated/invalid cancellation is rejected rather than restoring capacity twice.

### Why use an outbox and a worker?

If an API wrote the booking to PostgreSQL and then directly tried to enqueue Redis work, one write could succeed while the other failed. That can leave a booking with no confirmation job. The outbox row is written in the same PostgreSQL transaction as the booking; a publisher retries pending/stale outbox records and submits a BullMQ job. The worker updates only a still-pending booking and marks the outbox event complete.

BullMQ is configured for five attempts with exponential backoff. The worker processes up to five jobs concurrently per process. Failed jobs are logged and, after the final attempt, the booking/outbox is marked failed. This provides retryable asynchronous processing; it is not exactly-once execution. Database updates must remain idempotent.

## 4. API and validation overview

| Route group | Typical operations | Access |
| --- | --- | --- |
| `/api/auth/*` | Register, login, refresh, logout, current user | Registration/login public; protected token operations require valid tokens |
| `/api/events/*` | List/read events; admin create/update/delete/upload banner | Public reads; admin writes |
| `/api/bookings/*` | Create/list/read/cancel booking | Authenticated; users access their own bookings, admins can access all |
| `/health/live` | Process liveness | No database check |
| `/health/ready` | PostgreSQL and Redis readiness | Returns 200 only when both report ready |

Security and input controls present:

- Helmet response headers and `X-Powered-By` disabled.
- JSON request bodies limited to 100 KB.
- `express-validator` checks request fields.
- General `/api` limit: 300 requests per minute per API process.
- Auth routes: 20 requests per 15 minutes per API process.
- Booking creation: 30 requests per minute per API process.

The rate-limit counters use in-memory storage. With two API containers, each has its own counter; this is not one global quota. A distributed deployment needs a shared Redis-backed rate-limit store and proxy/IP configuration appropriate to the ALB.

## 5. Data model and important guarantees

- `User`: unique email, password hash, role.
- `Event`: event details, price, total/available capacity, status.
- `Booking`: owner, event, customer details, amount, status, unique booking reference.
- `BookingSeat`: selected seat rows; unique `(eventId, seatNumber)` prevents duplicate sale.
- `RefreshToken`: hashed refresh token, expiration, revocation and replacement fields.
- `OutboxEvent`: pending/processing/completed/failed status, payload, retry/error metadata.

PostgreSQL is used because the booking operation needs relational transactions, constraints, and durable records. Redis is for queue transport, not seat ownership. The database unique index is the final protection even if API-side checks race.

## 6. Docker and local development

### Dockerfile

The backend Dockerfile has build, migration, and runtime stages. The build stage installs dependencies and generates Prisma client code. The runtime stage installs production dependencies, copies only runtime-required files, uses the non-root `node` user, and has a `/health/ready` health check. Do not claim a measured image size unless you build and measure it.

### Compose services

`docker-compose.yml` runs:

- `postgres` with a persistent named volume and `pg_isready` health check.
- `redis` with append-only persistence, a named volume, and `redis-cli ping` health check.
- one-shot `migrate`/seed service.
- `api1` and `api2`, each with readiness health checks.
- `worker` with a process health check.
- `nginx`, which publishes host port 8080 and depends on both healthy APIs.

PostgreSQL and Redis do not publish host ports. Compose uses a private network for data services. These named volumes persist on the same host; they are not backups and do not survive host/disk loss.
The worker's current health check only verifies that its process exists; it does not prove that Redis is reachable or that jobs are being completed.

### Local startup

From the repository root:

```powershell
Copy-Item backend/.env.example .env
# Edit .env: set JWT_ACCESS_SECRET, POSTGRES_PASSWORD, ADMIN_EMAIL, ADMIN_PASSWORD.
docker compose up --build
```

Verify `http://localhost:8080/health/ready`, then import `postman/ticket-booking-api.postman_collection.json`. `docker compose down` preserves named volumes; `docker compose down -v` deletes them.

## 7. CI/CD and AWS deployment

### Pipeline on `main`

The workflow in `.github/workflows/deploy.yml`:

1. Checks out source, installs Node 20 dependencies with `npm ci`.
2. Validates the Prisma schema and runs backend tests.
3. Assumes the AWS deployment role through GitHub OIDC (no static GitHub AWS key).
4. Builds runtime and migration Docker targets.
5. Scans both images with Trivy; fixable HIGH/CRITICAL findings fail the job (`ignore-unfixed: true`).
6. Pushes images tagged with the commit SHA (migration tag ends in `-migrate`) to ECR.
7. Uploads Compose/Nginx/deploy files to a private S3 release path.
8. Calls SSM on the selected EC2 instance and waits for the deployment result.

Deployment jobs are serialized. The EC2 instance profile is used for ECR pull, S3 bundle read, and SSM; the GitHub OIDC role is separately restricted to ECR push, bundle upload, and the selected instance's SSM command.

### One-time AWS items to explain

1. Create ECR repository, private deployment-bundle S3 bucket, banner S3 bucket, EC2 instance, and instance profile.
2. Install Docker Engine, Compose v2, AWS CLI, and SSM Agent on EC2. Make sure SSM reports the instance online.
3. Create an ACM certificate in the ALB's region; create an ALB HTTPS listener and target group for EC2 port 8080 with `/health/ready`.
4. Set security groups: internet clients to ALB 443; ALB security group to EC2 8080; no public PostgreSQL/Redis; no SSH needed for SSM.
5. Set GitHub repository variables `AWS_REGION`, `ECR_REPOSITORY`, `DEPLOY_BUCKET`, `EC2_INSTANCE_ID`, and secret `AWS_DEPLOY_ROLE_ARN`.
6. Create `/opt/nexu/.env` on EC2 with mode `600`: `POSTGRES_PASSWORD`, `JWT_ACCESS_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `AWS_REGION`, `S3_BUCKET_NAME`, and optional `S3_PUBLIC_BASE_URL`. Never commit these values or AWS keys.
7. Push a reviewed commit to `main`. Inspect Actions logs, target health, and `https://<domain>/health/ready`.

The initial admin is created by the seed only if the variables are supplied and the account does not already exist. There is no shared/default admin account to quote in an interview.

## 8. Deployment rollback

The EC2 script stores the current API image tags before replacing them. It updates API 1 and waits for health, then API 2, then the worker. If a rollout health check fails, it attempts to restore the prior API images and Nginx configuration and waits for health again. Nginx retries another upstream during a normal API replacement.

This is an application-image rollback, not a database rollback. `prisma migrate deploy` applies migrations; it does not reverse a schema or recover deleted data. Use backward-compatible expand/contract migrations. For a manual rollback, use the known-good SHA image plus that SHA's deployment bundle through SSM, as described in the operational steps below.

## 9. Backups and recovery

**Current state:** scheduled PostgreSQL-to-S3 backups and an automated restore test are not configured. Do not tell an interviewer that they are complete.

For an interim manual backup, configure a private S3 backup bucket with encryption and grant the EC2 role only backup-prefix `s3:PutObject` and restore-prefix `s3:GetObject`. On EC2:

```bash
set -o pipefail
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
docker compose -p nexu --env-file /opt/nexu/.env \
  -f /opt/nexu/releases/<deployed-sha>/docker-compose.yml \
  exec -T postgres pg_dump -U nexu -d nexu -Fc \
  | aws s3 cp - "s3://<backup-bucket>/postgres/${stamp}.dump"
```

Validate a restore on staging or into a separate test database—not over the live database:

```bash
set -o pipefail
docker compose -p nexu --env-file /opt/nexu/.env \
  -f /opt/nexu/releases/<deployed-sha>/docker-compose.yml \
  exec -T postgres createdb -U nexu nexu_restore_test

aws s3 cp "s3://<backup-bucket>/<backup-key>.dump" - \
  | docker compose -p nexu --env-file /opt/nexu/.env \
      -f /opt/nexu/releases/<deployed-sha>/docker-compose.yml \
      exec -T postgres pg_restore -U nexu -d nexu_restore_test --no-owner --no-acl

docker compose -p nexu --env-file /opt/nexu/.env \
  -f /opt/nexu/releases/<deployed-sha>/docker-compose.yml \
  exec -T postgres psql -U nexu -d nexu_restore_test \
  -c 'SELECT COUNT(*) FROM "Event";'
```

Compare important row counts/records with the source, then remove only the test database with `dropdb -U nexu nexu_restore_test`. These commands are documented, not yet exercised against an AWS bucket or a real restore.

## 10. High availability and 1,000-user capacity

### Honest current answer

Two API containers on one EC2 host are not high availability. The EC2 host, local PostgreSQL volume, and local Redis volume are single points of failure. No 1,000-concurrent-user test has been run, so there is no measured capacity claim.

### What a production HA design would add

- ALB across at least two Availability Zones.
- API containers on an Auto Scaling Group or orchestrator in multiple AZs.
- Managed multi-AZ PostgreSQL with automated backups and restore-point testing.
- Managed Redis-compatible service with TLS, auth, persistence/failover choices.
- S3 shared banner storage, centralized logs, alarms, and a deployment strategy that rolls across the whole instance group.
- Redis-backed shared rate limiting and connection-pool sizing.

The current workflow targets one fixed EC2 ID and Compose contains host-local database/cache. Adding instances alone would produce separate local databases/queues; the deployment pipeline and data services must be redesigned first.

### How to evaluate 1,000 concurrent users

“1,000 users” could mean registered accounts, active sessions, virtual users, or 1,000 requests/second. Define the workload first.

1. Use isolated staging data and never load-test the live demo.
2. Ramp virtual users, for example 50 → 100 → 250 → 500 → 1,000; test event browsing separately from booking writes.
3. Measure throughput, p50/p95/p99 latency, HTTP errors/timeouts, ALB healthy hosts, EC2 CPU/memory, PostgreSQL connections/locks/storage, Redis queue depth, and time to booking confirmation.
4. Define target thresholds before the run. A possible starting goal is <1% server errors and <1 second p95 for core requests, but that is a target—not a result.
5. Stress the same seat and verify only one booking wins; then test many independent seats and users.
6. Scale the measured bottleneck: API hosts for API CPU, workers for queue backlog, database/cache for data bottlenecks. Retest after each change.

The unique database constraint protects seat correctness under contention; it does not prove a throughput number.

## 11. Logs, alerts, and cost

- The API uses Morgan and the worker logs to stdout/stderr. CloudWatch log shipping, retention, and an app-down alert are not configured.
- Before production, ship logs to CloudWatch with PII/token redaction and retention. Alert on ALB unhealthy hosts, EC2 status checks, 5xx rates, queue backlog, DB storage/connections, and backup failures; route notifications through SNS/email.
- Set an AWS Budget and email alerts. A budget warns but does not stop resources. Check AWS Pricing Calculator for the chosen region.
- Main cost drivers are EC2/EBS/public IPv4, ALB, NAT, logs/metrics, data transfer, S3, and ECR. Keep only the image history needed for rollback; use lifecycle/retention policies carefully.
- Keep the app live until the demo. After the review, decide whether to retain backups, then delete unused ALB, EC2/EBS, NAT/public IPs, snapshots, images, and bundles. Stopping EC2 does not necessarily remove storage or networking costs.

## 12. Testing and what is not verified

The backend Jest suite has 25 tests and passed in the last recorded run; Prisma schema validation also passed. Most tests use the test/mock repository. They do not prove live PostgreSQL cross-instance concurrency, Docker image build success on this machine, AWS deployment, S3 backup restore, centralized alerting, or 1,000-user capacity.

Never claim the following as finished until you perform them:

1. Real AWS account setup, HTTPS domain, deployed live URL, or demo admin credentials.
2. Automatic scheduled S3 database backups and a successful restore drill.
3. CloudWatch centralized logs and an app-down notification test.
4. Multi-AZ/high-availability deployment.
5. Load test and measured 1,000-user capacity.
6. Global rate limiting across API instances.

## 13. Common interview questions and short answers

### “How do you stop two people buying the same seat?”

“I use an atomic conditional capacity decrement inside a PostgreSQL transaction and a unique index on event ID plus seat number. Application checks provide friendly errors; the database constraint is the final concurrency guard.”

### “Why PostgreSQL and Redis?”

“PostgreSQL owns durable booking and seat data and supports the transaction/unique constraints I need. Redis transports background jobs; losing Redis must not make it the source of truth for who owns a seat.”

### “Why an outbox?”

“It avoids the dual-write problem. I commit the booking and an outbox row together in PostgreSQL, then publish the row to BullMQ with retries. The worker performs idempotent state transitions.”

### “Is this exactly once?”

“No. Queues can deliver/retry more than once. I use job IDs, conditional updates from `PENDING`, database transactions, and unique seat constraints to make repeated processing safe.”

### “Is the deployment zero downtime?”

“The script replaces API containers one at a time and Nginx retries the other upstream. That protects normal application rollouts on one host. It does not protect against EC2/AZ failure, and it has not been verified by a live AWS deployment here.”

### “What happens if a migration fails or the new image is unhealthy?”

“If migration fails, the rollout stops before replacing the APIs. If an API/worker health check fails, the script attempts to restore the previous images/config. Image rollback cannot reverse a database migration, so migrations must be backward-compatible.”

### “How do you handle 1,000 users?”

“I cannot claim a tested capacity yet. I would define whether that means concurrent sessions or requests per second, load-test in staging, measure API/DB/Redis/worker bottlenecks, then scale stateless APIs and managed data services. I would make rate limits shared and verify the booking conflict behavior under load.”

### “How are secrets handled?”

“GitHub uses OIDC to assume a least-privilege AWS role. EC2 uses an instance profile. App secrets live in the host `.env` with restricted permissions and are not in Git. For a larger production setup, I would move them to Secrets Manager or Parameter Store.”

### “What is missing?”

“Scheduled S3 backups and a restore drill, CloudWatch log shipping/alerts, multi-AZ infrastructure, global rate limiting, and measured load-test results. I call those out rather than claiming them.”

## 14. Small glossary

- **JWT access token:** signed short-lived credential sent with API requests.
- **Refresh-token rotation:** consume/revoke one refresh token and issue a new one.
- **Transaction:** all related database writes commit together or roll back together.
- **Unique constraint:** database-enforced rule that rejects duplicate values even when requests race.
- **Outbox:** durable database record that can be retried until background work is published.
- **Idempotent:** repeating an operation does not apply its effect twice.
- **Health check:** machine-readable test of liveness/readiness used by Docker, Nginx, or ALB.
- **OIDC:** short-lived identity federation used by GitHub Actions to assume an AWS role without stored AWS access keys.
- **Rollback:** return application images/config to a known-good release; not the same as restoring database data.
- **HA:** architecture designed to continue serving when a host/AZ/component fails; this single-host Compose design is not HA.
