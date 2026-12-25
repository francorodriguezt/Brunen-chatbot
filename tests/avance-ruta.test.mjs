import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { avanceDeRuta, textoAlActualizar, textoSinPublicar } from '../panel/repartidor/avance.js';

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

// "Al apretar Actualizar la ruta no pasa nada" (primera prueba con un repartidor, 2026-12-22): siempre contesta.
describe('textoAlActualizar', () => {
  it('sin entregas dice que es de hoy y que no hay', () => {
    expect(textoAlActualizar([], true)).toBe('Ruta actualizada: no hay entregas para hoy.');
  });
  it.each([
    [['pendiente'], 'Ruta actualizada: queda 1 entrega.'],
    [['entregado', 'pendiente', 'pendiente'], 'Ruta actualizada: quedan 2 entregas.'],
    [['entregado', 'no_se_pudo'], 'Ruta actualizada: no quedan entregas.'],
  ])('con %j cuenta las que faltan', (estados, texto) => {
    expect(textoAlActualizar(paradas(...estados), true)).toBe(texto);
  });
  it('sin señal no dice que se actualizó', () => {
    expect(textoAlActualizar(paradas('pendiente'), false)).toBe('No se pudo actualizar: revisa tu internet e intenta de nuevo.');
  });
});

// En las dos primeras demostraciones la ruta no estaba publicada y no se notaba (D211): se dice arriba.
describe('textoSinPublicar', () => {
  it('con paradas y sin ruta publicada, explica por qué van por comuna y qué hacer', () => {
    expect(textoSinPublicar({ publicada: false, paradas: paradas('pendiente') })).toBe(
      'La oficina todavía no publica la ruta: las paradas van ordenadas por comuna. Cuando la publique, toca «Actualizar la ruta» y verás el orden y la que sigue.',
    );
  });
  it('con la ruta publicada, sin paradas o sin ruta cargada, no dice nada', () => {
    expect(textoSinPublicar({ publicada: true, paradas: paradas('pendiente') })).toBeNull();
    expect(textoSinPublicar({ publicada: false, paradas: [] })).toBeNull();
    expect(textoSinPublicar(null)).toBeNull();
  });
});
