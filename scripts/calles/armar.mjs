/**
 * Calcula la tabla de tiempos de calle (D204) con las calles ya bajadas de OpenStreetMap.
 *
 *   node scripts/calles/armar.mjs <carpeta con los .json> <carpeta de salida>
 *
 * Deja en la salida `tiempos.sql` (para `wrangler d1 execute`) y `red.json` con los totales. No lee la base ni datos de
 * clientes: solo las calles públicas. Las calles son © colaboradores de OpenStreetMap, licencia ODbL.
 */

import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { celdaDe, centroDeCelda, codificarRitmo, codificarRodeo } from '../../src/calles-tabla.ts';
import { armarGrafo, crearMemoria, kmEntre, nodosConectados, tiemposDesde } from './grafo.mjs';

/** Las comunas con reparto y las que hay que cruzar entre ellas: fuera de esta caja no se calcula. */
const CAJA = { sur: -33.53, oeste: -70.74, norte: -33.3, este: -70.47 };

export function leerCalles(carpeta) {
  const vistos = new Set();
  const elementos = [];
  for (const archivo of readdirSync(carpeta).filter((a) => a.endsWith('.json')))
    for (const e of JSON.parse(readFileSync(join(carpeta, archivo), 'utf8')).elements) {
      const clave = `${e.type}${e.id}`;
      if (vistos.has(clave)) continue; // las partes se tocan: las calles del borde vienen dos veces
      vistos.add(clave);
      elementos.push(e);
    }
  return elementos;
}

/** El cruce de cada celda que hace de "dirección" de esa celda: el conectado más cercano a su centro. */
export function representantes(g, conectados) {
  const mejor = new Map();
  for (let n = 0; n < g.n; n++) {
    if (!conectados[n]) continue;
    if (g.lat[n] < CAJA.sur || g.lat[n] > CAJA.norte || g.lng[n] < CAJA.oeste || g.lng[n] > CAJA.este) continue;
    const celda = celdaDe({ lat: g.lat[n], lng: g.lng[n] });
    const centro = centroDeCelda(celda);
    const km = kmEntre(g.lat[n], g.lng[n], centro.lat, centro.lng);
    if (km < (mejor.get(celda)?.km ?? Infinity)) mejor.set(celda, { n, km });
  }
  return [...mejor.entries()].sort((a, b) => a[0] - b[0]).map(([celda, { n }]) => ({ celda, n }));
}

function principal([carpeta, salida]) {
  const g = armarGrafo(leerCalles(carpeta));
  const conectados = nodosConectados(g);
  const zonas = representantes(g, conectados);
  console.log(`${g.n} puntos de calle, ${g.hasta.length} tramos, ${zonas.length} zonas`);
  const memoria = crearMemoria(g.n);
  const lineas = ['DELETE FROM tiempos_de_calle;', 'DELETE FROM zonas_de_calle;'];
  let suma = 0;
  let cuantos = 0;
  let rodeos = 0;
  zonas.forEach(({ celda, n }, i) => {
    const { tiempo, dist } = tiemposDesde(g, n, memoria);
    let hacia = '';
    for (const otra of zonas) {
      const recta = kmEntre(g.lat[n], g.lng[n], g.lat[otra.n], g.lng[otra.n]);
      if (recta < 0.05) {
        hacia += codificarRitmo(1) + codificarRodeo(1); // la misma zona: no se usa
        continue;
      }
      hacia += codificarRitmo(tiempo[otra.n] / 60 / recta) + codificarRodeo(dist[otra.n] / recta);
      if (recta > 1 && recta < 12) {
        suma += dist[otra.n] / (tiempo[otra.n] / 3600);
        rodeos += dist[otra.n] / recta;
        cuantos++;
      }
    }
    lineas.push(`INSERT INTO tiempos_de_calle (celda, hacia) VALUES (${celda}, '${hacia}');`);
    if (i % 200 === 0) console.log(`  ${i} de ${zonas.length}`);
  });
  const hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Santiago' });
  lineas.push(`INSERT INTO zonas_de_calle (id, celdas, calculado_en) VALUES (1, '${zonas.map((z) => z.celda).join(',')}', '${hoy}');`);
  writeFileSync(join(salida, 'tiempos.sql'), `${lineas.join('\n')}\n`);
  const totales = { zonas: zonas.length, kmh: +(suma / cuantos).toFixed(1), rodeo: +(rodeos / cuantos).toFixed(2), calculado: hoy };
  writeFileSync(join(salida, 'red.json'), JSON.stringify(totales));
  console.log(`Velocidad media ${totales.kmh} km/h y rodeo medio ${totales.rodeo} entre 1 y 12 km`);
}

if (process.argv[1]?.endsWith('armar.mjs')) principal(process.argv.slice(2));
