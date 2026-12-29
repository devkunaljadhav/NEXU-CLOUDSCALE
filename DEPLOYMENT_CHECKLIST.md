# NEXU CloudScale Deployment Checklist

## Status legend

- [ ] Pending
- [x] Completed with evidence

Do not mark AWS items complete until a console/CLI screenshot, Terraform output, or log evidence exists.

## Application readiness

- [ ] Backend tests pass.
- [ ] Frontend production build passes.
- [ ] Mock mode starts locally.
- [ ] Event APIs are verified.
- [ ] Booking APIs are verified.
- [ ] Duplicate seat 409 behavior is verified.
- [ ] Cancellation releases seats.
- [ ] Dockerfiles build from repository root.
- [ ] Containers pass health checks.
- [ ] MongoDB models and partial unique index are verified.

Evidence:

- `TEST_REPORT.md`.
- Jest/Supertest output.
- Vite build output.
- Container health response.

## MongoDB Atlas readiness

- [ ] Project created.
- [ ] Low-cost cluster selected.
- [ ] Dedicated database user created.
- [ ] Database name chosen.
- [ ] Network access rule is exact NAT `/32`.
- [ ] URI is not committed.
- [ ] URI stored in Secrets Manager.
- [ ] Local/EC2 MongoDB readiness passed.
- [ ] Persistence survived backend restart.
- [ ] Duplicate seat race is verified.
- [ ] Backup/restore test documented.

## AWS account readiness

- [ ] Root account not used for operations.
- [ ] MFA enabled.
- [ ] IAM Identity Center or IAM role configured.
- [ ] Region set to `ap-south-1`.
- [ ] AWS CLI authenticated.
- [ ] Billing alerts configured.
- [ ] AWS Budget configured.
- [ ] Terraform and Docker tools verified.

## IAM and security

- [ ] EC2 instance role least privilege.
- [ ] GitHub OIDC role trust restricted.
- [ ] No AWS keys in source/GitHub.
- [ ] No SSH ingress.
- [ ] Instance SG allows 8080 from ALB SG only.
- [ ] ALB SG permits 80/443.
- [ ] Atlas network access restricted.
- [ ] Secrets Manager secret value set.
- [ ] S3 public access blocked.
- [ ] ECR private.
- [ ] CloudWatch retention configured.
- [ ] HTTPS/ACM configured if domain exists.

## Terraform readiness

- [ ] State bucket bootstrapped.
- [ ] Backend configuration set.
- [ ] State encryption and versioning verified.
- [ ] State locking mechanism selected.
- [ ] `terraform.tfvars` is private.
- [ ] `terraform fmt` passes.
- [ ] `terraform validate` passes.
- [ ] Plan reviewed.
- [ ] Apply performed separately and approved.
- [ ] Outputs recorded.
- [ ] State not committed.

## VPC and network readiness

- [ ] VPC created.
- [ ] Two public subnets.
- [ ] Two private subnets.
- [ ] Internet Gateway attached.
- [ ] NAT Gateway output obtained.
- [ ] S3 gateway endpoint exists.
- [ ] Private EC2 has no public IP.
- [ ] NAT Elastic IP added to Atlas.

## EC2 readiness

- [ ] Launch template uses Amazon Linux 2023.
- [ ] t3.small or smaller documented and justified.
- [ ] gp3 volume encrypted.
- [ ] IMDSv2 required.
- [ ] Instance profile attached.
- [ ] User data starts Docker/deployment service.
- [ ] SSM parameter/tag correct.
- [ ] Secrets Manager secret retrievable.
- [ ] ECR images pull successfully.
- [ ] Containers restart automatically.
- [ ] Container logs reach CloudWatch.

## ALB and high availability readiness

- [ ] Internet-facing ALB.
- [ ] ALB spans two AZs.
- [ ] Listener port 80 or 443 configured.
- [ ] Target group port 8080.
- [ ] Health path `/health/ready`.
- [ ] Minimum two instances for assessment.
- [ ] Both targets healthy.
- [ ] Traffic reaches healthy targets.
- [ ] Unhealthy target removed.
- [ ] HTTPS redirect configured if certificate exists.

## Auto Scaling readiness

- [ ] Launch template verified.
- [ ] ASG in two AZs.
- [ ] Minimum = 2 for availability demonstration.
- [ ] Desired = 2.
- [ ] Maximum = configured limit.
- [ ] Target tracking policy target CPU = 50%.
- [ ] Warm-up = 300 seconds.
- [ ] Health type = ELB.
- [ ] Instance refresh succeeds.
- [ ] Failure replacement succeeds.

## CI/CD readiness

- [ ] CI workflow passes.
- [ ] Backend tests pass.
- [ ] Frontend build passes.
- [ ] Terraform validates.
- [ ] Docker builds pass.
- [ ] Production environment configured.
- [ ] OIDC role configured.
- [ ] GitHub variables set.
- [ ] ECR pushes pass.
- [ ] Release metadata uploaded.
- [ ] ASG rollout succeeds.
- [ ] Health verification succeeds.
- [ ] Rollback tested.

## Monitoring readiness

- [ ] CloudWatch log group exists.
- [ ] Backend/frontend container streams created.
- [ ] Log retention set.
- [ ] CPU alarm configured.
- [ ] Unhealthy target alarm configured.
- [ ] High response-time alarm configured.
- [ ] 5xx alarm configured.
- [ ] Low healthy-host alarm configured.
- [ ] SNS subscription confirmed.

## Performance readiness

- [ ] k6 or Node load test chosen.
- [ ] Test database is used.
- [ ] Baseline 10 VUs.
- [ ] 50 VU test.
- [ ] 100 VU test.
- [ ] Metrics export and results table complete.
- [ ] Real booking data not created.
- [ ] Scale-down procedure completed.

## Failure and recovery readiness

- [ ] Two targets healthy.
- [ ] Requests sent through ALB.
- [ ] One instance stopped or container stopped safely.
- [ ] ALB routes to remaining target.
- [ ] ASG replaces failed instance.
- [ ] Normal capacity restored.
- [ ] Application rollback tested.
- [ ] MongoDB restore tested.
- [ ] Evidence recorded.

## Cost readiness

- [ ] AWS Budget created.
- [ ] Cost assumptions documented.
- [ ] AWS Pricing Calculator estimate performed.
- [ ] MongoDB Atlas cost estimated.
- [ ] NAT cost reviewed.
- [ ] Public IPv4 cost reviewed.
- [ ] CloudWatch log cost reviewed.
- [ ] Test capacity scaled down.
- [ ] ECR/S3 lifecycle policies configured.

## Route 53 and HTTPS readiness

- [ ] Custom domain decision documented.
- [ ] If domain: hosted zone created.
- [ ] ACM certificate requested in ap-south-1.
- [ ] Certificate DNS validation complete.
- [ ] ALB HTTPS listener configured.
- [ ] HTTP redirect configured.
- [ ] Alias DNS record created.
- [ ] If no domain: ALB DNS endpoint documented.

## Documentation and evidence

- [ ] Architecture diagrams saved.
- [ ] Terraform outputs saved.
- [ ] ALB DNS/domain recorded.
- [ ] GitHub workflow run recorded.
- [ ] ALB target health recorded.
- [ ] ASG scaling evidence recorded.
- [ ] Failure test evidence recorded.
- [ ] MongoDB persistence evidence recorded.
- [ ] Performance test evidence recorded.
- [ ] CloudWatch alarm evidence recorded.
- [ ] Cost estimate recorded.
- [ ] README links validated.

## Final assessment requirement alignment

| Requirement | Implementation/documentation | Evidence | Status |
|---|---|---|---|
| Backend APIs | Implemented | API test results | Implemented |
| MongoDB | Mongoose/repository implementation; deployment pending | Atlas screenshots/connection output | Pending configuration |
| Duplicate booking protection | Unique index + transaction code | Duplicate test and 409 | Implemented in code |
| AWS infrastructure | Terraform modules | Terraform plan/output/screenshots | Pending deployment |
| Load balancing | Public ALB and target group | Target health/request evidence | Pending deployment |
| High availability | Two-AZ ASG design | Failure/replacement evidence | Pending deployment |
| Docker | Dockerfiles and scripts | Container build/health logs | Implemented |
| Docker Compose | Example in guide | Local Compose test | Documented planned |
| Terraform | Existing modules | Validate/plan/apply output | Pending apply |
| Kubernetes introduction | Architecture discussion | Documentation | Documented |
| GitHub Actions | CI/deploy workflows | Workflow runs | Implemented |
| Staging/production | Production environment/manual dispatch; staging future | Environment approvals | Partial |
| Rolling updates | ASG instance refresh | Successful/failed refresh evidence | Pending deployment |
| Rollback | Workflow/tag/ASG rollback procedure | Rollback test | Documented/pending test |
| Performance testing | k6/Node guide | Actual k6/CloudWatch results | Pending test |
| CloudWatch | Terraform log/alarms | CloudWatch evidence | Pending deployment |
| Security | IAM/SG/Secrets/Atlas guidance | Security validation | Partially implemented |
| Backup/recovery | Atlas/mongodump procedure | Restore test | Pending configuration |
| Cost estimate | Illustrative ranges | AWS Calculator export | Requires current verification |
| Architecture diagram | Mermaid architecture | Diagram rendering | Documented |
| Demo video | Not created | Submission evidence | Requires evidence |
