@echo off
echo ============================================================
echo   Parallel Task Scheduler ^& Load Balancer (PDC)
echo   Haris (120) ^| Hamza (097) ^| Umer (137)
echo ============================================================
echo.

echo [1/2] Starting FastAPI Multiprocessing Backend on :8000...
start "PDC Backend (FastAPI)" cmd /k "cd /d "%~dp0backend" && python -m uvicorn main:app --host 127.0.0.1 --port 8000"

timeout /t 2 /nobreak >nul

echo [2/2] Starting React + Vite Frontend on :5173...
start "PDC Frontend (React Vite)" cmd /k "cd /d "%~dp0frontend" && npm run dev -- --port 5173"

timeout /t 3 /nobreak >nul
start http://localhost:5173

echo.
echo Both servers started! Open http://localhost:5173 in your browser.
