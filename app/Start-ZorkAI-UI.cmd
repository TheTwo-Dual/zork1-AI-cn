@echo off
chcp 65001 >nul
cd /d "%~dp0"

set "BUNDLED_NODE=%~dp0node\node.exe"
if exist "%BUNDLED_NODE%" (
  set "NODE_CMD=%BUNDLED_NODE%"
  set "PATH=%~dp0node;%PATH%"
) else (
  where node >nul 2>nul
  if errorlevel 1 (
    echo.
    echo 没有找到 Node.js，也没有找到工具包自带的 node\node.exe。
    echo 请重新解压完整的 AI 工具包，或安装 Node.js 20 LTS：https://nodejs.org/
    echo.
    pause
    exit /b 1
  )
  set "NODE_CMD=node"
)

if not exist "node_modules\puppeteer-core" (
  echo 首次运行，正在安装依赖...
  where npm >nul 2>nul
  if errorlevel 1 (
    echo.
    echo 找不到 npm，且工具包内没有 node_modules。
    echo 请重新解压完整的 AI 工具包。
    echo.
    pause
    exit /b 1
  )
  call npm install
  if errorlevel 1 (
    echo.
    echo 依赖安装失败，请检查网络后重试。
    pause
    exit /b 1
  )
)

if not exist "scripts\ai-ui.mjs" goto missing_files
if not exist "scripts\ai-ui.html" goto missing_files
if not exist "scripts\ai-config.mjs" goto missing_files

echo 正在启动 AI 控制台...
"%NODE_CMD%" --version
"%NODE_CMD%" scripts\ai-ui.mjs
set "EXIT_CODE=%ERRORLEVEL%"
echo.
echo 控制台已退出，代码 %EXIT_CODE%。
if not "%EXIT_CODE%"=="0" echo 请把上面的错误信息发给开发者。
pause
exit /b %EXIT_CODE%

:missing_files
echo.
echo 工具包文件不完整：缺少 scripts\ai-ui.mjs、ai-ui.html 或 ai-config.mjs。
echo 请重新解压完整的 AI 工具包。
echo.
pause
exit /b 1
