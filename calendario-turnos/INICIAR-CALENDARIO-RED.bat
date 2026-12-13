@echo off
title CIRCUITMINE Calendario de Turnos - Servidor en Red
cd /d "%~dp0"
powershell -NoExit -ExecutionPolicy Bypass -File ".\iniciar-calendario-red.ps1" -Port 8090
