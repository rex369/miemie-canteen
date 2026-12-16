@echo off
cd /d "%~dp0"
set NODE_USE_ENV_PROXY=1
echo ============================================
echo   Miemie Canteen (Pages) - Set Admin Password
echo ============================================
echo.
echo When you see the prompt below, TYPE your password and press Enter.
echo (Nothing will appear while you type - this is NORMAL, just type and Enter.)
echo Until this is set, the admin page (/admin) will refuse to open.
echo.
"C:\Users\admin\.workbuddy\binaries\node\versions\22.23.4-6\node.exe" "..\node_modules\wrangler\bin\wrangler.js" pages secret put ADMIN_PASSWORD --project-name miemie-canteen
echo.
echo Done. You can close this window.
pause
