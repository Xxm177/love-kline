@echo off
setlocal DisableDelayedExpansion
call "%~dp0start.bat" %*
exit /b %errorlevel%
