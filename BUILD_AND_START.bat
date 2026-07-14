@echo off
setlocal
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js belum terinstal. Instal Node.js 20 atau lebih baru.
  pause
  exit /b 1
)
if not exist .env copy .env.example .env >nul
call npm install
if errorlevel 1 goto error
call npm run build
if errorlevel 1 goto error
call npm start
goto end
:error
echo Build atau server gagal dijalankan.
pause
:end
