@echo off
chcp 65001 >nul
title Market Daily Brief - 生成日报
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0bootstrap.ps1" generate
if errorlevel 1 pause
