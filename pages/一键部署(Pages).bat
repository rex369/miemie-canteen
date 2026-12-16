@echo off
cd /d "%~dp0"
set NODE_USE_ENV_PROXY=1
echo ============================================
echo   Miemie Canteen (Pages) - Deploy
echo ============================================
echo.
echo When asked for a project name or branch, just press Enter to accept the default.
echo.
"C:\Users\admin\.workbuddy\binaries\node\versions\22.23.4-6\node.exe" "..\node_modules\wrangler\bin\wrangler.js" pages deploy --branch main --commit-dirty=true
echo.
echo ============================================
echo If deploy succeeded, copy the https://....pages.dev
echo link shown above. That is your website.
echo ============================================
pause
