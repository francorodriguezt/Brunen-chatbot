/**
 * Empaqueta la red de calles para el mapa del panel (D204): un archivo chico que el navegador baja una vez y con el que
 * dibuja el recorrido por las calles, sin preguntarle a ningún servicio. Lo abre `panel/admin/modulos/calles.js`.
 *
 *   node scripts/calles/paquete.mjs <carpeta con los .json> <archivo de salida>
 *
 * Formato: "CALLES1\0", cuántos puntos y cuántas vías (enteros de largo variable), los puntos (diferencia con el anterior,
 * en cienmilésimas de grado: cerca de 1 metro) y las vías (velocidad, sentido, cuántos puntos y cuáles).
 */

import { writeFileSync } from 'node:fs';
import { VELOCIDADES, armarGrafo, nodosConectados, sentido } from './grafo.mjs';

export const FIRMA = 'CALLES1\0';
/** Con 5 metros de tolerancia, en la pantalla la línea se ve igual. */
const TOLERANCIA_M = 5;

/** Posiciones que se conservan de una vía (Douglas-Peucker). Los cruces (`fijos`) y las puntas no se quitan nunca. */
export function simplificar(puntos, fijos, toleranciaM = TOLERANCIA_M) {
  const quedan = new Set([0, puntos.length - 1]);
  fijos.forEach((fijo, i) => fijo && quedan.add(i));
  const metros = ([lat, lng], [lat0, lng0]) => [(lng - lng0) * 92900, (lat - lat0) * 111200];
  const revisar = (a, b) => {
    if (b - a < 2) return;
    const [bx, by] = metros(puntos[b], puntos[a]);
    const largo = Math.hypot(bx, by);
    let peor = 0;
    let cual = -1;
    for (let i = a + 1; i < b; i++) {
      const [x, y] = metros(puntos[i], puntos[a]);
      const d = largo === 0 ? Math.hypot(x, y) : Math.abs(x * by - y * bx) / largo;
      if (d > peor) {
        peor = d;
        cual = i;
      }
    }
    if (peor > toleranciaM) {
      quedan.add(cual);
      revisar(a, cual);
      revisar(cual, b);
    }
  };
  const orden = [...quedan].sort((x, y) => x - y);
  for (let i = 1; i < orden.length; i++) revisar(orden[i - 1], orden[i]);
  return [...quedan].sort((x, y) => x - y);
}

export function empaquetar(elementos) {
  const g = armarGrafo(elementos);
  const conectados = nodosConectados(g);
  const punto = new Map();
  for (const e of elementos) if (e.type === 'node') punto.set(e.id, e);
  // armarGrafo numera los nodos en el orden en que aparecen: se repite aquí para saber cuáles quedaron conectados.
  const numero = new Map();
  const vias = elementos.filter((e) => e.type === 'way' && VELOCIDADES[e.tags?.highway]);
  for (const v of vias) for (const id of v.nodes) if (!numero.has(id) && punto.has(id)) numero.set(id, numero.size);
  const usos = new Map();
  for (const v of vias) for (const id of v.nodes) usos.set(id, (usos.get(id) ?? 0) + 1);

  const nuevas = [];
  const usados = new Set();
  for (const v of vias) {
    // Fuera lo que quedó cortado del resto: desde ahí no se llega a ninguna parte.
    const ids = v.nodes.filter((id) => punto.has(id));
    if (ids.length < 2 || !ids.every((id) => conectados[numero.get(id)])) continue;
    const quedan = simplificar(
      ids.map((id) => [punto.get(id).lat, punto.get(id).lon]),
      ids.map((id) => usos.get(id) > 1),
    ).map((i) => ids[i]);
    for (const id of quedan) usados.add(id);
    nuevas.push({ kmh: VELOCIDADES[v.tags.highway], sentido: sentido(v.tags), ids: quedan });
  }
  // Los puntos vecinos quedan con números vecinos: las diferencias son chicas y ocupan menos.
  const zona = (id) => Math.floor(punto.get(id).lat * 200) * 100000 + Math.floor(punto.get(id).lon * 200);
  const orden = [...usados].sort((a, b) => zona(a) - zona(b) || punto.get(a).lat - punto.get(b).lat);
  const lugar = new Map(orden.map((id, i) => [id, i]));

  const bytes = [...FIRMA].map((c) => c.charCodeAt(0));
  const entero = (n) => {
    while (n > 127) {
      bytes.push((n & 127) | 128);
      n >>>= 7;
    }
    bytes.push(n);
  };
  const conSigno = (n) => entero(n < 0 ? -2 * n - 1 : 2 * n);
  entero(orden.length);
  entero(nuevas.length);
  let [lat, lng] = [0, 0];
  for (const id of orden) {
    const p = punto.get(id);
    const [a, b] = [Math.round(p.lat * 1e5), Math.round(p.lon * 1e5)];
    conSigno(a - lat);
    conSigno(b - lng);
    [lat, lng] = [a, b];
  }
  let anterior = 0;
  for (const v of nuevas) {
    bytes.push(v.kmh, v.sentido + 1);
    entero(v.ids.length);
    for (const id of v.ids) {
      conSigno(lugar.get(id) - anterior);
      anterior = lugar.get(id);
    }
  }
  return Uint8Array.from(bytes);
}

if (process.argv[1]?.endsWith('paquete.mjs')) {
  const { leerCalles } = await import('./armar.mjs');
  const paquete = empaquetar(leerCalles(process.argv[2]));
  writeFileSync(process.argv[3], paquete);
  console.log(`${process.argv[3]}: ${Math.round(paquete.length / 1024)} KB`);
}
