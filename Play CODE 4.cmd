@echo off
chcp 65001 >nul
title CODE 4
cd /d "%~dp0"
if not exist "node_modules\electron\cli.js" (echo Run "npm install" first. & pause & exit /b 1)
if not exist "dist\index.html" (echo Run "npm run build" first. & pause & exit /b 1)
call npx electron .
if errorlevel 1 pause
