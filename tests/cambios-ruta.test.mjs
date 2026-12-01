import { describe, expect, it } from 'vitest';
import { firmaDeCambios, textoBidones, textoDeCambios } from '../panel/repartidor/cambios.js';

// Todo ficticio.
describe('aviso de cambios sin publicar en la app del repartidor (D102)', () => {
  it('nombra a quién se agregó al final y quién ya no va', () => {
    expect(textoDeCambios({ agregadas: [{ nombre: 'Ana Prueba', comuna: 'Ñuñoa' }], quitadas: [] })).toBe(
      'Se agregó Ana Prueba (Ñuñoa) al final.',
    );
    expect(
      textoDeCambios({
        agregadas: [
          { nombre: 'Ana', comuna: 'Ñuñoa' },
          { nombre: 'Luis', comuna: '' },
        ],
        quitadas: [
          { nombre: 'Pedro', comuna: 'Macul' },
          { nombre: '', comuna: '' },
        ],
      }),
    ).toBe('Se agregaron Ana (Ñuñoa) y Luis al final. Ya no van Pedro (Macul) y un cliente.');
  });
  it('sin cambios no hay texto ni firma; otro cambio da otra firma', () => {
    expect(textoDeCambios(null)).toBe('');
    expect(firmaDeCambios('2026-11-27', { agregadas: [], quitadas: [] })).toBe('');
    const una = firmaDeCambios('2026-11-27', { agregadas: [{ nombre: 'Ana', comuna: '' }], quitadas: [] });
    const otra = firmaDeCambios('2026-11-27', {
      agregadas: [
        { nombre: 'Ana', comuna: '' },
        { nombre: 'Luis', comuna: '' },
      ],
      quitadas: [],
    });
    expect(una).not.toBe('');
    expect(una).not.toBe(otra);
  });
});

describe('textoBidones (D135)', () => {
  it('lleva una sola "y", antes del último tamaño', () => {
    expect(textoBidones({ '20L': 16, '12L': 1, '10L': 1 })).toBe('16 de 20 L, 1 de 12 L y 1 de 10 L');
    expect(textoBidones({ '20L': 3, '10L': 2 })).toBe('3 de 20 L y 2 de 10 L');
    expect(textoBidones({ '12L': 4 })).toBe('4 de 12 L');
    expect(textoBidones({ '20L': 0 })).toBe('');
    expect(textoBidones(undefined)).toBe('');
  });
});
