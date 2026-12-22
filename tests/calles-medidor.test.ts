import { beforeEach, describe, expect, it, vi } from 'vitest';
import { celdaDe, centroDeCelda, codificarRitmo, codificarRodeo, leerRitmo, leerRodeo } from '../src/calles-tabla';
import { crearMedidor, leerMedidor, olvidarCalles } from '../src/calles';
import { PLANTA, distanciaKm, enLineaRecta, evaluarOrden, optimizar, type ParadaParaRuta, type Punto } from '../src/ruta';
import { crearBaseSqlite } from './ayudas';

// Puntos ficticios de Santiago; la tabla también es inventada.
const A: Punto = { lat: -33.44, lng: -70.6 };
const B: Punto = { lat: -33.42, lng: -70.57 };
const C: Punto = { lat: -33.4, lng: -70.55 };

/** Una tabla ficticia: `tramos[i][j]` = [minutos por km recto, rodeo]. */
function tabla(puntos: Punto[], tramos: Array<Array<[number, number]>>) {
  const celdas = puntos.map(celdaDe);
  const orden = celdas.map((c, i) => ({ c, i })).sort((x, y) => x.c - y.c);
  const filas = new Map(
    orden.map(({ c, i }) => [
      c,
      orden
        .map(({ i: j }): [number, number] => tramos[i]?.[j] ?? [1, 1])
        .map(([ritmo, rodeo]) => codificarRitmo(ritmo) + codificarRodeo(rodeo))
        .join(''),
    ]),
  );
  return { celdas: orden.map((o) => o.c), filas };
}

describe('la cuadrícula y los códigos', () => {
  it('un punto cae en la celda cuyo centro queda a menos de 350 metros', () => {
    for (const p of [A, B, C, PLANTA]) expect(distanciaKm(p, centroDeCelda(celdaDe(p)), 1)).toBeLessThan(0.35);
  });

  it('cada valor se guarda en un carácter con menos de 2 % de error', () => {
    for (const ritmo of [0.9, 1.7, 2.4, 3.3, 5, 9]) expect(Math.abs(leerRitmo(codificarRitmo(ritmo), 0) / ritmo - 1)).toBeLessThan(0.02);
    for (const rodeo of [1, 1.25, 1.6, 2.4, 4]) expect(Math.abs(leerRodeo(codificarRodeo(rodeo), 0) / rodeo - 1)).toBeLessThan(0.02);
  });

  it('un valor fuera de rango queda en el extremo, y los códigos no necesitan escaparse en SQL ni en JSON', () => {
    expect(leerRitmo(codificarRitmo(500), 0)).toBeLessThan(20);
    expect(leerRodeo(codificarRodeo(0.2), 0)).toBeCloseTo(1, 5);
    for (let r = 0.5; r < 30; r += 0.05) expect(codificarRitmo(r) + codificarRodeo(r)).not.toMatch(/['"\\\s]/);
  });
});

describe('medir por las calles', () => {
  it('usa el ritmo y el rodeo de la tabla, y la ida puede demorar distinto que la vuelta', () => {
    const { celdas, filas } = tabla(
      [A, B],
      [
        [
          [1, 1],
          [2, 1.4],
        ],
        [
          [4, 2.1],
          [1, 1],
        ],
      ],
    );
    const medir = crearMedidor(celdas, filas);
    const recta = distanciaKm(A, B, 1);
    expect(medir(A, B).minutos / (recta * 2)).toBeCloseTo(1, 1);
    expect(medir(A, B).km / (recta * 1.4)).toBeCloseTo(1, 1);
    expect(medir(B, A).minutos / (recta * 4)).toBeCloseTo(1, 1);
  });

  it('fuera de la zona, o sin la fila, se estima en línea recta como antes', () => {
    const { celdas, filas } = tabla([A, B], [[[9, 4]], [[9, 4]]]);
    const medir = crearMedidor(celdas, filas);
    const rancagua: Punto = { lat: -34.17, lng: -70.74 };
    expect(medir(A, rancagua)).toEqual(enLineaRecta(A, rancagua));
    expect(crearMedidor(celdas, new Map())(A, B)).toEqual(enLineaRecta(A, B));
  });

  it('a pocos metros no se aplica el rodeo de la zona: dos vecinos siguen siendo vecinos', () => {
    const cerca: Punto = { lat: A.lat + 0.001, lng: A.lng };
    const { celdas, filas } = tabla([A, B], [[[9, 4]], [[9, 4]]]);
    expect(crearMedidor(celdas, filas)(A, cerca)).toEqual(enLineaRecta(A, cerca));
  });
});

describe('ordenar con los tiempos de calle', () => {
  const parada = (id: string, punto: Punto): ParadaParaRuta => ({ id, punto, bidones: 5 });

  it('un río entre dos paradas cercanas cambia el orden', () => {
    // Tres parejas a 100 metros, una a cada lado del río: en línea recta conviene ir y volver; cruzando demora media hora.
    const norte = [-70.62, -70.61, -70.6].map((lng, i) => parada(`N${i + 1}`, { lat: -33.4245, lng }));
    const sur = [-70.62, -70.61, -70.6].map((lng, i) => parada(`S${i + 1}`, { lat: -33.4255, lng }));
    const cruces = (orden: string[]) => orden.filter((id, i) => i > 0 && id[0] !== orden[i - 1]?.[0]).length;
    const cruza = (a: Punto, b: Punto) => a.lat > -33.425 !== b.lat > -33.425;
    const medir = (a: Punto, b: Punto) => {
      const recto = enLineaRecta(a, b);
      return cruza(a, b) ? { km: recto.km + 12, minutos: recto.minutos + 30 } : recto;
    };
    const recta = optimizar([...norte, ...sur]);
    const porCalle = optimizar([...norte, ...sur], undefined, undefined, medir);
    expect(cruces(recta.orden)).toBeGreaterThan(2);
    // Los tres del norte van juntos: se cruza una vez de ida y una de vuelta.
    expect(porCalle.orden.join()).toMatch(/N\d,N\d,N\d/);
    expect(cruces(porCalle.orden)).toBeLessThanOrEqual(2);
  });

  it('los minutos del plan salen de los tramos, y sin tabla todo queda igual que antes', () => {
    const paradas = [parada('A', A), parada('B', B), parada('C', C)];
    const antes = evaluarOrden(paradas, ['A', 'B', 'C']);
    expect(antes.minutos).toBe(Math.round((antes.km / 25) * 60 + 3 * 5));
    const lento = evaluarOrden(paradas, ['A', 'B', 'C'], undefined, undefined, undefined, (a, b) => {
      const recto = enLineaRecta(a, b);
      return { km: recto.km, minutos: recto.minutos * 2 };
    });
    expect(lento.km).toBeCloseTo(antes.km, 6);
    expect(lento.minutos).toBe(Math.round((antes.km / 25) * 120 + 3 * 5));
    expect(lento.tramos[0]?.minutos).toBeCloseTo((antes.tramos[0]?.minutos ?? 0) * 2, 6);
  });
});

describe('leer la tabla de la base', () => {
  beforeEach(() => olvidarCalles());

  it('lee las zonas una vez y solo las filas de los puntos que se piden', async () => {
    const db = crearBaseSqlite();
    const { celdas, filas } = tabla(
      [A, B, C],
      [
        [
          [1, 1],
          [3, 2],
          [3, 2],
        ],
        [
          [3, 2],
          [1, 1],
          [3, 2],
        ],
        [
          [3, 2],
          [3, 2],
          [1, 1],
        ],
      ],
    );
    db.sql('INSERT INTO zonas_de_calle (id, celdas, calculado_en) VALUES (1, ?1, ?2)', celdas.join(','), '2026-12-21');
    for (const [celda, hacia] of filas) db.sql('INSERT INTO tiempos_de_calle (celda, hacia) VALUES (?1, ?2)', celda, hacia);
    const preparar = vi.spyOn(db, 'prepare');
    const medir = await leerMedidor(db, [A, B]);
    expect(medir(A, B).minutos / (distanciaKm(A, B, 1) * 3)).toBeCloseTo(1, 1);
    expect(preparar).toHaveBeenCalledTimes(2);
    await leerMedidor(db, [A, B]);
    expect(preparar).toHaveBeenCalledTimes(2); // la segunda vez ya las tiene
    await leerMedidor(db, [A, B, C]);
    expect(preparar).toHaveBeenCalledTimes(3); // solo la que falta
  });

  it('con la tabla vacía o sin la migración, se estima en línea recta', async () => {
    expect((await leerMedidor(crearBaseSqlite(), [A, B]))(A, B)).toEqual(enLineaRecta(A, B));
    olvidarCalles();
    expect((await leerMedidor(crearBaseSqlite('0034'), [A, B]))(A, B)).toEqual(enLineaRecta(A, B));
  });
});
