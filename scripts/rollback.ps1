param(
    [Parameter(Mandatory = $true)]
    [string]$AutoScalingGroupName,
    [Parameter(Mandatory = $true)]
    [string]$ImageTagParameterName,
    [Parameter(Mandatory = $true)]
    [ValidatePattern('^release-[a-f0-9]{7,40}$')]
    [string]$KnownGoodImageTag,
    [string]$Region = "ap-south-1"
)

$ErrorActionPreference = "Stop"
Write-Warning "This changes the deployed ASG. Confirm the account and environment before continuing."
$confirmation = Read-Host "Type ROLLBACK to deploy $KnownGoodImageTag"
if ($confirmation -cne "ROLLBACK") {
    throw "Rollback cancelled."
}

aws ssm put-parameter --region $Region --name $ImageTagParameterName --type String --value $KnownGoodImageTag --overwrite | Out-Null
aws autoscaling start-instance-refresh --region $Region --auto-scaling-group-name $AutoScalingGroupName --preferences '{"MinHealthyPercentage":50,"InstanceWarmup":300,"AutoRollback":true}' | Out-Null
Write-Host "Rollback image tag set. Monitor the ASG instance refresh and ALB target health."
