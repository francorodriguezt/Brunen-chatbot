import { describe, expect, it } from 'vitest';
import { VELOCIDADES, armarGrafo, kmEntre, nodosConectados, sentido, tiemposDesde } from '../scripts/calles/grafo.mjs';

/** Una cuadrícula ficticia: 1-2-3 en línea y 4 aparte. Un grado de latitud son unos 111 km. */
const nodo = (id, lat, lon) => ({ type: 'node', id, lat, lon });
const calle = (id, nodes, tags) => ({ type: 'way', id, nodes, tags });

describe('sentido de una calle', () => {
  it('lee los sentidos de OpenStreetMap', () => {
    expect(sentido({ highway: 'residential' })).toBe(0);
    expect(sentido({ highway: 'residential', oneway: 'yes' })).toBe(1);
    expect(sentido({ highway: 'residential', oneway: '-1' })).toBe(-1);
    expect(sentido({ highway: 'motorway' })).toBe(1);
    expect(sentido({ highway: 'motorway', oneway: 'no' })).toBe(0);
    expect(sentido({ highway: 'tertiary', junction: 'roundabout' })).toBe(1);
  });
});

describe('red de calles', () => {
  const nodos = [nodo(1, -33.45, -70.6), nodo(2, -33.46, -70.6), nodo(3, -33.47, -70.6), nodo(4, -33.46, -70.59)];

  it('en doble sentido demora lo mismo de ida y de vuelta', () => {
    const g = armarGrafo([...nodos, calle(10, [1, 2, 3], { highway: 'primary' })]);
    const ida = tiemposDesde(g, 0).tiempo[2];
    const vuelta = tiemposDesde(g, 2).tiempo[0];
    const km = kmEntre(-33.45, -70.6, -33.47, -70.6);
    expect(ida).toBeCloseTo((km / VELOCIDADES.primary) * 3600, 1);
    expect(vuelta).toBeCloseTo(ida, 3);
  });

  it('respeta el sentido único: la vuelta da el rodeo', () => {
    const g = armarGrafo([
      ...nodos,
      calle(10, [1, 2], { highway: 'primary', oneway: 'yes' }),
      calle(11, [2, 4, 1], { highway: 'primary', oneway: 'yes' }),
    ]);
    const ida = tiemposDesde(g, 0).dist[1];
    const vuelta = tiemposDesde(g, 1).dist[0];
    expect(vuelta).toBeGreaterThan(ida * 1.5);
  });

  it('prefiere el camino más rápido, aunque sea más largo', () => {
    const g = armarGrafo([
      ...nodos,
      calle(10, [1, 3], { highway: 'living_street' }), // directo y lento
      calle(11, [1, 4, 3], { highway: 'motorway', oneway: 'no' }), // con rodeo y rápido
    ]);
    const { tiempo, dist } = tiemposDesde(g, 0);
    const directo = kmEntre(-33.45, -70.6, -33.47, -70.6);
    const n3 = [...g.lat].findIndex((lat, i) => lat === -33.47 && g.lng[i] === -70.6);
    expect(dist[n3]).toBeGreaterThan(directo);
    expect(tiempo[n3]).toBeLessThan((directo / VELOCIDADES.living_street) * 3600);
  });

  it('deja fuera lo que no se puede alcanzar o de donde no se puede salir', () => {
    const g = armarGrafo([
      ...nodos,
      calle(10, [1, 2, 3], { highway: 'residential' }),
      calle(11, [3, 4], { highway: 'residential', oneway: 'yes' }), // se entra y no se sale
    ]);
    const conectados = nodosConectados(g);
    expect([...conectados]).toEqual([1, 1, 1, 0]);
  });

  it('no cuenta veredas ni senderos', () => {
    expect(armarGrafo([...nodos, calle(10, [1, 2], { highway: 'footway' })]).n).toBe(0);
  });
});
