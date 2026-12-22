@echo off
rem Starts the Signova demo: backend (port 5002) and website (port 5173), each in its own window.
rem Double-click this file. Close the two windows to stop.
cd /d "%~dp0"
start "Signova backend" cmd /k "cd backend && venv\Scripts\activate && python dev_sqlite.py"
start "Signova website" cmd /k "cd frontend && npm run dev"
timeout /t 6 >nul
start http://localhost:5173
