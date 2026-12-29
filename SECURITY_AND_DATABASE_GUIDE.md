# NEXU CloudScale Security and Database Guide

## Security scope

This guide covers application, AWS, MongoDB Atlas, secrets, transport, and backup security. It distinguishes implemented controls from configuration required later.

## Application security implemented

The backend uses:

- Helmet.
- CORS configuration.
- JSON body size limit of 100 KB.
- Express-validator input validation.
- Express-rate-limit for booking creation.
- Centralized HTTP error handling.
- A non-root Node.js container user.
- Production stack traces hidden by the error handler.
- Morgan request logging.

Frontend API base URLs are configurable through `VITE_API_BASE_URL`.

Booking validation includes name, email, Indian 10-digit phone, event ID, 1-10 seats, seat format, duplicate seats, and invalid/unavailable seats.

## AWS IAM

### Interactive access

- Do not use the root account for daily operations.
- Prefer AWS IAM Identity Center.
- Require MFA.
- Use separate roles for read-only, deployment, and infrastructure administration.
- Apply least-privilege permissions.

### EC2 role

The EC2 instance role can:

- Read the Atlas secret.
- Read the SSM image-tag parameter.
- Pull ECR images.
- Read deployment scripts from S3.
- Write application logs to CloudWatch.
- Use the AWS-managed SSM core policy for Session Manager.

Avoid attaching broad `AdministratorAccess` or `AmazonEC2FullAccess`.

### GitHub Actions role

The OIDC role can:

- Authenticate only for the configured GitHub repository and branch.
- Push to the two ECR repositories.
- Upload release objects to the artifact bucket.
- Read/update the release SSM parameter.
- Start instance refreshes and update ASG capacity.
- Read target health.

The workflow has read-only repository contents and OIDC write permission.

## Secrets

Store the Atlas URI in AWS Secrets Manager. The EC2 script retrieves it at startup, writes it to `/run/nexu/mongodb_uri`, mounts it read-only into the container, and uses `MONGODB_URI_FILE`.

Never commit:

- MongoDB credentials.
- AWS access keys.
- Secret files.
- `.env` files containing real values.
- Terraform state or plans.
- Private key PEM files.
- GitHub Actions secret values.

AWS Secrets Manager should use encryption with the AWS-managed or a customer-managed KMS key. Customer-managed keys require extra key-policy and cost planning.

## Network security

```mermaid
flowchart LR
    INTERNET[Internet] -->|80/443| ALB[ALB security group]
    ALB -->|8080| EC2[EC2 instance security group]
    EC2 -->|443| NAT[One NAT or VPC egress]
    NAT --> ATLAS[MongoDB Atlas allowlist]
```

- ALB accepts HTTP and optional HTTPS.
- EC2 accepts 8080 only from the ALB security group.
- EC2 has no public IPv4 or SSH ingress.
- Atlas network access contains only the NAT Elastic IP `/32`.
- The S3 gateway endpoint avoids NAT for S3 API traffic.

For production, consider private Atlas connectivity and NAT redundancy. PrivateLink/peering depends on Atlas tier and AWS provider support.

## HTTPS

1. Register or use an existing domain.
2. Create a public hosted zone if the domain uses Route 53.
3. Request an ACM certificate in `ap-south-1`.
4. Create DNS CNAME validation records.
5. Wait for `ISSUED`.
6. Set `acm_certificate_arn`.
7. Apply Terraform.
8. Create Route 53 alias `A/AAAA` records to the ALB.

HTTP listeners redirect to HTTPS only when the certificate ARN is configured.

ACM certificates for AWS Terminology: public certificates are no charge for AWS-integrated use, but Route 53 hosted zones and domains can cost money.

## MongoDB Atlas setup

1. Create a project and cluster.
2. Create a dedicated application database user.
3. Create a database name, for example `nexu_cloudscale`.
4. Grant read/write access to only that database.
5. Add NAT Gateway EIP `/32` to Network Access.
6. Retrieve the SRV connection string.
7. Add the database name to the URI.
8. Store the URI in Secrets Manager.

Required environment variables:

| Variable | Purpose |
|---|---|
| `DATABASE_MODE` | `mock` or `mongodb` |
| `MONGODB_URI` | Direct URI environment variable |
| `MONGODB_URI_FILE` | Alternative path to a mounted secret file |
| `PORT` | Backend port, 5000 |
| `NODE_ENV` | Development/production behavior |
| `FRONTEND_URL` | Allowed frontend origin(s) |

The application throws an error in MongoDB mode if `MONGODB_URI` is empty and `MONGODB_URI_FILE` is not set.

## Mongoose models

The repository includes:

- `MongoEvent`.
- `MongoBooking`.
- `SeatReservation`.
- Unique active-reservation compound index.

At startup:

- Mongoose connects.
- Model indexes are synchronized.
- Seed events are inserted only if `id` does not already exist.

## Duplicate seat prevention

Active seat reservation uses:

```javascript
seatReservationSchema.index(
  { eventId: 1, seatNumber: 1 },
  { unique: true, partialFilterExpression: { active: true } }
);
```

Each booking creation:

1. Validates event and seat format.
2. Rejects duplicate seat values in the request.
3. Inserts active seat reservations in a MongoDB transaction.
4. Creates the booking.
5. Adds seats to the event's `bookedSeats`.

A duplicate key error is code `11000` and maps to HTTP `409`.

The mock promise lock prevents races only inside one Node.js process. It is not distributed and resets on restart. MongoDB transaction plus unique index protects across all EC2 instances.

Transaction behavior depends on Atlas topology and replica set/sharded cluster support. If transactions are unavailable, use the unique index and compensated operations, but do not claim transaction support.

## Cancellation

When a MongoDB booking is cancelled:

1. Active reservation documents become inactive.
2. Seat numbers are removed from the event's `bookedSeats`.
3. The booking status remains `CANCELLED`.
4. Those seats become available again.

The partial unique index allows the same `(eventId, seatNumber)` pair after `active=false`.

## Database backup

MongoDB Atlas backups depend on cluster tier:

- Configure continuous/cloud backup or snapshot schedule in Atlas.
- Record the chosen retention period.
- Use a restore test before the assessment.
- Export critical data with `mongodump` for an additional manual backup if permitted.

Example logical export:

```powershell
mongodump --uri="<ATLAS_URI>" --db=nexu_cloudscale --archive=nexu-backup.archive --gzip
```

Example restore:

```powershell
mongorestore --uri="<ATLAS_URI>" --drop --gzip --archive=nexu-backup.archive
```

`--drop` is destructive; only use after an explicit backup and in a known restore target.

Atlas point-in-time recovery is plan-dependent and must not be claimed unless the selected cluster supports and enables it.

## Database recovery test

1. Create test data in a separate database or cluster.
2. Export or take a snapshot.
3. Delete or modify test records.
4. Restore.
5. Verify event, booking, and reservation counts.
6. Verify duplicate index and cancelled-seat behavior.
7. Record the restore time and result.

Do not test restore against production customer data without a rollback window.

## Security checklist

- [ ] MFA enabled.
- [ ] Root account not used.
- [ ] IAM least privilege.
- [ ] GitHub OIDC configured.
- [ ] EC2 no public IP.
- [ ] SSH disabled.
- [ ] Atlas dedicated user.
- [ ] Atlas only permits NAT `/32`.
- [ ] URI in Secrets Manager.
- [ ] No `.env` with real secrets committed.
- [ ] HTTPS and ACM configured where domain exists.
- [ ] ALB drop-invalid-header enabled.
- [ ] ECR/S3 private.
- [ ] CloudWatch retention set.
- [ ] Backups enabled and restored in a test.
