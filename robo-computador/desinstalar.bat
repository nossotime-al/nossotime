@echo off
rem Tira o robo do portal do Estado do Nosso Time deste computador.
del /F /Q "%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\NossoTime portal do Estado.cmd" >nul 2>&1
for %%H in (0530 1230 1930) do schtasks /Delete /F /TN "NossoTime Portal do Estado %%H" >nul 2>&1
rmdir /S /Q "%LOCALAPPDATA%\NossoTime"
echo Robo removido.
pause
