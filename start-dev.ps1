# CodePulse AI — Local Dev Launcher (Windows PowerShell)
Write-Host "Starting CodePulse AI Backend (FastAPI :8000) & Frontend (Vite :5173)..." -ForegroundColor Cyan

Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$PSScriptRoot\backend'; .\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000"
Start-Sleep -Seconds 2
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$PSScriptRoot\frontend'; npm.cmd run dev"

Write-Host "Studio launching at http://localhost:5173  |  API Docs at http://127.0.0.1:8000/docs" -ForegroundColor Green
