variable "aws_region" {
  description = "AWS deployment region."
  type        = string
  default     = "ap-south-1"
}

variable "project_name" {
  description = "Short project identifier used in resource names."
  type        = string
  default     = "nexu-cloudscale"
}

variable "environment" {
  description = "Deployment environment."
  type        = string
  default     = "assessment"
}

variable "vpc_cidr" {
  description = "IPv4 CIDR for the custom VPC."
  type        = string
  default     = "10.40.0.0/16"
}

variable "instance_type" {
  description = "EC2 instance type for the private application Auto Scaling Group."
  type        = string
  default     = "t3.small"
}

variable "asg_max_size" {
  description = "Maximum application instances."
  type        = number
  default     = 4
}

variable "artifact_bucket_name" {
  description = "Optional globally unique S3 bucket name. Leave empty to derive one."
  type        = string
  default     = ""
}

variable "atlas_secret_name" {
  description = "Secrets Manager secret name. Terraform creates metadata only, never a secret value."
  type        = string
  default     = "nexu-cloudscale/atlas-uri"
}

variable "github_repository" {
  description = "GitHub repository allowed to assume the deployment role, owner/repo format."
  type        = string
  default     = "devkunaljadhav/NEXU-CLOUDSCALE"
}

variable "github_branch" {
  description = "Only this branch may assume the GitHub Actions deployment role."
  type        = string
  default     = "main"
}

variable "acm_certificate_arn" {
  description = "Optional ACM certificate ARN for HTTPS. When empty, the ALB uses HTTP."
  type        = string
  default     = ""
}

variable "alarm_email" {
  description = "Optional email subscription for CloudWatch alarm notifications."
  type        = string
  default     = ""
}
