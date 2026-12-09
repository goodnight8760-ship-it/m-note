@echo off
chcp 65001 >nul
cd /d %~dp0
py -3.10-32 -m pip install -q requests PyQt5
py -3.10-32 collector_openapi.py --once
pause
