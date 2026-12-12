@echo off
chcp 65001 >nul
cd /d "D:\WorkBuddy\2026-12-07-08-19-56\miemie-canteen-cloudflare"
echo ============================================
echo   咩咩食堂 - 设置后台口令
echo ============================================
echo.
echo 请在下方提示处输入你想设置的后台口令，然后回车：
echo.
"C:\Users\admin\.workbuddy\binaries\node\versions\22.23.4-6\node.exe" "node_modules\wrangler\bin\wrangler.js" secret put ADMIN_PASSWORD
echo.
pause
