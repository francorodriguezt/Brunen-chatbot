import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { avanceDeRuta } from '../panel/repartidor/avance.js';

const paradas = (...estados) => estados.map((estado) => ({ estado }));

// El avance destacado de "Ruta de hoy" en la app del repartidor (maqueta V07).
describe('avanceDeRuta', () => {
  it('cuenta como listas las entregadas y las que no se pudieron', () => {
    expect(avanceDeRuta(paradas('entregado', 'no_se_pudo', 'pendiente', 'pendiente'))).toEqual({
      cuenta: '2 de 4',
      palabra: 'listas',
      porcentaje: 50,
    });
  });

  it('con una sola parada habla en singular', () => {
    expect(avanceDeRuta(paradas('pendiente'))).toEqual({ cuenta: '0 de 1', palabra: 'lista', porcentaje: 0 });
  });

  it('no llega a 100 % mientras quede una parada', () => {
    expect(avanceDeRuta(paradas(...Array(299).fill('entregado'), 'pendiente')).porcentaje).toBe(99);
    expect(avanceDeRuta(paradas('entregado', 'entregado')).porcentaje).toBe(100);
  });

  it('sin paradas no hay avance que mostrar', () => {
    expect(avanceDeRuta([])).toBeNull();
  });
});

describe('la app del repartidor sin señal', () => {
  it('guarda en el teléfono cada archivo que importa', () => {
    const leer = (ruta) => readFileSync(new URL(`../panel/${ruta}`, import.meta.url), 'utf8');
    const importados = [...leer('repartidor/app.js').matchAll(/from '\.\/([\w-]+\.js)'/g)].map((m) => `/repartidor/${m[1]}`);
    expect(importados).toContain('/repartidor/avance.js');
    for (const archivo of importados) expect(leer('sw.js')).toContain(`'${archivo}'`);
  });
});
