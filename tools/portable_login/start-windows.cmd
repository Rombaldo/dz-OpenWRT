@echo off
chcp 65001 >nul
cd /d "%~dp0"
where py >nul 2>nul
if errorlevel 1 goto python
py -3 tools\login_portable.py
goto done
:python
where python >nul 2>nul
if errorlevel 1 goto missing
python tools\login_portable.py
goto done
:missing
echo Install Python 3 from https://www.python.org/downloads/ and start this file again.
:done
pause
