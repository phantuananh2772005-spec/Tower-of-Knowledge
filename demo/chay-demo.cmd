@echo off
chcp 65001 >nul
cd /d "%~dp0.."
where node >nul 2>nul || (echo Chua co Node.js. Tai tai https://nodejs.org roi chay lai. & pause & exit /b 1)
if not exist node_modules (call npm ci --no-audit --no-fund || goto :loi)
if not exist demo\node_modules (call npm ci --prefix demo --no-audit --no-fund || goto :loi)
node demo\run.js %*
if errorlevel 1 goto :loi
exit /b 0
:loi
echo Demo dung vi loi o tren.
pause
exit /b 1
