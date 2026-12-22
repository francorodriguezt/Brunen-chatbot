/**
 * El recorrido por las calles, calculado en el navegador (D204). Baja una sola vez la red de calles de la zona de reparto
 * (`/admin/datos/calles.bin`, datos públicos de OpenStreetMap) y con ella dibuja por dónde pasa la ruta. Ninguna dirección
 * ni punto de un cliente sale del equipo. Si no se puede, el mapa une las paradas con líneas rectas, como antes.
 */

const ARCHIVO = '/admin/datos/calles.bin';
const FIRMA = 'CALLES1\0';
/** Un punto más lejos que esto de toda calle (en metros) no se puede unir a la red. */
const LEJOS_DE_TODO_M = 700;
/** Lado de las casillas para buscar la calle más cercana, en cienmilésimas de grado (cerca de 200 metros). */
const CASILLA = 200;
const COS = Math.cos((33.45 * Math.PI) / 180);
const metrosEntre = (aLat, aLng, bLat, bLng) => Math.hypot((aLat - bLat) * 1.112, (aLng - bLng) * 1.112 * COS);

/** Lee el paquete que arma `scripts/calles/paquete.mjs`. Lanza si el archivo no es de calles. */
export function abrirCalles(buffer) {
  const bytes = new Uint8Array(buffer);
  let i = FIRMA.length;
  if (String.fromCharCode(...bytes.subarray(0, i)) !== FIRMA) throw new Error('El archivo de calles no se puede leer.');
  const entero = () => {
    let n = 0;
    let paso = 0;
    let b;
    do {
      b = bytes[i++];
      n |= (b & 127) << paso;
      paso += 7;
    } while (b > 127);
    return n >>> 0;
  };
  const conSigno = () => {
    const n = entero();
    return n & 1 ? -(n + 1) / 2 : n / 2;
  };
  const cuantos = entero();
  const cuantasVias = entero();
  const lat = new Int32Array(cuantos);
  const lng = new Int32Array(cuantos);
  for (let n = 0, a = 0, b = 0; n < cuantos; n++) {
    lat[n] = a += conSigno();
    lng[n] = b += conSigno();
  }
  // Primero se leen los tramos y después se agrupan por el punto de donde salen.
  const de = [];
  const a = [];
  const costo = [];
  let anterior = 0;
  for (let v = 0; v < cuantasVias; v++) {
    const kmh = bytes[i++];
    const sentido = bytes[i++] - 1;
    const largo = entero();
    let previo = -1;
    for (let k = 0; k < largo; k++) {
      const n = (anterior += conSigno());
      if (previo >= 0) {
        const segundos = (metrosEntre(lat[previo], lng[previo], lat[n], lng[n]) * 3.6) / kmh;
        if (sentido >= 0) (de.push(previo), a.push(n), costo.push(segundos));
        if (sentido <= 0) (de.push(n), a.push(previo), costo.push(segundos));
      }
      previo = n;
    }
  }
  const desde = new Uint32Array(cuantos + 1);
  for (const n of de) desde[n + 1]++;
  for (let n = 0; n < cuantos; n++) desde[n + 1] += desde[n];
  const libre = desde.slice();
  const hasta = new Uint32Array(de.length);
  const segundos = new Float32Array(de.length);
  de.forEach((n, k) => {
    const lugar = libre[n]++;
    hasta[lugar] = a[k];
    segundos[lugar] = costo[k];
  });
  return crearRed({ cuantos, lat, lng, desde, hasta, segundos });
}

function crearRed({ cuantos, lat, lng, desde, hasta, segundos }) {
  const casillas = new Map();
  const claveDe = (f, c) => f * 100000 + c;
  for (let n = 0; n < cuantos; n++) {
    const clave = claveDe(Math.floor(lat[n] / CASILLA), Math.floor(lng[n] / CASILLA));
    const casilla = casillas.get(clave);
    if (casilla) casilla.push(n);
    else casillas.set(clave, [n]);
  }

  /** El punto de la red más cercano, o -1 si no hay ninguna calle cerca. */
  function masCercano(p) {
    const [pLat, pLng] = [p.lat * 1e5, p.lng * 1e5];
    const [f, c] = [Math.floor(pLat / CASILLA), Math.floor(pLng / CASILLA)];
    let mejor = -1;
    let metros = LEJOS_DE_TODO_M;
    for (let radio = 0; radio <= 4; radio++) {
      for (let df = -radio; df <= radio; df++)
        for (let dc = -radio; dc <= radio; dc++) {
          if (Math.max(Math.abs(df), Math.abs(dc)) !== radio) continue;
          for (const n of casillas.get(claveDe(f + df, c + dc)) ?? []) {
            const m = metrosEntre(lat[n], lng[n], pLat, pLng);
            if (m < metros) [mejor, metros] = [n, m];
          }
        }
      // Una casilla más allá puede tener uno más cerca: se mira una vuelta extra después del primero.
      if (mejor >= 0 && metros < radio * CASILLA * 0.92) break;
    }
    return mejor;
  }

  const tiempo = new Float64Array(cuantos);
  const previo = new Int32Array(cuantos);

  /** El camino más rápido de un punto a otro (A*): puntos [lng, lat] listos para el mapa, o null si no hay. */
  function camino(origen, destino) {
    const inicio = masCercano(origen);
    const fin = masCercano(destino);
    if (inicio < 0 || fin < 0) return null;
    tiempo.fill(Infinity);
    previo.fill(-1);
    // Lo que falta, a la velocidad más alta que hay: nunca exagera, así el camino que sale es el más rápido.
    const falta = (n) => (metrosEntre(lat[n], lng[n], lat[fin], lng[fin]) * 3.6) / 65;
    const cola = crearCola();
    tiempo[inicio] = 0;
    cola.poner(inicio, falta(inicio));
    const listo = new Uint8Array(cuantos);
    while (cola.largo() > 0) {
      const n = cola.sacar();
      if (n === fin) break;
      if (listo[n]) continue;
      listo[n] = 1;
      for (let k = desde[n]; k < desde[n + 1]; k++) {
        const otro = hasta[k];
        const t = tiempo[n] + segundos[k];
        if (t < tiempo[otro]) {
          tiempo[otro] = t;
          previo[otro] = n;
          cola.poner(otro, t + falta(otro));
        }
      }
    }
    if (tiempo[fin] === Infinity) return null;
    const linea = [];
    for (let n = fin; n >= 0; n = previo[n]) linea.push([lng[n] / 1e5, lat[n] / 1e5]);
    return [[origen.lng, origen.lat], ...linea.reverse(), [destino.lng, destino.lat]];
  }
  return { camino };
}

/** Una cola que siempre entrega el de menor clave (montón binario). */
function crearCola() {
  const nodos = [];
  const claves = [];
  const cambiar = (i, j) => {
    [nodos[i], nodos[j]] = [nodos[j], nodos[i]];
    [claves[i], claves[j]] = [claves[j], claves[i]];
  };
  return {
    largo: () => nodos.length,
    poner(nodo, clave) {
      let i = nodos.push(nodo) - 1;
      claves.push(clave);
      while (i > 0) {
        const padre = (i - 1) >> 1;
        if (claves[padre] <= claves[i]) break;
        cambiar(i, padre);
        i = padre;
      }
    },
    sacar() {
      const primero = nodos[0];
      cambiar(0, nodos.length - 1);
      nodos.pop();
      claves.pop();
      for (let i = 0; ;) {
        let hijo = 2 * i + 1;
        if (hijo >= nodos.length) break;
        if (hijo + 1 < nodos.length && claves[hijo + 1] < claves[hijo]) hijo++;
        if (claves[i] <= claves[hijo]) break;
        cambiar(i, hijo);
        i = hijo;
      }
      return primero;
    },
  };
}

let red = null;

/** La red de calles; se baja una sola vez. Null si no se pudo: el mapa sigue con líneas rectas y se reintenta otro día. */
export function cargarCalles() {
  red ??= fetch(ARCHIVO)
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`respuesta ${r.status}`))))
    .then(abrirCalles)
    .catch((falla) => {
      console.warn('Sin el dibujo por las calles:', falla.message);
      red = null;
      return null;
    });
  return red;
}
