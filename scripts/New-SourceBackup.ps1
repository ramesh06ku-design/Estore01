[CmdletBinding()]
param(
  [string]$ProjectRoot = (Split-Path -Parent $PSScriptRoot),
  [string]$DestinationDirectory = (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
)

$ErrorActionPreference = 'Stop'
$resolvedProject = (Resolve-Path -LiteralPath $ProjectRoot).Path
$resolvedDestination = (Resolve-Path -LiteralPath $DestinationDirectory).Path
$projectName = Split-Path -Leaf $resolvedProject
$projectParent = Split-Path -Parent $resolvedProject
$timestamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$archivePath = Join-Path $resolvedDestination "EStore-Website-source-$timestamp.zip"

$tar = Get-Command tar.exe -ErrorAction Stop
$excludeArguments = @(
  '--exclude=*/node_modules', '--exclude=*/node_modules/*',
  '--exclude=*/dist', '--exclude=*/dist/*',
  '--exclude=*/build', '--exclude=*/build/*',
  '--exclude=*/coverage', '--exclude=*/coverage/*',
  '--exclude=*/.cache', '--exclude=*/.cache/*',
  '--exclude=*/.git', '--exclude=*/.git/*',
  '--exclude=*/.next', '--exclude=*/.next/*',
  '--exclude=*/.vite', '--exclude=*/.vite/*',
  '--exclude=*/.turbo', '--exclude=*/.turbo/*',
  '--exclude=*/.env',
  '--exclude=*/.env.local',
  '--exclude=*/.env.development.local',
  '--exclude=*/.env.production.local',
  '--exclude=*/.env.test.local',
  '--exclude=*credentials*.json',
  '--exclude=*.pem', '--exclude=*.key', '--exclude=*.pfx', '--exclude=*.p12',
  '--exclude=*.log', '--exclude=*.tmp', '--exclude=*.temp'
)

Push-Location $projectParent
try {
  & $tar.Source -a -c -f $archivePath @excludeArguments $projectName
  if ($LASTEXITCODE -ne 0) {
    throw "tar.exe failed with exit code $LASTEXITCODE"
  }
} finally {
  Pop-Location
}

$entries = & $tar.Source -t -f $archivePath
if ($LASTEXITCODE -ne 0) {
  throw 'The created archive could not be listed for verification.'
}

$forbidden = $entries | Where-Object {
  $_ -match '(^|/)(node_modules|dist|build|coverage|\.cache|\.git|\.next|\.vite|\.turbo)(/|$)' -or
  $_ -match '(^|/)\.env($|\.local$|\.(development|production|test)\.local$)' -or
  $_ -match 'credentials.*\.json$|\.(pem|key|pfx|p12|log|tmp|temp)$'
}

if ($forbidden) {
  throw "Archive verification found excluded content: $($forbidden -join ', ')"
}

Get-Item -LiteralPath $archivePath | Select-Object FullName, Length, LastWriteTime
