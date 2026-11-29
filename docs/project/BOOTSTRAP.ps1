# Read-only preflight: run from anywhere on a Windows machine with Git and Node.
$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
Write-Output "Repository: $repo"
git -C $repo status --short
if ($LASTEXITCODE -ne 0) { throw 'Git status failed' }
git -C $repo branch --show-current
git -C $repo rev-parse HEAD
git -C $repo log -5 --oneline
node (Join-Path $PSScriptRoot 'check-project.mjs') --board
if ($LASTEXITCODE -ne 0) { throw 'Project guard failed; read START-HERE.md and report blocker' }
Write-Output 'Read START-HERE.md and HANDOVER.md before claiming a card. No changes made.'
