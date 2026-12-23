@echo off
chcp 65001 >nul
title CODE 4
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is required: https://nodejs.org & pause & exit /b 1)
node serve.mjs
if errorlevel 1 pause
