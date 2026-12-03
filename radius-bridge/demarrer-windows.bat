@echo off
cd /d "%~dp0"
echo ============================================
echo  Nuvex ASTRAL Connect - demarrage du pont
echo ============================================
echo.
if not exist node_modules (
  echo Premiere installation, patiente une minute...
  call npm install
)
echo.
echo Demarrage... laisse cette fenetre ouverte en permanence.
echo Pour arreter : ferme simplement cette fenetre.
echo.
call npm start
pause
