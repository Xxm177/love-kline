@echo off
setlocal DisableDelayedExpansion
chcp 65001 >nul
title 心动曲线 - AI 精读
pushd "%~dp0" || exit /b 1
set "PYTHONHOME="
set "PYTHONPATH="
set "VIRTUAL_ENV="
set "UV_PROJECT_ENVIRONMENT=%CD%\.venv"

rem Code 42 means the interpreter or dependencies are unavailable.
for %%P in (".venv\Scripts\python.exe" "D:\love-kline\.venv\Scripts\python.exe") do (
    if exist "%%~P" (
        "%%~P" -B -X utf8 launch.py %*
        if not errorlevel 42 goto finish
    )
)

where.exe uv.exe >nul 2>&1
if errorlevel 1 (
    echo 未找到可用的运行环境。请安装 uv 后再试，或直接打开「心动曲线.html」在本机体验。
    goto failed
)
echo 正在准备 AI 精读，首次运行可能需要下载依赖，请稍等。
uv run --frozen python -B -X utf8 launch.py %*
if errorlevel 1 goto failed
goto finish

:failed
set "result=1"
goto done
:finish
set "result=%errorlevel%"
:done
popd
if not "%result%"=="0" if /I not "%~1"=="--check" pause
exit /b %result%
