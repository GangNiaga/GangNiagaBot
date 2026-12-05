param(
  [Parameter(ValueFromRemainingArguments = $true)]
  [string[]]$ForwardArgs
)

$scriptPath = Join-Path -Path $PSScriptRoot -ChildPath "local-verify-env.ts"
if (-not (Test-Path -LiteralPath $scriptPath)) {
  Write-Error "Missing preflight script: $scriptPath"
  exit 2
}

& bun $scriptPath @ForwardArgs
exit $LASTEXITCODE
