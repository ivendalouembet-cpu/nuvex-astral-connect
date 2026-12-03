#!/bin/bash
cd "$(dirname "$0")"
echo "============================================"
echo " Nuvex ASTRAL Connect - démarrage du pont"
echo "============================================"
echo ""
if [ ! -d node_modules ]; then
  echo "Première installation, patiente une minute..."
  npm install
fi
echo ""
echo "Démarrage... laisse cette fenêtre ouverte en permanence."
echo "Pour arrêter : ferme simplement cette fenêtre, ou Ctrl+C."
echo ""
npm start
