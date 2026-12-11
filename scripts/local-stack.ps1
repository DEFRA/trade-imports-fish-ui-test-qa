<#
  Starts, stops or reports on the local FIS stack used for local test runs:
  the backend and Mongo in Docker, and the importer front end on port 3000.

  The script keeps its own copies of the backend and front-end repositories
  (by default in %LOCALAPPDATA%\fis-local-stack), so it never changes your own clones.

  npm run local:start
  npm run local:start -- -FrontendBranch feature/FISB-222-review-and-change-commodity-details
  npm run local:status
  npm run local:stop
#>
[CmdletBinding()]
param(
  [Parameter(Position = 0)]
  [ValidateSet('start', 'stop', 'status')]
  [string]$Action = 'status',
  [string]$BackendBranch = 'main',
  [string]$FrontendBranch = 'main'
)

$ErrorActionPreference = 'Stop'

$StackDir = if ($env:FIS_LOCAL_STACK_DIR) { $env:FIS_LOCAL_STACK_DIR } else { Join-Path $env:LOCALAPPDATA 'fis-local-stack' }
$ComposeProject = 'fis-local'
$BackendRepo = 'trade-imports-fish-be'
$FrontendRepo = 'trade-imports-fish-importer-fe'
$BackendDir = Join-Path $StackDir $BackendRepo
$FrontendDir = Join-Path $StackDir $FrontendRepo
$FrontendPidFile = Join-Path $StackDir 'frontend.pid'
$FrontendLog = Join-Path $StackDir 'frontend.log'
$FrontendErrorLog = Join-Path $StackDir 'frontend-error.log'
$DockerLog = Join-Path $StackDir 'docker.log'
$BackendUrl = 'http://localhost:8085/health'
$FrontendUrl = 'http://localhost:3000/health'
$StackPorts = @(4566, 8085, 27017)

function Write-Step($message) { Write-Host "`n> $message" -ForegroundColor Cyan }
function Write-Ok($message) { Write-Host "  OK  $message" -ForegroundColor Green }
function Write-Note($message) { Write-Host "  $message" -ForegroundColor Yellow }
function Stop-WithError($message) {
  Write-Host "`n  ERROR  $message`n" -ForegroundColor Red
  exit 1
}

# Native commands write progress to stderr, which Windows PowerShell 5.1 turns into
# terminating errors under 'Stop'. Run them under 'Continue' and check the exit code.
function Invoke-Native {
  param([scriptblock]$Command, [string]$FailureMessage)
  $previous = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try { & $Command } finally { $ErrorActionPreference = $previous }
  if ($FailureMessage -and $LASTEXITCODE -ne 0) { Stop-WithError $FailureMessage }
}

function Test-Url($url) {
  try { return (Invoke-WebRequest $url -UseBasicParsing -TimeoutSec 5).StatusCode -eq 200 } catch { return $false }
}

function Wait-ForUrl($url, $timeoutSeconds) {
  $deadline = (Get-Date).AddSeconds($timeoutSeconds)
  while ((Get-Date) -lt $deadline) {
    if (Test-Url $url) { return $true }
    Start-Sleep -Seconds 3
  }
  return $false
}

function Test-DockerEngine {
  Invoke-Native { docker info --format '{{.ServerVersion}}' *> $null }
  return $LASTEXITCODE -eq 0
}

function Start-DockerEngine {
  if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    Stop-WithError 'Docker is not installed. Install Docker Desktop (https://www.docker.com/products/docker-desktop/), open it once to finish setup, then run this again.'
  }
  if (Test-DockerEngine) { Write-Ok 'Docker is running'; return }

  $desktop = Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe'
  if (-not (Test-Path $desktop)) { Stop-WithError 'Docker is not running. Open Docker Desktop, wait until it says "Engine running", then run this again.' }
  Write-Note 'Opening Docker Desktop (this can take a minute)...'
  Start-Process $desktop | Out-Null
  $deadline = (Get-Date).AddMinutes(3)
  while ((Get-Date) -lt $deadline) {
    Start-Sleep -Seconds 5
    if (Test-DockerEngine) { Write-Ok 'Docker is running'; return }
  }
  Stop-WithError 'Docker Desktop did not start within 3 minutes. Open it, wait until it says "Engine running", then run this again.'
}

function Sync-Repo($repo, $dir, $branch) {
  if (-not (Test-Path (Join-Path $dir '.git'))) {
    Write-Note "Downloading $repo (first run only)..."
    # Keep Linux line endings: the backend's shell scripts run inside Linux containers.
    Invoke-Native { git clone --quiet -c core.autocrlf=false "https://github.com/DEFRA/$repo.git" $dir } "Could not download $repo from GitHub."
  }
  Invoke-Native { git -C $dir fetch --quiet origin $branch } "Branch '$branch' was not found in $repo."
  Invoke-Native { git -C $dir checkout --quiet --force --detach FETCH_HEAD } "Could not switch $repo to '$branch'."
  $commit = (git -C $dir log -1 --format='%h %s').Trim()
  Write-Ok "$repo on $branch ($commit)"
}

function Get-OtherContainersOnStackPorts {
  $rows = Invoke-Native { docker ps --format '{{.Names}}|{{.Ports}}|{{.Labels}}' }
  foreach ($row in @($rows)) {
    if (-not $row) { continue }
    $name, $ports, $labels = $row -split '\|', 3
    if ($labels -match "(^|,)com\.docker\.compose\.project=$ComposeProject(,|$)") { continue }
    foreach ($port in $StackPorts) {
      if ($ports -match ":$port->") { $name; break }
    }
  }
}

function Start-Backend {
  $others = @(Get-OtherContainersOnStackPorts)
  if ($others.Count -gt 0) {
    Write-Note "Stopping other containers using the same ports: $($others -join ', ')"
    Invoke-Native { docker stop $others *> $null } 'Could not stop the other containers. Stop them in Docker Desktop, then run this again.'
  }
  Write-Note 'Starting the backend and Mongo (the first run builds the backend and can take several minutes)...'
  $composeFile = Join-Path $BackendDir 'compose.yml'
  Invoke-Native { docker compose -p $ComposeProject -f $composeFile up -d --build --quiet-pull *> $DockerLog }
  if ($LASTEXITCODE -ne 0) {
    Get-Content $DockerLog -Tail 15 | Out-Host
    Stop-WithError "Docker could not start the backend. The full output is in $DockerLog."
  }
  if (-not (Wait-ForUrl $BackendUrl 300)) {
    Stop-WithError "The backend did not respond on $BackendUrl. Check its logs in Docker Desktop (container '$ComposeProject-$BackendRepo-1')."
  }
  Write-Ok 'Backend is running on http://localhost:8085 and Mongo on localhost:27017'
}

function Get-FrontendProcess {
  if (-not (Test-Path $FrontendPidFile)) { return $null }
  # The PID file holds the PID and the process start time, so a reused PID
  # belonging to some other program is never mistaken for the front end.
  $processId, $startTime = (Get-Content $FrontendPidFile -Raw).Trim() -split ' ', 2
  $process = Get-Process -Id ([int]$processId) -ErrorAction SilentlyContinue
  if ($process -and $process.ProcessName -eq 'node' -and "$($process.StartTime.ToFileTimeUtc())" -eq $startTime) {
    return $process
  }
  return $null
}

function Stop-Frontend {
  $process = Get-FrontendProcess
  if ($process) {
    Stop-Process -Id $process.Id -Force
    Write-Ok 'Importer front end stopped'
  }
  Remove-Item $FrontendPidFile -ErrorAction SilentlyContinue
}

function Get-Port3000Owner {
  $listener = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
  if (-not $listener) { return $null }
  return Get-Process -Id $listener.OwningProcess -ErrorAction SilentlyContinue
}

function Start-Frontend {
  Stop-Frontend
  $owner = Get-Port3000Owner
  if ($owner) {
    Stop-WithError "Port 3000 is already used by another program ($($owner.ProcessName), process $($owner.Id)). Close it, then run this again."
  }

  $required = ((Get-Content (Join-Path $FrontendDir '.nvmrc') -Raw).Trim() -replace '^v', '').Split('.')[0]
  $installed = ((node --version) -replace '^v', '').Split('.')[0]
  if ([int]$installed -lt [int]$required) {
    Stop-WithError "The importer front end needs Node.js $required or later; you have $(node --version). Install it from https://nodejs.org, then run this again."
  }

  # Reinstall and rebuild only when the dependencies or the code have changed.
  $lockHash = (Get-FileHash (Join-Path $FrontendDir 'package-lock.json')).Hash
  $commit = (git -C $FrontendDir rev-parse HEAD).Trim()
  $stampFile = Join-Path $StackDir 'frontend.stamp'
  $stamp = if (Test-Path $stampFile) { (Get-Content $stampFile -Raw).Trim() } else { '' }
  $installedLock = ($stamp -split ' ')[0]

  Push-Location $FrontendDir
  try {
    if (-not (Test-Path (Join-Path $FrontendDir 'node_modules')) -or $installedLock -ne $lockHash) {
      Write-Note 'Installing front-end dependencies...'
      Invoke-Native { npm ci --no-audit --no-fund --loglevel=error } 'Could not install the front-end dependencies.'
    }
    if ($stamp -ne "$lockHash $commit") {
      Write-Note 'Building the front end...'
      Invoke-Native { npm run build:frontend --silent *> $null } 'Could not build the front end.'
    }
  } finally { Pop-Location }
  Set-Content $stampFile "$lockHash $commit"

  $env:ENVIRONMENT = 'local'
  $env:TEST_USER_SIGN_IN_ENABLED = 'true'
  $env:SESSION_CACHE_ENGINE = 'memory'
  $env:SESSION_COOKIE_SECURE = 'false'
  # Started through cmd without redirection so the front end doesn't inherit this script's
  # output handles; otherwise a caller that captures the output (e.g. Copilot) waits forever.
  $command = "node ./src > `"$FrontendLog`" 2> `"$FrontendErrorLog`""
  Start-Process cmd -ArgumentList '/c', $command -WorkingDirectory $FrontendDir -WindowStyle Hidden | Out-Null

  if (-not (Wait-ForUrl $FrontendUrl 90)) {
    Stop-WithError "The importer front end did not start. See $FrontendErrorLog and $FrontendLog."
  }
  $frontend = Get-Port3000Owner
  Set-Content $FrontendPidFile "$($frontend.Id) $($frontend.StartTime.ToFileTimeUtc())"
  Write-Ok 'Importer front end is running on http://localhost:3000'
}

function Show-Status {
  $docker = [bool](Get-Command docker -ErrorAction SilentlyContinue) -and (Test-DockerEngine)
  $mongo = $false
  if ($docker) {
    $running = Invoke-Native { docker ps --format '{{.Ports}}' }
    $mongo = [bool](@($running) -match ':27017->')
  }
  @(
    [pscustomobject]@{ Part = 'Docker'; Running = $docker; Address = '' }
    [pscustomobject]@{ Part = 'Mongo'; Running = $mongo; Address = 'localhost:27017' }
    [pscustomobject]@{ Part = 'Backend'; Running = (Test-Url $BackendUrl); Address = 'http://localhost:8085' }
    [pscustomobject]@{ Part = 'Importer front end'; Running = (Test-Url $FrontendUrl); Address = 'http://localhost:3000' }
  ) | Format-Table -AutoSize | Out-Host
  foreach ($repo in @(@($BackendRepo, $BackendDir), @($FrontendRepo, $FrontendDir))) {
    if (Test-Path (Join-Path $repo[1] '.git')) {
      $commit = (git -C $repo[1] log -1 --format='%h %cd %s' --date=short).Trim()
      Write-Host "  $($repo[0]): $commit"
    }
  }
}

switch ($Action) {
  'start' {
    New-Item -ItemType Directory -Force -Path $StackDir | Out-Null
    Write-Step 'Checking Docker'
    Start-DockerEngine
    Write-Step 'Getting the latest code'
    Sync-Repo $BackendRepo $BackendDir $BackendBranch
    Sync-Repo $FrontendRepo $FrontendDir $FrontendBranch
    Write-Step 'Starting the backend'
    Start-Backend
    Write-Step 'Starting the importer front end'
    Start-Frontend
    Write-Host "`nLocal stack is ready. Run tests with playwright.local.config.js (UI with database checks) or playwright.api.config.js (API).`n" -ForegroundColor Green
  }
  'stop' {
    Write-Step 'Stopping the local stack'
    Stop-Frontend
    $composeFile = Join-Path $BackendDir 'compose.yml'
    if ([bool](Get-Command docker -ErrorAction SilentlyContinue) -and (Test-DockerEngine) -and (Test-Path $composeFile)) {
      Invoke-Native { docker compose -p $ComposeProject -f $composeFile stop *> $null } 'Could not stop the backend containers.'
      Write-Ok 'Backend and Mongo stopped'
    }
  }
  'status' { Show-Status }
}
