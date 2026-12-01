Set-StrictMode -Version Latest

function Get-EStoreDevPaths {
  param([Parameter(Mandatory)][string]$ScriptsDirectory)

  $projectRoot = (Resolve-Path -LiteralPath (Split-Path -Parent $ScriptsDirectory)).Path
  $backend = Join-Path $projectRoot 'backend'
  $frontend = Join-Path $projectRoot 'frontend'
  $runtime = Join-Path $backend '.cache\dev-runtime'
  [pscustomobject]@{
    ProjectRoot = $projectRoot
    Backend = $backend
    Frontend = $frontend
    Runtime = $runtime
    StateFile = Join-Path $runtime 'processes.json'
    MongoExe = Join-Path $backend '.cache\mongodb-binaries\mongod-x64-win32-7.0.24.exe'
    MongoData = Join-Path $backend '.cache\local-demo-mongodb'
    MongoLog = Join-Path $runtime 'mongod.log'
    BackendOutLog = Join-Path $runtime 'backend.out.log'
    BackendErrorLog = Join-Path $runtime 'backend.error.log'
    FrontendOutLog = Join-Path $runtime 'frontend.out.log'
    FrontendErrorLog = Join-Path $runtime 'frontend.error.log'
    NodeExe = (Get-Command node.exe -ErrorAction Stop).Source
    MongoUri = 'mongodb://127.0.0.1:27017/estore_local_demo?replicaSet=rs0'
  }
}

function Initialize-EStoreRuntime {
  param([Parameter(Mandatory)]$Paths)
  New-Item -ItemType Directory -Path $Paths.Runtime -Force | Out-Null
}

function Rotate-EStoreLog {
  param(
    [Parameter(Mandatory)][string]$Path,
    [long]$MaximumBytes = 5MB,
    [int]$RetainedFiles = 2
  )
  if (-not (Test-Path -LiteralPath $Path)) { return }
  if ((Get-Item -LiteralPath $Path).Length -lt $MaximumBytes) { return }
  for ($index = $RetainedFiles; $index -ge 1; $index--) {
    $source = if ($index -eq 1) { $Path } else { "$Path.$($index - 1)" }
    $destination = "$Path.$index"
    if (Test-Path -LiteralPath $destination) { Remove-Item -LiteralPath $destination -Force }
    if (Test-Path -LiteralPath $source) { Move-Item -LiteralPath $source -Destination $destination }
  }
}

function Get-EStorePortOwnerPid {
  param([Parameter(Mandatory)][int]$Port)
  try {
    $connection = Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction Stop | Select-Object -First 1
    if ($connection) { return [int]$connection.OwningProcess }
  } catch { }

  $match = netstat -ano -p tcp | Select-String -Pattern "^\s*TCP\s+\S+:$Port\s+\S+\s+LISTENING\s+(\d+)\s*$" | Select-Object -First 1
  if ($match -and $match.Matches.Count -gt 0) { return [int]$match.Matches[0].Groups[1].Value }
  return $null
}

function Test-EStoreTcpPort {
  param([Parameter(Mandatory)][int]$Port, [int]$TimeoutMilliseconds = 750)
  $client = New-Object Net.Sockets.TcpClient
  try {
    $task = $client.ConnectAsync('127.0.0.1', $Port)
    if (-not $task.Wait($TimeoutMilliseconds)) { return $false }
    return $client.Connected
  } catch { return $false }
  finally { $client.Dispose() }
}

function Test-EStoreFrontendIdentity {
  try {
    $response = Invoke-WebRequest -Uri 'http://127.0.0.1:5173/platform/login' -UseBasicParsing -TimeoutSec 3 -ErrorAction Stop
    return $response.StatusCode -eq 200 -and $response.Content -match '<title>EStore Website</title>'
  } catch { return $false }
}

function Get-EStoreProcessInfo {
  param([Parameter(Mandatory)][int]$ProcessId)
  try {
    $process = Get-CimInstance Win32_Process -Filter "ProcessId = $ProcessId" -ErrorAction Stop
    if (-not $process) { return $null }
    $owner = $null
    try {
      $ownerResult = Invoke-CimMethod -InputObject $process -MethodName GetOwner -ErrorAction Stop
      if ($ownerResult.ReturnValue -eq 0) { $owner = "$($ownerResult.Domain)\$($ownerResult.User)" }
    } catch { }
    return [pscustomobject]@{
      ProcessId = [int]$process.ProcessId
      ParentProcessId = [int]$process.ParentProcessId
      Name = [string]$process.Name
      ExecutablePath = [string]$process.ExecutablePath
      CommandLine = [string]$process.CommandLine
      Owner = $owner
    }
  } catch {
    try {
      $process = Get-Process -Id $ProcessId -ErrorAction Stop
      return [pscustomobject]@{
        ProcessId = [int]$process.Id
        ParentProcessId = 0
        Name = [string]$process.ProcessName
        ExecutablePath = [string]$process.Path
        CommandLine = ''
        Owner = $null
      }
    } catch { return $null }
  }
}

function Test-EStoreProcessKind {
  param(
    [Parameter(Mandatory)]$ProcessInfo,
    [Parameter(Mandatory)][ValidateSet('mongo','backend','frontend')][string]$Kind,
    [Parameter(Mandatory)]$Paths
  )
  if (-not $ProcessInfo) { return $false }
  $command = [string]$ProcessInfo.CommandLine
  $executable = [string]$ProcessInfo.ExecutablePath
  switch ($Kind) {
    'mongo' {
      $expectedExe = [IO.Path]::GetFullPath($Paths.MongoExe)
      $exeMatches = $executable -and ([IO.Path]::GetFullPath($executable) -eq $expectedExe)
      $dataMatches = $command -match [regex]::Escape($Paths.MongoData) -or $command -match '(?i)\.\\\.cache\\local-demo-mongodb(?:\s|"|$)'
      $commandMatches = $dataMatches -and $command -match '(?i)--replSet\s+rs0'
      return $exeMatches -and $commandMatches
    }
    'backend' {
      return $command -match '(?i)(tsx|server\.ts)' -and (
        $command -match [regex]::Escape($Paths.Backend) -or $command -match '(?i)src[\\/]server\.ts'
      )
    }
    'frontend' {
      return $command -match '(?i)(vite|npm(?:\.cmd)?\s+run\s+dev)' -and (
        $command -match [regex]::Escape($Paths.Frontend) -or $command -match '(?i)node_modules[\\/]vite'
      )
    }
  }
}

function Test-EStoreHttp {
  param([Parameter(Mandatory)][string]$Uri, [int]$TimeoutSeconds = 3)
  try {
    $response = Invoke-WebRequest -Uri $Uri -UseBasicParsing -TimeoutSec $TimeoutSeconds -ErrorAction Stop
    return $response.StatusCode -eq 200
  } catch { return $false }
}

function Test-EStoreMongoPrimary {
  param([Parameter(Mandatory)]$Paths)
  $script = @'
const mongoose = require('mongoose');
const uri = process.argv[1];
(async () => {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 2500 });
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  await mongoose.disconnect();
  process.exit(hello.isWritablePrimary ? 0 : 2);
})().catch(() => process.exit(1));
'@
  Push-Location $Paths.Backend
  try {
    & $Paths.NodeExe -e $script $Paths.MongoUri 2>$null | Out-Null
    return $LASTEXITCODE -eq 0
  } finally { Pop-Location }
}

function Invoke-EStoreMongoShutdown {
  param([Parameter(Mandatory)]$Paths)
  $script = @'
const mongoose = require('mongoose');
const uri = process.argv[1];
(async () => {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 3000 });
  try { await mongoose.connection.db.admin().command({ shutdown: 1, force: false }); }
  catch (error) {
    if (!/closed|connection|socket|topology|ECONNRESET|reset by peer/i.test(String(error?.message))) throw error;
  }
  process.exit(0);
})().catch((error) => { console.error(error.message); process.exit(1); });
'@
  Push-Location $Paths.Backend
  try {
    & $Paths.NodeExe -e $script $Paths.MongoUri | Out-Null
    return $LASTEXITCODE -eq 0
  } finally { Pop-Location }
}

function Wait-EStoreCondition {
  param(
    [Parameter(Mandatory)][scriptblock]$Condition,
    [Parameter(Mandatory)][int]$TimeoutSeconds,
    [string]$Description = 'condition'
  )
  $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
  do {
    if (& $Condition) { return $true }
    Start-Sleep -Milliseconds 500
  } while ((Get-Date) -lt $deadline)
  Write-Warning "Timed out waiting for $Description after $TimeoutSeconds seconds."
  return $false
}

function ConvertTo-EStoreHashtable {
  param($InputObject)
  if ($null -eq $InputObject) { return $null }
  if ($InputObject -is [System.Collections.IDictionary]) {
    $result = @{}
    foreach ($key in $InputObject.Keys) {
      $result[$key] = ConvertTo-EStoreHashtable -InputObject $InputObject[$key]
    }
    return $result
  }
  if ($InputObject -is [pscustomobject]) {
    $result = @{}
    foreach ($property in $InputObject.PSObject.Properties) {
      $result[$property.Name] = ConvertTo-EStoreHashtable -InputObject $property.Value
    }
    return $result
  }
  if ($InputObject -is [System.Collections.IEnumerable] -and $InputObject -isnot [string]) {
    return @($InputObject | ForEach-Object { ConvertTo-EStoreHashtable -InputObject $_ })
  }
  return $InputObject
}

function Read-EStoreDevState {
  param([Parameter(Mandatory)]$Paths)
  if (-not (Test-Path -LiteralPath $Paths.StateFile)) {
    return @{ version = 1; projectRoot = $Paths.ProjectRoot; services = @{} }
  }
  try {
    $parsed = Get-Content -LiteralPath $Paths.StateFile -Raw | ConvertFrom-Json
    $value = ConvertTo-EStoreHashtable -InputObject $parsed
    if ($value.projectRoot -ne $Paths.ProjectRoot) { throw 'State belongs to a different project root.' }
    return $value
  } catch {
    throw "Development process state is invalid: $($_.Exception.Message)"
  }
}

function Save-EStoreDevState {
  param([Parameter(Mandatory)]$Paths, [Parameter(Mandatory)][hashtable]$State)
  Initialize-EStoreRuntime -Paths $Paths
  $temporary = "$($Paths.StateFile).tmp"
  $State | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $temporary -Encoding utf8
  Move-Item -LiteralPath $temporary -Destination $Paths.StateFile -Force
}

function Get-EStoreProcessTreeIds {
  param([Parameter(Mandatory)][int]$RootProcessId)
  $all = @()
  try { $all = @(Get-CimInstance Win32_Process -ErrorAction Stop) } catch { return @($RootProcessId) }
  $result = New-Object System.Collections.Generic.List[int]
  $queue = New-Object System.Collections.Generic.Queue[int]
  $queue.Enqueue($RootProcessId)
  while ($queue.Count -gt 0) {
    $current = $queue.Dequeue()
    if (-not $result.Contains($current)) { $result.Add($current) }
    foreach ($child in $all | Where-Object { [int]$_.ParentProcessId -eq $current }) {
      $queue.Enqueue([int]$child.ProcessId)
    }
  }
  return @($result)
}

function Stop-EStoreProcessTree {
  param(
    [Parameter(Mandatory)][int]$RootProcessId,
    [Parameter(Mandatory)][ValidateSet('backend','frontend')][string]$Kind,
    [Parameter(Mandatory)]$Paths,
    [int]$Port
  )
  $root = Get-EStoreProcessInfo -ProcessId $RootProcessId
  if (-not $root) { return }
  if (-not (Test-EStoreProcessKind -ProcessInfo $root -Kind $Kind -Paths $Paths)) {
    $listenerPid = if ($Port) { Get-EStorePortOwnerPid -Port $Port } else { $null }
    $listener = if ($listenerPid) { Get-EStoreProcessInfo -ProcessId $listenerPid } else { $null }
    if (-not $listener -or -not (Test-EStoreProcessKind -ProcessInfo $listener -Kind $Kind -Paths $Paths)) {
      throw "Refusing to stop PID $RootProcessId because it no longer matches the tracked $Kind process and no verified live listener was found."
    }
    $RootProcessId = $listenerPid
    $root = $listener
  }

  $tree = @(Get-EStoreProcessTreeIds -RootProcessId $RootProcessId)
  Stop-Process -Id $RootProcessId -ErrorAction SilentlyContinue
  Start-Sleep -Milliseconds 800
  foreach ($processId in $tree | Where-Object { $_ -ne $RootProcessId }) {
    Stop-Process -Id $processId -ErrorAction SilentlyContinue
  }
}

function Get-EStoreServiceRootPid {
  param(
    [Parameter(Mandatory)][int]$ListenerProcessId,
    [Parameter(Mandatory)][ValidateSet('backend','frontend')][string]$Kind,
    [Parameter(Mandatory)]$Paths
  )
  $current = Get-EStoreProcessInfo -ProcessId $ListenerProcessId
  if (-not $current) { return $ListenerProcessId }
  $root = $current.ProcessId
  while ($current.ParentProcessId -gt 0) {
    $parent = Get-EStoreProcessInfo -ProcessId $current.ParentProcessId
    if (-not $parent) { break }
    if ($parent.Name -notmatch '(?i)^(node|node\.exe|npm|npm\.cmd|cmd|cmd\.exe)$') { break }
    if ($parent.CommandLine -notmatch '(?i)(tsx|vite|npm(?:\.cmd)?\s+run\s+dev|server\.ts)') { break }
    $root = $parent.ProcessId
    $current = $parent
  }
  return [int]$root
}

function Get-EStoreUrls {
  @(
    'Platform:              http://localhost:5173/platform/login',
    'Demo storefront:       http://demo-store.localhost:5173/',
    'Shop Admin:            http://demo-store.localhost:5173/admin/login',
    'Customer login:        http://demo-store.localhost:5173/login',
    'Customer registration: http://demo-store.localhost:5173/register',
    'Backend health:        http://127.0.0.1:4000/api/v1/health',
    'Backend readiness:     http://127.0.0.1:4000/api/v1/health/ready'
  )
}
