@echo off
title DIEZ · servidor local
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo No se ha encontrado Node.js. Instala Node 20 o superior.
  pause
  exit /b 1
)
set ABRIR=1
node servidor.js
pause
