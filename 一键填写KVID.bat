@echo off
cd /d "D:\WorkBuddy\2026-12-07-08-19-56\miemie-canteen-cloudflare"
echo ============================================
echo   Miemie Canteen - Set KV Namespace ID
echo ============================================
echo.
echo Open Cloudflare dashboard, copy the 32-character KV namespace ID.
echo (It looks like: a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4)
echo.
set /p KVID=" Paste your KV ID and press Enter: "
echo.

if "%KVID%"=="" (
  echo [ERROR] ID is empty. Please run again.
  pause
  exit /b
)

>"_kvid.tmp" echo %KVID%
"C:\Users\admin\.workbuddy\binaries\node\versions\22.23.4-6\node.exe" -e "const fs=require('fs');const id=fs.readFileSync('_kvid.tmp','utf8').trim();let t=fs.readFileSync('wrangler.toml','utf8');t=t.replace(/id\s*=\s*\"[^\"]*\"/,'id = \"'+id+'\"');fs.writeFileSync('wrangler.toml',t);fs.unlinkSync('_kvid.tmp');console.log('[OK] KV ID written to wrangler.toml');"
echo.
echo Done. Next, double-click "yi-jian-denglu" (Login) script.
pause
