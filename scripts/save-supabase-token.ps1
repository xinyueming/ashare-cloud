# Save a Supabase personal access token to the local, gitignored .deploy folder.
# Run from a visible PowerShell window (the deploy agent can launch it for you).
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$target = Join-Path $root '.deploy\supabase-token.txt'
Write-Host ''
Write-Host '1) Open https://supabase.com/dashboard/account/tokens and create a token.' -ForegroundColor Cyan
Write-Host '2) Paste the token below (input is hidden), then press Enter.' -ForegroundColor Cyan
Write-Host ''
$secure = Read-Host -AsSecureString 'Supabase access token'
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try {
  $token = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
} finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
}
$token = ($token | Out-String).Trim()
if (-not $token) {
  Write-Host 'No token entered.' -ForegroundColor Red
  exit 1
}
New-Item -ItemType Directory -Force -Path (Split-Path -Parent $target) | Out-Null
Set-Content -Path $target -Value $token -NoNewline -Encoding ascii
Write-Host "Saved to $target" -ForegroundColor Green
Write-Host 'You can close this window and return to the chat.' -ForegroundColor Green
