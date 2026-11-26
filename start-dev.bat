@echo off
title AccuBooks - Start Services
echo ==============================================
echo   Starting AccuBooks Accounting Software
echo ==============================================

:: Start MongoDB daemon
start "MongoDB" "C:\Program Files\MongoDB\Server\9.0\bin\mongod.exe" --dbpath "%~dp0data\db" --bind_ip 127.0.0.1 --port 27017

:: Start Backend
cd /d "%~dp0server"
start "AccuBooks Backend (Port 5000)" npm start

:: Start Frontend
cd /d "%~dp0client"
start "AccuBooks Frontend (Port 5173)" npm run dev

echo.
echo All services have been launched!
echo Frontend: http://localhost:5173
echo Backend:  http://localhost:5000/api
echo.
pause
