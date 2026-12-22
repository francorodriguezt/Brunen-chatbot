import { describe, expect, it } from 'vitest';
import { VELOCIDADES } from '../scripts/calles/grafo.mjs';
import { empaquetar, simplificar } from '../scripts/calles/paquete.mjs';
import { abrirCalles } from '../panel/admin/modulos/calles.js';

const nodo = (id, lat, lon) => ({ type: 'node', id, lat, lon });
const calle = (id, nodes, tags) => ({ type: 'way', id, nodes, tags });

/** Un barrio ficticio: una avenida de ida (1→2→3), su paralela de vuelta (4→5→6) y tres cruces. */
const nodos = [
  nodo(1, -33.45, -70.6),
  nodo(2, -33.45, -70.595),
  nodo(3, -33.45, -70.59),
  nodo(4, -33.452, -70.59),
  nodo(5, -33.452, -70.595),
  nodo(6, -33.452, -70.6),
];
const barrio = [
  ...nodos,
  calle(10, [1, 2, 3], { highway: 'primary', oneway: 'yes' }),
  calle(11, [4, 5, 6], { highway: 'primary', oneway: 'yes' }),
  calle(12, [3, 4], { highway: 'residential' }),
  calle(13, [6, 1], { highway: 'residential' }),
];
const punto = (id) => ({ lat: nodos[id - 1].lat, lng: nodos[id - 1].lon });
const abrir = (elementos) => abrirCalles(empaquetar(elementos).buffer);

describe('el recorrido por las calles', () => {
  it('sigue la avenida en su sentido', () => {
    const linea = abrir(barrio).camino(punto(1), punto(3));
    expect(linea.length).toBeGreaterThanOrEqual(2);
    for (const [, lat] of linea) expect(lat).toBeCloseTo(-33.45, 4);
  });

  it('de vuelta no va contra el tránsito: da la vuelta por la paralela', () => {
    const linea = abrir(barrio).camino(punto(3), punto(1));
    expect(linea.some(([, lat]) => Math.abs(lat + 33.452) < 1e-4)).toBe(true);
    expect(linea[0][0]).toBeCloseTo(-70.59, 4);
    expect(linea.at(-1)[0]).toBeCloseTo(-70.6, 4);
  });

  it('empieza y termina justo en los puntos, aunque no estén en la calle', () => {
    const desde = { lat: -33.4495, lng: -70.599 };
    const hasta = { lat: -33.4496, lng: -70.591 };
    const linea = abrir(barrio).camino(desde, hasta);
    expect(linea[0]).toEqual([desde.lng, desde.lat]);
    expect(linea.at(-1)).toEqual([hasta.lng, hasta.lat]);
  });

  it('sin camino, o lejos de toda calle, no inventa: devuelve null', () => {
    const calles = abrir([...barrio, nodo(20, -33.6, -70.7), nodo(21, -33.61, -70.7), calle(30, [20, 21], { highway: 'primary' })]);
    expect(calles.camino(punto(1), { lat: -33.6, lng: -70.7 })).toBeNull();
    expect(calles.camino(punto(1), { lat: -34.2, lng: -70.7 })).toBeNull();
  });

  it('un archivo que no es de calles no se abre', () => {
    expect(() => abrirCalles(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]).buffer)).toThrow();
  });
});

describe('simplificar', () => {
  it('quita los puntos que no cambian el dibujo y conserva las curvas y los cruces', () => {
    const recta = [
      [-33.45, -70.6],
      [-33.45, -70.599],
      [-33.45, -70.598],
    ];
    expect(simplificar(recta, [true, false, true])).toEqual([0, 2]);
    expect(simplificar(recta, [true, true, true])).toEqual([0, 1, 2]);
    const curva = [
      [-33.45, -70.6],
      [-33.449, -70.599],
      [-33.45, -70.598],
    ];
    expect(simplificar(curva, [true, false, true])).toEqual([0, 1, 2]);
  });

  it('las clases de calle caben en el paquete', () => {
    expect(Object.keys(VELOCIDADES).length).toBeLessThanOrEqual(32);
  });
});
