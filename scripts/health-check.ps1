param(
    [Parameter(Mandatory = $true)]
    [string]$BaseUrl
)

$ErrorActionPreference = "Stop"
$base = $BaseUrl.TrimEnd("/")
$health = Invoke-RestMethod -Uri "$base/health/ready" -TimeoutSec 15
if ($health.status -ne "ready" -or -not $health.databaseConnected) {
    throw "Readiness check failed: $($health | ConvertTo-Json -Compress)"
}

$events = Invoke-RestMethod -Uri "$base/api/events" -TimeoutSec 15
if (-not $events.success -or $events.data.Count -lt 1) {
    throw "Events API returned no usable events."
}

Write-Host "Application ready; database mode: $($health.databaseMode); events: $($events.data.Count)"
