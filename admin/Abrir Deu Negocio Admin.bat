@echo off
setlocal
set "APP=F:\Meus documentos\Ade\Nova pasta\Deu Negocio\admin"
set "NW=%APP%\node_modules\nw\nwjs-v0.92.0-win-x64\nw.exe"
set "DATA=%APP%\.nw-userdata"
set "HELPER=%APP%\mostrar-janela.ps1"

if not exist "%NW%" (
  echo ERRO: nw.exe nao encontrado. Rode npm install.
  pause
  exit /b 1
)

taskkill /F /IM nw.exe >nul 2>&1
ping -n 2 127.0.0.1 >nul

start "" "%NW%" "%APP%" --user-data-dir="%DATA%"

REM Aguarda e forca a janela ocultar a aparecer
powershell -NoProfile -ExecutionPolicy Bypass -File "%HELPER%"
endlocal
