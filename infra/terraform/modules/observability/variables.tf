variable "name" { type = string }
variable "autoscaling_group" { type = string }
variable "load_balancer_arn" { type = string }
variable "target_group_arn" { type = string }
variable "log_group_name" { type = string }
variable "asg_max_size" { type = number }
variable "alarm_email" { type = string }
