@echo off
chcp 65001 >nul
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo 没有找到 Node.js。
  echo 请先安装 Node.js 20 LTS：https://nodejs.org/
  echo.
  pause
  exit /b 1
)

if not exist "node_modules\puppeteer-core" (
  echo 首次运行，正在安装依赖...
  call npm install
  if errorlevel 1 (
    echo.
    echo 依赖安装失败，请检查网络后重试。
    pause
    exit /b 1
  )
)

node scripts\start-ai.mjs
echo.
pause
