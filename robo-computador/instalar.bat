@echo off
rem Instala o robo do portal do Estado do Nosso Time neste computador (dono, 22/12).
rem Dono: "sem horario": o robo roda quando o Windows abre (pasta Inicializar do usuario), uma vez por dia.
rem Copia o robo para %LOCALAPPDATA%\NossoTime e cria uma chave secreta SO deste computador. A chave nunca sai daqui:
rem so o codigo de confirmacao vai para o Nosso Time. Nao usa o Agendador (dava "Parametro incorreto") nem pede administrador.
rem Para tirar: desinstalar.bat (apaga o atalho de inicializacao e a pasta).
set PASTA=%LOCALAPPDATA%\NossoTime
set INICIO=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup
if not exist "%PASTA%" mkdir "%PASTA%"
copy /Y "%~dp0robo-portal-al.ps1" "%PASTA%\robo-portal-al.ps1" >nul
if not exist "%PASTA%\chave.txt" powershell.exe -NoProfile -Command "$b=New-Object byte[] 32;[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b);[Convert]::ToBase64String($b).TrimEnd('=').Replace('+','-').Replace('/','_') | Set-Content -NoNewline -Encoding ascii '%PASTA%\chave.txt'"
> "%INICIO%\NossoTime portal do Estado.cmd" echo @start "" /min powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%PASTA%\robo-portal-al.ps1" -AoLigar
echo.
echo Robo instalado: ele le o portal do Estado quando o Windows abre, uma vez por dia.
echo Codigo de confirmacao (ja copiado, e so colar na conversa com o Nosso Time):
powershell.exe -NoProfile -Command "$h=(Get-FileHash -Algorithm SHA256 '%PASTA%\chave.txt').Hash.ToLower(); $h | Set-Clipboard; $h"
echo.
echo Primeira leitura do portal agora (uns 15 minutos, pode deixar a janela aberta)...
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%PASTA%\robo-portal-al.ps1"
echo.
type "%PASTA%\robo-portal-al.log"
echo.
pause
