# NEXU Ticket Booking: application and deployment guide

This is the main step-by-step guide for understanding the app, running it locally, and deploying it to AWS. Do not commit `.env` files, passwords, AWS keys, or a real admin password.

## How to deploy to AWS (without running the app locally)

This method does not require the app to run on your computer. After the AWS resources are created, GitHub Actions automatically runs tests, builds the images, and deploys to EC2 whenever code is pushed to the `main` branch. Create most AWS resources in the same region.

### 1. Create the AWS resources

1. **ECR repository:** Create a private repository in ECR. Based on this infrastructure, the repository name is `nexu-ticket-app`. GitHub Actions will push the API and database migration Docker images to this repository.
2. **Deployment S3 bucket:** Create a private S3 bucket, block all public access, and enable default encryption. GitHub Actions stores release bundles under `releases/<commit-sha>/`.
3. **Banner S3 bucket:** If event banner uploads are required, create a separate S3 bucket. Keep it separate from the deployment bundle bucket. CloudFront is safer than granting public access directly.
4. **EC2 instance:** Use a supported Linux AMI. Install Docker Engine, Docker Compose v2, the AWS CLI, and the Systems Manager Agent. Choose an instance with enough memory because PostgreSQL, Redis, Nginx, two API containers, and the worker run on the same host. Confirm that the instance reports `Online` in Systems Manager.
5. **EC2 instance role:** Attach `AmazonSSMManagedInstanceCore`. Also allow EC2 to pull images from ECR and read `releases/*` files from the deployment S3 bucket. If banner uploads are used, allow writes to `events/*` objects in the banner bucket.
6. **GitHub Actions role:** Use AWS OIDC for GitHub and do not create access keys. Restrict the trust policy to this repository and the `main` branch: `repo:devkunaljadhav/NEXU-CLOUDSCALE:ref:refs/heads/main`. Grant the role only permission to push app images to the ECR repository, upload bundles to the deployment bucket, send an SSM command to this EC2 instance, and read the command result. See the “Create IAM roles” section below for the required actions and resource ARNs.

### 2. Configure the network and HTTPS

1. **ALB security group:** Allow HTTPS `443` from users. Allow HTTP `80` only if an HTTPS redirect is required.
2. **EC2 security group:** Allow TCP `8080` only from the ALB security group. Do not expose `8080`, PostgreSQL `5432`, or Redis `6379` to the internet. Use SSM instead of SSH.
3. EC2 must be able to connect to ECR, S3, and Systems Manager over HTTPS. Configure internet egress, a NAT gateway, or suitable VPC endpoints.
4. Create an ACM certificate for the domain and validate it through DNS. The certificate must be in the same region as the ALB.
5. Create an internet-facing Application Load Balancer. Attach the certificate to the HTTPS listener on port `443`, and create an HTTP target group for port `8080`. Set the target health check path to `/health/ready`. Route the HTTPS listener to that target group and point the domain DNS record to the ALB.

### 3. Create the secret environment file on EC2

Use SSM Session Manager to create `/opt/nexu/.env` on EC2. Replace the placeholders with your own values:

```dotenv
POSTGRES_PASSWORD=<long-random-password>
JWT_ACCESS_SECRET=<long-random-secret>
ADMIN_EMAIL=<your-admin-email>
ADMIN_PASSWORD=<separate-strong-password>
AWS_REGION=<your-region>
S3_BUCKET_NAME=<banner-bucket-name>
S3_PUBLIC_BASE_URL=<CloudFront-base-URL-or-empty>
```

Set the `.env` permissions to `600`. Do not store AWS access keys in this file; use the EC2 instance role instead. The deployment workflow does not upload or replace `.env`. Admin values are used during the initial seed; changing `.env` does not change the password of an admin account that already exists.

### 4. Add values to GitHub Actions

Go to the GitHub repository → **Settings → Secrets and variables → Actions**:

**Create variables:**

| Name | Value |
| --- | --- |
| `AWS_REGION` | `ap-south-1` |
| `ECR_REPOSITORY` | `nexu-ticket-app` |
| `DEPLOY_BUCKET` | `nexu-deploy-kunal-unique123` |
| `EC2_INSTANCE_ID` | `i-0017821c17de200e3` |
| `HEALTHCHECK_URL` | `https://api.kunalcloud.shop/health/ready` |

**Create a secret:**

| Name | Value |
| --- | --- |
| `AWS_DEPLOY_ROLE_ARN` | ARN of the GitHub OIDC role, for example `arn:aws:iam::298713973935:role/<your-role-name>` |

Do not add AWS access keys or secret keys to GitHub Secrets. Configure repository review and protection rules for the `main` branch.

### 5. Start the deployment

1. Push the changed code to the `main` branch.
2. In the GitHub repository, open **Actions → Test, scan, and deploy** to view the run. If needed, use **Run workflow** from the `main` branch.
3. The workflow runs tests and Prisma validation, builds the runtime and migration Docker images, and scans them with Trivy. It may stop the deployment if fixable HIGH or CRITICAL findings are found.
4. After the checks pass, the images are pushed to ECR, the deployment bundle is uploaded to S3, and the EC2 deployment script runs through SSM.
5. The first deployment starts the complete Compose stack. Later deployments apply migrations, update the API containers one at a time, run health checks, and then update the worker. If the health check fails, the script attempts to restore the previous API images and Nginx configuration.

### 6. Verify the deployment

1. Confirm that the GitHub Actions run reports `Success`. If it fails, inspect the failed step logs in Actions.
2. In AWS Console → EC2 → **Target Groups**, confirm that the EC2 target reports `Healthy`.
3. Open `https://<your-domain>/health/ready`. HTTP `200` with `"status":"ready"` is expected.
4. Use the Postman collection to test login and API requests.

### What not to do

- Do not commit `.env`, passwords, JWT secrets, or AWS keys to Git.
- Do not expose EC2 port `8080`, PostgreSQL `5432`, or Redis `6379` publicly.
- Do not use long-lived AWS access keys for GitHub Actions.
- Do not run `docker compose down -v`; it deletes PostgreSQL and Redis data volumes.
- Do not assume that a database migration is reversible. An application image rollback does not reverse a migration; migrations must remain backward-compatible.
- Do not treat this setup as highly available or as an automated backup solution. The app, PostgreSQL, and Redis run on the same EC2 host, and no scheduled backup/restore test is currently configured.

## What is in this repository

- Express API with user/admin JWT authentication.
- PostgreSQL/Prisma for users, events, bookings, and booking-seat reservations.
- Redis/BullMQ plus a worker for booking confirmations.
- S3 for event banner uploads.
- Docker Compose with Nginx, two API containers, a worker, PostgreSQL, and Redis.
- GitHub Actions for tests, image scans, ECR publishing, and EC2 deployment.

### Request and booking flow

```mermaid
flowchart LR
  Client -->|HTTPS| ALB[Application Load Balancer + ACM]
  ALB -->|HTTP 8080| N[Nginx on EC2]
  N --> A1[API 1]
  N --> A2[API 2]
  A1 --> P[(PostgreSQL)]
  A2 --> P
  A1 --> R[(Redis / BullMQ)]
  A2 --> R
  A1 --> S3[S3 event banners]
  A1 <-->|booking data and outbox polling| P
  R --> W[Booking worker]
  W --> P
  G[GitHub Actions OIDC] --> E[ECR images]
  G -->|SSM command + S3 bundle| EC2[EC2 host]
```

The diagram shows the current demo deployment: both API containers, PostgreSQL, Redis, worker, and Nginx run on **one EC2 host**. An ALB provides HTTPS; traffic from the ALB to Nginx is HTTP inside the VPC. This is not host-level high availability.

When a user books seats, the API validates the request and uses PostgreSQL transactions plus a unique `(eventId, seatNumber)` constraint to prevent duplicate seat sales. It writes an outbox record; the API publisher sends that record to Redis, and the worker confirms the booking. Cancellation checks the caller's ownership/role and restores capacity.

### API overview

| Purpose | Routes |
| --- | --- |
| Register, log in, refresh/logout tokens, current user | `/api/auth/*` |
| Browse events; admin creates/updates/deletes events and uploads banners | `/api/events/*` |
| Authenticated user books/lists/reads/cancels their bookings | `/api/bookings/*` |
| Liveness and readiness checks | `/health/live`, `/health/ready` |

Request validation, Helmet headers, a general API rate limit, stricter auth/booking limits, and memory-based rate-limit storage are present. Limits are **per process**, not shared across API containers. Use a Redis-backed limiter before treating limits as global.

## Run locally with Docker Compose

Requirements: Docker Engine and Docker Compose v2.

1. From the repository root, copy the example environment:

   ```powershell
   Copy-Item backend/.env.example .env
   ```

2. Edit `.env`. Replace `JWT_ACCESS_SECRET` and `POSTGRES_PASSWORD` with long random values. Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` before the first database seed. Set `AWS_REGION` and `S3_BUCKET_NAME` to use banner uploads. For a private banner bucket, configure a CDN and set `S3_PUBLIC_BASE_URL`.
3. Configure local AWS credentials using the AWS SDK credential chain or the local-only environment variables. On EC2, use the instance role instead; do not copy AWS keys to the instance file.
4. Start the stack:

   ```powershell
   docker compose up --build
   ```

5. Check `http://localhost:8080/health/ready`. Import `postman/ticket-booking-api.postman_collection.json` into Postman and use the admin credentials you chose.
6. Stop the stack with `docker compose down`. This preserves the named PostgreSQL and Redis volumes. **Do not** use `docker compose down -v` unless you intentionally want to erase local data.

The seed creates an admin only when both `ADMIN_EMAIL` and `ADMIN_PASSWORD` are set. It does not update an existing account's role/password. Set credentials before the initial seed, and change the demo password before sharing access.

## AWS one-time setup

Use the same AWS region for EC2, ECR, the deployment-bundle bucket, and the ALB. The ACM certificate for the ALB must be in that region.

### 1. Create the required resources

1. Use the existing ECR repository `nexu-ticket-app` in `ap-south-1`.
2. Create a private S3 deployment-bundle bucket. Block public access and enable default encryption. Bundles are stored under `releases/<commit-sha>/`.
3. Create a separate S3 bucket for event banners. If banners must be readable from a private bucket, configure CloudFront and use its URL as `S3_PUBLIC_BASE_URL`.
4. Create an EC2 instance with enough memory for the API, worker, PostgreSQL, Redis, Nginx, and the OS. A tiny instance may run out of memory; measure it instead of assuming free-tier sizing is sufficient. Install Docker Engine, Docker Compose v2, AWS CLI, and the Systems Manager Agent. Confirm the instance is **Online** in Systems Manager.
5. Attach an EC2 instance profile (permissions below). For IMDSv2, set the metadata response hop limit to at least `2` if containers need instance-role credentials.
6. Create an ACM certificate for your domain and validate it with DNS.
7. Create an internet-facing ALB, HTTPS listener on port 443, and an HTTP target group on port 8080. Set target health check to `/health/ready`; route the listener to this target group. Optionally add port 80 that redirects to HTTPS. Point the domain's DNS record at the ALB.

For a low-complexity demo, the EC2 instance may have outbound internet access for AWS APIs while its security group accepts inbound port 8080 only from the ALB security group. A private subnet with NAT/VPC endpoints is a stronger option but adds setup and cost.

### 2. Restrict network access

- ALB security group: allow inbound HTTPS 443 from intended clients; allow HTTP 80 only if redirecting to HTTPS.
- EC2 security group: allow inbound TCP 8080 from the ALB security group only. Do not add public rules for 8080, PostgreSQL, or Redis. SSH is not required when using SSM.
- Ensure EC2 can reach ECR, S3, and Systems Manager over HTTPS (internet egress or the required VPC endpoints/NAT).
- Compose publishes only Nginx port 8080. PostgreSQL and Redis have no host port mapping and are on the private Docker network.

### 3. Create IAM roles

For the supplied infrastructure, use account `298713973935`, region `ap-south-1`, repository `nexu-ticket-app`, deployment bucket `nexu-deploy-kunal-unique123`, and instance `i-0017821c17de200e3`. Attach `AmazonSSMManagedInstanceCore` to the EC2 role, then add only:

- ECR pull: `ecr:GetAuthorizationToken` on `*`; `ecr:BatchCheckLayerAvailability`, `ecr:BatchGetImage`, and `ecr:GetDownloadUrlForLayer` on `arn:aws:ecr:ap-south-1:298713973935:repository/nexu-ticket-app`.
- Deployment bundle read: `s3:GetObject` on `arn:aws:s3:::nexu-deploy-kunal-unique123/releases/*`.
- Banner upload: `s3:PutObject` on `arn:aws:s3:::<banner-bucket>/events/*`.
- If using the manual backup steps in the operations guide, add `s3:PutObject` on `arn:aws:s3:::<backup-bucket>/postgres/*` and `s3:GetObject` on the same prefix for restore tests.

Create a separate GitHub Actions role using the `token.actions.githubusercontent.com` OIDC provider (audience `sts.amazonaws.com`). Restrict the trust policy subject to `repo:devkunaljadhav/NEXU-CLOUDSCALE:ref:refs/heads/main`. Grant:

- ECR push: `ecr:GetAuthorizationToken` on `*`; `ecr:BatchCheckLayerAvailability`, `ecr:CompleteLayerUpload`, `ecr:InitiateLayerUpload`, `ecr:PutImage`, and `ecr:UploadLayerPart` on `arn:aws:ecr:ap-south-1:298713973935:repository/nexu-ticket-app`.
- `s3:PutObject` on `arn:aws:s3:::nexu-deploy-kunal-unique123/releases/*`.
- `ssm:SendCommand` scoped to the `AWS-RunShellScript` document and EC2 instance ARN `arn:aws:ec2:ap-south-1:298713973935:instance/i-0017821c17de200e3`; `ssm:GetCommandInvocation` on `*`.

Do not create long-lived AWS access keys for the workflow. The workflow assumes its role with OIDC; the EC2 host uses its instance profile. Choose a role name yourself; its ARN will have the form `arn:aws:iam::298713973935:role/<role-name>`.

### 4. Set the GitHub values

In **Repository → Settings → Secrets and variables → Actions**, add:

| Name | Type | Example/value |
| --- | --- | --- |
| `AWS_REGION` | Variable | `ap-south-1` |
| `ECR_REPOSITORY` | Variable | `nexu-ticket-app` |
| `DEPLOY_BUCKET` | Variable | `nexu-deploy-kunal-unique123` |
| `EC2_INSTANCE_ID` | Variable | `i-0017821c17de200e3` |
| `HEALTHCHECK_URL` | Variable | `https://api.kunalcloud.shop/health/ready` |
| `AWS_DEPLOY_ROLE_ARN` | Secret | `arn:aws:iam::298713973935:role/<role-name-you-created>` |

Protect `main` with your normal review rules. Do not add AWS keys as GitHub secrets.
The workflow sends SSM commands to this one configured instance ID. It does not perform an Auto Scaling Group rolling deployment; if the group replaces the instance, update this variable and ensure the replacement has the required instance profile and host setup.

### 5. Prepare the host environment

On EC2, create `/opt/nexu/.env` with file mode `600` and keep it out of Git. Example values:

```dotenv
POSTGRES_PASSWORD=<long-random-password>
JWT_ACCESS_SECRET=<long-random-secret>
ADMIN_EMAIL=<demo-admin-email>
ADMIN_PASSWORD=<unique-demo-password>
AWS_REGION=<your-region>
S3_BUCKET_NAME=<event-banner-bucket>
S3_PUBLIC_BASE_URL=<optional-CDN-base-URL>
```

The deployment process does not upload or replace this file. Do not place AWS access keys in it; the EC2 role provides AWS access. The initial seed uses the admin values only when the admin account does not already exist.

### 6. Deploy and verify

1. Push a tested commit to `main`.
2. Open **GitHub → Actions**. The workflow runs backend tests and Prisma validation, builds runtime and migration images, scans both with Trivy, and stops on fixable HIGH/CRITICAL findings.
3. After successful scans, the workflow pushes commit-SHA-tagged images to ECR, stores the deployment bundle in S3, and uses SSM to run the EC2 deployment script.
4. The first run starts the Compose stack and waits for health checks. Later runs apply migrations, update API 1 and wait for health, update API 2 and wait for health, then update the worker. Nginx retries the other API during a replacement. A failed rollout attempts to restore the previous API images and Nginx configuration.
5. After SSM deployment succeeds, the workflow retries the public `HEALTHCHECK_URL` until it returns HTTP 200. In EC2's target group, also confirm the instance is healthy. The current endpoint is `https://api.kunalcloud.shop/health/ready`.
6. Use the admin account you configured to sign in through Postman. There is intentionally no shared/default admin password in this repository.

## Current gaps to know before presenting this as production-ready

- **Backups:** no scheduled PostgreSQL-to-S3 backup or automated restore test is configured. The operations guide has safe manual backup and restore-validation commands; they are not a substitute for scheduled backups.
- **Logs and alerts:** API/worker logs go to container stdout/stderr, but CloudWatch log shipping, retention, and an application-down alarm are not configured.
- **High availability:** one EC2 host and local PostgreSQL/Redis volumes are single points of failure. Two API containers protect against one API-container restart only.
- **Load evidence:** no 1,000-concurrent-user load test has been run. Do not promise that capacity until measured in a staging environment.
- **Rate limiting:** current limits are in-memory and per API process; they are not a shared/global quota.
- **Admin credentials:** do not commit admin credentials or AWS secrets. Resource identifiers and the public health URL in this guide are operator-provided configuration values, not proof that the required IAM roles, GitHub settings, or deployment permissions are configured.

For cost controls, see [COST_OPTIMIZATION.md](./COST_OPTIMIZATION.md). For deployment rollback, backups, restore validation, high availability, and scaling, see [ROLLBACK_HA_SCALING.md](./ROLLBACK_HA_SCALING.md). Keep the demo live until the review, then follow the cleanup section in the cost guide.
