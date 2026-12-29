param(
    [Parameter(Mandatory = $true)]
    [string]$InstanceId,
    [Parameter(Mandatory = $true)]
    [string]$AutoScalingGroupName,
    [Parameter(Mandatory = $true)]
    [string]$TargetGroupArn,
    [string]$Region = "ap-south-1"
)

$ErrorActionPreference = "Stop"
Write-Warning "This intentionally terminates one deployed EC2 instance and causes an ASG replacement."
Write-Warning "Run only in an approved test environment with at least two healthy instances."
$confirmation = Read-Host "Type TERMINATE to terminate $InstanceId"
if ($confirmation -cne "TERMINATE") {
    throw "Failure-recovery test cancelled."
}

$group = aws autoscaling describe-auto-scaling-groups --region $Region --auto-scaling-group-names $AutoScalingGroupName | ConvertFrom-Json
$instances = $group.AutoScalingGroups[0].Instances
if ($instances.Count -lt 2) {
    throw "Refusing failure test: ASG has fewer than two instances."
}
if ($InstanceId -notin $instances.InstanceId) {
    throw "Instance $InstanceId is not part of $AutoScalingGroupName."
}

aws ec2 terminate-instances --region $Region --instance-ids $InstanceId | Out-Null
Write-Host "Instance terminated. Waiting for ASG replacement and a healthy ALB target..."

$deadline = (Get-Date).AddMinutes(15)
do {
    Start-Sleep -Seconds 15
    $health = aws elbv2 describe-target-health --region $Region --target-group-arn $TargetGroupArn | ConvertFrom-Json
    $healthyCount = @($health.TargetHealthDescriptions | Where-Object { $_.TargetHealth.State -eq "healthy" }).Count
    if ($healthyCount -ge 2) {
        Write-Host "Recovery verified: $healthyCount healthy target(s)."
        exit 0
    }
} while ((Get-Date) -lt $deadline)

throw "Recovery did not restore two healthy ALB targets within 15 minutes. Inspect ASG, systemd, CloudWatch logs, and Atlas allowlist."
