@echo off
chcp 65001 >nul
cd /d "D:\WorkBuddy\2026-12-07-08-19-56\miemie-canteen-cloudflare"
echo ============================================
echo   咩咩食堂 - 填写 KV 数据库 ID
echo ============================================
echo.
echo 请打开 Cloudflare 网页，复制那串 32 位的 KV 命名空间 ID。
echo （形如 a1b2c3d4e5f6... 的一长串字符）
echo.
set /p KVID=" 请粘贴 KV ID 后按回车: "
echo.

if "%KVID%"=="" (
  echo [错误] ID 不能为空，请重新运行。
  pause
  exit /b
)

>"_kvid.tmp" echo %KVID%
"C:\Users\admin\.workbuddy\binaries\node\versions\22.23.4-6\node.exe" -e "const fs=require('fs');const id=fs.readFileSync('_kvid.tmp','utf8').trim();let t=fs.readFileSync('wrangler.toml','utf8');t=t.replace(/id\s*=\s*\"[^\"]*\"/,'id = \"'+id+'\"');fs.writeFileSync('wrangler.toml',t);fs.unlinkSync('_kvid.tmp');console.log('[成功] KV ID 已写入 wrangler.toml');"
echo.
echo 完成后即可双击「一键登录.bat」继续。
pause
