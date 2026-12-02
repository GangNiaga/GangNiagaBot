[CmdletBinding()]
param([switch]$Check)

$ErrorActionPreference = 'Stop'
# Only the existing local, owner-private Hermes bridge. Never start/restart Hermes,
# change its model, copy tokens, terminate another listener or create a new Bot.
$repo = Split-Path -Parent $PSScriptRoot
$stack = Join-Path (Split-Path -Parent $repo) '.local-stack'
$bridge = Join-Path $stack 'hermes-bridge.mjs'
$keyFile = Join-Path $env:LOCALAPPDATA 'GangNiaga\hermes-bridge.key'
$gatewayEnv = Join-Path $env:LOCALAPPDATA 'hermes\.env'
foreach ($path in @($bridge,$keyFile,$gatewayEnv)) {
  if (-not (Test-Path -LiteralPath $path -PathType Leaf)) {
    throw 'Existing bridge source or credential file missing; no setup was changed.'
  }
  if ((Get-Item -LiteralPath $path).Attributes -band [IO.FileAttributes]::ReparsePoint) {
    throw 'Unexpected reparse point in bridge configuration.'
  }
}
function Get-BridgeHealth {
  try {
    $h = Invoke-RestMethod 'http://127.0.0.1:18643/health' -TimeoutSec 3
    return ($h.status -eq 'ok')
  } catch { return $false }
}
$gateway = @(Get-NetTCPConnection -LocalPort 8642 -State Listen -ErrorAction SilentlyContinue)
if ($gateway.Count -eq 0 -or @($gateway | Where-Object LocalAddress -ne '127.0.0.1').Count -ne 0) {
  throw 'Expected loopback-only Hermes Gateway 8642 is not available. Check Hermes separately.'
}
$existing = @(Get-NetTCPConnection -LocalPort 18643 -State Listen -ErrorAction SilentlyContinue)
if ($existing.Count) {
  if ($existing.Count -ne 1 -or $existing[0].LocalAddress -ne '127.0.0.1' -or -not (Get-BridgeHealth)) {
    throw 'Unexpected listener on 18643; refusing to replace it.'
  }
  $process = Get-CimInstance Win32_Process -Filter "ProcessId=$($existing[0].OwningProcess)"
  if (-not $process -or $process.Name -notmatch '^bun(\.exe)?$' -or $process.CommandLine -notmatch 'hermes-bridge\.mjs') {
    throw 'Port 18643 responds, but existing process identity is not the expected bridge.'
  }
  Write-Output "Existing loopback Hermes bridge healthy (PID $($existing[0].OwningProcess)). No restart."
  return
}
if ($Check) { Write-Output 'Bridge stopped; existing files and gateway present. Run without -Check to recover.'; return }
$bun = (Get-Command bun -ErrorAction Stop).Source
$logs = Join-Path $stack 'logs'
New-Item -ItemType Directory -Path $logs -Force | Out-Null
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss-fff'
$p = Start-Process -FilePath $bun -ArgumentList @('--no-env-file','hermes-bridge.mjs') -WorkingDirectory $stack -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $logs "hermes-bridge-$stamp.out.log") -RedirectStandardError (Join-Path $logs "hermes-bridge-$stamp.err.log")
for ($i=0;$i -lt 15;$i++) {
  if ($p.HasExited) { throw 'Bridge process exited; inspect sanitized local logs.' }
  if (Get-BridgeHealth) {
    $listener = @(Get-NetTCPConnection -LocalPort 18643 -State Listen -ErrorAction SilentlyContinue)
    if ($listener.Count -ne 1 -or $listener[0].OwningProcess -ne $p.Id -or $listener[0].LocalAddress -ne '127.0.0.1') { throw 'Unexpected bridge listener.' }
    [pscustomobject]@{pid=$p.Id;port=18643;startedAt=(Get-Date).ToString('o')} | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $stack 'hermes-bridge-process.json') -Encoding UTF8
    Write-Output "Hermes bridge recovered on loopback 18643 (PID $($p.Id))."
    return
  }
  Start-Sleep -Milliseconds 500
}
throw 'Bridge did not become healthy within the bounded startup check; inspect local logs.'
