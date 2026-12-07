[CmdletBinding()]
param([int]$TimeoutSeconds = 20)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'Dev-ProcessHelpers.ps1')
$paths = Get-EStoreDevPaths -ScriptsDirectory $PSScriptRoot
Initialize-EStoreRuntime -Paths $paths
$state = Read-EStoreDevState -Paths $paths

function Resolve-ServiceRoot {
  param([string]$Name, [int]$Port, [ValidateSet('backend','frontend')][string]$Kind, [string]$HealthUri)
  if ($state.services.ContainsKey($Name)) {
    $recordedPid = [int]$state.services[$Name].rootPid
    if ($recordedPid -eq 0) {
      $listenerPid = Get-EStorePortOwnerPid -Port $Port
      if (-not $listenerPid) {
        if (Test-EStoreTcpPort -Port $Port) {
          throw "The $Name service is reachable on port $Port, but its PID is unavailable. Refusing an unverified termination; run this script from a normal VS Code PowerShell session with process visibility."
        }
        return $null
      }
      $listenerInfo = Get-EStoreProcessInfo -ProcessId $listenerPid
      if (-not (Test-EStoreHttp $HealthUri) -or -not (Test-EStoreProcessKind -ProcessInfo $listenerInfo -Kind $Kind -Paths $paths)) {
        throw "Refusing to stop PID $listenerPid on port $Port because it is not a verified EStore $Name process."
      }
      return Get-EStoreServiceRootPid -ListenerProcessId $listenerPid -Kind $Kind -Paths $paths
    }
    $recordedInfo = Get-EStoreProcessInfo -ProcessId $recordedPid
    if ($recordedInfo -and (Test-EStoreProcessKind -ProcessInfo $recordedInfo -Kind $Kind -Paths $paths)) { return $recordedPid }
  }
  $listenerPid = Get-EStorePortOwnerPid -Port $Port
  if (-not $listenerPid) { return $null }
  $info = Get-EStoreProcessInfo -ProcessId $listenerPid
  if (-not (Test-EStoreHttp $HealthUri) -or -not (Test-EStoreProcessKind -ProcessInfo $info -Kind $Kind -Paths $paths)) {
    throw "Refusing to stop PID $listenerPid on port $Port because it is not a verified EStore $Name process."
  }
  return Get-EStoreServiceRootPid -ListenerProcessId $listenerPid -Kind $Kind -Paths $paths
}

$frontendRoot = Resolve-ServiceRoot -Name frontend -Port $paths.FrontendPort -Kind frontend -HealthUri $paths.FrontendHealthUrl
if ($frontendRoot) {
  Stop-EStoreProcessTree -RootProcessId $frontendRoot -Kind frontend -Paths $paths -Port $paths.FrontendPort
  if (-not (Wait-EStoreCondition -TimeoutSeconds $TimeoutSeconds -Description 'frontend port release' -Condition { -not (Test-EStoreTcpPort -Port $paths.FrontendPort) })) {
    throw "Frontend port $($paths.FrontendPort) was not released."
  }
  Write-Host 'Stopped the EStore frontend.' -ForegroundColor Green
} else { Write-Host 'EStore frontend is not running.' }
$state.services.Remove('frontend')
Save-EStoreDevState -Paths $paths -State $state

$backendRoot = Resolve-ServiceRoot -Name backend -Port $paths.BackendPort -Kind backend -HealthUri $paths.BackendHealthUrl
if ($backendRoot) {
  Stop-EStoreProcessTree -RootProcessId $backendRoot -Kind backend -Paths $paths -Port $paths.BackendPort
  if (-not (Wait-EStoreCondition -TimeoutSeconds $TimeoutSeconds -Description 'backend port release' -Condition { -not (Test-EStoreTcpPort -Port $paths.BackendPort) })) {
    throw "Backend port $($paths.BackendPort) was not released."
  }
  Write-Host 'Stopped the EStore backend.' -ForegroundColor Green
} else { Write-Host 'EStore backend is not running.' }
$state.services.Remove('backend')
Save-EStoreDevState -Paths $paths -State $state

$mongoPid = Get-EStorePortOwnerPid -Port $paths.MongoPort
if (-not $mongoPid -and $state.services.ContainsKey('mongo')) {
  $trackedMongoPid = [int]$state.services.mongo.rootPid
  if ($trackedMongoPid -gt 0) {
    $trackedMongo = Get-EStoreProcessInfo -ProcessId $trackedMongoPid
    if ($trackedMongo -and (Test-EStoreProcessKind -ProcessInfo $trackedMongo -Kind mongo -Paths $paths)) { $mongoPid = $trackedMongoPid }
  }
}
if ($mongoPid) {
  $mongoInfo = Get-EStoreProcessInfo -ProcessId $mongoPid
  if (-not (Test-EStoreProcessKind -ProcessInfo $mongoInfo -Kind mongo -Paths $paths)) {
    throw "Refusing to stop PID $mongoPid on port $($paths.MongoPort) because it is not the EStore demo MongoDB instance."
  }
  if (-not (Invoke-EStoreMongoShutdown -Paths $paths)) {
    throw 'MongoDB rejected the supported admin shutdown command. It was not force-killed.'
  }
  if (-not (Wait-EStoreCondition -TimeoutSeconds $TimeoutSeconds -Description 'MongoDB port release' -Condition { -not (Test-EStoreTcpPort -Port $paths.MongoPort) })) {
    throw "MongoDB shutdown was requested but port $($paths.MongoPort) was not released. It was not force-killed."
  }
  Write-Host 'Gracefully stopped the EStore MongoDB replica-set member.' -ForegroundColor Green
} elseif (Test-EStoreTcpPort -Port $paths.MongoPort) {
  throw "MongoDB is reachable on port $($paths.MongoPort), but its PID is unavailable. It was not force-killed; run this script from a normal PowerShell session with process visibility."
} else { Write-Host 'EStore MongoDB is not running.' }
$state.services.Remove('mongo')
Save-EStoreDevState -Paths $paths -State $state
Write-Host 'All managed EStore development services are stopped.' -ForegroundColor Cyan
