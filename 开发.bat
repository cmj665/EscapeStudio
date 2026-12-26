@echo off
setlocal
cd /d "%~dp0" || goto failed
if not exist "src\main.tsx" (
    echo Missing src\main.tsx. Extract the full project before starting.
    goto failed
)
if not exist "package-lock.json" goto failed
set "NODE=%~dp0runtime\node.exe"
set "NPM=%~dp0runtime\node_modules\npm\bin\npm-cli.js"
if not exist "%NODE%" (
    set "NODE=node"
    set "NPM="
    where node.exe >nul 2>&1 || goto missing_node
    where npm.cmd >nul 2>&1 || goto missing_node
)
if exist "%~dp0runtime\node.exe" set "PATH=%~dp0runtime;%PATH%"
if not exist "node_modules\vite\bin\vite.js" goto install
fc /b package-lock.json node_modules\.installed-lock.json >nul 2>&1
if errorlevel 1 goto install
goto start

:install
if exist "node_modules" (
    echo Moving old dependencies to a backup folder.
    ren "node_modules" "node_modules.backup-%RANDOM%-%RANDOM%" || goto failed
)
echo Installing dependencies. Internet access is required.
set "npm_config_cache=%~dp0.npm-cache"
if defined NPM (
    "%NODE%" "%NPM%" ci --include=dev --no-audit --no-fund --cache "%npm_config_cache%" || goto failed
) else (
    call npm.cmd ci --include=dev --no-audit --no-fund --cache "%npm_config_cache%" || goto failed
)
if not exist "node_modules\vite\bin\vite.js" goto failed
copy /y package-lock.json node_modules\.installed-lock.json >nul || goto failed

:start
echo Keep this window open. Press Ctrl+C to stop.
"%NODE%" node_modules\vite\bin\vite.js --host 127.0.0.1 --port 5173 --open || goto failed
exit /b 0

:missing_node
echo Install Node.js 24 with npm and reopen this window.

:failed
echo Startup failed. See the error above.
pause
exit /b 1
