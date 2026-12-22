@echo off
rem Tira o robo do portal do Estado do Nosso Time deste computador.
for %%H in (05:30 12:30 19:30) do schtasks /Delete /F /TN "NossoTime Portal do Estado %%H" >nul 2>&1
rmdir /S /Q "%LOCALAPPDATA%\NossoTime"
echo Robo removido.
pause
