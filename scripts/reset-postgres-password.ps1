# Resets the local PostgreSQL "postgres" password and creates this app's role + database.
# Run ONCE from an *Administrator* PowerShell:
#   powershell -ExecutionPolicy Bypass -File ".\scripts\reset-postgres-password.ps1"
#
# What it does:
#   1. Backs up pg_hba.conf, then allows password-less ("trust") logins from THIS machine only (127.0.0.1 / ::1).
#   2. Asks YOU to type a new password for "postgres" (psql \password; nothing is stored or logged).
#   3. Creates the app role/database from DATABASE_URL in .env (npm run db:setup).
#   4. Always restores the original pg_hba.conf and reloads, even if a step fails.

$ErrorActionPreference = "Stop"
$pgRoot = Get-ChildItem "C:\Program Files\PostgreSQL" -Directory | Where-Object { Test-Path "$($_.FullName)\bin\psql.exe" } |
  Sort-Object { [int]$_.Name } -Descending | Select-Object -First 1
if (-not $pgRoot) { throw "PostgreSQL not found under C:\Program Files\PostgreSQL" }
$bin = "$($pgRoot.FullName)\bin"
$data = "$($pgRoot.FullName)\data"
$hba = "$data\pg_hba.conf"
$backup = "$hba.bak-$(Get-Date -Format yyyyMMddHHmmss)"
$projectRoot = Split-Path $PSScriptRoot -Parent

$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) { throw "Please run this from an Administrator PowerShell (right-click PowerShell > Run as administrator)." }

function Invoke-PgReload {
  & "$bin\pg_ctl.exe" reload -D $data | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "pg_ctl reload failed" }
  Start-Sleep -Seconds 2
}

Copy-Item $hba $backup
Write-Host "Backed up pg_hba.conf -> $backup"
try {
  # Only loopback "host" lines for normal databases switch to trust; everything else is unchanged.
  $lines = Get-Content $hba | ForEach-Object {
    if ($_ -match '^\s*host\s+all\s+all\s+(127\.0\.0\.1/32|::1/128)\s+\S+') { $_ -replace '\S+\s*$', 'trust' } else { $_ }
  }
  Set-Content -Path $hba -Value $lines -Encoding ascii
  Invoke-PgReload

  Write-Host ""
  Write-Host "Type a NEW password for the 'postgres' user (twice). Keep it somewhere safe." -ForegroundColor Cyan
  & "$bin\psql.exe" -h 127.0.0.1 -U postgres -d postgres -c "\password postgres"
  if ($LASTEXITCODE -ne 0) { throw "Setting the postgres password failed" }

  Write-Host ""
  Write-Host "Creating the app role and database from .env ..." -ForegroundColor Cyan
  Push-Location $projectRoot
  try {
    $env:PSQL = "$bin\psql.exe"
    node --env-file=.env scripts/setup-postgres.mjs
    if ($LASTEXITCODE -ne 0) { throw "db:setup failed" }
  } finally { Pop-Location }
}
finally {
  Copy-Item $backup $hba -Force
  Invoke-PgReload
  Write-Host "Restored the original pg_hba.conf (password logins required again)." -ForegroundColor Green
}
Write-Host "All done. You can close this window." -ForegroundColor Green
