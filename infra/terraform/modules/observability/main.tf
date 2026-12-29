locals {
  load_balancer_dimension = element(split("loadbalancer/", var.load_balancer_arn), 1)
  target_group_dimension  = element(split("targetgroup/", var.target_group_arn), 1)
}

resource "aws_sns_topic" "alarms" {
  name = "${var.name}-alarms"
}

resource "aws_sns_topic_subscription" "email" {
  count     = var.alarm_email == "" ? 0 : 1
  topic_arn = aws_sns_topic.alarms.arn
  protocol  = "email"
  endpoint  = var.alarm_email
}

resource "aws_cloudwatch_metric_alarm" "near_asg_max" {
  alarm_name          = "${var.name}-asg-near-max-capacity"
  alarm_description   = "ASG desired capacity is within one instance of its configured maximum."
  namespace           = "AWS/AutoScaling"
  metric_name         = "GroupDesiredCapacity"
  statistic           = "Maximum"
  period              = 300
  evaluation_periods  = 2
  threshold           = var.asg_max_size - 1
  comparison_operator = "GreaterThanOrEqualToThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = var.alarm_email == "" ? [] : [aws_sns_topic.alarms.arn]
  dimensions = {
    AutoScalingGroupName = var.autoscaling_group
  }
}

resource "aws_cloudwatch_metric_alarm" "alb_5xx" {
  alarm_name          = "${var.name}-alb-5xx"
  alarm_description   = "Application load balancer returns elevated 5xx errors."
  namespace           = "AWS/ApplicationELB"
  metric_name         = "HTTPCode_ELB_5XX_Count"
  statistic           = "Sum"
  period              = 300
  evaluation_periods  = 1
  threshold           = 5
  comparison_operator = "GreaterThanOrEqualToThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = var.alarm_email == "" ? [] : [aws_sns_topic.alarms.arn]
  dimensions = {
    LoadBalancer = local.load_balancer_dimension
  }
}

resource "aws_cloudwatch_metric_alarm" "unhealthy_targets" {
  alarm_name          = "${var.name}-unhealthy-targets"
  alarm_description   = "No healthy application targets are available."
  namespace           = "AWS/ApplicationELB"
  metric_name         = "HealthyHostCount"
  statistic           = "Minimum"
  period              = 60
  evaluation_periods  = 2
  threshold           = 1
  comparison_operator = "LessThanThreshold"
  treat_missing_data  = "breaching"
  alarm_actions       = var.alarm_email == "" ? [] : [aws_sns_topic.alarms.arn]
  dimensions = {
    LoadBalancer = local.load_balancer_dimension
    TargetGroup  = local.target_group_dimension
  }
}
