# NEXU CloudScale AWS Architecture

## Architecture status

| Status | Meaning |
|---|---|
| Implemented | Present in source, Docker, workflow, or Terraform code |
| Configured later | Requires console/secret/domain setup |
| Deployed later | Requires Terraform apply and GitHub deployment |
| Future improvement | Not required for the initial assessment |

No AWS resource is claimed as deployed until verification evidence exists.

## High-level architecture

```mermaid
flowchart TD
    USER[Internet users] --> DNS[Route 53 DNS - optional]
    DNS --> ALB[Internet-facing Application Load Balancer]
    ALB --> TG[ALB target group port 8080]
    TG --> ASG[EC2 Auto Scaling Group]
    ASG --> AZA[Private EC2 instance AZ 1]
    ASG --> AZB[Private EC2 instance AZ 2]
    AZA --> DOCKERA[Docker network nexu]
    AZB --> DOCKERB[Docker network nexu]
    DOCKERA --> NGA[Nginx frontend]
    DOCKERA --> NBA[Node backend]
    DOCKERB --> NGB[Nginx frontend]
    DOCKERB --> NBB[Node backend]
    NBA --> NAT[One NAT Gateway]
    NBB --> NAT
    NAT --> ATLAS[MongoDB Atlas]
    ASG --> CW[CloudWatch logs and metrics]
    GHA[GitHub Actions OIDC] --> ECR[ECR repositories]
    GHA --> SSM[SSM image tag]
    GHA --> S3[Release artifact bucket]
    ASG --> ECR
```

## Component responsibilities

| Component | Purpose | Current status |
|---|---|---|
| VPC `10.40.0.0/16` | Isolated network for application workloads | Implemented in Terraform |
| Public subnets | Host public ALB and the single NAT Gateway | Implemented |
| Private subnets | Host EC2 instances with no public IP | Implemented |
| Internet Gateway | IPv4 egress/ingress gateway for public subnets | Implemented |
| NAT Gateway | Enables private instances to reach Atlas, ECR, SSM, Secrets Manager, and S3 API | Implemented; assessment cost trade-off |
| S3 gateway endpoint | Keeps S3 traffic off the NAT for the configured route | Implemented |
| ALB | Public HTTP/HTTPS entry, health checks, and traffic distribution | Implemented |
| Target group | Sends traffic to instances on port 8080 | Implemented |
| EC2 ASG | Launches, replaces, and scales application instances | Implemented, starts at zero |
| Launch template | Amazon Linux 2023, private IP, Docker, IAM profile, gp3 | Implemented |
| Docker | Isolates frontend and backend runtimes | Implemented |
| Nginx | Static frontend, `/api` reverse proxy, and readiness endpoint | Implemented |
| Node.js/Express | Event and booking REST API | Implemented |
| MongoDB Atlas | Persistent events, bookings, and active reservations | Code implemented; service not yet configured |
| S3 | Release artifacts and frontend archive | Implemented in Terraform |
| ECR | Docker image registry | Implemented in Terraform |
| IAM/OIDC | Least-privilege instance role and keyless GitHub deployment | Implemented |
| Secrets Manager | Stores MongoDB URI value outside source/state | Secret value configured later |
| Systems Manager | Image-tag parameter and Session Manager access | Implemented |
| CloudWatch | Container logs, metrics, alarms | Implemented |
| Route 53/ACM | Optional custom domain and TLS | Planned |

## Network architecture

```mermaid
flowchart LR
    IGW[Internet Gateway] --> PUB1[Public subnet AZ-a]
    IGW --> PUB2[Public subnet AZ-b]
    PUB1 --> ALB[ALB nodes]
    PUB1 --> NAT[Single NAT Gateway]
    ALB --> PRIV1[Private subnet AZ-a]
    ALB --> PRIV2[Private subnet AZ-b]
    NAT --> PRIV1
    NAT --> PRIV2
    PRIV1 --> EP[Atlas / AWS services]
    PRIV2 --> EP
```

Terraform uses two public and two private subnets, but the private route table uses one NAT Gateway located in public subnet 1. All private subnets route internet-bound traffic to that NAT.

### Security boundary

- ALB security group permits HTTP 80 and optional HTTPS 443 from the internet.
- Instance security group permits TCP 8080 only from the ALB security group.
- Instances have no public IPv4 address.
- SSH is not configured.
- Operators use Systems Manager Session Manager.
- EC2 outbound traffic is unrestricted in the reference Terraform, but only required application dependencies use it.
- Atlas network access should contain only the NAT Elastic IP `/32`.

## Application request flow

```mermaid
sequenceDiagram
    participant U as Browser
    participant ALB as Application Load Balancer
    participant N as Nginx Container
    participant A as Express API Container
    participant M as MongoDB Atlas

    U->>ALB: HTTPS or HTTP request
    ALB->>N: Port 8080
    alt Static asset or page
        N-->>U: React bundle or index.html
    else /api/*
        N->>A: Reverse proxy
        A->>M: Mongoose query or transaction
        M-->>A: Result
        A-->>N: JSON response
        N-->>U: JSON via ALB
    end
```

## Request flow details

1. DNS points to the ALB, or the assessment uses the ALB DNS endpoint.
2. The ALB selects a healthy instance in the target group.
3. Nginx serves static frontend files.
4. `/api/` is proxied to the backend container at `nexu-backend:5000`.
5. Express validates requests, executes controllers/services, and uses the selected repository.
6. MongoDB Atlas or the mock repository returns data.
7. The response follows the reverse proxy back to the browser.

## CI/CD deployment flow

```mermaid
flowchart LR
    DEV[Developer push to main] --> CI[GitHub Actions CI]
    CI --> TEST[Backend Jest/Supertest]
    CI --> BUILD[Frontend Vite build]
    CI --> TF[Terraform validate]
    CI --> DC[Docker build]
    DEV --> DEPLOY[Manual deployment workflow]
    DEPLOY --> OIDC[AWS OIDC role]
    OIDC --> ECR[Push immutable image tags]
    DEPLOY --> S3[Upload release artifacts]
    DEPLOY --> SSM[Write release tag]
    SSM --> ASG[Update ASG]
    ASG --> EC2[EC2 rolling refresh]
    EC2 --> ALB[Health verification]
```

## High availability

The meaningful demonstration uses at least two EC2 instances in two Availability Zones. The ALB removes unhealthy targets and distributes requests among healthy targets.

Availability limits:

- One NAT Gateway is a single point of network failure for private-instance internet egress.
- MongoDB Atlas availability depends on the selected cluster tier and region.
- ECR, S3, SSM, and Secrets Manager do not receive a private endpoint set in the base design.
- The ALB and ASG span two AZs in the Terraform module.
- An ASG desired capacity of zero must be changed by deployment or scaling for the application to run.

For a future production improvement, add one NAT Gateway per AZ or appropriate VPC endpoints, then use Atlas PrivateLink or VPC peering where supported.

## Repository and data architecture

The backend is layered:

```text
Express route
  -> validation
  -> controller
  -> service
  -> repository interface
  -> mock or MongoDB repository
```

The mock repository:

- Stores events, bookings, and booked seats in process memory.
- Uses an in-process promise lock for concurrency within one process.
- Resets after restart.
- Does not protect distributed instances.

The MongoDB repository:

- Uses Mongoose models.
- Uses an active reservation index for distributed duplicate prevention.
- Uses MongoDB transactions where the Atlas topology supports them.
- Releases seats when a booking is cancelled.

## Scaling model

- ALB scales independently.
- ASG scales EC2 instances by average CPU target 50%.
- EC2 instance warm-up is 300 seconds.
- Minimum/desired/maximum are implemented as 0/0/4 in the Terraform resource but deployment sets 2/2 for a rollout.
- For assessment availability, configure min=2 and desired=2.
- For cost-only testing, scale to zero only after preserving evidence.

## Failure recovery

```mermaid
flowchart TD
    FAIL[Instance or container failure] --> HC[ALB or ASG health check]
    HC --> UN[Instance marked unhealthy]
    UN --> REMOVE[ALB stops routing traffic]
    REMOVE --> ASG[ASG replaces instance]
    ASG --> NEW[New instance boot]
    NEW --> USERDATA[Docker and release startup]
    USERDATA --> HEALTH[Readiness succeeds]
    HEALTH --> TARGET[Target joins ALB]
```

ALB routing continues to healthy targets. It does not restore application state by itself; MongoDB Atlas provides shared persistent booking state.

## Kubernetes future improvement

Kubernetes is a container orchestrator for Pods, Deployments, Services, ConfigMaps, Secrets, self-healing, rolling updates, and horizontal pod scaling.

For NEXU CloudScale, Docker Compose provides a simple local/single-host container setup. Kubernetes would become useful when the application requires:

- Multi-node scheduling.
- Declarative rolling deployments.
- Service discovery across many replicas.
- Horizontal Pod Autoscaling.
- Centralized ConfigMaps and Secrets.
- A larger microservice or namespace model.

The initial assessment architecture should remain Docker on EC2/ASG because it is cost-effective and simpler to operate. Amazon EKS is not necessary for this deployment and introduces cluster, node, control-plane, and operational costs.

If migrated later:

1. Deploy frontend and backend separately as Deployments.
2. Use a ClusterIP or internal service for the backend.
3. Expose Nginx through a Kubernetes LoadBalancer or Ingress.
4. Store non-sensitive configuration in ConfigMaps.
5. Use External Secrets or AWS Secrets Manager integration for the Atlas URI.
6. Configure liveness/readiness probes against `/health/ready`.
7. Use HPA for CPU or custom metrics.
