@echo off
chcp 65001 >nul
cd /d %~dp0
echo 최신 수집기 받는 중...
powershell -NoProfile -Command "try { Invoke-WebRequest -UseBasicParsing 'https://raw.githubusercontent.com/goodnight8760-ship-it/m-note/main/collector/collector.py' -OutFile 'collector_new.py'; if ((Get-Item 'collector_new.py').Length -gt 10000) { Move-Item -Force 'collector_new.py' 'collector.py'; Write-Host 'collector.py updated' } else { Remove-Item 'collector_new.py' } } catch { Write-Host 'update skipped (offline?)' }"
py -m pip install -q -r requirements.txt
py collector.py
pause
