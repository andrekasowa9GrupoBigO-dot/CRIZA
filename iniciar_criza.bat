@echo off
setlocal

set "PROJECT_ROOT=%~dp0"

start "CRIZA Backend" cmd /k "cd /d "%PROJECT_ROOT%backend" && .\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000"
start "CRIZA Frontend" cmd /k "cd /d "%PROJECT_ROOT%frontend" && npm run dev -- --port 5173"

endlocal
