@echo off
chcp 65001 >nul
cd /d "%~dp0"

rem 优先打开独立的「Zork AI 控制台」应用；没有时回退到游戏主程序的桌面控制台。
set "AI_CONSOLE_EXE="
if exist "%~dp0Zork AI 控制台.exe" set "AI_CONSOLE_EXE=%~dp0Zork AI 控制台.exe"
if not defined AI_CONSOLE_EXE if exist "%~dp0win-unpacked\Zork AI 控制台.exe" set "AI_CONSOLE_EXE=%~dp0win-unpacked\Zork AI 控制台.exe"
if not defined AI_CONSOLE_EXE if exist "%~dp0..\Zork AI 控制台.exe" set "AI_CONSOLE_EXE=%~dp0..\Zork AI 控制台.exe"
if not defined AI_CONSOLE_EXE if exist "%~dp0..\win-unpacked\Zork AI 控制台.exe" set "AI_CONSOLE_EXE=%~dp0..\win-unpacked\Zork AI 控制台.exe"
if not defined AI_CONSOLE_EXE if exist "%LOCALAPPDATA%\Programs\zork-ai-console\Zork AI 控制台.exe" set "AI_CONSOLE_EXE=%LOCALAPPDATA%\Programs\zork-ai-console\Zork AI 控制台.exe"
for %%F in ("%~dp0Zork-AI-Console-*-Portable.exe") do if not defined AI_CONSOLE_EXE if exist "%%~fF" set "AI_CONSOLE_EXE=%%~fF"
for %%F in ("%~dp0..\Zork-AI-Console-*-Portable.exe") do if not defined AI_CONSOLE_EXE if exist "%%~fF" set "AI_CONSOLE_EXE=%%~fF"
if defined AI_CONSOLE_EXE (
  echo 正在打开独立的 Zork AI 控制台...
  start "" "%AI_CONSOLE_EXE%"
  exit /b 0
)

set "GAME_EXE="
if exist "%~dp0Zork I 中文版.exe" set "GAME_EXE=%~dp0Zork I 中文版.exe"
if not defined GAME_EXE if exist "%~dp0win-unpacked\Zork I 中文版.exe" set "GAME_EXE=%~dp0win-unpacked\Zork I 中文版.exe"
if not defined GAME_EXE if exist "%~dp0..\Zork I 中文版.exe" set "GAME_EXE=%~dp0..\Zork I 中文版.exe"
if not defined GAME_EXE if exist "%~dp0..\win-unpacked\Zork I 中文版.exe" set "GAME_EXE=%~dp0..\win-unpacked\Zork I 中文版.exe"
if not defined GAME_EXE if exist "%~dp0..\release\win-unpacked\Zork I 中文版.exe" set "GAME_EXE=%~dp0..\release\win-unpacked\Zork I 中文版.exe"
if not defined GAME_EXE if exist "%LOCALAPPDATA%\Programs\zork1-cn-desktop\Zork I 中文版.exe" set "GAME_EXE=%LOCALAPPDATA%\Programs\zork1-cn-desktop\Zork I 中文版.exe"
for /d %%D in ("%~dp0..\Zork-I-CN-*-Windows-x64-Portable") do if not defined GAME_EXE if exist "%%~fD\Zork I 中文版.exe" set "GAME_EXE=%%~fD\Zork I 中文版.exe"
for %%F in ("%~dp0Zork-I-CN-*-Windows-x64-Portable.exe") do if not defined GAME_EXE if exist "%%~fF" set "GAME_EXE=%%~fF"
for %%F in ("%~dp0..\Zork-I-CN-*-Windows-x64-Portable.exe") do if not defined GAME_EXE if exist "%%~fF" set "GAME_EXE=%%~fF"

if not defined GAME_EXE goto no_game

echo 正在打开桌面版 AI 控制台...
start "" "%GAME_EXE%" --ai-console
exit /b 0

:no_game
echo.
echo 没有找到独立的「Zork AI 控制台」，也没有找到《Zork I 中文版》主程序。
echo 请先安装 Zork AI 控制台，或把本工具包放到游戏目录旁边。
echo.
pause
exit /b 1
