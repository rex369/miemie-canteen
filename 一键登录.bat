@echo off
cd /d "D:\WorkBuddy\2026-12-07-08-19-56\miemie-canteen-cloudflare"
echo ============================================
echo   Miemie Canteen - Cloudflare Login
echo ============================================
echo.
echo A browser will open. Click "Allow" to authorize.
echo If no browser opens, copy the URL shown below into your browser.
echo.
"C:\Users\admin\.workbuddy\binaries\node\versions\22.23.4-6\node.exe" "node_modules\wrangler\bin\wrangler.js" login
echo.
echo Login done. You can close this window.
pause
