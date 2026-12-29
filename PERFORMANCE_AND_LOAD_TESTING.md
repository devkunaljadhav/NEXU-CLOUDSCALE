# NEXU CloudScale Performance and Load Testing

## Testing objective

Measure event API behavior and ASG/ALB scaling without corrupting live booking data. No benchmark result should be invented or reported as fact until a real test is run.

Use k6 for staged HTTP load tests. The existing Node load script is suitable only for a controlled event-list test.

## Prerequisites

- A test deployment in AWS or an approved local environment.
- MongoDB Atlas test database or disposable test data.
- At least two healthy ALB targets for scaling tests.
- CloudWatch dashboards for EC2 CPU, ALB response time, target health, and 5xx.
- Sufficient capacity and a stop plan.
- No real customer bookings.

Install k6 on Windows:

```powershell
winget install k6.k6
k6 version
```

## Existing Node test

The repository includes `scripts/load-test.mjs`, which performs concurrent `GET /api/events` requests.

Run against local or approved ALB:

```powershell
$env:BASE_URL="http://localhost:5000"
$env:REQUESTS="500"
$env:CONCURRENCY="20"
node scripts/load-test.mjs
```

For the ALB:

```powershell
$env:BASE_URL="http://<ALB-DNS-NAME>"
node scripts/load-test.mjs
```

This script reports succeeded/failed requests, elapsed time, and p50/p95 duration. It can fail at 4xx/5xx responses or unexpected payloads.

## k6 event listing test

Create `load-tests/events.js` only in a future test branch or local folder:

```javascript
import http from "k6/http";
import { check, sleep } from "k6";

export const options = {
  stages: [
    { duration: "1m", target: 10 },
    { duration: "3m", target: 10 },
    { duration: "1m", target: 50 },
    { duration: "3m", target: 50 },
    { duration: "1m", target: 100 },
    { duration: "3m", target: 100 },
    { duration: "1m", target: 0 }
  ]
};

const baseUrl = __ENV.BASE_URL;

export default function () {
  const response = http.get(`${baseUrl}/api/events`);
  check(response, {
    "status is 200": (r) => r.status === 200,
    "payload has success": (r) => r.json("success") === true
  });
  sleep(1);
}
```

Run:

```powershell
k6 run -e BASE_URL=http://<ALB-DNS-NAME> load-tests/events.js
```

Do not run the test against the wrong host. Start with 10 users.

## Event detail test

```javascript
import http from "k6/http";
import { check, sleep } from "k6";

export default function () {
  const response = http.get(`${__ENV.BASE_URL}/api/events/event-001`);
  check(response, { "status is 200": (r) => r.status === 200 });
  sleep(1);
}
```

## Safe booking test

Do not POST real customer bookings to production.

Use a separate test event/database and a dedicated test customer:

```javascript
import http from "k6/http";
import { check } from "k6";

export default function () {
  const body = JSON.stringify({
    eventId: __ENV.TEST_EVENT_ID,
    customer: {
      name: "Load Test",
      email: "load.test@example.com",
      phone: "9876543210"
    },
    seats: [`${__ENV.TEST_ROW}${__VU}`]
  });

  const response = http.post(`${__ENV.BASE_URL}/api/bookings`, body, {
    headers: { "Content-Type": "application/json" }
  });
  check(response, {
    "booking or expected conflict": (r) => r.status === 201 || r.status === 409
  });
}
```

The seat expression must generate unique valid seats and must not exceed event capacity. A 409 is an expected duplicate/concurrency outcome.

## Controlled scenarios

| Scenario | Virtual users | Purpose |
|---|---:|---|
| Baseline | 10 | Normal behavior and response baseline |
| Moderate | 50 | Typical multi-user concurrency |
| Assessment | 100 | Targeted stress and scaling observation |
| Higher | Pre-approved higher value | Controlled saturation test |

Stop if:

- Error rate exceeds an agreed threshold.
- Target health becomes unhealthy.
- MongoDB connection errors appear.
- CPU saturation persists.
- Real or customer data is at risk.

## Metrics

Capture:

- Average response time.
- Median/p50.
- p90.
- p95.
- p99.
- Throughput requests per second.
- Error rate.
- k6 iterations.
- EC2 CPU.
- Memory, if CloudWatch agent or OS metrics are configured.
- ALB request count.
- ALB target response time.
- Healthy/unhealthy host count.
- ALB 4xx/5xx.
- ASG desired/in-service instance count.

The application currently does not expose memory or detailed instance-identification metrics. Add a safe agent endpoint or CloudWatch agent only if needed.

## CloudWatch while testing

Open:

- EC2 > Auto Scaling Groups > Monitoring.
- CloudWatch > Metrics > EC2/ASG.
- CloudWatch > Metrics > ApplicationELB.
- CloudWatch > Log groups.

Useful CLI:

```powershell
aws cloudwatch get-metric-statistics `
  --namespace AWS/EC2 `
  --metric-name CPUUtilization `
  --dimensions Name=AutoScalingGroupName,Value=<asg-name> `
  --start-time 2026-12-29T13:00:00Z `
  --end-time 2026-12-29T14:00:00Z `
  --period 300 --statistics Average

aws elbv2 describe-target-health --target-group-arn <target-group-arn>
```

## Results template

| Run | VUs | Duration | Requests/s | Avg ms | p95 ms | p99 ms | Error % | Healthy targets | Scaling change |
|---|---:|---|---:|---:|---:|---:|---:|---:|---|
| Baseline | 10 | | | | | | | | |
| Moderate | 50 | | | | | | | | |
| Assessment | 100 | | | | | | | | |
| Higher | | | | | | | | | |

Do not fill the table with assumed values. Export k6 summary and CloudWatch evidence after each run.

## ASG observation

Before test:

```powershell
$asg = terraform -chdir=infra/terraform output -raw autoscaling_group_name
aws autoscaling describe-auto-scaling-groups --auto-scaling-group-names $asg
```

During test:

```powershell
aws autoscaling describe-auto-scaling-groups `
  --auto-scaling-group-names $asg `
  --query 'AutoScalingGroups[0].{Desired:DesiredCapacity,Min:MinSize,Max:MaxSize,InService:length(Instances[?LifecycleState==`InService`])}'
```

The policy uses ASG average CPU with a 50% target and 300-second estimated warm-up.

## Instance identification

For safe distribution evidence, add an implementation endpoint that returns only:

```json
{
  "status": "healthy",
  "instanceId": "i-012345..."
}
```

Only expose the EC2 instance ID if assessment evidence is acceptable. Do not expose IP addresses, VPC IDs, secret names, environment variables, or database details.

Run repeated requests and check alternating instance IDs.

## Failure safety

- Run in a non-production environment.
- Use test event and test bookings.
- Record a stop/restore procedure.
- Scale back to 2 instances after testing.
- Scale to zero only if the application is intentionally shut down.
- Delete test bookings and reset test seed data where appropriate.

