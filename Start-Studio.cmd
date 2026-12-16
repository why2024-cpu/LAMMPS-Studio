@echo off
setlocal
cd /d "%~dp0"
title LAMMPS Studio - Local service
set "NODE=%~dp0runtime\node\node.exe"
if not exist "%NODE%" set "NODE=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
if not exist "%NODE%" set "NODE=node.exe"
"%NODE%" -e "if (Number(process.versions.node.split('.')[0]) < 22) process.exit(1)" >nul 2>&1
if errorlevel 1 (
 echo Please install Node.js 22 or newer from https://nodejs.org/
 echo You may also extract the official Windows zip into runtime\node.
 pause
 exit /b 1
)
echo Keep this window open during the simulation. Press Ctrl+C to exit after completion.
"%NODE%" server.js --app
if errorlevel 1 pause

