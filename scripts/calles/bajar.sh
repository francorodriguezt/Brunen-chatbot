#!/bin/bash
# Baja las calles de la zona de reparto desde OpenStreetMap (D204). Solo pide calles públicas de la ciudad: no manda nada
# de clientes. Va por partes porque los servidores gratuitos cortan los pedidos grandes, y si uno está ocupado prueba otro.
#
#   bash scripts/calles/bajar.sh <carpeta de salida>
#
# Se puede repetir: lo que ya bajó no lo pide de nuevo. Otra ciudad: cambiar las cajas de abajo y la CAJA de armar.mjs.
[ -n "$1" ] || { echo "Uso: bajar.sh <carpeta de salida>"; exit 1; }
mkdir -p "$1" && cd "$1" || exit 1

TIPOS='motorway|motorway_link|trunk|trunk_link|primary|primary_link|secondary|secondary_link|tertiary|tertiary_link|unclassified|residential|living_street'
SERVIDORES="https://overpass.private.coffee/api/interpreter https://overpass-api.de/api/interpreter"
completo() { [ -s "$1" ] && head -c 200 "$1" | grep -q '"version"' && tail -c 20 "$1" | grep -q '}'; }

parte() { # nombre y caja: sur,oeste,norte,este
  completo "$1.json" && { echo "$1: ya estaba"; return; }
  local consulta="[out:json][timeout:120][bbox:$2];way[\"highway\"~\"^($TIPOS)\$\"][\"access\"!~\"^(private|no)\$\"];out body qt;>;out skel qt;"
  for vuelta in 1 2 3; do
    for servidor in $SERVIDORES; do
      curl -s -m 170 -A "calculo-de-rutas/1.0" --data-urlencode "data=$consulta" "$servidor" -o "$1.tmp"
      if completo "$1.tmp"; then mv "$1.tmp" "$1.json"; echo "$1: lista"; return; fi
      sleep 25
    done
  done
  rm -f "$1.tmp"; echo "$1: NO se pudo bajar; vuelve a correr el comando"; FALTAN=1
}

parte so  -33.53,-70.74,-33.45,-70.605
parte se  -33.53,-70.605,-33.45,-70.47
parte no  -33.45,-70.74,-33.37,-70.605
parte ne1 -33.45,-70.605,-33.41,-70.54
parte ne2 -33.41,-70.605,-33.37,-70.54
parte ne3 -33.45,-70.54,-33.37,-70.47
parte nno -33.37,-70.74,-33.30,-70.605
parte nne -33.37,-70.605,-33.30,-70.47
exit ${FALTAN:-0}
