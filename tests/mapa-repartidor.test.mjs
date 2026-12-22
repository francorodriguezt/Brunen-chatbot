import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { firmaDeMarcas, marcasDeRuta, siguienteParada, textoSinPunto, tramosPorRecorrer } from '../panel/repartidor/marcas.js';

// El mapa de las paradas de hoy en la app del repartidor (D189). Datos inventados.
const parada = (orden, estado, punto = { lat: -33.45 - orden / 100, lng: -70.6 }) => ({
  orden,
  idPedido: `P-${orden}`,
  nombre: `Cliente ${orden}`,
  estado,
  punto,
});

describe('marcasDeRuta', () => {
  it('numera cada parada con su orden, destaca la siguiente y apaga las hechas', () => {
    const ruta = {
      publicada: true,
      paradas: [parada(1, 'entregado'), parada(2, 'no_se_pudo'), parada(3, 'pendiente'), parada(4, 'pendiente')],
    };
    const { marcas, sinPunto } = marcasDeRuta(ruta);
    expect(sinPunto).toBe(0);
    expect(marcas.map((m) => [m.numero, m.estado])).toEqual([
      [1, 'hecha'],
      [2, 'hecha'],
      [3, 'siguiente'],
      [4, 'pendiente'],
    ]);
    expect(marcas.map((m) => m.titulo)).toEqual([
      '1. Cliente 1 (entregada)',
      '2. Cliente 2 (no se pudo)',
      '3. Cliente 3 (siguiente)',
      '4. Cliente 4',
    ]);
    expect(siguienteParada(ruta)?.orden).toBe(3);
  });

  it('sin ruta publicada (van por comuna) no destaca ninguna, igual que la lista (D97)', () => {
    const { marcas } = marcasDeRuta({ publicada: false, paradas: [parada(1, 'pendiente'), parada(2, 'pendiente')] });
    expect(marcas.map((m) => m.estado)).toEqual(['pendiente', 'pendiente']);
  });

  it('una parada sin punto exacto no se dibuja, pero se cuenta y se dice', () => {
    const ruta = { paradas: [parada(1, 'pendiente', null), parada(2, 'pendiente'), parada(3, 'pendiente', { lat: NaN, lng: -70 })] };
    const { marcas, sinPunto } = marcasDeRuta(ruta);
    expect(marcas.map((m) => [m.numero, m.estado])).toEqual([[2, 'pendiente']]); // la 1 es la siguiente, aunque no salga
    expect(sinPunto).toBe(2);
    expect(textoSinPunto(2)).toBe('2 paradas no salen en el mapa porque su dirección todavía no tiene su punto. Están en la lista.');
    expect(textoSinPunto(1)).toContain('1 parada no sale');
    expect(textoSinPunto(0)).toBeNull();
  });

  it('sin ruta no hay nada que dibujar', () => {
    expect(marcasDeRuta(null)).toEqual({ marcas: [], sinPunto: 0 });
  });

  it('marcar una entrega no cambia la firma (el mapa no salta); otra parada sí', () => {
    const antes = marcasDeRuta({ paradas: [parada(1, 'pendiente'), parada(2, 'pendiente')] }).marcas;
    const despues = marcasDeRuta({ paradas: [parada(1, 'entregado'), parada(2, 'pendiente')] }).marcas;
    const otra = marcasDeRuta({ paradas: [parada(1, 'entregado'), parada(2, 'pendiente'), parada(3, 'pendiente')] }).marcas;
    expect(firmaDeMarcas(despues)).toBe(firmaDeMarcas(antes));
    expect(firmaDeMarcas(otra)).not.toBe(firmaDeMarcas(antes));
  });
});

describe('cómo se carga el mapa', () => {
  const app = readFileSync('panel/repartidor/app.js', 'utf8');
  const mapa = readFileSync('panel/repartidor/mapa.js', 'utf8');
  const html = readFileSync('panel/repartidor/index.html', 'utf8');

  it('la app no lo importa al abrir: sin señal abre igual que antes, y el mapa se baja solo al abrirlo', () => {
    expect(app).not.toMatch(/^import .*mapa\.js/m);
    expect(app).toContain("import('/repartidor/mapa.js')");
    expect(mapa).not.toMatch(/^import .*maplibre/m);
    expect(mapa).toContain("import('/repartidor/vendor/maplibre-gl.mjs')");
    expect(html).toMatch(/<details id="mapa-de-hoy"(?![^>]*open)/); // cerrado al abrir la app
  });

  it('usa la copia de la biblioteca que ya tiene la administración, sin servicios nuevos', () => {
    for (const nombre of ['maplibre-gl.mjs', 'maplibre-gl-worker.mjs', 'maplibre-gl.css'])
      expect(existsSync(`panel/admin/vendor/${nombre}`)).toBe(true);
    const direcciones = [...mapa.matchAll(/https:\/\/[a-z0-9.-]+/g)].map((m) => m[0]);
    expect(new Set(direcciones)).toEqual(new Set(['https://tiles.openfreemap.org']));
  });

  it('el mapa no trae estilos en línea (la política no los deja) y la marca se toca con el dedo', () => {
    expect(mapa).not.toMatch(/\.style\.|style=/);
    expect(mapa).toContain("createElement('button')");
  });
});

describe('los tramos que faltan por recorrer (D204)', () => {
  const p = (orden, estado, lat = -33.4 - orden / 100) => ({
    idPedido: `P${orden}`,
    orden,
    nombre: '',
    estado,
    punto: { lat, lng: -70.6 },
  });

  it('van de la última hecha a la siguiente y después en orden', () => {
    const tramos = tramosPorRecorrer({ paradas: [p(1, 'entregado'), p(2, 'pendiente'), p(3, 'pendiente')], cargas: [] });
    expect(tramos.map((t) => t.siguiente)).toEqual([true, false]);
    expect(tramos[0].desde.lat).toBe(-33.41);
  });

  it('entre dos viajes no dibuja un tramo directo: hay una recarga', () => {
    const cargas = [
      { numero: 1, desde: 1 },
      { numero: 2, desde: 3 },
    ];
    expect(tramosPorRecorrer({ paradas: [p(1, 'pendiente'), p(2, 'pendiente'), p(3, 'pendiente')], cargas })).toHaveLength(1);
  });

  it('sin ruta publicada, o con una parada sin punto, no inventa un camino', () => {
    const paradas = [p(1, 'pendiente'), { ...p(2, 'pendiente'), punto: null }, p(3, 'pendiente')];
    expect(tramosPorRecorrer({ paradas, cargas: [] })).toEqual([]);
    expect(tramosPorRecorrer({ paradas: [p(1, 'pendiente'), p(2, 'pendiente')], cargas: [], publicada: false })).toEqual([]);
    expect(tramosPorRecorrer(null)).toEqual([]);
  });
});
