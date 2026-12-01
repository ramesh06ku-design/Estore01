[CmdletBinding()]
param(
  [int]$MongoTimeoutSeconds = 45,
  [int]$BackendTimeoutSeconds = 45,
  [int]$FrontendTimeoutSeconds = 30
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'Dev-ProcessHelpers.ps1')
$paths = Get-EStoreDevPaths -ScriptsDirectory $PSScriptRoot
Initialize-EStoreRuntime -Paths $paths

$requirements = @(
  $paths.MongoExe,
  $paths.MongoData,
  (Join-Path $paths.Backend 'package.json'),
  (Join-Path $paths.Backend 'node_modules\mongoose'),
  (Join-Path $paths.Backend 'node_modules\tsx\dist\cli.mjs'),
  (Join-Path $paths.Frontend 'package.json'),
  (Join-Path $paths.Frontend 'node_modules\vite\bin\vite.js')
)
foreach ($requirement in $requirements) {
  if (-not (Test-Path -LiteralPath $requirement)) {
    throw "Required development dependency is missing: $requirement. Run npm ci in the corresponding project directory."
  }
}

$state = Read-EStoreDevState -Paths $paths
$startedThisRun = New-Object System.Collections.Generic.List[string]

function Add-ServiceState {
  param([string]$Name, [int]$RootPid, [int]$ListenerPid, [int]$Port, [bool]$StartedByScript)
  $state.services[$Name] = @{
    rootPid = $RootPid
    listenerPid = $ListenerPid
    port = $Port
    startedByScript = $StartedByScript
    recordedAtUtc = [DateTime]::UtcNow.ToString('o')
  }
  Save-EStoreDevState -Paths $paths -State $state
}

function Add-PidUnavailableServiceState {
  param([string]$Name, [int]$Port)
  $rootPid = 0
  $listenerPid = 0
  $startedByScript = $false
  if ($state.services.ContainsKey($Name)) {
    $cached = $state.services[$Name]
    if ([int]$cached.rootPid -gt 0) { $rootPid = [int]$cached.rootPid }
    if ([int]$cached.listenerPid -gt 0) { $listenerPid = [int]$cached.listenerPid }
    $startedByScript = [bool]$cached.startedByScript
  }
  Add-ServiceState -Name $Name -RootPid $rootPid -ListenerPid $listenerPid -Port $Port -StartedByScript $startedByScript
}

try {
  # MongoDB
  $mongoPid = Get-EStorePortOwnerPid -Port 27017
  if ($mongoPid) {
    $mongoInfo = Get-EStoreProcessInfo -ProcessId $mongoPid
    if (-not (Test-EStoreProcessKind -ProcessInfo $mongoInfo -Kind mongo -Paths $paths)) {
      throw "Port 27017 is occupied by an unrelated process (PID $mongoPid). Run .\scripts\Get-DevStatus.ps1 for details."
    }
    if (-not (Test-EStoreMongoPrimary -Paths $paths)) { throw 'The existing EStore MongoDB process is not a writable rs0 primary.' }
    Add-ServiceState -Name mongo -RootPid $mongoPid -ListenerPid $mongoPid -Port 27017 -StartedByScript $false
    Write-Host "Reusing healthy EStore MongoDB (PID $mongoPid)." -ForegroundColor Green
  } elseif ((Test-EStoreTcpPort -Port 27017) -and (Test-EStoreMongoPrimary -Paths $paths)) {
    Add-PidUnavailableServiceState -Name mongo -Port 27017
    Write-Warning 'Reusing the healthy EStore MongoDB primary, but Windows did not expose its PID to this shell. Stop-Dev will not terminate it without verified ownership.'
  } else {
    if (Test-EStoreTcpPort -Port 27017) {
      throw 'Port 27017 is occupied, but the listener is not a verified writable EStore rs0 primary.'
    }
    Rotate-EStoreLog -Path $paths.MongoLog
    $arguments = "--dbpath `"$($paths.MongoData)`" --port 27017 --bind_ip 127.0.0.1 --replSet rs0 --logpath `"$($paths.MongoLog)`" --logappend"
    $mongoProcess = Start-Process -FilePath $paths.MongoExe -ArgumentList $arguments -WorkingDirectory $paths.Backend -WindowStyle Hidden -PassThru
    $startedThisRun.Add('mongo')
    Add-ServiceState -Name mongo -RootPid $mongoProcess.Id -ListenerPid $mongoProcess.Id -Port 27017 -StartedByScript $true
    if (-not (Wait-EStoreCondition -TimeoutSeconds $MongoTimeoutSeconds -Description 'MongoDB rs0 writable primary' -Condition { Test-EStoreMongoPrimary -Paths $paths })) {
      if ($mongoProcess.HasExited) { throw "MongoDB exited with code $($mongoProcess.ExitCode). See $($paths.MongoLog)." }
      throw 'MongoDB started but did not become a writable rs0 primary.'
    }
    $listener = Get-EStorePortOwnerPid -Port 27017
    Add-ServiceState -Name mongo -RootPid $mongoProcess.Id -ListenerPid $listener -Port 27017 -StartedByScript $true
    Write-Host "Started MongoDB rs0 (PID $($mongoProcess.Id))." -ForegroundColor Green
  }

  # Backend
  $backendPid = Get-EStorePortOwnerPid -Port 4000
  if ($backendPid) {
    $backendInfo = Get-EStoreProcessInfo -ProcessId $backendPid
    $backendHealthy = (Test-EStoreHttp 'http://127.0.0.1:4000/api/v1/health') -and (Test-EStoreHttp 'http://127.0.0.1:4000/api/v1/health/ready')
    if (-not $backendHealthy -or -not (Test-EStoreProcessKind -ProcessInfo $backendInfo -Kind backend -Paths $paths)) {
      throw "Port 4000 is occupied by an unrelated or unhealthy process (PID $backendPid)."
    }
    $rootPid = Get-EStoreServiceRootPid -ListenerProcessId $backendPid -Kind backend -Paths $paths
    Add-ServiceState -Name backend -RootPid $rootPid -ListenerPid $backendPid -Port 4000 -StartedByScript $false
    Write-Host "Reusing healthy EStore backend (PID $backendPid)." -ForegroundColor Green
  } elseif ((Test-EStoreTcpPort -Port 4000) -and (Test-EStoreHttp 'http://127.0.0.1:4000/api/v1/health') -and (Test-EStoreHttp 'http://127.0.0.1:4000/api/v1/health/ready')) {
    Add-PidUnavailableServiceState -Name backend -Port 4000
    Write-Warning 'Reusing the healthy EStore backend, but Windows did not expose its PID to this shell. Stop-Dev will not terminate it without verified ownership.'
  } else {
    if (Test-EStoreTcpPort -Port 4000) {
      throw 'Port 4000 is occupied, but the listener is not a verified healthy EStore backend.'
    }
    Rotate-EStoreLog -Path $paths.BackendOutLog
    Rotate-EStoreLog -Path $paths.BackendErrorLog
    $tsx = Join-Path $paths.Backend 'node_modules\tsx\dist\cli.mjs'
    $server = Join-Path $paths.Backend 'src\server.ts'
    $oldMongoUri = $env:MONGODB_URI
    $oldShopDomain = $env:SHOP_BASE_DOMAIN
    $oldPort = $env:PORT
    try {
      $env:MONGODB_URI = $paths.MongoUri
      $env:SHOP_BASE_DOMAIN = 'localhost'
      $env:PORT = '4000'
      $backendProcess = Start-Process -FilePath $paths.NodeExe -ArgumentList "`"$tsx`" watch `"$server`"" -WorkingDirectory $paths.Backend -WindowStyle Hidden -PassThru -RedirectStandardOutput $paths.BackendOutLog -RedirectStandardError $paths.BackendErrorLog
    } finally {
      $env:MONGODB_URI = $oldMongoUri
      $env:SHOP_BASE_DOMAIN = $oldShopDomain
      $env:PORT = $oldPort
    }
    $startedThisRun.Add('backend')
    Add-ServiceState -Name backend -RootPid $backendProcess.Id -ListenerPid $backendProcess.Id -Port 4000 -StartedByScript $true
    if (-not (Wait-EStoreCondition -TimeoutSeconds $BackendTimeoutSeconds -Description 'backend health and readiness' -Condition {
      (Test-EStoreHttp 'http://127.0.0.1:4000/api/v1/health') -and (Test-EStoreHttp 'http://127.0.0.1:4000/api/v1/health/ready')
    })) {
      throw "Backend did not become ready. See $($paths.BackendErrorLog)."
    }
    $listener = Get-EStorePortOwnerPid -Port 4000
    Add-ServiceState -Name backend -RootPid $backendProcess.Id -ListenerPid $listener -Port 4000 -StartedByScript $true
    Write-Host "Started EStore backend (watcher PID $($backendProcess.Id), listener PID $listener)." -ForegroundColor Green
  }

  # Frontend
  $frontendPid = Get-EStorePortOwnerPid -Port 5173
  if ($frontendPid) {
    $frontendInfo = Get-EStoreProcessInfo -ProcessId $frontendPid
    if (-not (Test-EStoreHttp 'http://127.0.0.1:5173/platform/login') -or -not (Test-EStoreProcessKind -ProcessInfo $frontendInfo -Kind frontend -Paths $paths)) {
      throw "Port 5173 is occupied by an unrelated or unhealthy process (PID $frontendPid)."
    }
    $rootPid = Get-EStoreServiceRootPid -ListenerProcessId $frontendPid -Kind frontend -Paths $paths
    Add-ServiceState -Name frontend -RootPid $rootPid -ListenerPid $frontendPid -Port 5173 -StartedByScript $false
    Write-Host "Reusing healthy EStore frontend (PID $frontendPid)." -ForegroundColor Green
  } elseif ((Test-EStoreTcpPort -Port 5173) -and (Test-EStoreFrontendIdentity)) {
    Add-PidUnavailableServiceState -Name frontend -Port 5173
    Write-Warning 'Reusing the healthy EStore frontend, but Windows did not expose its PID to this shell. Stop-Dev will not terminate it without verified ownership.'
  } else {
    if (Test-EStoreTcpPort -Port 5173) {
      throw 'Port 5173 is occupied, but the listener is not a verified EStore frontend.'
    }
    Rotate-EStoreLog -Path $paths.FrontendOutLog
    Rotate-EStoreLog -Path $paths.FrontendErrorLog
    $vite = Join-Path $paths.Frontend 'node_modules\vite\bin\vite.js'
    $frontendProcess = Start-Process -FilePath $paths.NodeExe -ArgumentList "`"$vite`" --host 0.0.0.0 --port 5173 --strictPort" -WorkingDirectory $paths.Frontend -WindowStyle Hidden -PassThru -RedirectStandardOutput $paths.FrontendOutLog -RedirectStandardError $paths.FrontendErrorLog
    $startedThisRun.Add('frontend')
    Add-ServiceState -Name frontend -RootPid $frontendProcess.Id -ListenerPid $frontendProcess.Id -Port 5173 -StartedByScript $true
    if (-not (Wait-EStoreCondition -TimeoutSeconds $FrontendTimeoutSeconds -Description 'frontend HTTP availability' -Condition { Test-EStoreHttp 'http://127.0.0.1:5173/platform/login' })) {
      throw "Frontend did not become available. See $($paths.FrontendErrorLog)."
    }
    $listener = Get-EStorePortOwnerPid -Port 5173
    Add-ServiceState -Name frontend -RootPid $frontendProcess.Id -ListenerPid $listener -Port 5173 -StartedByScript $true
    Write-Host "Started EStore frontend (PID $listener)." -ForegroundColor Green
  }

  Write-Host ''
  Write-Host 'EStore development services are ready:' -ForegroundColor Cyan
  Get-EStoreUrls | ForEach-Object { Write-Host "  $_" }
} catch {
  Write-Host "Startup failed: $($_.Exception.Message)" -ForegroundColor Red
  Write-Warning 'Startup failed. Rolling back only services started by this invocation.'
  if ($startedThisRun.Contains('frontend') -and $state.services.ContainsKey('frontend')) {
    Stop-EStoreProcessTree -RootProcessId ([int]$state.services.frontend.rootPid) -Kind frontend -Paths $paths
    $state.services.Remove('frontend')
  }
  if ($startedThisRun.Contains('backend') -and $state.services.ContainsKey('backend')) {
    Stop-EStoreProcessTree -RootProcessId ([int]$state.services.backend.rootPid) -Kind backend -Paths $paths
    $state.services.Remove('backend')
  }
  if ($startedThisRun.Contains('mongo') -and $state.services.ContainsKey('mongo')) {
    if (Get-EStorePortOwnerPid -Port 27017) { [void](Invoke-EStoreMongoShutdown -Paths $paths) }
    $state.services.Remove('mongo')
  }
  Save-EStoreDevState -Paths $paths -State $state
  exit 1
}
