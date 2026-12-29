# NEXU CloudScale AWS Architecture

> **Proposed AWS Deployment — not deployed.** This document distinguishes the current application and repository assets from the recommended AWS target architecture. No AWS resources, MongoDB Atlas cluster, or production hosting are represented as already active.

![Proposed NEXU CloudScale AWS architecture](./architecture.svg)

The editable Mermaid source is [architecture.mmd](./architecture.mmd). The SVG is a standalone rendering for previews, reports, and assessment submissions.

## Executive summary

NEXU CloudScale is a React/Vite event-booking frontend backed by a Node.js/Express API. The recommended static hosting pattern serves the built React assets from a private S3 bucket through CloudFront. CloudFront sends `/api/*` requests to a public Application Load Balancer (ALB), which routes to private EC2 instances in an Auto Scaling Group (ASG) across two Availability Zones. The containers connect to MongoDB Atlas over TLS.

This static hosting pattern is a **proposed improvement**, not what the current Terraform deploys. The repository's Terraform and deployment workflow instead build both frontend and backend Docker images and run Nginx plus the API on each EC2 instance; the ALB routes to Nginx on instance port 8080. Both approaches are described below so the assessment diagram does not imply unimplemented infrastructure.

## Evidence-based current state

| Area | Verified repository state | Not established by repository evidence |
|---|---|---|
| Frontend | React 18/Vite app; Axios uses configurable `VITE_API_BASE_URL`. | Static assets are not hosted in S3/CloudFront. |
| Backend | Node.js/Express API, validation, health/readiness endpoints, rate limiting, Helmet, and repository selection. | Backend is not running on AWS. |
| Default persistence | `DATABASE_MODE` defaults to `mock`; mock bookings and booked seats live in process memory and reset on process restart. | Durable booking data is not provided by mock mode. |
| MongoDB integration | Mongoose models, MongoDB repository selection, startup connection, index synchronization, seed-if-absent behavior, transactions, and active seat reservation uniqueness are present in code. | An Atlas account/cluster, credentials, network access, and a successful Atlas connection are not evidenced. |
| Duplicate booking | Mock implementation serializes operations within one process. Mongo repository uses a unique partial compound index and transaction path; duplicate key errors are mapped to HTTP 409. | The in-memory lock does not coordinate multiple processes or EC2 instances. |
| Docker | Backend and multi-stage frontend Dockerfiles, health checks, and an EC2 container startup script are present. | Images have not thereby been proven deployed or running in AWS. |
| Terraform | Code describes VPC, two public/private subnet pairs, IGW, one NAT Gateway, ALB, private EC2 ASG, ECR/S3, IAM/OIDC, Secrets Manager metadata, SSM image-tag parameter, and CloudWatch resources. | Terraform has not been applied; the ASG starts with desired/minimum capacity zero. |
| CI/CD | CI workflow tests backend, builds frontend and container images, and validates Terraform. A manual workflow uses GitHub OIDC, ECR, S3, SSM, and ASG instance refresh. | Workflow definitions are not evidence of successful runs or a deployed environment. |
| Security configuration | Terraform restricts EC2 inbound application traffic to the ALB security group; no SSH ingress is configured; EC2 uses an instance role. | Actual AWS policies, secret values, certificates, and network rules remain to be configured and verified. |
| Domain/TLS | Terraform supports optional ACM on the ALB and HTTP-to-HTTPS redirection when a certificate ARN is supplied. | A domain, certificate, DNS record, and HTTPS listener are not confirmed deployed. |

Repository evidence includes `backend/src/repositories/repository.js`, `backend/src/repositories/mockRepository.js`, `backend/src/repositories/mongoRepository.js`, `backend/src/models/SeatReservation.js`, `backend/Dockerfile`, `frontend/Dockerfile`, `infra/terraform/`, `.github/workflows/`, and `scripts/deploy-instance.sh`.

## Proposed architecture and request paths

### Browser and static content

1. The user's browser resolves the application domain through Route 53 (optional).
2. CloudFront serves the Vite build output from a private S3 origin using Origin Access Control (OAC); the S3 bucket remains non-public.
3. CloudFront forwards `/api/*` to the ALB origin. The frontend build must use a same-origin API base such as `/api`.
4. CloudFront uses an ACM viewer certificate in **us-east-1**, as required for CloudFront. If clients instead connect directly to the ALB, its ACM certificate must be in **ap-south-1**.

This static frontend path is the recommended hosting approach for the assessment's proposed design because the frontend is a static Vite build. It avoids running Nginx frontend containers on every API instance. It requires an implementation change to Terraform/deployment: configure CloudFront, a private website bucket/OAC, the API origin behavior, and a frontend artifact upload.

### API and data

1. The internet-facing ALB spans public subnets in two AZs.
2. The ALB terminates HTTPS when a certificate is configured. It performs readiness checks at `/health/ready`.
3. The ALB forwards requests to the EC2 ASG instances in private subnets on port 8080 (the proposed static-hosting variant can use an API-only target listener/port as explicitly configured).
4. The backend container receives event and booking API requests.
5. In MongoDB mode, Mongoose connects to MongoDB Atlas. Atlas persists event, booking, and seat reservation documents.
6. The partial unique compound index on `{ eventId: 1, seatNumber: 1 }` where `active: true` prevents duplicate active reservations across application instances. A unique-index conflict is handled as HTTP 409.

The configured Terraform target group in the repository currently targets **instance port 8080**, the host port published by the Nginx frontend container. It checks `/health/ready` through Nginx. If adopting the CloudFront/S3 frontend recommendation, revise the ALB origin/target design intentionally; do not assume the current port-8080 target is already an API-only target.

## Network and trust boundaries

- **Region:** `ap-south-1` (Mumbai).
- **VPC:** Terraform default CIDR `10.40.0.0/16`.
- **AZs/subnets:** two public and two private subnets spread across two available AZs.
- **Internet Gateway:** attached to the VPC; public route table has the default route to the IGW.
- **Route tables:** one public route table; the private route table sends default egress through a single NAT Gateway in public subnet 1. S3 has a gateway endpoint associated with the private route table.
- **ALB security group:** HTTP 80 from the internet; HTTPS 443 is added only when an ACM ARN is configured.
- **Instance security group:** TCP 8080 inbound only from the ALB security group. The launch template assigns no public IP. No SSH rule is configured; Systems Manager Session Manager is the operator access path.
- **NAT:** a single NAT Gateway is a cost-conscious assessment choice, but it is a network egress availability dependency for both private subnets. It is not equivalent to per-AZ resilient egress.
- **Atlas network:** the deployment guide expects a restricted Atlas allowlist entry for the NAT Elastic IP `/32`. Atlas connectivity has not been configured or verified.

For the recommended CloudFront-to-ALB origin path, restrict ALB inbound rules to the AWS-managed CloudFront origin-facing prefix list (and only the origin listener port) where available. The repository's current Terraform security group instead allows internet ingress on port 80 and conditionally 443; changing to CloudFront-only ingress is a required hardening/configuration change for that pattern. Route 53 resolves names, while browser traffic goes to CloudFront; DNS itself does not proxy application requests.

For production, evaluate one NAT Gateway per AZ or supported private connectivity to Atlas, plus AWS service VPC endpoints as appropriate. These improve egress availability/privacy but add cost and configuration.

## Storage, secrets, and observability

- **S3:** proposed private static frontend bucket behind CloudFront OAC. Existing Terraform's artifact bucket is for deployment artifacts; it is not already configured as a public website or CloudFront origin.
- **ECR:** Terraform defines backend and frontend repositories. The current workflow pushes both images; the recommended static-hosting workflow would additionally upload the frontend `dist` output to the private frontend bucket.
- **Secrets Manager:** existing Terraform creates secret metadata for the Atlas URI; the instance bootstrap reads the secret value at runtime. Secret value configuration is a separate step.
- **Systems Manager Parameter Store:** existing Terraform creates a normal `String` image-tag parameter, not a secret store for the Atlas URI. The URI belongs in Secrets Manager in the current repository design. Use `SecureString` only if deliberately changing the implementation and permissions.
- **IAM:** EC2 instance profile provides access to required AWS resources; GitHub Actions uses OIDC with repository/branch conditions rather than long-lived access keys.
- **CloudWatch:** Terraform declares an application log group and alarms. Docker containers use the `awslogs` driver. Resources and incoming logs must be confirmed after deployment.
- **Health monitoring:** ALB target health uses `/health/ready`; the backend health response reports database mode and connectivity. A healthy application target requires the runtime dependencies to be ready.

## CI/CD path

The repository's CI workflow runs backend tests, frontend build, Terraform format/validation, and Docker image builds. A separate manually triggered deployment workflow authenticates to AWS through OIDC, pushes immutable commit-tagged images to ECR, uploads release artifacts to S3, updates the SSM image-tag parameter, adjusts/refreshes the ASG, and checks target health.

The current deployment workflow deploys a frontend image to EC2. To use the recommended S3/CloudFront frontend:

1. Keep backend image build/push and EC2 rollout.
2. Upload `frontend/dist` to the private frontend S3 origin.
3. Invalidate CloudFront paths only as required by the caching policy.
4. Preserve versioned artifacts for rollback.
5. Add CloudFront, OAC, bucket policy, and `/api/*` origin behavior in Terraform.

No workflow run or deployment is claimed as complete.

## Availability and scaling

The proposed two-AZ EC2 ASG and ALB can route around an unhealthy application target and replace instances according to ASG health settings. A meaningful failure demonstration needs two running healthy instances. The repository's base ASG is initially zero capacity; its manual deployment workflow activates two instances during a first release.

The database must be shared and persistent for multiple instances. The MongoDB repository supports this model in code, but only after Atlas is configured, reachable, and verified. The mock repository is process-local, resets at restart, and is unsuitable for a multi-instance deployment.

## Recommended assessment decision

1. **For describing the implemented deployment automation:** show the repository's current Terraform target design: ALB → EC2 ASG instances → Docker Nginx + Express containers → Atlas when configured. Label it prepared, not deployed.
2. **For the recommended static frontend production target:** show CloudFront + private S3 for React assets, with `/api/*` forwarded to ALB → private EC2 API instances → Atlas. Label the frontend hosting change as proposed and not yet present in Terraform/workflow.
3. Keep all AWS resources, Atlas configuration, CI/CD execution, performance measurements, and availability evidence marked pending until actually verified.

## Diagram files

- [architecture.mmd](./architecture.mmd) — editable Mermaid source.
- [architecture.svg](./architecture.svg) — standalone vector diagram, marked as proposed.
- [AWS deployment guide](../AWS_DEPLOYMENT_GUIDE.md) — operational procedure and deployment sequence.
- [Security and database guide](../SECURITY_AND_DATABASE_GUIDE.md) — IAM, Atlas, secrets, and seat concurrency details.
