param(
  [ValidateSet("generate", "settings", "demo", "paths")]
  [string]$Mode = "generate"
)

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$AppHome = Join-Path $env:LOCALAPPDATA "MarketDailyBrief"
$RuntimeRoot = Join-Path $AppHome "runtime"

function Test-NodeVersion {
  param([string]$NodePath)
  if (-not $NodePath -or -not (Test-Path -LiteralPath $NodePath)) { return $false }
  try {
    $version = & $NodePath --version
    $major = [int](($version -replace '^v', '').Split('.')[0])
    return $major -ge 22
  } catch {
    return $false
  }
}

function Find-UsableNode {
  $command = Get-Command node.exe -ErrorAction SilentlyContinue
  if ($command -and (Test-NodeVersion $command.Source)) { return $command.Source }
  if (Test-Path -LiteralPath $RuntimeRoot) {
    $local = Get-ChildItem -LiteralPath $RuntimeRoot -Recurse -Filter node.exe -File -ErrorAction SilentlyContinue |
      Sort-Object FullName -Descending |
      Select-Object -First 1
    if ($local -and (Test-NodeVersion $local.FullName)) { return $local.FullName }
  }
  return $null
}

function Install-PortableNode {
  New-Item -ItemType Directory -Force -Path $RuntimeRoot | Out-Null
  $architecture = if ([System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture -eq "Arm64") { "arm64" } else { "x64" }
  $channels = @("latest-v24.x", "latest-v22.x")
  $selected = $null

  foreach ($channel in $channels) {
    try {
      $baseUrl = "https://nodejs.org/dist/$channel"
      $checksums = (Invoke-WebRequest -UseBasicParsing -Uri "$baseUrl/SHASUMS256.txt" -TimeoutSec 45).Content
      $pattern = "(?m)^([0-9a-f]{64})\s+(node-v[0-9.]+-win-$architecture\.zip)$"
      $match = [regex]::Match($checksums, $pattern)
      if ($match.Success) {
        $selected = @{
          BaseUrl = $baseUrl
          Sha256 = $match.Groups[1].Value
          FileName = $match.Groups[2].Value
        }
        break
      }
    } catch {
      continue
    }
  }

  if (-not $selected) {
    throw "Unable to download portable Node.js from nodejs.org. Check the network or install Node.js 22+."
  }

  $zipPath = Join-Path $env:TEMP $selected.FileName
  Write-Host "First run: downloading the official Node.js runtime..." -ForegroundColor Cyan
  Invoke-WebRequest -UseBasicParsing -Uri "$($selected.BaseUrl)/$($selected.FileName)" -OutFile $zipPath -TimeoutSec 180
  $actualHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $zipPath).Hash.ToLowerInvariant()
  if ($actualHash -ne $selected.Sha256.ToLowerInvariant()) {
    Remove-Item -LiteralPath $zipPath -Force
    throw "The Node.js download failed SHA-256 verification and was rejected."
  }

  Expand-Archive -LiteralPath $zipPath -DestinationPath $RuntimeRoot -Force
  Remove-Item -LiteralPath $zipPath -Force
  $node = Find-UsableNode
  if (-not $node) { throw "Node.js was downloaded, but node.exe was not found." }
  return $node
}

try {
  $Node = Find-UsableNode
  if (-not $Node) { $Node = Install-PortableNode }
  & $Node (Join-Path $Root "src\cli.js") $Mode
  exit $LASTEXITCODE
} catch {
  Write-Host ""
  Write-Host "Market Daily Brief failed to start" -ForegroundColor Red
  Write-Host $_.Exception.Message -ForegroundColor Red
  exit 1
}
