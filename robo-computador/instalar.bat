@echo off
rem Instala o robo do portal do Estado do Nosso Time neste computador (dono, 22/12).
rem Copia o robo para %LOCALAPPDATA%\NossoTime, cria uma chave secreta SO deste computador e pede ao Windows para
rem ligar o robo as 5h30, 12h30 e 19h30. A chave nunca sai daqui: so o codigo de confirmacao vai para o Nosso Time.
rem Para tirar: desinstalar.bat (apaga as 3 tarefas e a pasta).
set PASTA=%LOCALAPPDATA%\NossoTime
if not exist "%PASTA%" mkdir "%PASTA%"
copy /Y "%~dp0robo-portal-al.ps1" "%PASTA%\robo-portal-al.ps1" >nul
if not exist "%PASTA%\chave.txt" powershell.exe -NoProfile -Command "$b=New-Object byte[] 32;[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b);[Convert]::ToBase64String($b).TrimEnd('=').Replace('+','-').Replace('/','_') | Set-Content -NoNewline -Encoding ascii '%PASTA%\chave.txt'"
for %%H in (05:30 12:30 19:30) do (
  schtasks /Create /F /TN "NossoTime Portal do Estado %%H" /SC DAILY /ST %%H /TR "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File \"%PASTA%\robo-portal-al.ps1\"" >nul
)
echo.
echo Robo instalado. Codigo de confirmacao (ja copiado, e so colar na conversa com o Nosso Time):
powershell.exe -NoProfile -Command "$h=(Get-FileHash -Algorithm SHA256 '%PASTA%\chave.txt').Hash.ToLower(); $h | Set-Clipboard; $h"
echo.
pause
