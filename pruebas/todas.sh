#!/bin/bash
# Corre la batería: ./todas.sh (todas) o ./todas.sh u1_porciones n1_plan …  Resumen en out/todas.txt.
# SITIO=/ruta/a/nuplan-vercel para probar otra copia (por defecto, ../nuplan-vercel).
cd "$(dirname "$0")"; mkdir -p out
LISTA=${@:-u1_porciones a1_api h1_paginas n1_plan n2_consulta n3_alta n4_habitos m1_miplan}
: > out/todas.txt
for t in $LISTA; do
  t=${t%.cjs}
  timeout 400 node "$t.cjs" > "out/$t.txt" 2>&1; c=$?
  linea=$(grep -E " · ok=[0-9]+ mal=[0-9]+" "out/$t.txt" | tail -1)
  echo "$t · ${linea##* · } salida=$c" | tee -a out/todas.txt
  grep "^  MAL" "out/$t.txt" | cut -c1-300 | tee -a out/todas.txt
done
awk -F'ok=' '/ok=/{split($2,a," "); s+=a[1]} /mal=[1-9]|salida=[1-9]/{m++} END{print "TOTAL ok=" s " con fallas=" m+0}' out/todas.txt | tee -a out/todas.txt
