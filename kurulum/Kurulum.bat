@echo off
chcp 65001 >nul
title Cutloom Premiere paneli kurulumu
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0kurulum.ps1" %*
echo.
pause
