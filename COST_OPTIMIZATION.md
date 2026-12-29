# NEXU CloudScale Cost Optimization

## Important cost notice

The figures in this guide are illustrative planning ranges, not confirmed 2026 or 2027 prices. AWS pricing varies by region, usage, contracts, and billing account. MongoDB Atlas pricing varies by tier and cloud region.

Verify with:

- AWS Pricing Calculator.
- AWS Cost Explorer.
- AWS Budgets.
- MongoDB Atlas billing and pricing.

## Assumptions

Illustrative monthly traffic model:

| Tier | Monthly active users | Requests/user | Monthly requests | Peak concurrency | EC2 design |
|---|---:|---:|---:|---:|---|
| 1,000 | 1,000 | 20 | 20,000 | 10-20 | 1-2 t3.small |
| 10,000 | 10,000 | 20 | 200,000 | 50-100 | 2 t3.small or t3.medium |
| 100,000 | 100,000 | 20 | 2,000,000 | 200-400 | 2+ larger/scaled instances |

Other assumptions:

- Region: ap-south-1.
- ALB public.
- 1 NAT Gateway.
- 16 GB gp3 per EC2 instance.
- 30-day CloudWatch log retention.
- 100 GB/month transfer/egress allowance varies and must be calculated separately.
- Public IPv4 charge and NAT hourly/data charges must be included.
- MongoDB Atlas low-cost shared tier or small dedicated tier is separate.
- Route 53 hosted zone and public ACM usage only as configured.
- No KMS customer-managed key, WAF, EFS, or multi-region deployment.

## Illustrative ranges

| Scale | EC2 + EBS | ALB | NAT/data | S3/ECR/CloudWatch | Atlas | Rough AWS total |
|---|---:|---:|---:|---:|---:|---:|
| 1,000 MAU | $15-$35 | $20-$30 | $35-$100 | $5-$20 | Separate | $75-$185 |
| 10,000 MAU | $35-$90 | $20-$40 | $50-$150 | $10-$40 | Separate | $115-$320 |
| 100,000 MAU | $180-$600+ | $40-$100+ | $100-$500+ | $30-$150+ | Separate | $350-$1,350+ |

These ranges are for planning only. The NAT Gateway and public IPv4 charges can dominate an idle small assessment deployment.

For an assessment, a 2-instance t3.small architecture can be higher than a 1-instance deployment but is necessary for meaningful availability evidence.

## MongoDB Atlas

M0/M2/M5 or equivalent managed tier availability and limits vary by provider region. Choose the lowest tier that:

- Supports the test workload.
- Supports transaction requirements.
- Has backups or restore options adequate for the data.
- Allows the required network access.
- Fits the expected user/data volume.

Atlas cost is an external billing model and must be added to AWS cost.

## Current project optimizations already supported

Implemented or designed:

- Mock repository avoids database infrastructure for local development.
- MongoDB is used through a repository interface instead of a self-managed EC2 database.
- Environment-based configuration.
- Modular frontend/backend structure.
- Docker/Nginx/Node images.
- Private EC2 subnets and no public IPv4.
- One NAT Gateway to reduce assessment cost.
- S3 gateway endpoint.
- 30-day CloudWatch log retention.
- gp3 16 GB EBS.
- ASG target tracking.
- ASG starts at zero until deployment.
- S3 private block-public-access design.
- ECR.

Do not claim that the mock repository is cost-effective in production; it loses state and is not distributed.

## Planned cost optimization

1. Use t3.small or t3.micro only after sizing evidence.
2. Scale ASG down outside demonstrations.
3. Keep minimum 2 only for availability tests.
4. Scale to zero only when downtime is acceptable.
5. Use one NAT for assessment and per-AZ NAT for production availability if justified.
6. Add S3 lifecycle rules for old releases.
7. Set short log retention.
8. Delete unused EBS volumes and snapshots.
9. Release unused Elastic IPs.
10. Avoid unused public IPv4 addresses.
11. Remove stale ECR images.
12. Remove unused load balancer targets/listeners.
13. Use AWS Budgets and Cost Anomaly Detection.
14. Evaluate Savings Plans only after predictable usage is proven.
15. Avoid multi-region deployment unless RTO/RPO requires it.
16. Use Route 53 and ACM only for a domain requirement.
17. Use a private Atlas endpoint only if the Atlas plan and operational benefit justify it.

## Cost versus availability

| Choice | Cost | Availability impact |
|---|---|---|
| One EC2 instance | Lowest | No instance-failure tolerance |
| Two EC2 instances across AZs | Higher | Meaningful application availability |
| One NAT | Lower | NAT AZ/network failure risk |
| One NAT per AZ | Higher | Better private-egress resilience |
| M0/shared Atlas | Lowest | Limited features/throughput |
| Dedicated Atlas | Higher | Better production controls and backup options |
| ALB + ASG | Needed for this architecture | Load balancing and replacement |

## AWS pricing checklist

- [ ] EC2 instance hours.
- [ ] EC2 ON/OFF or scaling period.
- [ ] EBS gp3 provisioned size and IOPS/throughput.
- [ ] Public IPv4 charges.
- [ ] ALB hours and LCU usage.
- [ ] NAT Gateway hourly and data processing.
- [ ] Internet egress.
- [ ] S3 storage and requests.
- [ ] ECR storage and data transfer.
- [ ] CloudWatch logs, metrics, and alarms.
- [ ] Secrets Manager secret and API calls.
- [ ] SSM Parameter/Session Manager usage.
- [ ] Route 53 hosted zone/queries.
- [ ] ACM public certificate usage.
- [ ] MongoDB Atlas cluster/backup/data transfer.

## Cost review procedure

Weekly:

1. Open AWS Cost Explorer.
2. Filter by `ap-south-1`.
3. Group by service.
4. Identify NAT, EC2, ALB, public IPv4, and EBS.
5. Compare deployed resources to the Terraform outputs.
6. Verify ASG capacity.
7. Check EBS/EIP orphan resources.
8. Review Atlas billing.

After testing:

```powershell
$asg = terraform -chdir=infra/terraform output -raw autoscaling_group_name
aws autoscaling update-auto-scaling-group `
  --auto-scaling-group-name $asg `
  --min-size 0 --desired-capacity 0 --max-size 4
```

Only scale to zero if application downtime is acceptable.

## Final cost checklist

- [ ] Budget alerts configured.
- [ ] ASG capacity appropriate.
- [ ] NAT justified.
- [ ] EIP has an attachment.
- [ ] Test instances stopped/deleted.
- [ ] CloudWatch retention set.
- [ ] Old ECR/S3 releases removed.
- [ ] No unneeded Route 53/ACM setup.
- [ ] Atlas tier matched to usage.
- [ ] Cost review evidence exported.
