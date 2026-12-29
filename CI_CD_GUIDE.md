# NEXU CloudScale CI/CD Guide

## Implemented workflows

The repository contains:

- `.github/workflows/ci.yml`: pull request, push, and manual CI.
- `.github/workflows/deploy.yml`: manually dispatched AWS deployment.

No deployment is automatic on push. Deployment requires the production environment and workflow dispatch.

## Pipeline

```mermaid
flowchart LR
    PUSH[Push or PR] --> CI[GitHub Actions CI]
    CI --> BT[Backend tests]
    CI --> FB[Frontend build]
    CI --> TV[Terraform format and validate]
    CI --> DB[Docker image builds]
    MAN[Manual deploy dispatch] --> TD[Tests and build]
    TD --> OIDC[OIDC AWS authentication]
    OIDC --> ECR[Push release images]
    TD --> S3[Upload release artifacts]
    S3 --> SSM[Update image tag]
    SSM --> ASG[ASG rollout]
    ASG --> HC[ALB health verification]
```

## CI workflow

Triggers:

- Pull requests to `main`.
- Pushes to `main`.
- Manual dispatch.

Jobs:

1. Backend tests with Node.js 20.
2. Frontend build with Node.js 20.
3. Terraform formatting and validation.
4. Docker image builds for backend and frontend.

## Manual deployment workflow

The deployment workflow uses:

- GitHub OIDC.
- AWS Secrets Manager secret value on EC2, not in GitHub.
- ECR repositories.
- SSM Parameter Store.
- S3 artifact storage.
- ASG instance refresh.
- ALB target health.

It requires these repository variables:

| Variable | Purpose |
|---|---|
| `AWS_REGION` | AWS region, default ap-south-1 |
| `AWS_DEPLOY_ROLE_ARN` | GitHub OIDC deployment role |
| `BACKEND_ECR_REPOSITORY_URL` | Backend image repository |
| `FRONTEND_ECR_REPOSITORY_URL` | Frontend image repository |
| `ARTIFACT_BUCKET_NAME` | Release artifact bucket |
| `IMAGE_TAG_PARAMETER_NAME` | SSM release parameter |
| `AUTOSCALING_GROUP_NAME` | Application ASG |
| `TARGET_GROUP_ARN` | ALB target group |

No real secret value should be entered as a variable.

## GitHub OIDC setup

Terraform creates the OIDC provider and deployment role. The trust condition allows:

```text
repo:devkunaljadhav/NEXU-CLOUDSCALE
ref:refs/heads/main
```

If repository ownership or branch changes, update `github_repository` and `github_branch` in Terraform.

Configure environment:

1. Open repository **Settings** > **Environments**.
2. Create `production`.
3. Add required reviewers.
4. Add variables.
5. Restrict environment deployment branches to `main` if supported.

## Image tagging

Images are tagged:

```text
release-<github.sha>
```

The workflow writes the current tag to SSM. EC2 startup scripts read the tag and pull matching images.

## Staging and production

The repository can support a staging environment by duplicating Terraform variables/backends and GitHub environment values. The current infrastructure is an assessment environment.

Recommended future pipeline:

```text
main/PR
  -> CI
  -> staging deployment
  -> smoke test
  -> approval
  -> production deployment
```

Do not claim zero downtime unless two healthy targets exist and a rolling refresh succeeds.

## Security scanning

The CI workflow does not currently run Trivy. It should be added before production:

```yaml
- name: Run Trivy
  uses: aquasecurity/trivy-action@0.28.0
  with:
    image-ref: nexu-backend:ci
    format: table
    exit-code: 1
    ignore-unfixed: true
```

Build and scan both images. Scan policies should fail on high/critical vulnerabilities according to an approved policy.

## Rolling deployment

For an existing ASG:

1. Workflow writes the immutable new tag to SSM.
2. Workflow starts an ASG instance refresh.
3. ASG replaces instances while preserving at least 50% health.
4. Auto rollback is enabled.
5. Workflow verifies two healthy ALB targets.

During a refresh, old and new instances can coexist.

## Rollback

Automatic rollback occurs when `AutoRollback=true` and a refresh fails.

For manual rollback:

```bash
aws ssm put-parameter \
  --name "$IMAGE_TAG_PARAMETER_NAME" \
  --type String \
  --value "$PREVIOUS_TAG" \
  --overwrite

aws autoscaling start-instance-refresh \
  --auto-scaling-group-name "$AUTOSCALING_GROUP_NAME" \
  --preferences '{"MinHealthyPercentage":50,"InstanceWarmup":300,"AutoRollback":true}'
```

Use the workflow `previous_tag` only after verifying that the image was healthy.

## Deployment troubleshooting

| Symptom | Check |
|---|---|
| Workflow not triggered | Dispatch manually or check branch/trigger |
| npm test failure | Run `npm test` in `backend` |
| Docker build failure | Build locally from repository root |
| AWS auth failure | OIDC trust and role ARN |
| ECR denied | Role policy and ECR repository ARN |
| ASG refresh failed | Instance refresh status and EC2/user-data logs |
| Targets unhealthy | `/health/ready`, Atlas secret/network access |

Useful CLI:

```powershell
aws sts get-caller-identity
aws autoscaling describe-instance-refreshes --auto-scaling-group-name <asg>
aws elbv2 describe-target-health --target-group-arn <tg>
aws ssm get-parameter --name <parameter>
aws ecr describe-images --repository-name <repository>
```
