@echo off
cd /d "D:\WorkBuddy\2026-12-07-08-19-56\miemie-canteen-cloudflare"
set NODE_USE_ENV_PROXY=1
echo ============================================
echo   Miemie Canteen - Set Admin Password
echo ============================================
echo.
echo When you see the prompt below, TYPE your password and press Enter.
echo (Nothing will appear while you type - this is NORMAL, just type and Enter.)
echo.
"C:\Users\admin\.workbuddy\binaries\node\versions\22.23.4-6\node.exe" "node_modules\wrangler\bin\wrangler.js" secret put ADMIN_PASSWORD
echo.
echo Done. You can close this window.
pause
