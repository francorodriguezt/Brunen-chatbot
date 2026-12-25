import { describe, expect, it } from 'vitest';
import { MOTIVOS_DE_FALTANTE, faltaElMotivo, notaDeEntrega, vaciosQueFaltan } from '../panel/repartidor/vacios.js';

// Conocimiento §15: si el cliente entrega menos vacíos de los que había que retirar, el repartidor avisa y justifica el
// faltante (D209). La app pide el motivo antes de confirmar la entrega.
describe('vacíos que faltan en una entrega', () => {
  it('cuenta los que faltan, sin bajar de cero', () => {
    expect(vaciosQueFaltan(8, 10)).toBe(2);
    expect(vaciosQueFaltan(10, 10)).toBe(0);
    expect(vaciosQueFaltan(12, 10)).toBe(0); // trajo de más: los que debía de antes
  });

  it('pide el motivo si faltan y la nota está vacía', () => {
    expect(faltaElMotivo({ retirados: 8, esperados: 10, nota: '  ' })).toBe('Faltan 2 vacíos: escribe por qué en la nota.');
    expect(faltaElMotivo({ retirados: 0, esperados: 1 })).toBe('Falta 1 vacío: escribe por qué en la nota.');
  });

  it('con el motivo escrito, o sin faltante, no pide nada', () => {
    expect(faltaElMotivo({ retirados: 8, esperados: 10, nota: 'Los devuelve la próxima vez' })).toBeNull();
    expect(faltaElMotivo({ retirados: 10, esperados: 10 })).toBeNull();
  });

  it('al corregir una entrega solo lo pide si ahora retira menos que antes: el motivo de la primera vez ya quedó', () => {
    expect(faltaElMotivo({ retirados: 8, esperados: 10, antes: 8 })).toBeNull();
    expect(faltaElMotivo({ retirados: 9, esperados: 10, antes: 8 })).toBeNull();
    expect(faltaElMotivo({ retirados: 7, esperados: 10, antes: 8 })).toBe('Faltan 3 vacíos: escribe por qué en la nota.');
  });

  it('la nota dice qué falta, y ofrece motivos para tocar en vez de escribir', () => {
    expect(notaDeEntrega(0)).toBe('Observación (opcional)');
    expect(notaDeEntrega(2)).toBe('¿Por qué faltan 2 vacíos?');
    expect(notaDeEntrega(1)).toBe('¿Por qué falta 1 vacío?');
    expect(MOTIVOS_DE_FALTANTE.length).toBeGreaterThan(0);
  });
});
