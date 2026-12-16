@echo off
cd /d "D:\WorkBuddy\2026-12-07-08-19-56\miemie-canteen-cloudflare"
set NODE_USE_ENV_PROXY=1
echo ============================================
echo   Miemie Canteen - Deploy to Cloudflare
echo ============================================
echo.
"C:\Users\admin\.workbuddy\binaries\node\versions\22.23.4-6\node.exe" "node_modules\wrangler\bin\wrangler.js" deploy
echo.
echo ============================================
echo If deploy succeeded, copy the https://...workers.dev
echo link shown above and share it. That is your website.
echo ============================================
pause
