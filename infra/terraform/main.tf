data "aws_caller_identity" "current" {}
data "aws_region" "current" {}

locals {
  name = "${var.project_name}-${var.environment}"
  artifact_bucket_name = var.artifact_bucket_name != "" ? var.artifact_bucket_name : "${local.name}-artifacts-${data.aws_caller_identity.current.account_id}-${var.aws_region}"
}

module "network" {
  source   = "./modules/network"
  name     = local.name
  vpc_cidr = var.vpc_cidr
}

module "artifacts" {
  source        = "./modules/artifacts"
  name          = local.name
  bucket_name   = local.artifact_bucket_name
  backend_repo  = "${local.name}-backend"
  frontend_repo = "${local.name}-frontend"
}

module "workload" {
  source                 = "./modules/workload"
  name                   = local.name
  project_name           = var.project_name
  aws_region             = var.aws_region
  account_id             = data.aws_caller_identity.current.account_id
  vpc_id                 = module.network.vpc_id
  public_subnet_ids      = module.network.public_subnet_ids
  private_subnet_ids     = module.network.private_subnet_ids
  instance_type          = var.instance_type
  asg_max_size           = var.asg_max_size
  artifact_bucket_name   = module.artifacts.bucket_name
  backend_repository_url = module.artifacts.backend_repository_url
  backend_repository_arn = module.artifacts.backend_repository_arn
  frontend_repository_url = module.artifacts.frontend_repository_url
  frontend_repository_arn = module.artifacts.frontend_repository_arn
  atlas_secret_name      = var.atlas_secret_name
  github_repository      = var.github_repository
  github_branch          = var.github_branch
  acm_certificate_arn    = var.acm_certificate_arn
}

module "observability" {
  source            = "./modules/observability"
  name              = local.name
  autoscaling_group = module.workload.autoscaling_group_name
  load_balancer_arn = module.workload.load_balancer_arn
  target_group_arn  = module.workload.target_group_arn
  log_group_name    = module.workload.log_group_name
  asg_max_size      = var.asg_max_size
  alarm_email       = var.alarm_email
}
