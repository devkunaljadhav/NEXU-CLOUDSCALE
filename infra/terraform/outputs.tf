output "application_url" {
  description = "Public ALB URL. Use HTTPS when an ACM certificate was configured."
  value       = module.workload.application_url
}

output "nat_gateway_elastic_ip" {
  description = "Add this exact IP as a /32 entry in the MongoDB Atlas IP access list."
  value       = module.network.nat_gateway_elastic_ip
}

output "artifact_bucket_name" {
  value = module.artifacts.bucket_name
}

output "backend_ecr_repository_url" {
  value = module.artifacts.backend_repository_url
}

output "frontend_ecr_repository_url" {
  value = module.artifacts.frontend_repository_url
}

output "autoscaling_group_name" {
  value = module.workload.autoscaling_group_name
}

output "image_tag_parameter_name" {
  value = module.workload.image_tag_parameter_name
}

output "atlas_secret_arn" {
  description = "Secret metadata only; set its value separately using AWS Secrets Manager."
  value       = module.workload.atlas_secret_arn
}

output "github_actions_role_arn" {
  value = module.workload.github_actions_role_arn
}

output "target_group_arn" {
  value = module.workload.target_group_arn
}
