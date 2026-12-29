# NEXU CloudScale AWS Architecture

## Deployment Status

These are deployment definitions and scripts only. Terraform has not been applied and no AWS resources have been created by this project work.

## Architecture

```mermaid
flowchart TB
    User[Browser] -->|HTTP or HTTPS| ALB[Internet-facing ALB\nPublic subnets in 2 AZs]
    ALB -->|8080, health: /health/ready| Web[Private EC2 Auto Scaling Group\nDocker: Nginx + Node.js]
    Web -->|/api/* and readiness| API[Express API container]
    Web -->|SPA files| UI[React/Vite static build]
    API -->|TLS, Atlas allowlist = NAT EIP /32| NAT[Single NAT Gateway\nPublic subnet AZ A]
    NAT --> Atlas[(MongoDB Atlas public endpoint)]
    Web -->|ECR image pulls, Secrets Manager, SSM, CloudWatch| AWS[AWS services via NAT]
    Web -->|Read bootstrap script| S3[S3 artifact bucket\nprivate, encrypted, versioned]
    GitHub[GitHub Actions\nOIDC, manual deploy approval] -->|push immutable images| ECR[ECR repositories]
    GitHub -->|release bundle + instance script| S3
    GitHub -->|set release tag + ASG refresh| SSM[Systems Manager Parameter Store]
    Web --> ECR
    Web --> SSM
    Web --> Secrets[Secrets Manager\nAtlas URI]
    Web --> CW[CloudWatch logs and metrics]
```

## Network and Security

- One custom VPC spans two Availability Zones.
- The internet-facing ALB occupies both public subnets. The Internet Gateway is used by public-subnet routing.
- EC2 application instances have no public IP addresses and reside in private subnets.
- The private route tables share one NAT Gateway in the first public subnet.
- The NAT Gateway Elastic IP is output as `nat_gateway_elastic_ip`. Add exactly that IP as a `/32` Atlas Network Access List entry. Never use `0.0.0.0/0`.
- Atlas traffic uses the `mongodb+srv`/TLS URI stored in Secrets Manager. The URI is not stored in Terraform state, user data, GitHub variables, or Docker images.
- ALB security group accepts web traffic only; instance ingress on port `8080` is restricted to the ALB security group. No SSH ingress is configured; Systems Manager is the intended management path.
- EC2 uses IMDSv2, encrypted gp3 root storage, and a least-privilege instance role.
- S3 blocks public access, uses server-side encryption, versioning, a TLS-only bucket policy, and a release lifecycle.
- ECR scans on push, uses immutable release tags, and expires older tagged images.
- GitHub Actions assumes its IAM role using OIDC scoped to the named repository and branch; no long-lived AWS keys are needed.

## Request and Deployment Flow

1. The ALB forwards requests to Nginx on private instances.
2. Nginx serves the compiled React SPA and proxies `/api/*` and `/health/ready` to the local Node API container.
3. The Node API reads the Atlas URI from a read-only secret file mounted from `/run` (tmpfs); the host file is owner-restricted and not written into the Docker image or EBS.
4. The backend connects to Atlas over TLS through the fixed NAT egress address.
5. GitHub Actions runs tests and builds images. A `workflow_dispatch` deploy job requires the configured GitHub `production` environment approval.
6. The deploy job pushes immutable images to ECR, uploads a release bundle and boot script to S3, updates the SSM image-tag parameter, and performs an ASG refresh.
7. New instances pull the approved image tag, retrieve the Atlas secret with the instance profile, start the containers, and must pass `/health/ready`.

## NAT Availability Trade-off

The one-NAT design lowers fixed cost compared with one NAT per AZ, but it is a single-AZ egress dependency. An outage in its AZ or gateway can interrupt outbound traffic from all private subnets, including new ECR pulls, secret retrieval, CloudWatch log delivery, and Atlas connections. Existing ALB-to-instance traffic may continue temporarily, but recovery and database reconnection are impaired. Production high availability should use one NAT per AZ or an approved regional NAT design and then update the Atlas allowlist for all egress IPs.

## HTTPS

The ALB can use HTTPS when `acm_certificate_arn` is supplied. HTTP is retained for initial assessment testing when no domain/certificate exists. Do not send real customer details over the HTTP-only endpoint. Obtain a domain, provision/validate an ACM certificate in `ap-south-1`, and configure DNS before production use.

## Monitoring

- Container stdout/stderr is sent to the configured CloudWatch log group.
- ASG group metrics are enabled at one-minute granularity.
- CPU target tracking scales the ASG toward 50% average CPU, with an initial deployment capacity of two and maximum capacity configurable in Terraform.
- CloudWatch alarms cover ASG near-maximum capacity, ALB 5xx responses, and no healthy ALB targets.
- `alarm_email` is optional. If set, the SNS email subscription must be confirmed by its recipient.
- ALB health checks use `/health/ready`, which returns a failure status when MongoDB is unavailable.

## Relevant Terraform Modules

| Module | Responsibility |
|---|---|
| `modules/network` | VPC, two public/private subnet pairs, IGW, one NAT/EIP, route tables, S3 gateway endpoint |
| `modules/artifacts` | Private S3 release bucket and backend/frontend ECR repositories |
| `modules/workload` | ALB/listeners/target group, private EC2 ASG, launch template, IAM/OIDC, Secrets Manager metadata, SSM release parameter |
| `modules/observability` | CloudWatch alarms and optional SNS notification |
| `bootstrap-state` | Encrypted/versioned S3 bucket for Terraform remote state bootstrap |
