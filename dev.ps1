<#
.SYNOPSIS
Local development command runner for IC Roster Lab.

.DESCRIPTION
Supports:
  stack-up   Start the deployment container in the background.
  local-up   Prepare/build and run the development server in the foreground.
  build      Export dashboard data and build the dashboard UI bundle.
  test       Run Python and Node.js test suites.
  help       Show this help message.

.EXAMPLE
  .\dev stack-up
  .\dev stack-up -Install
  .\dev stack-up -NoBuild
  .\dev test
#>
[CmdletBinding()]
param(
    [Parameter(Position = 0)]
    [string]$Command = "help",

    [switch]$Install,
    [switch]$Build,
    [switch]$NoBuild
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path

function Show-Usage {
    Write-Host @"
Usage: .\dev <command> [options]

Commands:
  up / stop / down / restart / status / logs   Control the deployment container
  container-build Build the deployment image
  stack-up   Start the deployment container on port 4176 (-Install rebuilds the image)
  stack-down Stop/remove the container; preserve data
  stack-status Show container status
  stack-logs Show recent container logs
  stack-restart Restart the container/app
  local-up   Build and start the development server in the foreground
  build      Export validated dashboard data and build the dashboard UI
  test       Run Python (unittest) and dashboard (node --test) test suites
  help       Show this help message

Options for stack-up:
  -Build     Rebuild the deployment image (also supported by up)
  -Install   Rebuild the deployment image
  -NoBuild   Require an existing deployment image

Options for local-up:
  -Install   Reinstall dashboard dependencies
  -NoBuild   Skip rebuilding the development UI
"@
}

function Invoke-Container {
    param([string]$Action)
    if(($Build -or $Install) -and $NoBuild){throw 'Choose either -Build/-Install or -NoBuild.'}
    $dockerDir=Join-Path $env:ProgramFiles 'Docker/Docker/resources/bin'
    if(Test-Path (Join-Path $dockerDir 'docker.exe')){$env:PATH="$dockerDir;$env:PATH"}
    if(-not(Get-Command docker -ErrorAction SilentlyContinue)){throw 'Docker Desktop is not installed or docker is not on PATH.'}
    & docker info --format '{{.ServerVersion}}' *> $null
    if($LASTEXITCODE -ne 0){throw 'Docker engine is unavailable. Start Docker Desktop and try again.'}
    $arguments=@('compose')
    switch($Action){
        'up' {
            $arguments+=@('up','-d','--wait','--wait-timeout','90')
            if($Build -or $Install){$arguments+='--build'}
            if($NoBuild){$arguments+='--no-build'}
        }
        'down' {$arguments+='down'}
        'stop' {$arguments+='stop'}
        'restart' {$arguments+=@('restart','rosterlab')}
        'status' {$arguments+='ps'}
        'logs' {$arguments+=@('logs','--tail','100','rosterlab')}
        'build' {$arguments+='build'}
    }
    & docker @arguments
    if($LASTEXITCODE -ne 0){throw "Container command failed (exit $LASTEXITCODE)."}
    if($Action -in @('up','restart')){Write-Host 'IC Roster Lab: http://127.0.0.1:4176/'}
}

function Resolve-Executable {
    param(
        [Parameter(Mandatory = $true)]
        [string]$Name,

        [string[]]$ExtraDirs = @()
    )

    $cmd = Get-Command $Name -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($cmd) {
        return $cmd.Source
    }

    foreach ($dir in $ExtraDirs) {
        if (-not $dir -or -not (Test-Path $dir)) { continue }
        foreach ($ext in @(".cmd", ".exe", "")) {
            $candidate = Join-Path $dir "$Name$ext"
            if (Test-Path $candidate) {
                if ($env:PATH -notlike "*$dir*") {
                    $env:PATH = "$dir;$env:PATH"
                }
                return $candidate
            }
        }
    }

    return $null
}

function Ensure-NodeTools {
    $nodeDirs = @(
        "C:\Program Files\nodejs",
        "C:\Program Files (x86)\nodejs",
        (Join-Path $env:LOCALAPPDATA "Programs\nodejs"),
        (Join-Path $env:LOCALAPPDATA "pnpm"),
        (Join-Path $env:USERPROFILE ".volta\bin"),
        (Join-Path $env:USERPROFILE "scoop\shims")
    )

    $npmPath = Resolve-Executable -Name "npm" -ExtraDirs $nodeDirs
    if (-not $npmPath) {
        Write-Error "Node.js / npm was not found on PATH or in standard Windows install directories. Install Node.js 24 (e.g. 'winget install OpenJS.NodeJS.LTS' or from https://nodejs.org/) and open a new terminal, or run ./dev stack-up inside the Dev Container / WSL."
        exit 1
    }
    return $npmPath
}

function Invoke-Checked {
    param(
        [Parameter(Mandatory = $true)]
        [string]$FilePath,

        [Parameter(Mandatory = $true)]
        [string[]]$Arguments
    )

    if (-not (Get-Command $FilePath -ErrorAction SilentlyContinue)) {
        Write-Error "Required tool '$FilePath' was not found on PATH."
        exit 1
    }

    & $FilePath @Arguments
    if ($LASTEXITCODE -ne 0) {
        Write-Error "Command failed ($LASTEXITCODE): $FilePath $($Arguments -join ' ')"
        exit $LASTEXITCODE
    }
}

function Invoke-ExportAndBuild {
    param(
        [switch]$ForceInstall,
        [switch]$SkipBuild
    )

    $privateDir = Join-Path $RepoRoot "private"
    $projectFile = Join-Path $privateDir "project.json"
    $exampleProject = Join-Path $RepoRoot "examples/project.json"
    $nodeModules = Join-Path $RepoRoot "dashboard/node_modules"

    New-Item -ItemType Directory -Force -Path $privateDir | Out-Null
    if (-not (Test-Path $projectFile)) {
        Copy-Item $exampleProject $projectFile
        Write-Host "Initialized private/project.json from examples/project.json"
    }

    Invoke-Checked -FilePath "python" -Arguments @("scripts/export_dashboard.py")
    Ensure-NodeTools | Out-Null

    if ($ForceInstall -or -not (Test-Path $nodeModules)) {
        Invoke-Checked -FilePath "npm" -Arguments @("--prefix", "dashboard", "install")
    }

    if (-not $SkipBuild) {
        Invoke-Checked -FilePath "npm" -Arguments @("--prefix", "dashboard", "run", "build:ui")
    }
}

Push-Location $RepoRoot
try {
    switch ($Command.ToLowerInvariant()) {
        "stack-up" {
            Invoke-Container up
        }
        "up" { Invoke-Container up }
        "stop" { Invoke-Container stop }
        "down" { Invoke-Container down }
        "restart" { Invoke-Container restart }
        "status" { Invoke-Container status }
        "logs" { Invoke-Container logs }
        "container-build" { Invoke-Container build }
        "stack-down" { Invoke-Container down }
        "stack-stop" { Invoke-Container stop }
        "stack-status" { Invoke-Container status }
        "stack-logs" { Invoke-Container logs }
        "stack-restart" { Invoke-Container restart }
        "local-up" {
            Invoke-ExportAndBuild -ForceInstall:$Install -SkipBuild:$NoBuild
            Invoke-Checked -FilePath "npm" -Arguments @("--prefix", "dashboard", "run", "start:local")
        }
        "build" {
            Invoke-ExportAndBuild -ForceInstall:$Install
        }
        "test" {
            Invoke-Checked -FilePath "python" -Arguments @("-m", "unittest", "discover", "-s", "tests")
            Ensure-NodeTools | Out-Null
            Invoke-Checked -FilePath "npm" -Arguments @("--prefix", "dashboard", "test")
        }
        "help" {
            Show-Usage
        }
        "-h" {
            Show-Usage
        }
        "--help" {
            Show-Usage
        }
        default {
            Write-Error "Unknown command: $Command"
            Show-Usage
            exit 1
        }
    }
}
finally {
    Pop-Location
}
