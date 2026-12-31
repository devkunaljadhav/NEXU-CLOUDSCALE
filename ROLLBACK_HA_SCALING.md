# Rollback, backups, high availability, and scaling

## What the current deployment can and cannot do

- The deploy script updates API 1, waits for its health check, then API 2. Nginx can route to the other API while one is replaced.
- If an API/worker rollout health check fails, the script attempts to restore the previous API image tags and Nginx configuration.
- This protects against many bad **application-image** releases. It does not roll back PostgreSQL schema/data.
- The project deploys to one EC2 instance. PostgreSQL and Redis are local Compose services with local volumes. There is no host/AZ failover.
- No scheduled PostgreSQL backup to S3, automated restore test, CloudWatch log shipping, or app-down alarm is configured yet.

## Automatic deployment rollback

On a failed API/worker health check, the workflow reports failure and the EC2 script attempts to restore the images recorded on the host before rollout. It replaces API containers one at a time and health-checks them; it does not stop both API instances together.

Before deploying schema changes:

1. Make database changes backward-compatible with both old and new application versions.
2. Deploy additive changes first (expand); deploy code that uses them; remove old schema only in a later release (contract).
3. Keep the previous ECR runtime and `-migrate` image tags and S3 deployment bundle until the rollback window has passed.
4. Do not treat image rollback as a database rollback. `prisma migrate deploy` applies migrations; it does not reverse them.

## Manually deploy a previous release

Use this only when the automatic rollback did not happen or you are intentionally selecting a known-good release. You need the known-good commit SHA, both ECR images, and that commit's deployment bundle.

1. In GitHub Actions, identify the last successful commit SHA. Confirm ECR still has `<sha>` and `<sha>-migrate`, and S3 still has `releases/<sha>/host-bundle.tar.gz`.
2. If the bundle has not already been extracted on EC2, use SSM Run Command (as root) to download and extract it:

   ```bash
   mkdir -p /opt/nexu/releases/<sha>
   aws s3 cp s3://<deploy-bucket>/releases/<sha>/host-bundle.tar.gz /tmp/nexu-rollback.tgz
   tar -xzf /tmp/nexu-rollback.tgz -C /opt/nexu/releases/<sha>
   chmod +x /opt/nexu/releases/<sha>/deploy/ec2-deploy.sh
   ```

3. In the same SSM command, run the old image through the deployment script:

   ```bash
   API_IMAGE=<account>.dkr.ecr.<region>.amazonaws.com/<repository>:<sha> \
   MIGRATE_IMAGE=<account>.dkr.ecr.<region>.amazonaws.com/<repository>:<sha>-migrate \
   AWS_REGION=<region> \
   RELEASE_DIR=/opt/nexu/releases/<sha> \
   /bin/bash /opt/nexu/releases/<sha>/deploy/ec2-deploy.sh
   ```

4. Check the SSM command result, the EC2 target-group health, and `https://<domain>/health/ready`.

The script remembers the images running just before this manual rollback and will attempt to restore them if the requested release fails its health check. Keep database migrations backward-compatible; this procedure does not undo them.

## PostgreSQL backup and restore validation

### Important current limitation

Scheduled backups to S3 are **not implemented**. The following commands are a manual interim procedure, not an automatic backup policy. Before relying on it, create a private backup bucket with default encryption/versioning and give the EC2 role `s3:PutObject` to its backup prefix and `s3:GetObject` for restore.

### Create a manual backup

Run on the EC2 host. Replace `<deployed-sha>` and `<backup-bucket>`. The host needs AWS CLI access through its instance role.

```bash
set -o pipefail
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
docker compose -p nexu \
  --env-file /opt/nexu/.env \
  -f /opt/nexu/releases/<deployed-sha>/docker-compose.yml \
  exec -T postgres pg_dump -U nexu -d nexu -Fc \
  | aws s3 cp - "s3://<backup-bucket>/postgres/${stamp}.dump"
```

Confirm the S3 object exists and has a non-zero size. A successful command is not enough; periodically do a restore test.

### Test a restore without overwriting live data

Run on a test/staging host with enough free database disk. This creates a separate database named `nexu_restore_test`; it does not replace the live `nexu` database.

```bash
set -o pipefail
docker compose -p nexu \
  --env-file /opt/nexu/.env \
  -f /opt/nexu/releases/<deployed-sha>/docker-compose.yml \
  exec -T postgres createdb -U nexu nexu_restore_test

aws s3 cp "s3://<backup-bucket>/<backup-key>.dump" - \
  | docker compose -p nexu \
      --env-file /opt/nexu/.env \
      -f /opt/nexu/releases/<deployed-sha>/docker-compose.yml \
      exec -T postgres pg_restore -U nexu -d nexu_restore_test --no-owner --no-acl

docker compose -p nexu \
  --env-file /opt/nexu/.env \
  -f /opt/nexu/releases/<deployed-sha>/docker-compose.yml \
  exec -T postgres psql -U nexu -d nexu_restore_test \
  -c 'SELECT COUNT(*) FROM "Event";'
```

Compare counts and important records with the source database. Then remove only the test database:

```bash
docker compose -p nexu \
  --env-file /opt/nexu/.env \
  -f /opt/nexu/releases/<deployed-sha>/docker-compose.yml \
  exec -T postgres dropdb -U nexu nexu_restore_test
```

Do not run `dropdb` against `nexu`. A production restore-over-live procedure needs a maintenance window, a fresh pre-restore backup, and explicit verification.

For production, automate timestamped backups with a monitored systemd timer or use managed PostgreSQL backups (for example RDS automated backups plus a separate retention/export policy). Alert on missed backups and test restores on a schedule. These automated pieces are not present in this repository.

## Central logs and outage alerts

Current API logs use Morgan and API/worker errors use stdout/stderr. Docker's local logs are not centralized and have no configured retention or notification.

Before production:

1. Ship container stdout/stderr to CloudWatch Logs (CloudWatch Agent or a configured Docker log driver).
2. Set log retention and redact tokens, passwords, and personal data.
3. Add an ALB `UnHealthyHostCount` alarm and EC2 status-check alarm; send notifications through SNS/email.
4. Add alarms for API 5xx rate, worker/queue backlog, database storage/connections, and backup failures.
5. Test an alarm by intentionally using a staging target or a controlled health-check failure. Do not break the live demo to test alerts.

## High availability: what must change

The present one-EC2 design cannot remain available if the host or its AZ fails. To move toward host-level HA:

1. Put the ALB across at least two Availability Zones.
2. Move PostgreSQL to a managed, multi-AZ database with automated backups and restore-point testing. Do not keep the only database copy on one EC2 volume.
3. Move Redis/BullMQ to a managed, highly available Redis-compatible service with TLS/authentication and a deliberate persistence/failover configuration.
4. Run stateless API containers on an Auto Scaling Group or an orchestrator across at least two AZs. Keep S3 for shared banner files.
5. Change GitHub deployment from one fixed `EC2_INSTANCE_ID` to a rolling/blue-green deployment across the ASG (for example, SSM instance tags or CodeDeploy); wait for target health and drain connections before removing old capacity.
6. Put secrets in a managed secret store, keep health checks and centralized logs/alarms, and rehearse both application rollback and database restore.

These are architecture recommendations, not features already configured by this repository. Simply adding EC2 instances while retaining local Compose PostgreSQL/Redis volumes would create separate, inconsistent databases/queues.

## Plan and test for 1,000 concurrent users

“1,000 users” must be defined: 1,000 registered accounts, 1,000 active sessions, and 1,000 requests per second are very different loads. There is no 1,000-user benchmark result for this project.

1. Build a staging environment with the intended production topology and realistic but synthetic event/booking data. Never load-test the live demo or use real customer data.
2. Ramp traffic gradually (for example 50, 100, 250, 500, then 1,000 virtual users) and hold each level long enough to reveal queue/database buildup. Test browse traffic separately from booking writes.
3. Measure requests/second, p50/p95/p99 latency, 4xx/5xx/timeouts, ALB healthy targets, EC2 CPU/memory, PostgreSQL connections/locks/CPU/storage, Redis memory/queue depth, and time from booking to confirmation.
4. Set acceptance thresholds before the run. A possible starting goal is under 1% server errors and p95 under 1 second for core requests, but these are targets to validate—not results or guarantees.
5. For booking contention, submit many requests for the **same seat** and verify that at most one reservation succeeds; other requests should receive a conflict. Also test many independent seats and users.
6. If API CPU is the bottleneck, scale stateless API instances behind the ALB. If worker backlog grows, add worker consumers gradually; current worker concurrency is 5 per process and must be retested after changes. If PostgreSQL/Redis is the bottleneck, scale or move those services before adding more API replicas.
7. Replace the current per-process rate limiter with shared Redis-backed storage before relying on one global rate limit across multiple hosts.

The API has database constraints that prevent duplicate event-seat reservations, but that is not proof of capacity for 1,000 users. Run and record the actual load test before claiming the target.
