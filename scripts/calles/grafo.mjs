/**
 * La red de calles para manejar, armada desde OpenStreetMap (D204): nodos, sentidos y cuánto se demora cada tramo.
 * Sin red ni archivos: recibe los elementos ya leídos. Lo prueba tests/calles.test.mjs.
 */

/** Velocidad media en ciudad, con semáforos y tráfico normal (km/h). Referencial: se corrige con los repartos reales. */
export const VELOCIDADES = {
  motorway: 50,
  motorway_link: 30,
  trunk: 38,
  trunk_link: 26,
  primary: 25,
  primary_link: 22,
  secondary: 23,
  secondary_link: 20,
  tertiary: 21,
  tertiary_link: 18,
  unclassified: 17,
  residential: 15,
  living_street: 10,
};

const RADIO_KM = 6371;
const rad = (g) => (g * Math.PI) / 180;
export function kmEntre(aLat, aLng, bLat, bLng) {
  const dLat = rad(bLat - aLat);
  const dLng = rad(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * RADIO_KM * Math.asin(Math.sqrt(h));
}

/** 1: solo hacia adelante; -1: solo hacia atrás; 0: los dos sentidos. */
export function sentido(etiquetas) {
  const v = etiquetas.oneway;
  if (v === '-1' || v === 'reverse') return -1;
  if (v === 'yes' || v === '1' || v === 'true') return 1;
  if (v === 'no') return 0;
  return etiquetas.highway === 'motorway' || etiquetas.junction === 'roundabout' ? 1 : 0;
}

/** Arma el grafo en arreglos compactos: `desde[n]..desde[n+1]` son los tramos que salen del nodo `n`. */
export function armarGrafo(elementos) {
  const punto = new Map();
  for (const e of elementos) if (e.type === 'node') punto.set(e.id, e);
  const numero = new Map();
  const lat = [];
  const lng = [];
  const nodo = (id) => {
    let n = numero.get(id);
    if (n === undefined) {
      const p = punto.get(id);
      if (!p) return -1;
      n = lat.length;
      numero.set(id, n);
      lat.push(p.lat);
      lng.push(p.lon);
    }
    return n;
  };
  const tramos = [];
  for (const e of elementos) {
    const velocidad = e.type === 'way' ? VELOCIDADES[e.tags?.highway] : undefined;
    if (!velocidad) continue;
    const s = sentido(e.tags);
    for (let i = 1; i < e.nodes.length; i++) {
      const a = nodo(e.nodes[i - 1]);
      const b = nodo(e.nodes[i]);
      if (a < 0 || b < 0 || a === b) continue;
      const km = kmEntre(lat[a], lng[a], lat[b], lng[b]);
      const segundos = (km / velocidad) * 3600;
      if (s >= 0) tramos.push([a, b, segundos, km]);
      if (s <= 0) tramos.push([b, a, segundos, km]);
    }
  }
  return compactar(lat, lng, tramos);
}

function compactar(lat, lng, tramos) {
  const n = lat.length;
  const desde = new Uint32Array(n + 1);
  for (const [a] of tramos) desde[a + 1]++;
  for (let i = 0; i < n; i++) desde[i + 1] += desde[i];
  const pos = desde.slice();
  const hasta = new Uint32Array(tramos.length);
  const segundos = new Float32Array(tramos.length);
  const km = new Float32Array(tramos.length);
  for (const [a, b, s, k] of tramos) {
    const i = pos[a]++;
    hasta[i] = b;
    segundos[i] = s;
    km[i] = k;
  }
  return { n, lat: Float64Array.from(lat), lng: Float64Array.from(lng), desde, hasta, segundos, km };
}

/** Los nodos desde los que se llega a todos y a los que se llega desde todos: fuera quedan pasajes cortados del resto. */
export function nodosConectados(g) {
  const alReves = compactar(Array.from(g.lat), Array.from(g.lng), [...tramosAlReves(g)]);
  const recorrer = (grafo, inicio) => {
    const visto = new Uint8Array(grafo.n);
    const cola = [inicio];
    visto[inicio] = 1;
    while (cola.length > 0) {
      const a = cola.pop();
      for (let i = grafo.desde[a]; i < grafo.desde[a + 1]; i++) {
        const b = grafo.hasta[i];
        if (!visto[b]) {
          visto[b] = 1;
          cola.push(b);
        }
      }
    }
    return visto;
  };
  let mejor = new Uint8Array(g.n);
  let cuantos = 0;
  // Se prueba desde varios nodos: alguno cae en la red principal.
  for (let k = 0; k < 12 && cuantos < g.n / 2; k++) {
    const inicio = Math.floor((g.n * (k + 0.5)) / 12);
    const ida = recorrer(g, inicio);
    const vuelta = recorrer(alReves, inicio);
    const ambos = ida.map((v, i) => v & vuelta[i]);
    const total = ambos.reduce((s, v) => s + v, 0);
    if (total > cuantos) {
      mejor = ambos;
      cuantos = total;
    }
  }
  return mejor;
}
function* tramosAlReves(g) {
  for (let a = 0; a < g.n; a++) for (let i = g.desde[a]; i < g.desde[a + 1]; i++) yield [g.hasta[i], a, g.segundos[i], g.km[i]];
}

/** Dijkstra desde un nodo: cuánto se demora y cuántos km hay hasta cada uno, por el camino más rápido. */
export function tiemposDesde(g, inicio, memoria = crearMemoria(g.n)) {
  const { tiempo, dist, monton, clave } = memoria;
  tiempo.fill(Infinity);
  dist.fill(Infinity);
  let largo = 0;
  const subir = (i) => {
    const n = monton[i];
    const c = clave[i];
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (clave[p] <= c) break;
      monton[i] = monton[p];
      clave[i] = clave[p];
      i = p;
    }
    monton[i] = n;
    clave[i] = c;
  };
  const sacar = () => {
    const primero = monton[0];
    largo--;
    if (largo > 0) {
      const n = monton[largo];
      const c = clave[largo];
      let i = 0;
      for (;;) {
        let h = 2 * i + 1;
        if (h >= largo) break;
        if (h + 1 < largo && clave[h + 1] < clave[h]) h++;
        if (clave[h] >= c) break;
        monton[i] = monton[h];
        clave[i] = clave[h];
        i = h;
      }
      monton[i] = n;
      clave[i] = c;
    }
    return primero;
  };
  const poner = (n, c) => {
    monton[largo] = n;
    clave[largo] = c;
    subir(largo++);
  };
  tiempo[inicio] = 0;
  dist[inicio] = 0;
  poner(inicio, 0);
  while (largo > 0) {
    const c = clave[0];
    const a = sacar();
    if (c > tiempo[a]) continue;
    for (let i = g.desde[a]; i < g.desde[a + 1]; i++) {
      const b = g.hasta[i];
      const t = c + g.segundos[i];
      if (t < tiempo[b]) {
        tiempo[b] = t;
        dist[b] = dist[a] + g.km[i];
        poner(b, t);
      }
    }
  }
  return memoria;
}
/** Se reutiliza entre recorridos. El montón puede repetir nodos: a lo más, uno por tramo. */
export const crearMemoria = (n) => ({
  tiempo: new Float64Array(n),
  dist: new Float64Array(n),
  monton: new Uint32Array(n * 4),
  clave: new Float64Array(n * 4),
});
