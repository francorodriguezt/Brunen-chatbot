import { describe, expect, it } from 'vitest';
import { estaPermitido, numerosPermitidos } from '../src/index';

// D130: abrir el bot a todos tiene que ser explícito. Teléfonos ficticios.
const UNO = '56900000001';
const OTRO = '56900000002';

describe('NUMEROS_PERMITIDOS', () => {
  it('vacío o sin definir no atiende a nadie', () => {
    expect(estaPermitido({ NUMEROS_PERMITIDOS: '' }, UNO)).toBe(false);
    expect(estaPermitido({ NUMEROS_PERMITIDOS: ' , ' }, UNO)).toBe(false);
    expect(estaPermitido({}, UNO)).toBe(false);
    expect(numerosPermitidos({})).toEqual({ todos: false, numeros: new Set() });
  });

  it('una lista atiende solo a esos números, con o sin "+"', () => {
    const env = { NUMEROS_PERMITIDOS: ` +${UNO} ` };
    expect(estaPermitido(env, UNO)).toBe(true);
    expect(estaPermitido(env, OTRO)).toBe(false);
  });

  it('TODOS, sola y sin importar mayúsculas ni espacios, atiende a todos', () => {
    for (const valor of ['TODOS', 'todos', ' Todos ', 'TODOS,']) {
      expect(numerosPermitidos({ NUMEROS_PERMITIDOS: valor })).toEqual({ todos: true });
      expect(estaPermitido({ NUMEROS_PERMITIDOS: valor }, OTRO)).toBe(true);
    }
  });

  it('TODOS mezclada con números no abre: atiende solo a los números', () => {
    const env = { NUMEROS_PERMITIDOS: `${UNO},TODOS` };
    expect(numerosPermitidos(env)).toEqual({ todos: false, numeros: new Set([UNO]) });
    expect(estaPermitido(env, UNO)).toBe(true);
    expect(estaPermitido(env, OTRO)).toBe(false);
  });

  it('otras palabras parecidas no abren', () => {
    for (const valor of ['*', 'TODO', 'SI', 'all']) expect(estaPermitido({ NUMEROS_PERMITIDOS: valor }, OTRO)).toBe(false);
  });
});
