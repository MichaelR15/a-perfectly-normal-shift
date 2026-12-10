$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Node.js 20 or newer is required. Install from https://nodejs.org/ then reopen PowerShell.' }
node --version
node scripts/validate.mjs
if ($LASTEXITCODE -ne 0) { throw 'Content validation failed.' }
npm test
if ($LASTEXITCODE -ne 0) { throw 'Tests failed.' }
Write-Host 'Ready. Run node src/server.mjs then open http://127.0.0.1:4173'
