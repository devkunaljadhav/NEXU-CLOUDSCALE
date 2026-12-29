# AWS Deployment and Operations

## Scope and Status

Terraform, Docker, scripts, and workflows are prepared in this repository. They have **not** been applied, and no AWS resources have been created by this work.

## Requirements

- Windows PowerShell
- AWS CLI v2 authenticated to the intended account with infrastructure permissions
- Terraform 1.10 or later
- Docker Desktop with Linux containers enabled
- GitHub repository admin access for Actions variables/environment configuration
- MongoDB Atlas database user and network access-list access
- Optional custom domain and ACM certificate in `ap-south-1` for HTTPS

Check tools and active AWS identity:

```powershell
terraform version
docker --version
docker compose version
aws sts get-caller-identity
```

## Pre-deployment Security

1. Rotate the Atlas database-user password previously exposed during development.
2. Create the Atlas URI secret only after the Secrets Manager secret metadata is created by Terraform.
3. In Atlas Network Access, add only the Terraform output `nat_gateway_elastic_ip/32`. Never allow `0.0.0.0/0`.
4. No SSH keys or inbound SSH access are part of this design. Use Systems Manager.
5. Do not commit `.env`, `terraform.tfvars`, state files, image tags with secrets, or generated plans.
6. For production customer data, configure DNS and an ACM certificate; no domain was provided, so HTTP remains the assessment default.

## Stage A: Validate Locally (No AWS Calls)

From repository root:

```powershell
Set-Location "G:\My Drive\NEXU-CLOUDSCALE\backend"
npm ci
npm test

Set-Location "G:\My Drive\NEXU-CLOUDSCALE\frontend"
npm ci
$env:VITE_API_BASE_URL="/api"
npm run build

Set-Location "G:\My Drive\NEXU-CLOUDSCALE"
docker build --file backend/Dockerfile --tag nexu-backend:local .
docker build --file frontend/Dockerfile --build-arg VITE_API_BASE_URL=/api --tag nexu-frontend:local .
```

Build a release tag by GitHub Actions only; local Docker builds above do not push images.

## Stage B: Bootstrap Terraform State (Creates One S3 Bucket Only After Apply)

The state bootstrap uses local state initially. Use a unique bucket name:

```powershell
Set-Location "G:\My Drive\NEXU-CLOUDSCALE\infra\terraform\bootstrap-state"
Copy-Item terraform.tfvars.example terraform.tfvars
# Edit terraform.tfvars and set a globally unique state_bucket_name.
terraform init
terraform fmt -check -recursive
terraform validate
terraform plan -out bootstrap.tfplan
terraform show bootstrap.tfplan
```

Only after explicit approval:

```powershell
terraform apply bootstrap.tfplan
$stateBucket = terraform output -raw state_bucket_name
```

This apply creates the encrypted, versioned remote-state bucket. It does not create the application VPC or runtime.

## Stage C: Configure Main Terraform State and Review Plan

```powershell
Set-Location "G:\My Drive\NEXU-CLOUDSCALE\infra\terraform"
Copy-Item backend.hcl.example backend.hcl
$backend = Get-Content backend.hcl -Raw
$backend = $backend.Replace("REPLACE_WITH_BOOTSTRAP_STATE_BUCKET_NAME", $stateBucket)
Set-Content backend.hcl $backend
Copy-Item terraform.tfvars.example terraform.tfvars
# Review project/repository, bucket uniqueness, alarm email, and optional ACM certificate values.
terraform init -migrate-state -backend-config=backend.hcl
terraform fmt -check -recursive
terraform validate
terraform plan -out assessment.tfplan
terraform show assessment.tfplan
```

The main plan creates the VPC, two subnet pairs, IGW, one NAT/EIP, ALB, S3/ECR, IAM/OIDC, Secrets Manager secret metadata, SSM parameter, log group/alarms, and an ASG configured at desired capacity zero. It does not create app EC2 instances until a deployment is run.

Only after separately reviewing the plan and explicit approval:

```powershell
terraform apply assessment.tfplan
terraform output
```

## Stage D: Restrict Atlas and Set Its Secret

Use the output `nat_gateway_elastic_ip`; in Atlas Network Access add that exact value with `/32`. Then set the URI without putting it into shell history or Terraform state:

```powershell
Set-Location "G:\My Drive\NEXU-CLOUDSCALE"
.\scripts\set-atlas-secret.ps1 -SecretId (terraform -chdir=infra/terraform output -raw atlas_secret_arn)
```

The script prompts for the URI without echo, writes it temporarily to a user-restricted file for the AWS CLI file input, deletes the file, and does not print the value.

## Stage E: Configure GitHub Actions

Configure repository Actions variables using Terraform outputs:

| GitHub Actions variable | Terraform output |
|---|---|
| `AWS_REGION` | `ap-south-1` |
| `AWS_DEPLOY_ROLE_ARN` | `github_actions_role_arn` |
| `BACKEND_ECR_REPOSITORY_URL` | `backend_ecr_repository_url` |
| `FRONTEND_ECR_REPOSITORY_URL` | `frontend_ecr_repository_url` |
| `ARTIFACT_BUCKET_NAME` | `artifact_bucket_name` |
| `IMAGE_TAG_PARAMETER_NAME` | `image_tag_parameter_name` |
| `AUTOSCALING_GROUP_NAME` | `autoscaling_group_name` |
| `TARGET_GROUP_ARN` | `target_group_arn` |

Create a GitHub Actions environment named `production`. Configure required reviewers so deployment stays manual and approved. The workflow role is scoped to the configured GitHub repository and `main` branch.

First run the automatic `CI` workflow and fix any failures. Then manually run **Manual AWS deployment** from `main`. The first run uploads images/scripts, sets the release tag, raises ASG capacity to two, and waits for two healthy targets. Later runs use an ASG instance refresh and attempt rollback to the previous image tag if refresh fails.

## Health and Operations

After deployment, set the ALB URL from `application_url`:

```powershell
.\scripts\health-check.ps1 -BaseUrl "http://YOUR-ALB-DNS-NAME"
```

For configured HTTPS, use `https://`.

Rollback to a known immutable release:

```powershell
.\scripts\rollback.ps1 `
  -AutoScalingGroupName "VALUE_FROM_TERRAFORM_OUTPUT" `
  -ImageTagParameterName "VALUE_FROM_TERRAFORM_OUTPUT" `
  -KnownGoodImageTag "release-<commit-sha>" `
  -Region "ap-south-1"
```

Run a safe read-only API load test against a local app or approved deployment:

```powershell
$env:BASE_URL="https://YOUR-ALB-DNS-NAME"
$env:REQUESTS="500"
$env:CONCURRENCY="20"
node .\scripts\load-test.mjs
```

Failure-recovery test intentionally terminates one instance. Run only with explicit assessment/test approval and at least two healthy ASG instances:

```powershell
.\scripts\failure-recovery-test.ps1 `
  -InstanceId "i-REPLACE" `
  -AutoScalingGroupName "VALUE_FROM_TERRAFORM_OUTPUT" `
  -TargetGroupArn "VALUE_FROM_TERRAFORM_OUTPUT" `
  -Region "ap-south-1"
```

The script requires typing `TERMINATE` and refuses to proceed if the ASG has fewer than two instances.

## Troubleshooting

| Symptom | Check |
|---|---|
| No targets / 503 | ASG desired count, instance refresh, target group health, EC2 systemd logs |
| Instance bootstrap fails | CloudWatch log group, instance profile, S3 script key, ECR image tag, NAT route |
| Atlas connection timeout | Atlas `/32` allowlist, NAT EIP, outbound route, Atlas user permissions, TLS URI |
| Secret access denied | Instance role secret ARN scope and secret's region |
| Image pull denied | ECR repository URL/region, instance ECR permissions, GitHub push succeeded |
| GitHub OIDC denied | Repository/branch subject condition, `id-token: write`, OIDC provider and role ARN |
| Terraform backend init error | State bucket exists, correct bucket in `backend.hcl`, S3 permissions |
| `/health/ready` returns 503 | API container logs and Atlas connectivity; ALB intentionally drains unhealthy targets |

Inspect instance logs in CloudWatch group `/nexu/nexu-cloudscale/assessment` and the `nexu-deploy.service` unit via Systems Manager.

## Cleanup

No automatic cleanup is performed. When the user explicitly decides to remove the deployment, inspect `terraform plan -destroy` and confirm which data (S3 versions, ECR images, secret metadata, state bucket) must be retained. Remove the Atlas IP access-list entry separately. Never run destroy on production without a verified backup and approval.
