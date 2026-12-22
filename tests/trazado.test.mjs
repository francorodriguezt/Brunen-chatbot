import { describe, expect, it } from 'vitest';
import { COLORES_DE_VIAJE, colorDeViaje, horaDelMinuto, llegaDeVuelta, moverA, trazosPorViaje } from '../panel/admin/modulos/trazado.js';

const lugares = {
  planta: { lat: 0, lng: 0 },
  actum: { lat: 9, lng: 9 },
  A: { lat: 1, lng: 1 },
  B: { lat: 2, lng: 2 },
  C: { lat: 3, lng: 3 },
};
const punto = (clave) => lugares[clave] ?? null;

describe('los trazos de la ruta', () => {
  it('une cada viaje en una sola línea y empieza otro al salir de un depósito', () => {
    const tramos = [
      { desde: 'planta', hasta: 'A' },
      { desde: 'A', hasta: 'actum' },
      { desde: 'actum', hasta: 'B' },
      { desde: 'B', hasta: 'planta' },
    ];
    expect(trazosPorViaje(tramos, punto)).toEqual([
      {
        viaje: 1,
        linea: [
          [0, 0],
          [1, 1],
          [9, 9],
        ],
      },
      {
        viaje: 2,
        linea: [
          [9, 9],
          [2, 2],
          [0, 0],
        ],
      },
    ]);
  });

  it('sigue el recorrido por las calles cuando ya está calculado', () => {
    const [t] = trazosPorViaje([{ desde: 'planta', hasta: 'A' }], punto, () => [
      [0, 0],
      [0, 1],
      [1, 1],
    ]);
    expect(t.linea).toHaveLength(3);
  });

  it('se salta una parada sin ubicación', () => {
    expect(trazosPorViaje([{ desde: 'planta', hasta: 'X' }], punto)).toEqual([]);
  });
});

describe('la lista de la ruta', () => {
  it('pone la parada arrastrada en el lugar donde se soltó', () => {
    const orden = ['A', 'B', 'C'];
    expect(moverA(orden, 'A', 'C')).toEqual(['B', 'C', 'A']);
    expect(moverA(orden, 'C', 'A')).toEqual(['C', 'A', 'B']);
    expect(moverA(orden, 'B', 'B')).toBe(orden);
    expect(moverA(orden, 'X', 'A')).toBe(orden);
  });

  it('dice la hora de un minuto del día', () => {
    expect(horaDelMinuto(600)).toBe('10:00');
    expect(horaDelMinuto(785.4)).toBe('13:05');
    expect(horaDelMinuto(1450)).toBe('0:10');
  });

  it('calcula la vuelta a la planta desde la última parada', () => {
    const plan = { orden: ['A', 'B'], llegadas: { A: 610, B: 630 }, tramos: [{ minutos: 10 }, { minutos: 15 }, { minutos: 12 }] };
    expect(llegaDeVuelta(plan)).toBe(647);
    expect(llegaDeVuelta({ orden: [], llegadas: {}, tramos: [] })).toBeNull();
  });

  it('repite los colores si hay más viajes que colores', () => {
    expect(colorDeViaje(1)).toBe(COLORES_DE_VIAJE[0]);
    expect(colorDeViaje(COLORES_DE_VIAJE.length + 1)).toBe(COLORES_DE_VIAJE[0]);
  });
});
