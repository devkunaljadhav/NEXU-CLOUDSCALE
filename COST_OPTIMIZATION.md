# AWS cost optimization

This guide is about lowering cost without hiding reliability or security risks. AWS prices and free-tier eligibility depend on account age, region, and current AWS terms. Check the AWS Pricing Calculator and Cost Explorer for your account; this guide does not promise a free deployment.

## Set a spending guardrail first

1. In AWS Billing, add a monthly AWS Budget at a small amount you can afford.
2. Set email alerts around 50%, 80%, and 100% of that budget. Add a forecast alert as well.
3. If available, enable Cost Anomaly Detection and email notifications.
4. Remember: a budget alert notifies you; it does **not** stop resources or cap the bill.
5. Review Cost Explorer by service at least weekly while the demo is live.

## Biggest cost drivers in this deployment

| Resource | What can create cost | Safer cost control |
| --- | --- | --- |
| EC2 | Instance hours, attached EBS volumes, public IPv4, data transfer | Pick instance size from memory/CPU measurements. Do not use an undersized free-tier instance if it causes restarts. Stop only when it is acceptable for the live demo to go offline. |
| Application Load Balancer | ALB hours and usage capacity | Keep one ALB for the demo. Remove it only after the review or when the service is intentionally offline. |
| NAT Gateway | Hourly charge plus processed data | Avoid adding NAT only by accident. A public-subnet EC2 with a public IPv4 can use outbound internet while its security group still allows inbound app traffic only from the ALB. Prefer private subnets/endpoints for stronger isolation when the added cost is acceptable. |
| EBS | Provisioned disk and snapshots | Use only the disk size needed; monitor free space. Do not delete the database volume while data must be retained. |
| CloudWatch | Log ingestion, stored logs, metrics, alarms | Set log retention (for example 7–14 days for a short demo). Keep essential health alarms; avoid high-cardinality custom metrics. |
| S3 | Stored backups, banner images, deployment bundles, requests | Configure lifecycle rules for old deployment bundles and old images only after retaining rollback versions and required backups. Keep public access blocked. |
| ECR | Old image layers | Add a lifecycle policy that keeps the currently deployed image, the previous known-good image, and their matching `-migrate` images. Do not expire every old tag. |

ACM public certificates do not have a separate certificate charge, but the ALB that uses the certificate does incur charges. A private subnet plus NAT, a multi-AZ database, and multi-AZ cache improve operations but increase the bill.

## Low-risk savings while keeping the demo online

1. Start with one EC2 host and the ALB already described in [AWS_DEPLOYMENT.md](./AWS_DEPLOYMENT.md); do not add an Auto Scaling Group, RDS, or ElastiCache before measuring demand.
2. Watch EC2 CPU, memory, disk, container restarts, and target response times. Resize based on observed load, not a guess. This Compose stack runs PostgreSQL, Redis, two APIs, a worker, and Nginx together, so memory is important.
3. Keep the two API containers for rolling replacement. Removing one may reduce resource use but removes the current container-level rolling-deployment protection.
4. Keep API and worker logs on stdout/stderr, but when CloudWatch shipping is added, set a short retention period and limit noisy debug logs.
5. Use ECR/S3 lifecycle rules only after checking that the versions needed for rollback and restore are still retained.
6. Use S3 default encryption and block public access. Do not trade away backups or access controls to save a small amount.
7. Prefer a correctly sized instance over an oversized one. If changing to Graviton/ARM, build and test multi-architecture images first; the current workflow has not been validated for that change.

## Keep the app live until the demo

Do not stop or delete EC2, the ALB, or the database volume before the review if the live URL must work. Stopping EC2 can still leave EBS and other resources billable. Elastic IPs, public IPv4 addresses, load balancers, NAT gateways, snapshots, and stored data can also have separate charges.

## Clean up after the review

Only do this after confirming the demo is over and deciding whether database backups must be kept:

1. Save a final database backup and verify that it is readable.
2. Remove the ALB/listeners/target group and domain record if they are no longer needed.
3. Terminate the EC2 instance if the deployment is no longer needed. Separately decide whether to delete its EBS volumes and snapshots; terminating an instance does not always delete every attached resource.
4. Remove unused NAT gateways, Elastic IPs/public IPv4 allocations, and VPC endpoints created only for this demo.
5. Apply an ECR lifecycle policy or delete the repository only after preserving any images needed for future rollback.
6. Keep required S3 backups. Delete deployment bundles, logs, images, and banners only according to the retention policy you chose.
7. Check Cost Explorer again after cleanup to find resources that remain.

## Production-cost warning

High availability usually requires at least two availability zones plus replicated database/cache services. That is a deliberate cost increase, not a free scaling switch. The current single-host Compose setup is a demo deployment; see [ROLLBACK_HA_SCALING.md](./ROLLBACK_HA_SCALING.md) before increasing capacity.
