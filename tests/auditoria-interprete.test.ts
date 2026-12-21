// Reglas que salieron de la auditoría (D198): lo que tienen que reconocer y, sobre todo, lo que NO.
import { describe, expect, it } from 'vitest';
import { nombrePropio } from '../src/datos';
import { interpretar, pideBorrarSusDatos, pideQueSeRepita, preguntaSinEnvase, seArrepintioDeCancelar } from '../src/interprete';
import { preparar } from '../src/texto';

describe('auditoría: reglas del intérprete (D198)', () => {
  it.each([
    'ya no lo quiero',
    'no los quiero',
    'cancela porque no los necesito',
    'déjalo así',
    'mejor no',
    'si no los quiero',
    'compré en otro lado',
  ])('"%s" no es arrepentirse de cancelar', (texto) => expect(seArrepintioDeCancelar(texto)).toBe(false));

  it.each([
    ['trabajan en mi edificio unos maestros', 'dia_de_reparto'],
    ['a qué hora reparten?', 'dia_de_reparto'],
    ['reparten en Macul?', 'dia_de_reparto'],
  ])('"%s" no pregunta por un día', (texto, tipo) => expect(interpretar(texto).tipo_pregunta).not.toBe(tipo));

  it('un pedido que nombra un día sigue siendo un pedido', () => {
    expect(interpretar('2 de 20, reparten el 24?').items).toMatchObject([{ tipo: '20L', cantidad: 2 }]);
    expect(interpretar('mándame 3 de 20 para el 24').intencion).toBe('pedido');
  });

  it.each([
    ['trabajan en año nuevo?', '1 de enero'],
    ['el 31 van a repartir?', '31'],
    ['hay reparto para nochebuena?', '24 de diciembre'],
  ])('"%s" pregunta por el %s', (texto, dia) => {
    const i = interpretar(texto);
    expect(i.tipo_pregunta).toBe('dia_de_reparto');
    expect(i.fecha_texto).toContain(dia);
  });

  it.each(['no me manden más agua', 'mi número es 5', 'saca los vacíos', 'borra el pedido', 'no me llamen antes de las 10'])(
    '"%s" no pide borrar sus datos',
    (texto) => expect(pideBorrarSusDatos(texto)).toBe(false),
  );

  it.each(['3 de 20 para el miércoles', 'me gusta todos los días tomar agua', 'cada bidón cuánto sale?', '1 vez más'])(
    '"%s" no es un pedido que se repite',
    (texto) => expect(pideQueSeRepita(texto)).toBe(false),
  );

  it('"no tengo envases vacíos" no es no tener envases', () => {
    expect(preguntaSinEnvase('no tengo envases vacíos')).toBe(false);
    expect(preguntaSinEnvase('y si no tengo bidón cuánto sale')).toBe(true);
  });

  it.each([
    ['me llamo pedro', 'Pedro'],
    ['Hola, mi nombre es Ana María', 'Ana María'],
    ['soy Camila Ficticia', 'Camila Ficticia'],
    ['soy la hija de la señora', null],
    ['soy nuevo', null],
    ['me llamo la atención el precio 3', null],
  ])('"%s" → %s', (texto, nombre) => expect(nombrePropio(texto)).toBe(nombre));

  it.each([
    ['una docena de 20', '12 de 20'],
    ['media docena de bidones', '6 bidones'],
    ['2 docenas', '24'],
    ['un par de 12', '2 de 12'],
  ])('"%s" se lee "%s"', (texto, preparado) => expect(preparar(texto)).toBe(preparado));

  it.each(['que pasen mañana', 'feliz navidad, me mandas 2 de 20?', 'para todos los días 2 de 20'])(
    '"%s" no es solo una despedida',
    (texto) => expect(interpretar(texto).intencion).not.toBe('cierre'),
  );
});
