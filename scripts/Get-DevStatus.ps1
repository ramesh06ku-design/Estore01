[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'Dev-ProcessHelpers.ps1')
$paths = Get-EStoreDevPaths -ScriptsDirectory $PSScriptRoot

$definitions = @(
  @{ Name = 'MongoDB'; Kind = 'mongo'; Port = $paths.MongoPort; Health = $null },
  @{ Name = 'Backend'; Kind = 'backend'; Port = $paths.BackendPort; Health = $paths.BackendHealthUrl },
  @{ Name = 'Frontend'; Kind = 'frontend'; Port = $paths.FrontendPort; Health = $paths.FrontendHealthUrl }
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
    if ($definition.Kind -eq 'frontend') { $verified = Test-EStoreFrontendIdentity -Paths $paths }
    elseif ($definition.Kind -eq 'backend') { $verified = (Test-EStoreHttp $paths.BackendReadyUrl) }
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
Write-Host "Backend health:              $((Test-EStoreHttp $paths.BackendHealthUrl))"
Write-Host "Backend readiness:           $((Test-EStoreHttp $paths.BackendReadyUrl))"
Write-Host "Frontend HTTP:               $((Test-EStoreHttp $paths.FrontendHealthUrl))"
Write-Host ''
Write-Host 'Application URLs:' -ForegroundColor Cyan
Get-EStoreUrls -Paths $paths | ForEach-Object { Write-Host "  $_" }
