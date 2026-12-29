# NEXU CloudScale Terraform Guide

## Scope

The repository contains Terraform under `infra/terraform`. It is a reusable infrastructure implementation, not infrastructure that has already been created.

## Existing structure

```text
infra/terraform/
├── bootstrap-state/
│   ├── main.tf
│   ├── variables.tf
│   ├── outputs.tf
│   └── terraform.tfvars.example
├── modules/
│   ├── artifacts/
│   ├── network/
│   ├── observability/
│   └── workload/
├── backend.hcl.example
├── terraform.tfvars.example
├── main.tf
├── variables.tf
├── outputs.tf
└── versions.tf
```

## Tool installation

On Windows 11:

```powershell
winget install --id Hashicorp.Terraform
winget install --id GitHub.GitHubDesktop
terraform version
aws sts get-caller-identity
```

Use Terraform 1.10.5 or later, matching the CI workflow.

## Providers and state

`versions.tf` must use an AWS provider compatible with the modules. The AWS region defaults to `ap-south-1`.

Remote state:

1. Run bootstrap-state first.
2. Create an encrypted, versioned S3 state bucket.
3. Copy `backend.hcl.example` to `backend.hcl`.
4. Set the bucket name and key.
5. Initialize Terraform with `-backend-config=backend.hcl`.
6. Enable state locking using a supported mechanism for the provider/Terraform version.

Do not commit `terraform.tfvars`, `backend.hcl`, `*.tfstate`, `*.tfplan`, or credentials.

## Secure variables

```hcl
variable "aws_region" {
  type    = string
  default = "ap-south-1"
}

variable "acm_certificate_arn" {
  type    = string
  default = ""
}

variable "alarm_email" {
  type      = string
  default   = ""
  sensitive = true
}
```

Never put AWS access keys or Atlas URIs in variables.

## State bootstrap

```powershell
Set-Location "G:\My Drive\NEXU-CLOUDSCALE\infra\terraform\bootstrap-state"
Copy-Item terraform.tfvars.example terraform.tfvars
# Set a globally unique state_bucket_name.
terraform init
terraform fmt -check -recursive
terraform validate
terraform plan -out bootstrap.tfplan
terraform apply bootstrap.tfplan
terraform output
```

The bootstrap project is intentionally separate so the remote-state bucket can exist before the main project.

## Main infrastructure

```powershell
Set-Location "G:\My Drive\NEXU-CLOUDSCALE\infra\terraform"
Copy-Item backend.hcl.example backend.hcl
Copy-Item terraform.tfvars.example terraform.tfvars
terraform init -migrate-state -backend-config=backend.hcl
terraform fmt -check -recursive
terraform validate
terraform plan -out assessment.tfplan
terraform show assessment.tfplan
terraform apply assessment.tfplan
terraform output
```

Review every plan. Terraform is the authority for infrastructure changes.

## Main module flow

```mermaid
flowchart LR
    MAIN[main.tf] --> NET[network module]
    MAIN --> ART[artifacts module]
    MAIN --> WORK[workload module]
    MAIN --> OBS[observability module]
    NET --> WORK
    ART --> WORK
    WORK --> OBS
```

## Network module

The network module creates:

- VPC.
- Two public subnets.
- Two private subnets.
- Internet Gateway.
- Route tables.
- One NAT Gateway and Elastic IP.
- S3 gateway endpoint.

Assessment trade-off: one NAT is lower cost but a failure can affect private-instance internet egress across all AZs.

Future production improvement: one NAT per AZ or private service endpoints as required.

## Artifacts module

Creates:

- Private artifact S3 bucket.
- Backend ECR repository.
- Frontend ECR repository.
- Encryption and lifecycle/version controls as configured.

Block public access must remain enabled.

## Workload module

Creates:

- ALB and listeners.
- Target group.
- Security groups.
- EC2 launch template.
- ASG.
- CPU target-tracking scaling.
- IAM roles/profiles.
- GitHub OIDC provider and deployment role.
- Secrets Manager secret metadata.
- SSM parameter.
- CloudWatch log group.

## Observability module

Creates CloudWatch alarms and optional SNS email subscription.

## Outputs

After apply:

```powershell
terraform output
terraform output -raw application_url
terraform output -raw nat_gateway_elastic_ip
terraform output -raw autoscaling_group_name
terraform output -raw target_group_arn
terraform output -raw github_actions_role_arn
terraform output -raw atlas_secret_arn
```

Use outputs to configure Atlas and GitHub Actions.

## Plan and apply safety

Before apply:

```powershell
terraform plan -out assessment.tfplan
terraform show assessment.tfplan
terraform validate
```

Only apply a reviewed plan:

```powershell
terraform apply assessment.tfplan
```

Do not use `terraform apply -auto-approve` for a first deployment or production environment.

## Change deployment

1. Edit Terraform or `terraform.tfvars`.
2. Run `terraform fmt -check -recursive`.
3. Run `terraform validate`.
4. Run `terraform plan -out change.tfplan`.
5. Review resource additions, replacements, and destruction.
6. Apply only after approval.

## State and locking

Terraform state can contain sensitive metadata and resource identifiers. Protect it:

- Private S3 bucket.
- Encryption enabled.
- Bucket versioning enabled.
- Public access blocked.
- IAM restricted to infrastructure operators.
- DynamoDB-free or supported locking mechanism according to current provider recommendations.
- No state/plan committed to Git.

The repository bootstrap module should be used to create the state bucket. If state locking is not supported by the selected backend setup, still use current provider/documentation guidance and never encourage concurrent applies.

## Destroy

Before destroying:

- Confirm the bucket name and AWS account.
- Export Terraform outputs and evidence.
- Confirm MongoDB backups.
- Back up CloudWatch/S3 artifacts if needed.
- Review all dependencies.

```powershell
terraform plan -destroy -out destroy.tfplan
terraform show destroy.tfplan
terraform apply destroy.tfplan
```

Do not run destroy from an unreviewed directory or incorrect backend.

## Import and drift

If a resource was created manually, do not immediately destroy/recreate it. Investigate Terraform drift:

```powershell
terraform plan
terraform state list
terraform state show <resource-address>
terraform import <resource-address> <resource-id>
```

Only import resources if ownership and configuration are understood.
