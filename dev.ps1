<#
.SYNOPSIS
Local development command runner for IC Roster Lab.

.DESCRIPTION
Supports:
  stack-up   Prepare private/project.json, export data, install/build UI if needed, and start the local server.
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
    [switch]$NoBuild
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path

function Show-Usage {
    Write-Host @"
Usage: .\dev <command> [options]

Commands:
  stack-up   Ensure private/project.json exists, export data, build UI, and start the local server
  build      Export validated dashboard data and build the dashboard UI
  test       Run Python (unittest) and dashboard (node --test) test suites
  help       Show this help message

Options for stack-up:
  -Install   Run 'npm --prefix dashboard install' even if dashboard/node_modules exists
  -NoBuild   Skip 'npm --prefix dashboard run build:ui'
"@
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
