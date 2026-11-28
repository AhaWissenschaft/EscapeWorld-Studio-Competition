@echo off
setlocal
cd /d "%~dp0"
where py.exe >nul 2>nul
if errorlevel 1 goto use_python
py -3 -c "import sys; sys.exit(sys.version_info < (3, 8))" >nul 2>nul
if errorlevel 1 goto use_python
py -3 "%~dp0start-escapeworld.py" %*
goto done
:use_python
where python.exe >nul 2>nul
if errorlevel 1 goto missing
python -c "import sys; sys.exit(sys.version_info < (3, 8))" >nul 2>nul
if errorlevel 1 goto missing
python "%~dp0start-escapeworld.py" %*
goto done
:missing
echo Python 3.8 or later is required. See START-HERE.md.
pause
exit /b 1
:done
set "result=%errorlevel%"
if not "%result%"=="0" pause
exit /b %result%
