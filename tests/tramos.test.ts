import { describe, expect, it } from 'vitest';
import type { Medidor, Punto } from '../src/ruta';
import { compararTramos, resumenDeTramos, type EntregaConPunto } from '../src/tramos';

// Horas reales contra las calculadas (D212): con eso se ajusta la velocidad de las calles después de los días reales.
const T = 1_798_300_000;
const punto = (lat: number): Punto => ({ lat, lng: -70.6 });
// Un medidor de prueba: 0,01 grados de latitud = 10 minutos de manejo.
const medir: Medidor = (a, b) => ({ km: Math.abs(a.lat - b.lat) * 100, minutos: Math.abs(a.lat - b.lat) * 1000 });
const entrega = (id: string, minuto: number, lat: number | null, viaje = 1): EntregaConPunto => ({
  idPedido: id,
  nombre: `Casa ${id}`,
  entregadoEn: T + minuto * 60,
  punto: lat === null ? null : punto(lat),
  viaje,
});

describe('compararTramos', () => {
  it('ordena por hora de entrega y compara cada tramo con lo calculado: manejo más 5 minutos de parada', () => {
    const r = compararTramos([entrega('B', 15, -33.41), entrega('A', 0, -33.4), entrega('C', 45, -33.43)], medir);
    expect(r.tramos.map((t) => [t.desde, t.hasta, Math.round(t.realMin), Math.round(t.calculadoMin ?? 0), t.cuenta])).toEqual([
      ['Casa A', 'Casa B', 15, 15, true], // 10 de manejo + 5 de parada
      ['Casa B', 'Casa C', 30, 25, true],
    ]);
    expect(r.contados).toBe(2);
    expect(r.razon).toBeCloseTo(45 / 40);
  });

  it('no cuenta el tramo con una recarga en medio, ni uno sin punto en el mapa', () => {
    const r = compararTramos(
      [entrega('A', 0, -33.4), entrega('B', 60, -33.41, 2), entrega('C', 75, null, 2), entrega('D', 90, -33.42, 2)],
      medir,
    );
    expect(r.tramos.map((t) => t.noCuenta ?? 'cuenta')).toEqual(['recarga', 'sin_punto', 'sin_punto']);
    expect(r.contados).toBe(0);
    expect(r.razon).toBeNull();
  });

  it('no cuenta una pausa larga (colación, espera) ni dos paradas marcadas juntas', () => {
    const r = compararTramos([entrega('A', 0, -33.4), entrega('B', 120, -33.41), entrega('C', 120.5, -33.42)], medir);
    expect(r.tramos.map((t) => t.noCuenta)).toEqual(['pausa', 'juntas']);
  });
});

describe('resumenDeTramos', () => {
  const con = (razon: number | null, contados: number) => resumenDeTramos({ tramos: [], razon, contados });
  it('con menos de 3 tramos todavía no saca conclusiones', () => {
    expect(con(1.4, 2)).toBe('Hay 2 tramos medidos: hacen falta al menos 3 para comparar.');
  });
  it('dice cuánto más o menos tomó lo real, redondeado', () => {
    expect(con(1.18, 6)).toBe('En 6 tramos, lo real tomó un 18 % más que lo calculado.');
    expect(con(0.9, 4)).toBe('En 4 tramos, lo real tomó un 10 % menos que lo calculado.');
    expect(con(1.03, 5)).toBe('En 5 tramos, lo real tomó casi lo mismo que lo calculado.');
  });
});
