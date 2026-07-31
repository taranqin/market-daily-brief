@echo off
chcp 65001 >nul
title Market Daily Brief - 设置
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0bootstrap.ps1" settings
if errorlevel 1 pause
