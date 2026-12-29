param(
    [Parameter(Mandatory = $true)]
    [string]$SecretId,
    [string]$Region = "ap-south-1"
)

$ErrorActionPreference = "Stop"
$secureUri = Read-Host "Enter the MongoDB Atlas URI (input hidden)" -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureUri)
$tempPath = Join-Path $env:TEMP ("nexu-atlas-" + [guid]::NewGuid().ToString("N") + ".txt")

try {
    $plainUri = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
    if ([string]::IsNullOrWhiteSpace($plainUri) -or $plainUri -notmatch '^mongodb(\+srv)?://') {
        throw "The secret must be a MongoDB connection URI."
    }

    [IO.File]::WriteAllText($tempPath, $plainUri, (New-Object Text.UTF8Encoding($false)))
    $acl = Get-Acl $tempPath
    $acl.SetAccessRuleProtection($true, $false)
    $rule = New-Object Security.AccessControl.FileSystemAccessRule(
        "$env:USERDOMAIN\$env:USERNAME", "FullControl", "Allow"
    )
    $acl.SetAccessRule($rule)
    Set-Acl -Path $tempPath -AclObject $acl

    aws secretsmanager put-secret-value `
        --region $Region `
        --secret-id $SecretId `
        --secret-string "file://$tempPath" | Out-Null
    if ($LASTEXITCODE -ne 0) {
        throw "AWS Secrets Manager rejected the secret update."
    }
    Write-Host "Atlas connection secret stored. Secret content was not printed."
}
finally {
    if (Test-Path $tempPath) {
        Remove-Item -LiteralPath $tempPath -Force
    }
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
    $plainUri = $null
}
