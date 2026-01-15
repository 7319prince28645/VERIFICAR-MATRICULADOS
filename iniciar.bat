@echo off
title Verificador SENATI
echo ==========================================
echo      INICIANDO VERIFICADOR SENATI
echo ==========================================
echo.

:: Cambiar al directorio donde esta el script
cd /d "%~dp0"

:: Verificar si existen las dependencias
IF NOT EXIST "node_modules" (
    echo [INFO] Primera vez detectada. Instalando dependencias...
    echo Esto puede tardar unos minutos...
    call npm install
    echo [OK] Dependencias instaladas.
    echo.
)

:: Abrir el navegador (espera 2 segundos para dar tiempo al servidor de iniciar un poco, aunque es asincrono)
echo [INFO] Abriendo navegador...
timeout /t 2 /nobreak >nul
start http://localhost:3000

:: Iniciar el servidor
echo [INFO] Iniciando servidor...
echo Por favor, no cierres esta ventana mientras uses la aplicacion.
echo.
npm start
