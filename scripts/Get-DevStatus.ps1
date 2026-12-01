[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'Dev-ProcessHelpers.ps1')
$paths = Get-EStoreDevPaths -ScriptsDirectory $PSScriptRoot

$definitions = @(
  @{ Name = 'MongoDB'; Kind = 'mongo'; Port = 27017; Health = $null },
  @{ Name = 'Backend'; Kind = 'backend'; Port = 4000; Health = 'http://127.0.0.1:4000/api/v1/health' },
  @{ Name = 'Frontend'; Kind = 'frontend'; Port = 5173; Health = 'http://127.0.0.1:5173/platform/login' }
)

$rows = foreach ($definition in $definitions) {
  $pidValue = Get-EStorePortOwnerPid -Port $definition.Port
  $portReachable = [bool]$pidValue -or (Test-EStoreTcpPort -Port $definition.Port)
  $info = if ($pidValue) { Get-EStoreProcessInfo -ProcessId $pidValue } else { $null }
  $verified = if ($info) { Test-EStoreProcessKind -ProcessInfo $info -Kind $definition.Kind -Paths $paths } else { $false }
  $healthy = if ($definition.Kind -eq 'mongo') {
    if ($portReachable) { Test-EStoreMongoPrimary -Paths $paths } else { $false }
  } elseif ($definition.Health) {
    if ($portReachable) { Test-EStoreHttp $definition.Health } else { $false }
  } else { $false }

  if (-not $info -and $healthy) {
    if ($definition.Kind -eq 'frontend') { $verified = Test-EStoreFrontendIdentity }
    elseif ($definition.Kind -eq 'backend') { $verified = (Test-EStoreHttp 'http://127.0.0.1:4000/api/v1/health/ready') }
    elseif ($definition.Kind -eq 'mongo') { $verified = $true }
  }

  [pscustomobject]@{
    Service = $definition.Name
    Port = $definition.Port
    Running = $portReachable
    Healthy = $healthy
    Classification = if (-not $portReachable) { 'stopped' } elseif ($verified -and $pidValue) { 'verified EStore' } elseif ($verified) { 'verified EStore; PID unavailable' } else { 'CONFLICT / unrelated' }
    PID = $pidValue
    Owner = if ($info) { $info.Owner } else { $null }
    Executable = if ($info) { $info.ExecutablePath } else { $null }
    CommandLine = if ($info) { $info.CommandLine } else { $null }
  }
}

$rows | Format-Table -AutoSize -Wrap
Write-Host ''
Write-Host "MongoDB writable rs0 primary: $((Test-EStoreMongoPrimary -Paths $paths))"
Write-Host "Backend health:              $((Test-EStoreHttp 'http://127.0.0.1:4000/api/v1/health'))"
Write-Host "Backend readiness:           $((Test-EStoreHttp 'http://127.0.0.1:4000/api/v1/health/ready'))"
Write-Host "Frontend HTTP:               $((Test-EStoreHttp 'http://127.0.0.1:5173/platform/login'))"
Write-Host ''
Write-Host 'Application URLs:' -ForegroundColor Cyan
Get-EStoreUrls | ForEach-Object { Write-Host "  $_" }
