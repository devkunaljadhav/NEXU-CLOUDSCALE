variable "aws_region" {
  type    = string
  default = "ap-south-1"
}

variable "state_bucket_name" {
  description = "Globally unique bucket name dedicated to Terraform state."
  type        = string
}
