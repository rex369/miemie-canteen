@echo off
chcp 65001 >nul
cd /d "D:\WorkBuddy\2026-12-07-08-19-56\miemie-canteen-cloudflare"
echo ============================================
echo   咩咩食堂 - Cloudflare 登录
echo ============================================
echo.
"C:\Users\admin\.workbuddy\binaries\node\versions\22.23.4-6\node.exe" "node_modules\wrangler\bin\wrangler.js" login
echo.
echo 登录完成后关闭此窗口即可。
pause
