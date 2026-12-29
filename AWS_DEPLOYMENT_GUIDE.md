# NEXU CloudScale AWS Deployment Guide

## Purpose and scope

This guide describes how to deploy NEXU CloudScale to AWS from a Windows 11 workstation. It is an operational procedure, not a claim that the AWS deployment has already been completed.

The repository currently has:

- A React 18/Vite frontend.
- A Node.js 20/Express backend.
- A mock/in-memory repository as the default.
- A Mongoose-based MongoDB repository implementation.
- Dockerfiles for both applications.
- Terraform modules and GitHub Actions workflows.
- Scripts for instance startup and deployment.

Terraform has not been applied and no AWS resources have been created. The deployment does not require Kubernetes for the assessment architecture.

## Recommended architecture

```mermaid
flowchart TD
    U[Internet users] --> R53[Route 53 optional]
    R53 --> ALB[Public Application Load Balancer]
    ALB -->|HTTP 8080| ASG[EC2 Auto Scaling Group]
    ASG --> I1[EC2 instance AZ-a]
    ASG --> I2[EC2 instance AZ-b]
    I1 --> D[Docker network]
    I2 --> D
    D --> API[Node.js API container]
    D --> WEB[Nginx frontend container]
    API --> NAT[Single NAT Gateway for assessment]
    NAT --> ATLAS[MongoDB Atlas]
```

The EC2 application instances are in private subnets. The ALB is public. The instances receive no public IPv4 address and inbound application traffic is accepted only from the ALB security group.

## Prerequisites

Before deployment, verify:

- AWS account access through IAM Identity Center or an IAM role; do not use the account root user.
- AWS CLI v2, Terraform 1.10.5 or later, Docker Desktop, Git, and PowerShell.
- GitHub repository administration permissions.
- A MongoDB Atlas account, project, cluster, database user, and network-access plan.
- Optional domain and ACM certificate for HTTPS.
- MFA is enabled for interactive IAM users.
- An AWS Budget and billing alert are configured.

Check tools and identity:

```powershell
aws --version
terraform version
docker --version
docker compose version
git --version
aws sts get-caller-identity
aws configure list
```

## Phase 1: Prepare the AWS account

### 1. Select the region

Use **ap-south-1 (Mumbai)** consistently for this repository. Region choice affects latency for Indian users and the price of regional resources.

In AWS Console:

1. Open IAM Identity Center and assign a least-privilege developer role.
2. Enable MFA for the IAM/Identity Center identity.
3. Open **Billing and Cost Management**.
4. Create a zero-spend or low-spend Budget, for example 500 INR or 10 USD, with 50%, 80%, and 100% forecast/actual alerts.
5. Use Cost Explorer after resources are created.

CLI checks:

```powershell
aws configure get region
aws iam list-account-aliases
aws sts get-caller-identity
```

Do not place access keys in `.env`, Terraform files, or GitHub repository secrets.

## Phase 2: Configure MongoDB Atlas

This is a prerequisite because the EC2 runtime sets `DATABASE_MODE=mongodb`.

1. Create or sign in to MongoDB Atlas.
2. Create a project for NEXU CloudScale.
3. Create a low-cost cluster, preferably M0/M2/M5 when available in the intended region and plan.
4. Create a dedicated application database user, not an Atlas administrator.
5. Grant only read/write access to the intended application database.
6. Configure **Network Access** with the exact NAT Gateway Elastic IP output as `/32`.
7. Obtain a standard SRV connection string for the application database.

Required backend variables:

| Variable | Local value | EC2 value |
|---|---|---|
| `DATABASE_MODE` | `mongodb` for integration testing | `mongodb` |
| `MONGODB_URI` | Atlas SRV URI | Not stored in `/etc`; retrieved from Secrets Manager |
| `MONGODB_URI_FILE` | Optional local secret-file path | `/run/secrets/mongodb_uri` |
| `PORT` | `5000` | `5000` |
| `NODE_ENV` | `development` or `production` | `production` |
| `FRONTEND_URL` | `http://localhost:5173` | Production ALB/domain or omitted behind same origin |

Never commit a real URI.

Test locally only with mock mode first:

```powershell
Set-Location "G:\My Drive\NEXU-CLOUDSCALE\backend"
Copy-Item .env.example .env
npm ci
npm test
npm run dev
```

For MongoDB local testing, set `DATABASE_MODE=mongodb` and `MONGODB_URI=...`, then verify:

```powershell
Invoke-RestMethod http://localhost:5000/health
Invoke-RestMethod http://localhost:5000/health/ready
Invoke-RestMethod "http://localhost:5000/api/events"
```

Expected ready response:

```json
{
  "status": "ready",
  "databaseMode": "mongodb",
  "databaseConnected": true
}
```

## Phase 3: Validate application containers locally

Build from the repository root:

```powershell
Set-Location "G:\My Drive\NEXU-CLOUDSCALE"
docker build --file backend/Dockerfile --tag nexu-backend:local .
docker build --file frontend/Dockerfile --build-arg VITE_API_BASE_URL=/api --tag nexu-frontend:local .
docker images nexu-*
```

Run a temporary network and containers:

```powershell
docker network create nexu-local
docker run -d --name nexu-api --network nexu-local --network-alias nexu-backend `
  -e PORT=5000 -e NODE_ENV=production -e DATABASE_MODE=mock `
  nexu-backend:local
docker run -d --name nexu-web --network nexu-local -p 8080:80 nexu-frontend:local
```

Verify:

```powershell
Invoke-RestMethod http://localhost:8080/health/ready
Invoke-RestMethod http://localhost:8080/api/events
docker ps
docker logs nexu-api
docker logs nexu-web
docker rm -f nexu-web nexu-api
docker network rm nexu-local
```

The final cleanup removes only these named local containers/network.

## Phase 4: Bootstrap Terraform state

The repository contains `infra/terraform/bootstrap-state`. It creates the remote-state S3 bucket and first uses local state.

```powershell
Set-Location "G:\My Drive\NEXU-CLOUDSCALE\infra\terraform\bootstrap-state"
Copy-Item terraform.tfvars.example terraform.tfvars
```

Edit `terraform.tfvars` so `state_bucket_name` is globally unique. Then:

```powershell
terraform init
terraform fmt -check -recursive
terraform validate
terraform plan -out bootstrap.tfplan
terraform show bootstrap.tfplan
terraform apply bootstrap.tfplan
terraform output
```

This step creates AWS resources: one S3 bucket. No application resources are created.

## Phase 5: Deploy infrastructure

Configure the main backend:

```powershell
Set-Location "G:\My Drive\NEXU-CLOUDSCALE\infra\terraform"
Copy-Item backend.hcl.example backend.hcl
Copy-Item terraform.tfvars.example terraform.tfvars
terraform init -migrate-state -backend-config=backend.hcl
```

Replace `REPLACE_WITH_BOOTSTRAP_STATE_BUCKET_NAME` in `backend.hcl` with the actual bootstrap output. Review `terraform.tfvars`, including `github_repository`, `github_branch`, `alarm_email`, and optional ACM ARN.

Validate and review:

```powershell
terraform fmt -check -recursive
terraform validate
terraform plan -out assessment.tfplan
terraform show assessment.tfplan
terraform apply assessment.tfplan
terraform output
```

The plan creates:

- VPC, public/private subnets, routing, IGW, one NAT Gateway, EIP.
- S3 gateway endpoint.
- Internet-facing ALB and target group.
- EC2 launch template and ASG.
- ECR repositories and artifact S3 bucket.
- EC2 instance role and GitHub Actions OIDC role.
- Secrets Manager metadata and SSM image-tag parameter.
- CloudWatch log group and alarms.

The ASG is intentionally created at `desired_capacity=0`.

## Phase 6: Store the Atlas URI in AWS Secrets Manager

In Atlas, use the `nat_gateway_elastic_ip` Terraform output as the `/32` network-access entry.

Store the secret using the repository script:

```powershell
Set-Location "G:\My Drive\NEXU-CLOUDSCALE"
$secretArn = terraform -chdir=infra/terraform output -raw atlas_secret_arn
.\scripts\set-atlas-secret.ps1 -SecretId $secretArn
```

Do not pass the URI on the PowerShell command line. Verify metadata only:

```powershell
aws secretsmanager describe-secret --secret-id $secretArn
```

## Phase 7: Configure GitHub Actions

Create repository Actions variables, not secrets, for non-sensitive resource identifiers:

| Variable | Terraform output |
|---|---|
| `AWS_REGION` | `ap-south-1` |
| `AWS_DEPLOY_ROLE_ARN` | `github_actions_role_arn` |
| `BACKEND_ECR_REPOSITORY_URL` | `backend_ecr_repository_url` |
| `FRONTEND_ECR_REPOSITORY_URL` | `frontend_ecr_repository_url` |
| `ARTIFACT_BUCKET_NAME` | `artifact_bucket_name` |
| `IMAGE_TAG_PARAMETER_NAME` | `image_tag_parameter_name` |
| `AUTOSCALING_GROUP_NAME` | `autoscaling_group_name` |
| `TARGET_GROUP_ARN` | `target_group_arn` |

Create a GitHub **production** environment. Add required approval if desired.

The OIDC trust is restricted to `devkunaljadhav/NEXU-CLOUDSCALE` and the `main` branch by default.

## Phase 8: Deploy the application

1. Ensure CI passed.
2. Open **Actions**.
3. Run **Manual AWS deployment**.
4. Approve the production environment if configured.
5. Watch tests, ECR pushes, release upload, ASG update, and health verification.

The workflow:

1. Tests backend and builds frontend.
2. Pushes immutable `release-<commit SHA>` images to ECR.
3. Uploads frontend and release metadata to S3.
4. Writes the image tag to SSM Parameter Store.
5. Sets ASG capacity to 2 if it was at zero.
6. Starts a rolling instance refresh for later deployments.
7. Requires at least two healthy targets before success.

## Phase 9: Verify deployment

Get the ALB URL:

```powershell
$url = terraform -chdir=infra/terraform output -raw application_url
Invoke-RestMethod "$url/health"
Invoke-RestMethod "$url/health/ready"
Invoke-RestMethod "$url/api/events"
```

Open `$url` in a browser and test event browsing and booking.

Inspect ASG and targets:

```powershell
$asg = terraform -chdir=infra/terraform output -raw autoscaling_group_name
$tg = terraform -chdir=infra/terraform output -raw target_group_arn

aws autoscaling describe-auto-scaling-groups `
  --auto-scaling-group-names $asg `
  --query 'AutoScalingGroups[0].{Min:MinSize,Desired:DesiredCapacity,Max:MaxSize,Instances:Instances[*].InstanceId}'

aws elbv2 describe-target-health --target-group-arn $tg
```

Inspect EC2 through Systems Manager Session Manager:

```powershell
aws ssm start-session --target <INSTANCE_ID>
sudo systemctl status nexu-deploy.service
sudo docker ps
sudo docker logs nexu-api
sudo docker logs nexu-web
```

## Phase 10: Optional HTTPS and Route 53

If a domain is available:

1. Create or identify a Route 53 hosted zone.
2. Request a public ACM certificate for the domain in **ap-south-1**.
3. Create DNS validation records.
4. Apply the certificate ARN to `acm_certificate_arn` in `terraform.tfvars`.
5. Re-run Terraform plan/apply.
6. Create a Route 53 alias record to the ALB.

With an ACM certificate, Terraform:

- Adds an HTTPS 443 listener.
- Redirects HTTP 80 to HTTPS 301.
- Uses a TLS 1.3-compatible security policy.

Without a certificate, use the ALB DNS endpoint over HTTP for assessment demonstrations.

## Phase 11: Monitoring and cost control

Verify:

- CloudWatch log group `/nexu/nexu-cloudscale/assessment`.
- EC2 CPU and ASG metrics.
- ALB request, target response time, and target health metrics.
- SNS alarm notification if `alarm_email` was set.

After testing, scale down:

```powershell
$asg = terraform -chdir=infra/terraform output -raw autoscaling_group_name
aws autoscaling update-auto-scaling-group `
  --auto-scaling-group-name $asg `
  --min-size 0 --desired-capacity 0 --max-size 4
```

Scaling to zero also makes the application unavailable. Use minimum 2 for an availability demonstration.

## CloudWatch alarms and evidence

Create or verify the Terraform-managed metrics and alarms:

| Alarm | Metric | Suggested initial threshold |
|---|---|---|
| High ASG CPU | `AWS/EC2 CPUUtilization`, dimension ASG | Average >= 50% for 10 minutes |
| Unhealthy targets | `AWS/ApplicationELB UnHealthyHostCount` | >= 1 for 5 minutes |
| Low healthy targets | `HealthyHostCount` | < 1 or < 2 for 5 minutes |
| High target response time | `TargetResponseTime` | p95 or average above a measured baseline |
| Increased 5xx | `HTTPCode_ELB_5XX_Count` | Repeated nonzero rate |

The exact threshold must be based on a real baseline. Do not report invented target response-time limits.

Console steps:

1. Open **CloudWatch** > **Alarms** > **All alarms**.
2. Confirm alarms created by the Terraform observability module.
3. Open an alarm and verify ASG, ALB, target group, and SNS dimensions.
4. Confirm the SNS email subscription.
5. Run a controlled test.

Application logs are in `/nexu/nexu-cloudscale/assessment`. Instance startup logs can be read through Session Manager and `journalctl`.

CLI examples:

```powershell
aws logs describe-log-streams `
  --log-group-name /nexu/nexu-cloudscale/assessment `
  --order-by LastEventTime --descending

aws cloudwatch describe-alarms `
  --alarm-name-prefix nexu-cloudscale-assessment

aws autoscaling describe-auto-scaling-groups `
  --auto-scaling-group-names $asg
```

## Failure simulation and rollback

With two healthy targets:

1. Send repeated requests to the ALB.
2. Record ALB DNS and target IDs.
3. Stop the Nginx container on one instance or stop the instance in a controlled test ASG.
4. Observe `UnHealthyHostCount`.
5. Confirm the remaining target continues serving `/health/ready` and `/api/events`.
6. Observe ASG replacement if the instance was stopped/terminated.
7. Confirm both targets are healthy again.

Do not terminate a production instance. Do not test by stopping both instances.

Application rollback:

1. Identify the last successful immutable ECR tag.
2. Use the deployment workflow or manually set the SSM parameter to that tag.
3. Start an instance refresh with at least 50% healthy.
4. Verify ALB target health.
5. Restore database state only when an application/data compatibility issue requires it.

Database rollback is not resolved by an instance rollback alone. Restore MongoDB from a known backup/snapshot only after confirming a restore plan and target.

## Phase 12: Destroy only when explicitly approved

Before destroy:

- Export evidence and test results.
- Confirm there are no production bookings/data to preserve.
- Back up MongoDB Atlas if needed.
- Review Terraform state and dependencies.
- Delete Route 53 records or certificates first if required.

```powershell
terraform plan -destroy -out destroy.tfplan
terraform show destroy.tfplan
terraform apply destroy.tfplan
```

The bootstrap state bucket may remain because it is a separate Terraform project and can be removed only after the remote state is no longer needed.

## Troubleshooting

| Symptom | First action |
|---|---|
| Target unhealthy | Check `/health/ready`, container logs, security groups, Atlas secret and Atlas network access |
| 502/503 | Confirm backend/web containers and target health |
| Atlas authentication fails | Rotate and re-store the URI; verify database user and database name |
| GitHub deployment fails | Check OIDC role trust, environment variables, ECR and ASG permissions |
| Terraform auth fails | Run `aws sts get-caller-identity`; verify Identity Center role |
| ASG does not start | Confirm desired/minimum capacity and launch-template IAM/user-data errors |

Detailed commands are in [TROUBLESHOOTING.md](./TROUBLESHOOTING.md).
