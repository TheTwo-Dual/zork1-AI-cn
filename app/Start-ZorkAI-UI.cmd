@echo off
chcp 65001 >nul
cd /d "%~dp0"

rem 打开游戏主程序的桌面版 AI 控制台（Electron 窗口，不使用浏览器）。
set "GAME_EXE="
if exist "%~dp0Zork I 中文版.exe" set "GAME_EXE=%~dp0Zork I 中文版.exe"
if not defined GAME_EXE if exist "%~dp0..\Zork I 中文版.exe" set "GAME_EXE=%~dp0..\Zork I 中文版.exe"
if not defined GAME_EXE if exist "%~dp0..\release\win-unpacked\Zork I 中文版.exe" set "GAME_EXE=%~dp0..\release\win-unpacked\Zork I 中文版.exe"
if not defined GAME_EXE if exist "%LOCALAPPDATA%\Programs\zork1-cn-desktop\Zork I 中文版.exe" set "GAME_EXE=%LOCALAPPDATA%\Programs\zork1-cn-desktop\Zork I 中文版.exe"
for /d %%D in ("%~dp0..\Zork-I-CN-*-Windows-x64-Portable") do if not defined GAME_EXE if exist "%%~fD\Zork I 中文版.exe" set "GAME_EXE=%%~fD\Zork I 中文版.exe"

if not defined GAME_EXE goto no_game

echo 正在打开桌面版 AI 控制台...
start "" "%GAME_EXE%" --ai-console
exit /b 0

:no_game
echo.
echo 没有找到《Zork I 中文版》桌面主程序。
echo 请先运行游戏便携版或安装版，或把本工具包放到游戏目录旁边。
echo 也可以直接打开游戏窗口，点顶栏的「AI」按钮。
echo.
pause
exit /b 1
