@echo off
chcp 950 >nul
title 腦洞安裝精靈
cd /d "%~dp0"
if not exist "setup\setup.mjs" goto unzip
set "NODE=%LOCALAPPDATA%\brainhole-setup\node-v24.24.0\node.exe"
if exist "%NODE%" goto start
echo.
echo   正在準備安裝精靈，第一次大約要 1 分鐘，請稍等...
powershell -NoProfile -ExecutionPolicy Bypass -File "setup\get-node.ps1"
if not exist "%NODE%" goto failed
:start
"%NODE%" setup\setup.mjs
if errorlevel 1 pause
exit /b
:unzip
echo.
echo   請先解壓縮，再打開安裝精靈：
echo.
echo   1. 關掉這個視窗
echo   2. 在下載的 ZIP 檔上按滑鼠右鍵，選「解壓縮全部」
echo   3. 打開解壓縮出來的資料夾，再雙擊「開始安裝」
echo.
pause
exit /b 1
:failed
echo.
echo   請確認網路連線後，再雙擊一次「開始安裝」。
echo   學校的電腦如果擋住下載，請換自己的電腦安裝。
echo.
pause
exit /b 1
