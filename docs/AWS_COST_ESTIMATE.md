# AWS Cost Estimate (Planning Only)

**Region:** `ap-south-1` (Mumbai)  
**Currency:** USD/month, before tax  
**Status:** indicative planning ranges, not a quote and not an AWS bill forecast.

The estimate assumes the proposed one-NAT VPC, internet-facing ALB, two always-on `t3.small` instances at baseline, 16-GB gp3 disks, one S3 artifact bucket, two small ECR repositories, 30-day CloudWatch logs, and low-to-moderate ALB usage. Higher traffic scales compute and data transfer. Atlas fees, domain registration, support, tax, and unusual log retention are excluded.

## Estimated Monthly Ranges

| Monthly active users | Capacity assumption | Egress assumption | Rough AWS range |
|---:|---|---:|---:|
| 1,000 | 2 × `t3.small` baseline, little/no scale-out | Up to ~25 GB | **$100–$180** |
| 10,000 | 2–3 × `t3.small` average | ~100–250 GB | **$140–$300** |
| 100,000 | 2–4 × `t3.small`/larger after load testing | ~500 GB–2 TB | **$250–$800+** |

These figures are intentionally ranges. MAU alone does not determine cost; API calls per user, session length, response size, image delivery, peak concurrency, ALB LCUs, NAT processing, log volume, and desired availability matter. The current ASG maximum defaults to four instances and must be performance-tested before treating 100k MAU as a supported capacity.

## Main Cost Drivers

- **NAT Gateway:** billed by gateway-hour and GB processed, plus applicable data-transfer charges. AWS's VPC pricing example lists `$0.045/hour` for the Ohio region; do not treat that as a Mumbai rate. At that example rate, 730 hours is about `$33/month` before processing. Mumbai pricing may differ.
- **ALB:** hourly charge plus LCU usage, public IPv4, and data transfer. The number of requests and bytes affects LCU charges.
- **EC2:** baseline two instances run continuously; ASG capacity raises cost during sustained load. `t3.small` is a starting point, not a sizing guarantee.
- **CloudWatch:** log ingestion and storage depend on output volume and retention. The configured retention is 30 days.
- **S3/ECR:** normally modest for small release bundles, but ECR image storage and transfer grow with image count and deployment frequency.
- **Internet data transfer:** outbound response volume can dominate at higher use. AWS pricing pages and the Pricing Calculator should be checked for current Mumbai rates before approval.

## Cost Controls and Trade-offs

- The ASG starts at zero before first deployment, avoiding EC2 runtime charges until the manual deploy workflow raises capacity. The ALB, NAT, EIP, and other provisioned resources still incur costs after infrastructure apply.
- One NAT is cheaper than two but creates an AZ-level egress dependency and cross-AZ routing costs for instances in the other AZ.
- An S3 gateway endpoint is included to avoid routing S3 artifact traffic through the NAT Gateway.
- ECR retains the latest 20 tagged releases; S3 releases expire after 90 days.
- Do not leave an assessment environment running when unused. `terraform destroy` removes resources but must be carefully reviewed because it is destructive and does not automatically remove Atlas access-list entries or GitHub configuration.
- Consider separate `terraform plan` review and approval, budget alerts, and AWS Budgets before deployment.

## Pricing Sources

- [Amazon VPC pricing](https://aws.amazon.com/vpc/pricing/)
- [Elastic Load Balancing pricing](https://aws.amazon.com/elasticloadbalancing/pricing/)
- [Amazon EC2 pricing](https://aws.amazon.com/ec2/pricing/on-demand/)
- [Amazon S3 pricing](https://aws.amazon.com/s3/pricing/)
- [Amazon CloudWatch pricing](https://aws.amazon.com/cloudwatch/pricing/)
- [AWS Pricing Calculator](https://calculator.aws/)

Recalculate in AWS Pricing Calculator for the account's exact Mumbai pricing, expected internet egress, workload, and selected instance family before approving any apply.
