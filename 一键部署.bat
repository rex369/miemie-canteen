@echo off
chcp 65001 >nul
cd /d "D:\WorkBuddy\2026-12-07-08-19-56\miemie-canteen-cloudflare"
echo ============================================
echo   咩咩食堂 - 部署到 Cloudflare
echo ============================================
echo.
"C:\Users\admin\.workbuddy\binaries\node\versions\22.23.4-6\node.exe" "node_modules\wrangler\bin\wrangler.js" deploy
echo.
echo 部署完成后，复制上面 https:// 开头的链接即可分享。
pause
