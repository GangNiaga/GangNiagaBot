$env:PORT=4200
$env:MANAGED_AGENT_TOKEN="test-token-12345"
$env:OPENAI_API_KEY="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"
$env:OPENAI_BASE_URL="https://integrate.api.nvidia.com/v1"
bun src/index.ts
