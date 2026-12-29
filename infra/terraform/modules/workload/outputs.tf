output "load_balancer_arn" { value = aws_lb.this.arn }
output "target_group_arn" { value = aws_lb_target_group.web.arn }
output "autoscaling_group_name" { value = aws_autoscaling_group.app.name }
output "log_group_name" { value = aws_cloudwatch_log_group.application.name }
output "atlas_secret_arn" { value = aws_secretsmanager_secret.atlas.arn }
output "image_tag_parameter_name" { value = aws_ssm_parameter.image_tag.name }
output "github_actions_role_arn" { value = aws_iam_role.github_actions.arn }
output "application_url" {
  value = var.acm_certificate_arn == "" ? "http://${aws_lb.this.dns_name}" : "https://${aws_lb.this.dns_name}"
}
