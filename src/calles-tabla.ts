/**
 * La cuadrícula y los códigos de la tabla de tiempos de calle (D204). Sin dependencias: lo usan el sistema y el script que
 * calcula la tabla (`scripts/calles/armar.mjs`), para que los dos hablen el mismo idioma.
 *
 * La ciudad se divide en celdas de unos 450 metros. Entre dos celdas se guardan dos números, no el tiempo directo: cuántos
 * minutos se demora cada kilómetro en línea recta (el ritmo) y cuántos kilómetros se andan por cada uno recto (el rodeo).
 * Así el valor sirve para cualquier par de puntos de esas celdas, con su distancia real. Cada número va en un carácter.
 */

export interface PuntoEnMapa {
  lat: number;
  lng: number;
}

/** Esquina de la cuadrícula: al suroeste de la Región Metropolitana, para que filas y columnas sean positivas. */
const LAT_BASE = -34.4;
const LNG_BASE = -71.8;
const ALTO = 0.004; // unos 445 m
const ANCHO = 0.0048; // unos 445 m a la latitud de Santiago
const COLUMNAS = 1000;

export const celdaDe = (p: PuntoEnMapa): number =>
  Math.floor((p.lat - LAT_BASE) / ALTO) * COLUMNAS + Math.floor((p.lng - LNG_BASE) / ANCHO);

export const centroDeCelda = (celda: number): PuntoEnMapa => ({
  lat: LAT_BASE + (Math.floor(celda / COLUMNAS) + 0.5) * ALTO,
  lng: LNG_BASE + ((celda % COLUMNAS) + 0.5) * ANCHO,
});

/** Las celdas a `radio` pasos justos de otra (el borde del cuadrado); con 0, ella misma. */
export function celdasAlrededor(celda: number, radio: number): number[] {
  const alrededor: number[] = [];
  for (let f = -radio; f <= radio; f++)
    for (let c = -radio; c <= radio; c++) if (Math.max(Math.abs(f), Math.abs(c)) === radio) alrededor.push(celda + f * COLUMNAS + c);
  return alrededor;
}

/** 90 caracteres que no hay que escapar en SQL ni en JSON: del "#" (35) al "}" (125), sin la comilla simple ni la barra. */
const CARACTERES = Array.from({ length: 91 }, (_, i) => String.fromCharCode(35 + i))
  .filter((c) => c !== "'" && c !== '\\')
  .join('');
const VALOR = new Int8Array(128);
for (let i = 0; i < CARACTERES.length; i++) VALOR[CARACTERES.charCodeAt(i)] = i;

/** Escala por razones iguales: el error es el mismo porcentaje (1,6 % como máximo) en un valor chico y en uno grande. */
const escala = (menor: number, mayor: number) => {
  const paso = Math.log(mayor / menor) / (CARACTERES.length - 1);
  const valores = Float64Array.from({ length: CARACTERES.length }, (_, i) => menor * Math.exp(paso * i));
  return {
    codificar: (valor: number): string =>
      CARACTERES[Math.min(CARACTERES.length - 1, Math.max(0, Math.round(Math.log(valor / menor) / paso)))] as string,
    leer: (texto: string, posicion: number): number => valores[VALOR[texto.charCodeAt(posicion)] ?? 0] as number,
  };
};
const ritmo = escala(0.8, 13);
const rodeo = escala(1, 8);

/** Minutos por kilómetro recto: de 0,8 (75 km/h por una autopista derecha) a 13 (hay que dar toda la vuelta). */
export const codificarRitmo = ritmo.codificar;
export const leerRitmo = ritmo.leer;
/** Kilómetros por calle por cada kilómetro recto: de 1 a 8. */
export const codificarRodeo = rodeo.codificar;
export const leerRodeo = rodeo.leer;
