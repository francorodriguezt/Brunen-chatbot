import { describe, expect, it } from 'vitest';
import {
  interpretar,
  cantidadDespuesDelTamano,
  cantidadSinDecidir,
  diaDePago,
  diaPorElegir,
  diceSerEmpresa,
  fechasPedidasDistintas,
  habloConDuda,
  otroProductoPedido,
  preferenciaDeHorario,
} from '../src/interprete';
import mensajes from './mensajes.json';

// Cada mensaje real que el bot entienda mal se agrega (anonimizado) a tests/mensajes.json.
describe('interpretar: casos de tests/mensajes.json', () => {
  it.each(mensajes.casos.map((caso) => [caso.mensaje, caso.esperado] as const))('%s', (mensaje, esperado) => {
    expect(interpretar(mensaje)).toMatchObject(esperado);
  });
});

describe('interpretar: pedidos para otro lugar (D137)', () => {
  it('guarda el lugar si no es su casa ni una comuna', () => {
    expect(interpretar('5 para el local del centro')).toEqual({
      intencion: 'pedido',
      items: [{ tipo: 'no_especificado', cantidad: 5 }],
      accion: 'preguntar_tipo',
      lugar_mencionado: 'local del centro',
    });
    expect(interpretar('quería encargar 6 recargas para la oficina por favor\nmuchas gracias').lugar_mencionado).toBe('oficina');
    expect(interpretar('Hola\n3 para bodega norte')).toMatchObject({
      intencion: 'pedido',
      items: [{ cantidad: 3 }],
      lugar_mencionado: 'bodega norte',
    });
  });

  it('no confunde su casa, una fecha, una comuna ni a quién se lo entregan', () => {
    for (const texto of [
      '2 recargas para mi casa porfa',
      '3 de 20 para mañana',
      'quiero 2 de 20 para el viernes',
      '4 para Macul',
      '2 de 20 para cuando se pueda',
      'quiero 2 de 20 para hoy gracias',
    ]) {
      expect(interpretar(texto).lugar_mencionado, texto).toBeUndefined();
    }
    expect(interpretar('5 para retirar').intencion).not.toBe('pedido');
    expect(interpretar('2 para el repartidor').intencion).not.toBe('pedido');
  });
  it('el lugar también puede ir antes de la cantidad (46, simulador)', () => {
    // Antes solo se miraba lo que venía al final del mensaje: "para la oficina 2 de 20" se confirmaba a la dirección de la ficha.
    expect(interpretar('para la oficina 2 de 20').lugar_mencionado).toBe('oficina');
    expect(interpretar('para el local del centro 5 de 20').lugar_mencionado).toBe('local del centro');
    expect(interpretar('para la bodega quiero 3 de 20').lugar_mencionado).toBe('bodega');
    expect(interpretar('Hola, para la oficina necesito 2 de 20 por favor').lugar_mencionado).toBe('oficina');
    // Si además dice otra cosa con "para" al final, se sigue encontrando el lugar.
    expect(interpretar('para la oficina 2 de 20 para mañana').lugar_mencionado).toBe('oficina');
  });

  it('una fecha o un momento antes de la cantidad no son un lugar', () => {
    for (const texto of [
      'para mañana 2 de 20',
      'para hoy 3 de 20',
      'para el viernes 3 de 20',
      'para el próximo lunes 2 de 20',
      'para mi casa 2 de 20',
      'para Macul 2 de 20',
      'para mañana a las 10 quiero 2 de 20',
      'para esta semana 4 de 20',
      'para dentro de 2 días 2 de 20',
      'para el 15 de diciembre 3 de 20',
      'para ver 2 de 20',
      'para pedir 2 de 20',
    ]) {
      expect(interpretar(texto).lugar_mencionado, texto).toBeUndefined();
    }
  });

  it('una fecha al final del mensaje tampoco es un lugar', () => {
    for (const texto of [
      '2 de 20 para el próximo lunes',
      '2 de 20 para otro día',
      '2 de 20 para la otra semana',
      '2 de 20 para el otro lunes',
      '2 de 20 para navidad',
      '2 de 20 para año nuevo',
      '2 de 20 para el cumple',
    ]) {
      expect(interpretar(texto).lugar_mencionado, texto).toBeUndefined();
    }
  });

  it('un momento del día o una ocasión no son un lugar (D125)', () => {
    // Si se tomaran como lugar, el bot no daría el precio ni diría dónde entrega.
    const momentos = [
      'temprano porfa',
      'antes del almuerzo',
      'el mediodía',
      'medio día',
      'la once',
      'primera hora',
      'un rato más',
      'el finde',
      'el asado',
    ];
    for (const momento of momentos) {
      expect(interpretar(`2 de 20 para ${momento}`).lugar_mencionado, momento).toBeUndefined();
    }
  });

  it('la casa o el depto de otra persona es otro lugar; el suyo no (D148, simulador)', () => {
    // "casa" a secas es la suya, pero "casa de mi mamá" no: antes se confirmaba sola con la dirección de la ficha.
    expect(interpretar('2 de 20 para la casa de mi mamá').lugar_mencionado).toBe('casa de mi mama');
    expect(interpretar('para la casa de mi suegra quiero 2 de 20').lugar_mencionado).toBe('casa de mi suegra');
    expect(interpretar('mándame 2 de 20 a la casa de mi hermana').lugar_mencionado).toBe('casa de mi hermana');
    expect(interpretar('2 de 20 para el depto de mi hijo').lugar_mencionado).toBe('depto de mi hijo');
    for (const texto of ['2 de 20 para mi casa', '2 de 20 para la casa', '2 de 20 a mi casa', '2 de 20 en mi casa', '2 de 20 en casa']) {
      expect(interpretar(texto).lugar_mencionado, texto).toBeUndefined();
    }
  });

  it('el lugar vale aunque diga también su comuna: la de la ficha podría ser la misma (D148, simulador)', () => {
    // Antes, con una comuna en el mensaje no se buscaba el lugar: "a la oficina, Ñuñoa" de un vecino de Ñuñoa se confirmaba a su casa.
    expect(interpretar('2 de 20 a la oficina, Ñuñoa')).toMatchObject({ lugar_mencionado: 'oficina', comuna_mencionada: 'Ñuñoa' });
    expect(interpretar('2 de 20 para la oficina en Ñuñoa')).toMatchObject({
      lugar_mencionado: 'oficina en nunoa',
      comuna_mencionada: 'Ñuñoa',
    });
    expect(interpretar('2 de 20 a la casa de mi mamá en Ñuñoa')).toMatchObject({ lugar_mencionado: 'casa de mi mama en nunoa' });
    expect(interpretar('mándame 2 de 20 donde mi mamá, Ñuñoa')).toMatchObject({ lugar_mencionado: 'mama' });
    expect(interpretar('2 de 20 en la bodega de Ñuñoa')).toMatchObject({ lugar_mencionado: 'bodega de nunoa' });
    // Una comuna sola sigue siendo una comuna y no un lugar.
    for (const texto of ['2 de 20 para Ñuñoa', '2 de 20 en Ñuñoa', '2 de 20 a Providencia', 'quiero 2 de 20 para Las Condes']) {
      expect(interpretar(texto).lugar_mencionado, texto).toBeUndefined();
    }
  });

  it('"a la oficina", "en la bodega" o "al local" también son otro lugar, con o sin "para" (D148, simulador)', () => {
    expect(interpretar('mándame 2 de 20 a la oficina').lugar_mencionado).toBe('oficina');
    expect(interpretar('2 de 20 en la bodega').lugar_mencionado).toBe('bodega');
    expect(interpretar('2 de 20 al local').lugar_mencionado).toBe('local');
    expect(interpretar('2 de 20 al taller').lugar_mencionado).toBe('taller');
    expect(interpretar('2 de 20, esta vez en la sucursal del centro').lugar_mencionado).toBe('sucursal del centro');
    expect(interpretar('a la oficina 3 de 20').lugar_mencionado).toBe('oficina');
    expect(interpretar('2 de 20 a la oficina por favor').lugar_mencionado).toBe('oficina');
    expect(interpretar('2 de 20 a la oficina de mi hermano para mañana').lugar_mencionado).toBe('oficina de mi hermano');
    // La casa de un familiar o conocido, dicha con "donde" o con "a": la lista de parentescos es cerrada.
    expect(interpretar('2 de 20 donde mi mamá').lugar_mencionado).toBe('mama');
    expect(interpretar('mándaselos a mi hermana 2 de 20').lugar_mencionado).toBe('hermana');
  });

  it('el lugar que viene después de una fecha con "para" tampoco se pierde (exploración con mensajes etiquetados, D149)', () => {
    expect(interpretar('quiero 6 de 20 para el viernes para la casa de mi mamá').lugar_mencionado).toBe('casa de mi mama');
    expect(interpretar('quiero 6 bidones de 12 para mañana y para la oficina').lugar_mencionado).toBe('oficina');
    expect(interpretar('necesito 3 de 20 pago en efectivo para el jueves para la bodega').lugar_mencionado).toBe('bodega');
    // Con el lugar primero sigue dando solo el lugar, sin arrastrar la fecha que viene después.
    expect(interpretar('quiero 2 de 20 para la oficina para el viernes').lugar_mencionado).toBe('oficina');
    // Una fecha o una cortesía con "para" no son un lugar.
    for (const texto of [
      'quiero 2 de 20 para el viernes para hoy',
      '2 de 20 para mañana para el lunes',
      '2 de 20 para el viernes para Ñuñoa',
    ]) {
      expect(interpretar(texto).lugar_mencionado, texto).toBeUndefined();
    }
  });

  it('una hora, un momento o una indicación de entrega no son otro lugar aunque lleven "a" o "en" (D148)', () => {
    for (const texto of [
      '2 de 20 a las 5',
      '2 de 20 en la mañana',
      '2 de 20 en la tarde',
      '2 de 20 a la brevedad',
      '2 de 20 en conserjería',
      '2 de 20, déjalos en la portería',
      '2 de 20 a la entrada',
      '2 de 20 en el estacionamiento',
      '2 de 20 al mediodía',
      '2 de 20 a domicilio',
      '2 de 20 donde siempre',
      '2 de 20 donde mismo',
      '2 de 20 donde de costumbre',
      '2 de 20 donde la vez pasada',
    ]) {
      expect(interpretar(texto).lugar_mencionado, texto).toBeUndefined();
    }
  });

  it('"5 para retirar en la bodega" sigue siendo devolver vacíos, no un pedido (D105, D148)', () => {
    expect(interpretar('5 para retirar en la bodega').intencion).not.toBe('pedido');
    expect(interpretar('2 para devolver a la oficina').intencion).not.toBe('pedido');
  });
});

describe('interpretar: forma exacta del resultado', () => {
  it('un pedido que además pregunta algo guarda la pregunta (D95)', () => {
    expect(interpretar('mandame 2 de 20, a que hora llegan?')).toEqual({
      intencion: 'pedido',
      items: [{ tipo: '20L', cantidad: 2 }],
      tipo_pregunta: 'horario',
    });
    // "Entrega el viernes" en un pedido no es una pregunta por el horario.
    expect(interpretar('quiero 2 de 20 con entrega el viernes').tipo_pregunta).toBeUndefined();
  });

  it('un pedido completo no trae acción ni claves de más', () => {
    expect(interpretar('Hola, me puede traer 2 bidones de 20 mañana?')).toEqual({
      intencion: 'pedido',
      items: [{ tipo: '20L', cantidad: 2 }],
      fecha_texto: 'mañana',
    });
  });

  it('un pedido sin tipo pide el tipo', () => {
    expect(interpretar('quiero 4 bidones')).toEqual({
      intencion: 'pedido',
      items: [{ tipo: 'no_especificado', cantidad: 4 }],
      accion: 'preguntar_tipo',
    });
  });

  it('un reclamo se escala y conserva lo que pidió, para que la persona lo vea', () => {
    expect(interpretar('el bidón de ayer venía con el sello roto')).toEqual({
      intencion: 'reclamo',
      items: [],
      accion: 'escalar',
    });
  });

  it('una comuna fuera de zona se informa tal cual; decidir qué hacer es de la etapa de pedidos', () => {
    expect(interpretar('2 de 20 para Maipú')).toEqual({
      intencion: 'pedido',
      items: [{ tipo: '20L', cantidad: 2 }],
      comuna_mencionada: 'Maipú',
    });
  });
});

describe('interpretar: prioridades', () => {
  it('reclamo y factura ganan sobre el pedido', () => {
    expect(interpretar('quiero 2 de 20 y necesito la factura').intencion).toBe('factura');
    expect(interpretar('quiero 2 de 20, el último venía roto').intencion).toBe('reclamo');
  });

  it('con un reclamo y una factura en el mismo mensaje gana el reclamo', () => {
    expect(interpretar('me llegó roto y necesito factura').intencion).toBe('reclamo');
  });

  it('una pregunta sin verbo de pedir no es un pedido aunque nombre bidones', () => {
    expect(interpretar('cuanto sale el bidon de 20?').intencion).toBe('pregunta');
  });

  it('"lo de siempre" con bidones nombrados es un pedido', () => {
    expect(interpretar('lo de siempre, 3 de 20').intencion).toBe('pedido');
  });

  it('un saludo con contenido se clasifica por el contenido', () => {
    expect(interpretar('hola, necesito 2 de 20').intencion).toBe('pedido');
    expect(interpretar('hola, cuanto sale el de 12?').intencion).toBe('pregunta');
  });
});

describe('interpretar: robustez', () => {
  it('texto vacío o solo signos queda desconocido', () => {
    expect(interpretar('').intencion).toBe('desconocido');
    expect(interpretar('   ').intencion).toBe('desconocido');
    expect(interpretar('???').intencion).toBe('desconocido');
  });

  it('tolera mayúsculas, tildes faltantes y espacios de más', () => {
    expect(interpretar('  QUIERO   DOS   VIDONES   DE   VEINTE  ')).toEqual({
      intencion: 'pedido',
      items: [{ tipo: '20L', cantidad: 2 }],
    });
  });

  it('un mensaje enorme se procesa rápido y sin fallar', () => {
    const largo = '2 de 20 y '.repeat(2000);
    const inicio = performance.now();
    const resultado = interpretar(largo);
    expect(performance.now() - inicio).toBeLessThan(500);
    expect(resultado.intencion).toBe('pedido');
    expect(resultado.items).toEqual([{ tipo: '20L', cantidad: 4000 }]);
  });
});

describe('interpretar: repetir pedido solo con frases específicas', () => {
  it.each([
    'cuánto me cobraron la semana pasada?',
    'la semana pasada llegó tarde',
    'cuánto sale lo mismo de siempre?',
    'la última vez no vino nadie',
  ])('%s no es repetir_pedido', (mensaje) => {
    expect(interpretar(mensaje).intencion).not.toBe('repetir_pedido');
  });

  it.each(['repite el pedido', 'lo de la semana pasada', 'lo mismo de siempre', 'como siempre'])('%s sí es repetir_pedido', (mensaje) => {
    expect(interpretar(mensaje).intencion).toBe('repetir_pedido');
  });
});

describe('interpretar: mensajes con trampa (D121)', () => {
  it('una calle con nombre de fecha no es una fecha', () => {
    expect(interpretar('5 bidones de 20 a Av. 10 de Julio 450').fecha_texto).toBeUndefined();
    expect(interpretar('2 de 20 el 10 de julio').fecha_texto).toBe('10 de julio');
  });

  it('«pal 15» (para el 15) es una fecha; los litros y las cantidades pegadas no (revisión de D151)', () => {
    expect(interpretar('3 de 20 pal 15').fecha_texto).toBe('el 15');
    expect(interpretar('necesito pal 20 tres de 20').fecha_texto).toBe('el 20');
    expect(interpretar('3 de 20 pal viernes').fecha_texto).toBe('viernes');
    expect(interpretar('quiero 3 pal 20 lts').fecha_texto).toBeUndefined();
    expect(interpretar('quiero 3 pal 20 de 12').fecha_texto).toBeUndefined();
  });
  it('el día que se nombra para pagar («pago el viernes», «transfiero el lunes») no es la fecha de entrega (revisión de D151)', () => {
    for (const texto of ['3 de 20, pago el viernes', '3 de 20 y te pago el lunes', '3 de 20, transfiero el lunes', '3 de 20 pago el 15']) {
      expect(interpretar(texto).fecha_texto, texto).toBeUndefined();
      expect(diaDePago(texto), texto).toBeDefined();
    }
    // Si además dice cuándo quiere el pedido, esa es la fecha.
    expect(interpretar('3 de 20 mañana, pago el viernes').fecha_texto).toBe('mañana');
    expect(interpretar('para el lunes 3 de 20, y pago el viernes').fecha_texto).toBe('lunes');
    // Lo que encontró el explorador: con «para» delante o la forma de pago en medio, el día es la entrega.
    const entregas: Array<[string, string]> = [
      ['quisiera 8x12 para el viernes transfiero', 'viernes'],
      ['necesito 4 de 20 y pago por transferencia el lunes', 'lunes'],
      ['envíame tres botellones de 20 para mañana, transfiero', 'mañana'],
      ['ponme 3 de 20, pago en efectivo el lunes', 'lunes'],
      ['me puede traer 3 bidones de 20 el lunes transfiero', 'lunes'],
      ['3 de 20 y el viernes transfiero', 'viernes'],
      ['quisiera 6 recargas de 20, transfiero, el lunes', 'lunes'],
    ];
    for (const [texto, dia] of entregas) {
      expect(interpretar(texto).fecha_texto, texto).toBe(dia);
      expect(diaDePago(texto), texto).toBeUndefined();
    }
    // «Para el viernes» sigue siendo la entrega, aunque hable de cómo paga.
    for (const texto of ['3 de 20 para el viernes, pago en efectivo', '3 de 20 pago efectivo para el viernes', '3 de 20 el viernes']) {
      expect(interpretar(texto).fecha_texto, texto).toBe('viernes');
      expect(diaDePago(texto), texto).toBeUndefined();
    }
  });
  it('«cuando llegue» hablando del pago o de un aviso no es la fecha del pedido; hablando de él, sí es vaga (revisión de D151)', () => {
    expect(interpretar('3 de 20, pago cuando llegue').fecha_texto).toBeUndefined();
    expect(interpretar('mándame 3 de 20 para mañana y pago cuando llegue el repartidor').fecha_texto).toBe('mañana');
    expect(interpretar('3 de 20, avísame cuando llegue').fecha_texto).toBeUndefined();
    expect(interpretar('3 de 20 y te pago en efectivo cuando llegue').fecha_texto).toBeUndefined();
    expect(interpretar('3 de 20 cuando pueda').fecha_texto).toBe('cuando pueda');
    expect(interpretar('mándalos cuando regrese de viaje, 3 de 20').fecha_texto).toBe('cuando regrese');
    expect(interpretar('pago el viernes, mándame 3 de 20 cuando pueda').fecha_texto).toBe('cuando pueda');
  });
  it('un pedido sin vacíos no los menciona', () => {
    expect(interpretar('2 de 20 para mañana').menciona_vacios).toBeUndefined();
  });

  it('un pedido que habla de los vacíos sin separarlos con una coma sigue siendo un pedido (D148, simulador)', () => {
    // Antes solo se separaban con una coma, un punto o una "y": sin ellos todo se leía como una devolución y el pedido se perdía.
    for (const [texto, items] of [
      ['hola 2 de 20 los vacios los deje en conserjeria', [{ tipo: '20L', cantidad: 2 }]],
      ['2 de 20 dejo los vacíos afuera', [{ tipo: '20L', cantidad: 2 }]],
      ['2 de 20 cambio por 2 vacios', [{ tipo: '20L', cantidad: 2 }]],
      ['quiero 3 de 20 los vacíos están en la portería', [{ tipo: '20L', cantidad: 3 }]],
      ['2 de 20 tengo 2 vacios', [{ tipo: '20L', cantidad: 2 }]],
      // "vacíos" suelto, con otras palabras entre los bidones y ellos.
      ['hola 3 de 20 pago efectivo vacios en conserjeria', [{ tipo: '20L', cantidad: 3 }]],
      ['3 de 20 pago transferencia vacios afuera', [{ tipo: '20L', cantidad: 3 }]],
      ['2 de 20 para mañana vacios en la porteria', [{ tipo: '20L', cantidad: 2 }]],
      ['2 de 20 para mañana con vacios', [{ tipo: '20L', cantidad: 2 }]],
      [
        'buenas 2 de 20 y 1 de 12 los envases quedaron en conserjeria',
        [
          { tipo: '20L', cantidad: 2 },
          { tipo: '12L', cantidad: 1 },
        ],
      ],
    ] as const) {
      expect(interpretar(texto), texto).toMatchObject({ intencion: 'pedido', items, menciona_vacios: true });
    }
  });

  it('el pedido que viene después de la frase de los vacíos, sin coma, tampoco se pierde (revisión de D148)', () => {
    for (const [texto, items] of [
      ['hola tengo 3 vacios mandame 3 de 20', [{ tipo: '20L', cantidad: 3 }]],
      ['los vacios quedaron en conserjeria quiero 2 de 20', [{ tipo: '20L', cantidad: 2 }]],
      ['buenas dejo los vacios afuera necesito 4 de 20', [{ tipo: '20L', cantidad: 4 }]],
    ] as const) {
      expect(interpretar(texto), texto).toMatchObject({ intencion: 'pedido', items, menciona_vacios: true });
    }
  });

  it('separa por la "y" aunque venga rodeada de varios espacios o de un salto de línea (alerta de CodeQL)', () => {
    // El separador ya no se traga los espacios de la "y" (era cuadrático con muchos espacios); cada parte se normaliza sola.
    for (const texto of ['2 de 20     y     tengo 3 vacios', '2 de 20\ny tengo 3 vacios', 'tengo 3 vacios Y 2 de 20']) {
      expect(interpretar(texto), texto).toMatchObject({
        intencion: 'pedido',
        items: [{ tipo: '20L', cantidad: 2 }],
        menciona_vacios: true,
      });
    }
  });

  it('lo que solo cuenta o devuelve los vacíos sigue siendo un aviso de envases (D148)', () => {
    for (const texto of [
      'tengo 2 bidones de 20 vacíos para devolver',
      '2 de 20 vacíos',
      'retiren 2 de 20',
      'te dejé 2 vacíos en conserjería',
      'los vacíos quedaron en conserjería',
      'tengo 3 vacíos, los dejo afuera',
    ]) {
      expect(interpretar(texto).intencion, texto).toBe('envases');
    }
  });

  it('un emoji que no es de visto bueno sigue yendo a una persona', () => {
    expect(interpretar('😡').intencion).toBe('desconocido');
  });
});

describe('interpretar: casos de la revisión del PR 1 (D105)', () => {
  it('"para" seguido de algo que no es un lugar no es un pedido', () => {
    expect(interpretar('5 para retirar').intencion).toBe('envases');
    expect(interpretar('2 para devolver').intencion).toBe('envases');
    for (const texto of ['5 para devolverlos', '2 para el repartidor', '1 para consultar', '5 para cuando?']) {
      expect(interpretar(texto).intencion, texto).not.toBe('pedido');
    }
  });

  it('un lugar o una comuna después de la cantidad sigue siendo un pedido', () => {
    for (const texto of ['5 para la sucursal', '4 para el local', '5 para Las Condes', 'y 6 vitacura']) {
      expect(interpretar(texto).intencion, texto).toBe('pedido');
    }
  });

  it('preguntar cómo o a dónde transferir no es avisar que pagó', () => {
    for (const texto of [
      'A qué cuenta le transfiero?',
      'Cómo les transfiero?',
      'Le transfiero o pago en efectivo?',
      'a donde transfiero',
    ]) {
      expect(interpretar(texto), texto).toMatchObject({ intencion: 'pregunta', tipo_pregunta: 'pago' });
    }
    expect(interpretar('Ya le transfiero').intencion).toBe('pago');
  });

  it('"nadie vino" es un reclamo, aunque hable de los bidones', () => {
    expect(interpretar('los bidones quedaron afuera todo el dia y nadie vino').intencion).toBe('reclamo');
  });
});

describe('interpretar: lo que faltó es plata, no un bidón (P16, chats reales)', () => {
  it('"me faltó el total" al pagar no es un reclamo', () => {
    expect(interpretar('si me faltó eso no le envié el total').intencion).not.toBe('reclamo');
    expect(interpretar('me faltaron 500 pesos').intencion).not.toBe('reclamo');
  });

  it('un faltante de bidones sigue siendo un reclamo, aunque hable de pagar', () => {
    for (const texto of ['me faltó 1 bidón', 'me faltaron 2 de 20', 'me faltó 1 bidón, ya transferí', 'me faltó agua']) {
      expect(interpretar(texto).intencion, texto).toBe('reclamo');
    }
  });
});

describe('interpretar: la cantidad sola es un pedido sin tamaño (P16, Franco 2026-12-02)', () => {
  it.each(['6', 'hola 6', '6 por ahora', 'ok 4 gracias', 'Hola\nya le aviso\n6', '1', '50'])('"%s"', (texto) => {
    const r = interpretar(texto);
    expect(r.intencion).toBe('pedido');
    expect(r.accion).toBe('preguntar_tipo');
    expect(r.items).toEqual([{ tipo: 'no_especificado', cantidad: Number(texto.match(/\d+/)?.[0]) }]);
  });

  it('"4 Los Aromos": la cantidad y el lugar, para que una persona confirme dónde se entrega', () => {
    expect(interpretar('Hola\n4 Los Aromos\nGracias')).toMatchObject({
      intencion: 'pedido',
      items: [{ tipo: 'no_especificado', cantidad: 4 }],
      lugar_mencionado: 'los aromos',
    });
  });

  it('no es un pedido: un tamaño solo, una cantidad enorme, una pregunta, una hora, una fecha, plata o un número con unidad', () => {
    for (const texto of [
      '20',
      '12',
      '10',
      '0',
      '51',
      '¿6?',
      '6?',
      '5 hrs',
      '2 litros',
      '3 pesos',
      '12 Octubre',
      '4 de Mayo',
      '3 Hrs',
      'hola',
    ]) {
      expect(interpretar(texto).intencion, texto).not.toBe('pedido');
    }
  });

  it('no pisa lo que ya se entendía: una comuna, un tamaño o un verbo de pedir', () => {
    expect(interpretar('5 vitacura')).toMatchObject({ intencion: 'pedido', comuna_mencionada: 'Vitacura' });
    expect(interpretar('quiero 3')).toMatchObject({ intencion: 'pedido', items: [{ cantidad: 3 }] });
    expect(interpretar('3 de 20')).toMatchObject({ items: [{ tipo: '20L', cantidad: 3 }] });
  });
});

describe('preferenciaDeHorario: el horario como lo escriben en los chats (P16)', () => {
  it.each([
    ['necesito 7 bidones de 20 para mañana, horario de 9 a 14:00 hrs', 'horario de 9 a 14'],
    ['7 de 20 mañana, recibo de 9 a 14 hrs', 'de 9 a 14 hrs'],
    ['Gracias, recuerdo horario de 9 a 14:00 hrs.', 'horario de 9 a 14'],
  ])('"%s"', (texto, esperado) => {
    expect(preferenciaDeHorario(texto)).toBe(esperado);
  });

  it('un tamaño o una comuna no son una hora', () => {
    for (const texto of ['7 de 20 para Las Condes', 'hola 3 de 20 de 10 a 12', '2 de 20 a domicilio']) {
      expect(preferenciaDeHorario(texto), texto).toBeUndefined();
    }
  });
});

describe('cantidadSinDecidir: la cantidad que el cliente dejó por elegir o corrigió (D148)', () => {
  it.each([
    '2 o 3 de 20',
    'dos o tres de 20',
    'de 2 a 3 bidones de 20',
    'entre 2 y 3 de 20',
    '2-3 de 20',
    '2 – 3 bidones',
    '2/3 de 20',
    'unos 3 o 4 de 20',
    '2 de 20 o 3 de 12',
    // Un número distinto para "si se puede" (hueco de D148).
    '2 de 20, si puedes 3',
    '2 de 20 si pueden 3 mejor',
    '2 de 20, si se puede 3',
    // Con otras formas de decir la cantidad, y con una fecha en medio (exploración con mensajes etiquetados, D149).
    'quiero 4x20 si puedes 3',
    'quiero 8 recargas de 20, para mañana, si puedes 3',
    'necesito 6 botellones de 20 para el viernes, si puedes 8',
    // Con otras cosas en medio (fecha, forma de pago, cortesía): el "si puedes N" sigue siendo otra cantidad.
    'quiero 3 de 20 para el viernes, pago en efectivo, gracias de antemano por la ayuda, si puedes 4',
    'oye me traes 10 bidones de 20 litros transfiero para el sábado y si puedes 3',
    // Corregida en el mismo mensaje.
    'no quiero 2 de 20, quiero 3',
    'no, 3 de 20',
    '2 de 20, no 3',
    'no son 2, son 3 de 20',
    'quise decir 3 de 20',
    'me equivoqué, son 3',
    'perdón, me confundí: 3 de 20',
  ])('"%s"', (texto) => {
    expect(cantidadSinDecidir(texto)).toBe(true);
  });

  it('dos pedidos juntos, una hora, una fecha, una dirección o un "no" sin cantidad no son cantidades a elegir', () => {
    for (const texto of [
      '2 de 20 y 3 de 12',
      '2 de 20 3 de 12',
      'dos de 20 y uno de 12',
      'quiero 2 de 20 para el 10/12',
      'recibo de 9 a 14 hrs',
      'de 10 a 12 de la mañana',
      'Los Aromos 77, depto 502',
      '2 de 20 o más si hay',
      '2 de 20, si puedes mándalos en la tarde',
      'si puedes, 2 de 20',
      'si puedes a las 5, 2 de 20',
      'mándame 2 de 20 a las 5',
      'son 2 de 20, gracias',
      '2 de 20, no tengo efectivo',
      'no es necesario que sea hoy, 2 de 20',
      'no hay nadie en la tarde, 2 de 20',
      'no tengo vacíos, 2 de 20',
    ]) {
      expect(cantidadSinDecidir(texto), texto).toBe(false);
    }
  });

  it('los vacíos "5 o 6" o el número de un departamento "12 o 13" no son la cantidad del pedido (revisión de D148)', () => {
    for (const texto of [
      '2 de 20, tengo 5 o 6 vacíos',
      '2 de 20 tengo 5 o 6 envases',
      'depto 12 o 13, mándame 2 de 20',
      'piso 4 o 5, 2 de 20',
    ]) {
      expect(cantidadSinDecidir(texto), texto).toBe(false);
    }
  });
});

describe('diaPorElegir: el día que el cliente dejó a elegir entre dos (hueco de D148)', () => {
  it.each([
    ['2 de 20 para el viernes o sábado', 'viernes o sábado'],
    ['mándame 2 de 20 el lunes o martes', 'lunes o martes'],
    ['2 de 20, mañana o pasado mañana', 'mañana o pasado mañana'],
    ['2 de 20 jueves o el miércoles', 'jueves o el miércoles'],
  ])('"%s"', (texto, frase) => {
    expect(diaPorElegir(texto)).toBe(frase);
  });

  it('un solo día, un rango o un día que descarta no son días a elegir', () => {
    for (const texto of [
      '2 de 20 el viernes',
      'de lunes a viernes, 2 de 20',
      'no puedo lunes o martes, mándalos el miércoles',
      'no estoy sábado o domingo, 2 de 20',
      '2 de 20, sábado o domingo no estoy',
      '2 de 20 el lunes y el martes',
      'o sea, 2 de 20 el viernes',
    ]) {
      expect(diaPorElegir(texto), texto).toBeNull();
    }
  });
});

describe('fechasPedidasDistintas: dos días distintos con "para" en el mismo mensaje (exploración, D149)', () => {
  it.each([
    ['2 de 20 para mañana para el 15 de enero', ['mañana', '15 de enero']],
    ['necesito 3 de 20 para el viernes, para hoy', ['viernes', 'hoy']],
    ['quiero 5 de 12 para el jueves y para el domingo', ['jueves', 'domingo']],
    ['2 de 20 para el 31/12 para el lunes', ['31/12', 'lunes']],
  ])('"%s"', (texto, dias) => {
    expect(fechasPedidasDistintas(texto)).toEqual(dias);
  });

  it('un solo día (aunque se repita), o un "para" que no es una fecha, no son fechas distintas', () => {
    for (const texto of [
      '2 de 20 para el viernes',
      '2 de 20 para el viernes, repito, para el viernes',
      '2 de 20 para la oficina para el viernes',
      '2 de 20 para mi mamá para mañana',
      'hola 2 de 20 por favor',
    ]) {
      expect(fechasPedidasDistintas(texto), texto).toBeNull();
    }
  });
});

describe('otroProductoPedido: lo que pidió además y no es un bidón (D148)', () => {
  it.each([
    ['2 de 20 y un dispensador', 'dispensador'],
    ['2 de 20 y 2 tapas', 'tapas'],
    ['2 de 20 y vasos', 'vasos'],
    ['necesito una bomba', 'bomba'],
    ['2 de 20 y hielo', 'hielo'],
  ])('"%s"', (texto, palabra) => {
    expect(otroProductoPedido(texto)).toBe(palabra);
  });

  it('lo que es de otra cosa no cuenta: una llave, un botellón, el timbre o un retorno', () => {
    for (const texto of [
      '2 de 20, dejo la llave en conserjería',
      '2 botellones de 20',
      'toquen el timbre, 2 de 20',
      '2 de 20 retornables',
    ]) {
      expect(otroProductoPedido(texto), texto).toBeNull();
    }
  });

  it('decir que ya tiene uno o que funciona no es pedirlo (revisión de D148)', () => {
    for (const texto of [
      '2 de 20, el dispensador ya está instalado',
      '2 de 20, tengo un dispensador',
      'mi dispensador está malo, 2 de 20',
      '2 de 20, los vasos los tengo',
    ]) {
      expect(otroProductoPedido(texto), texto).toBeNull();
    }
  });

  it('con un verbo de pedir sí cuenta, aunque haya palabras entre medio', () => {
    expect(otroProductoPedido('mándame 2 de 20 con un dispensador')).toBe('dispensador');
    expect(otroProductoPedido('quiero 2 de 20 y también 3 vasos')).toBe('vasos');
  });
});

describe('interpretar: quién reparte no es un pedido (P16, chats reales)', () => {
  it('"el que me trae el agua" no tiene verbo de pedir', () => {
    for (const texto of ['el que me trae el agua', 'el señor que me trae el agua me dijo', 'la que trae el agua sabe']) {
      expect(interpretar(texto).intencion, texto).not.toBe('pedido');
    }
  });

  it('"me trae el agua mañana?" y "me trae 2 de 20" siguen pidiendo', () => {
    expect(interpretar('me trae el agua mañana?').intencion).toBe('pedido');
    expect(interpretar('me trae 2 de 20')).toMatchObject({ intencion: 'pedido', items: [{ tipo: '20L', cantidad: 2 }] });
  });
});

describe('reclamos que vienen junto con un pedido, o dichos a la chilena (exploración con mensajes etiquetados, D149)', () => {
  it.each([
    'quiero 3 de 20 y el bidón de la semana pasada venía con poca agua',
    'quiero 3 de 20 y la vez pasada llegó menos de lo pedido',
    'necesito 2 de 12 y el repartidor fue muy mal educado',
    'mándame 4 de 20, el repartidor fue un grosero',
    'quiero 3 de 20, la última vez me trataron mal',
    'el bidón de la semana pasada venía con poca agua',
    'llegó menos de lo que pedí',
    // Calidad, espera y vuelto (sonda de reclamos, revisión de D151): iban a «no entendido», sin la alerta de un reclamo.
    'el agua huele raro',
    'el bidón huele mal',
    'el agua tiene olor a cloro',
    'el bidón está con gotera',
    'el bidón gotea',
    'llevo esperando 2 horas',
    'llevamos esperando desde la mañana',
    'nunca llega el repartidor',
    'no me dieron vuelto',
  ])('"%s" lo ve una persona', (texto) => {
    expect(interpretar(texto)).toMatchObject({ intencion: 'reclamo', accion: 'escalar' });
  });

  it('tener poca agua en casa, o quedarse sin ella, sigue siendo un pedido y no un reclamo', () => {
    for (const texto of [
      'mándame 3 de 20, el agua de ustedes es la que mejor sabe y huele a nuevo',
      'estoy esperando los 3 de 20, ¿llegan hoy?',
      'tengo poca agua, mándame 3 de 20',
      'me quedé sin agua, quiero 2 de 20',
      'quiero 3 de 20 para que no me falte agua',
    ]) {
      expect(interpretar(texto).intencion, texto).toBe('pedido');
    }
  });
});

describe('diceSerEmpresa: el cliente dice que es una empresa o que tiene plan mensual (exploración, D149)', () => {
  it.each([
    'somos una empresa',
    'es para el plan mensual',
    'tengo plan mensual',
    'mi empresa necesita 3 de 20',
    'quiero 3 de 20 para la empresa',
    'soy de una empresa',
    'necesitamos 4 de 20, somos una pyme',
  ])('"%s"', (texto) => {
    expect(diceSerEmpresa(texto)).toBe(true);
  });

  it('un pedido común, o la palabra "empresa" sin decir que lo es, no cuentan', () => {
    for (const texto of [
      'quiero 3 de 20',
      'somos una familia de 5, quiero 3 de 20',
      'la empresa del agua me dijo que llamara, quiero 2 de 20',
      'quiero 2 de 20 para el mes de enero',
    ]) {
      expect(diceSerEmpresa(texto), texto).toBe(false);
    }
  });
});

describe('el lugar se reconoce aunque después sigan la forma de pago o la fecha, sin comas (exploración, D149)', () => {
  it.each([
    ['quiero 3 de 20 a la oficina pago por transferencia el lunes gracias', 'oficina'],
    ['mándame 2 de 20 donde mi mamá pago en efectivo y transferencia el viernes', 'mama'],
    ['quiero 3 de 20 a la oficina pago en efectivo transferencia el lunes antes de las 12', 'oficina'],
    ['necesito 4 de 20 en la bodega pago por transferencia mañana en la tarde con el conserje', 'bodega'],
    ['me traes 5 de 20 a la casa de mi hermana pago en efectivo mañana en la tarde porfa', 'casa de mi hermana'],
  ])('"%s"', (texto, lugar) => {
    expect(interpretar(texto).lugar_mencionado).toBe(lugar);
  });
});

describe('mensajes con una cantidad que no son un pedido nuevo (exploración con mensajes etiquetados, D149)', () => {
  it.each([
    // Cotizar o preguntar cuánto saldría.
    ['me cotizas 3 de 20', 'pregunta'],
    ['si pidiera 3 de 20 cuánto saldría', 'pregunta'],
    ['cuánto costaría 3 de 20', 'pregunta'],
    // Contar algo que ya pasó: pagó, recibió, devolvió.
    ['pagué 3 de 20 ayer', 'pago'],
    ['te transferí por 3 de 20', 'pago'],
    ['recibí 3 de 20 ayer, todo bien', 'cierre'],
    ['ya recibí los 3 de 20', 'cierre'],
    ['devolví 3 de 20', 'envases'],
    // Un reclamo dicho de otra forma.
    ['hice un pedido de 3 de 20 y nunca vino nadie', 'reclamo'],
    ['pedí 3 de 20 y nunca me llegaron', 'reclamo'],
    // Dejar sin efecto lo que pidió.
    ['mejor no, no quiero los 3 de 20', 'cambio'],
    ['no necesito 3 de 20', 'cambio'],
    ['ya no, deja los 3 de 20', 'cambio'],
    // Cambiar o dejar sin efecto el pedido con el verbo en imperativo (revisión de D151).
    ['cambia el pedido a 4 de 20', 'cambio'],
    ['modifica mi pedido, que sean 5 de 20', 'cambio'],
    ['corrige el pedido: 3 de 12', 'cambio'],
    ['ya no lo necesito, 3 de 20', 'cambio'],
    ['ya no los necesito, los 3 de 20', 'cambio'],
  ])('"%s" no se anota como pedido', (texto, intencion) => {
    expect(interpretar(texto).intencion).toBe(intencion);
  });

  it('un pedido de verdad que menciona algo pasado sigue siendo un pedido', () => {
    for (const texto of [
      'quiero 3 de 20 y el cambio del vacío por uno lleno',
      'necesito 3 de 20, no lo necesito para hoy sino para mañana',
      'quiero 3 de 20, ya pagué lo de ayer',
      'pagué ayer, necesito 3 de 20',
      'recibí los de ayer, necesito 3 de 20 para mañana',
      'ayer devolví los vacíos, mándame 3 de 20',
      'cotízame y mándame 3 de 20 para mañana',
    ]) {
      expect(interpretar(texto), texto).toMatchObject({ intencion: 'pedido', items: [{ tipo: '20L', cantidad: 3 }] });
    }
  });
});

describe('agradecer, preguntar por la llegada o hablar con duda no es un pedido que se confirme solo (exploración, D149)', () => {
  it.each([
    ['muchas gracias por los 3 de 20', 'cierre'],
    ['los 3 de 20 llegaron perfecto, gracias', 'cierre'],
    ['qué hora llegan los 3 de 20 de mañana', 'pregunta'],
    ['ya viene en camino lo de los 3 de 20?', 'pregunta'],
  ])('"%s"', (texto, intencion) => {
    expect(interpretar(texto).intencion).toBe(intencion);
  });

  it('un pedido de verdad que agradece o pregunta la hora sigue siendo un pedido', () => {
    for (const texto of ['gracias, quiero 3 de 20 para mañana', 'quiero 3 de 20 para mañana, gracias por todo']) {
      expect(interpretar(texto), texto).toMatchObject({ intencion: 'pedido', items: [{ tipo: '20L', cantidad: 3 }] });
    }
  });
});

describe('habloConDuda: "no sé si pedir", "tal vez", "estoy pensando" (exploración, D149)', () => {
  it.each([
    'no sé si pedir 3 de 20',
    'estoy pensando en pedir 3 de 20',
    'tal vez 3 de 20 mañana',
    'quizás necesite 3 de 20',
    'capaz que necesite 3 de 20',
    'a lo mejor pido 3 de 20',
    'puede que necesite 3 de 20',
    'creo que voy a necesitar 3 de 20 más adelante',
  ])('"%s"', (texto) => {
    expect(habloConDuda(texto)).toBe(true);
  });

  it('un pedido directo no habla con duda', () => {
    for (const texto of [
      'quiero 3 de 20',
      'mándame 3 de 20 por favor',
      'necesito 3 de 20 para el viernes',
      'no sé la hora, pero quiero 3 de 20',
    ]) {
      expect(habloConDuda(texto), texto).toBe(false);
    }
  });
});

describe('más formas de decir cantidad y tamaño (exploración con variantes de escritura, D151)', () => {
  it.each([
    ['3 bidones de agua de 20 litros', 3, '20L'],
    ['3 bidones de agua de 20', 3, '20L'],
    ['3 bidones de agua 20L', 3, '20L'],
    ['2 botellones de agua de 12 litros', 2, '12L'],
    ['3 de los de 20', 3, '20L'],
    ['3 bidones de los de 12', 3, '12L'],
    ['3 bidones del 20', 3, '20L'],
    ['3 unidades de 20 L', 3, '20L'],
    ['4 uds de 20', 4, '20L'],
    ['2 bidoncitos de 20', 2, '20L'],
    ['3 garrafas de agua de 20', 3, '20L'],
    ['2 garrafas de 12', 2, '12L'],
    ['2 bidones de 20 lit', 2, '20L'],
    ['botellón de 20 lit x3', 3, '20L'],
  ])('"quiero %s" son %i de %s', (texto, cantidad, tipo) => {
    expect(interpretar(`quiero ${texto}`)).toMatchObject({ intencion: 'pedido', items: [{ tipo, cantidad }] });
  });

  it('"bidón de agua de 20" es uno, y "2 de los grandes" sigue siendo un tamaño por preguntar', () => {
    expect(interpretar('quiero bidón de agua de 20').items).toEqual([{ tipo: '20L', cantidad: 1 }]);
    expect(interpretar('quiero 2 de los grandes').items).toEqual([{ tipo: 'no_especificado', cantidad: 2 }]);
  });
});

describe('cantidadDespuesDelTamano: «bidón de 20: 3» no son 3 bidones leídos como 1 (exploración, D151)', () => {
  it.each([
    'quiero bidón de 20: 3',
    'bidones de 20, 3',
    'bidón de 20 litros: 3',
    'botellón de 12 lts: 2',
    'Bidones de 20 lts - 4',
    'hola, recarga de 20, 6, porfa',
    'quiero bidón de 20, ocho',
    'me mandan bidoncito de 10: 6 .',
    'ponme bidón de 20, 10.',
    'necesito bidon de 20: seis porfa',
  ])('"%s" deja la cantidad por confirmar', (texto) => {
    expect(cantidadDespuesDelTamano(texto)).toBe(true);
  });

  it.each([
    'quiero 3 bidones de 20',
    'quiero 1 bidón de 20, para mañana',
    'un bidón de 20, 3er piso',
    'un bidón de 20, 15 de enero',
    'un bidón de 20, 3 pm',
    'un bidón de 20, 3 vacíos',
    'un bidón de 20, 3 bidones vacíos',
    'bidones de 20, 3 de 12',
    'bidón de 20',
    'bidón de 20: 1',
    'quiero 2 bidones de 20, 3 bidones de 12',
    'necesito 2 bidones de 20, 3 recargas de 12',
    '2 bidones de 20, 3 botellones de 12',
    'bidón de 20, 3.5 kilos',
    'bidón de 20, uno',
  ])('"%s" no se marca', (texto) => {
    expect(cantidadDespuesDelTamano(texto)).toBe(false);
  });
});

describe('«no recibí», «recibí menos» o «faltó» son reclamos y no un pedido ni un agradecimiento (revisión de D150, D151)', () => {
  it.each([
    'no recibí los 3 de 20',
    'no recibimos los 3 de 20',
    'no he recibido los 3 de 20',
    'recibí solo 2 de 20, faltó 1',
    'recibí 2 de 20 pero pedí 3',
    'me faltaron 2 de 20',
    'me faltó 1 de 20',
  ])('"%s" es un reclamo', (texto) => {
    expect(interpretar(texto).intencion).toBe('reclamo');
  });

  it.each(['gracias, recibí los 3 de 20', 'muchas gracias por los 3 de 20', 'ya llegaron los 3 de 20 gracias'])(
    '"%s" sigue siendo un agradecimiento',
    (texto) => {
      expect(interpretar(texto).intencion).toBe('cierre');
    },
  );

  it.each(['me faltan 3 de 20, mándame', 'quiero 3 de 20 que ya no me quedan'])('"%s" sigue siendo un pedido', (texto) => {
    expect(interpretar(texto).intencion).toBe('pedido');
  });
});

describe('avisar que llegó y dar las gracias cierra la conversación (D164)', () => {
  it.each([
    'gracias!! ya llego',
    'ya llegó, muchas gracias',
    'ya me llegó gracias',
    'llegó todo, gracias 🙏',
    'ya llegaron los bidones, gracias!',
    'recién llegó, mil gracias',
    'ya lo recibí gracias',
    'ya los recibí, muchas gracias!!',
  ])('%s', (mensaje) => expect(interpretar(mensaje).intencion).toBe('cierre'));

  it.each(['gracias, pero llegó uno roto', 'ya llegó pero falta uno, gracias', 'no llegó, gracias', 'gracias, ¿ya llegó el repartidor?'])(
    '%s no es un cierre',
    (mensaje) => expect(interpretar(mensaje).intencion).not.toBe('cierre'),
  );
});

describe('pedir de tú o de usted, sin decir el tamaño (D176)', () => {
  it.each([
    ['hola, me traes 3 para el viernes porfa', 3, 'viernes'],
    ['me traes 3', 3, undefined],
    ['me puedes traer 3', 3, undefined],
    ['me puedes traer 3 mañana', 3, 'mañana'],
    ['tráeme 3 mañana', 3, 'mañana'],
    ['me traen 3 mañana?', 3, 'mañana'],
    ['me mandas 4', 4, undefined],
    ['me envías 3 mañana', 3, 'mañana'],
    ['me podrias mandar 3', 3, undefined],
    ['me podrían traer 2 para el martes', 2, 'martes'],
    ['me dejas 2 hoy', 2, 'hoy'],
    ['agéndame 3 para el lunes', 3, 'lunes'],
    ['anótame 2 porfa', 2, undefined],
    ['buenas, 4 para el jueves', 4, 'jueves'],
    ['4 para mañana', 4, 'mañana'],
    ['para mañana 3', 3, 'mañana'],
    ['puede ser 3 para mañana?', 3, 'mañana'],
  ])('"%s" es un pedido de %i sin tamaño', (texto, cantidad, fecha) => {
    const i = interpretar(texto);
    expect(i).toMatchObject({ intencion: 'pedido', items: [{ tipo: 'no_especificado', cantidad }] });
    expect(i.fecha_texto ?? undefined).toBe(fecha);
  });

  it.each([
    'me traes 3 o 4',
    'me traes el 3',
    'cuánto me traes',
    'a qué hora me traes 3',
    'me traes 3 vacíos de vuelta',
    'me trajiste 3',
    'me traes 5000 de vuelto',
    'me dejas saber',
    'me mandas el número de cuenta',
    'me puedes mandar los datos',
    'me envías la factura',
    'son 4 para el jueves o el viernes?',
    'llega a las 4 para el jueves',
  ])('"%s" no se anota como un pedido', (texto) => {
    expect(interpretar(texto).items).toEqual([]);
  });

  it('"me traes agua" pide sin decir cuántos: se le pregunta', () => {
    for (const texto of ['me traes agua', 'me puedes traer agua mañana'])
      expect(interpretar(texto), texto).toMatchObject({ intencion: 'pedido', items: [] });
  });

  it('"disculpen la demora", sola, no espera respuesta; con algo más, manda lo demás (46e)', () => {
    for (const texto of ['disculpen la demora', 'Disculpa la demora en contestar', 'perdón la tardanza', 'disculpe la demora 🙏'])
      expect(interpretar(texto).intencion, texto).toBe('cierre');
    expect(interpretar('disculpen la demora, quiero 3 de 20')).toMatchObject({
      intencion: 'pedido',
      items: [{ tipo: '20L', cantidad: 3 }],
    });
    expect(interpretar('perdón la demora, ya transferí').intencion).toBe('pago');
    expect(interpretar('la demora es inaceptable').intencion).not.toBe('cierre');
  });
});

describe('cómo sigue pidiendo un cliente en la misma charla (D181)', () => {
  it.each([
    ['3 para mañana porfavor', 3],
    ['3 para mañana por fa', 3],
    ['ya dame 4', 4],
    ['me das 2 para el jueves?', 2],
    ['y otros 3 para el sábado', 3],
    ['otras 2 para mañana', 2],
    ['2 más para el lunes', 2],
  ])('"%s" es un pedido de %i sin tamaño', (texto, cantidad) => {
    expect(interpretar(texto)).toMatchObject({ intencion: 'pedido', items: [{ tipo: 'no_especificado', cantidad }] });
  });

  it.each(['buenos días, tienen agua hoy?', 'hola tienen agua', 'hay agua para mañana?', 'les quedan bidones?', 'venden bidones?'])(
    '"%s" quiere pedir: se le pregunta cuántos',
    (texto) => {
      expect(interpretar(texto)).toMatchObject({ intencion: 'pedido', items: [] });
    },
  );

  it.each([
    'tienen agua con gas?',
    'tienen bidones de 5 litros?',
    'venden bidones desechables?',
    'hay agua en la calle',
    'dame 5 minutos',
    'me das 2000 de vuelto',
    'dame un segundo',
    'no hay agua en todo el edificio',
  ])('"%s" no es un pedido', (texto) => {
    expect(interpretar(texto).intencion).not.toBe('pedido');
  });

  it('"no tengo envases", solo, pregunta por la carga inicial; con una cantidad sigue siendo un pedido', () => {
    for (const texto of ['no tengo envases', 'pero no tengo bidones'])
      expect(interpretar(texto), texto).toMatchObject({ intencion: 'pregunta', tipo_pregunta: 'envases' });
    expect(interpretar('quiero 2 de 20, no tengo envases')).toMatchObject({ intencion: 'pedido', pide_envase: true });
  });
});

describe('no inventa pedidos ni malentiende lo que sigue (D181)', () => {
  it.each([
    'el mismo caballero de siempre viene?',
    'a la hora de siempre porfa',
    'es la cuenta de siempre?',
    'al precio de siempre?',
    'excelente como siempre',
    'llegaron tarde como siempre',
    'me da lo mismo el horario',
    'es lo mismo para mi',
  ])('"%s" no pide repetir su último pedido', (texto) => {
    expect(interpretar(texto).intencion).not.toBe('repetir_pedido');
  });

  it.each([
    'lo de siempre',
    'los de siempre porfa',
    'el pedido de siempre',
    'mándame como siempre',
    'como siempre porfa',
    'los 3 de siempre',
    'lo mismo',
  ])('"%s" sí lo pide', (texto) => {
    expect(interpretar(texto).intencion).toBe('repetir_pedido');
  });

  it.each(['*4', '* 4 bidones', 'miércoles*', '*de 12', 'perdón, de 12', 'digo 4', 'me equivoqué, son 4', 'no, déjalo en 2'])(
    '"%s" corrige lo que ya pidió: lo ve una persona y no se anota otro pedido',
    (texto) => {
      expect(interpretar(texto).intencion).toBe('cambio');
    },
  );

  it('un texto en negrita o una disculpa con un pedido no es una corrección', () => {
    expect(interpretar('*3 de 20*')).toMatchObject({ intencion: 'pedido', items: [{ tipo: '20L', cantidad: 3 }] });
    expect(interpretar('perdón la demora, quiero 3 de 20').intencion).toBe('pedido');
  });

  it('si la corrección llega junto con el pedido, la cantidad queda por confirmar', () => {
    expect(cantidadSinDecidir('3 de 20 para mañana\n*4')).toBe(true);
    expect(cantidadSinDecidir('*3 de 20*\npara mañana')).toBe(false);
  });

  it.each([
    ['ya, 2 para el jueves', 2],
    ['agrega 1 más', 1],
    ['y uno extra', 1],
    ['pueden traer 2 el domingo?', 2],
  ])('"%s" pide %i sin tamaño', (texto, cantidad) => {
    expect(interpretar(texto)).toMatchObject({ intencion: 'pedido', items: [{ tipo: 'no_especificado', cantidad }] });
  });

  it.each(['y el envase?', 'y los envases?', 'el envase se paga aparte?'])('"%s" pregunta por los envases', (texto) => {
    expect(interpretar(texto)).toMatchObject({ intencion: 'pregunta', tipo_pregunta: 'envases' });
  });

  it.each(['cómo funciona?', 'hola, quiero información', 'me das info porfa', 'hola buenas, me recomendaron su agua', 'más info'])(
    '"%s" pide información general',
    (texto) => {
      expect(interpretar(texto)).toMatchObject({ intencion: 'pregunta', tipo_pregunta: 'informacion' });
    },
  );

  it.each([
    'cómo funciona el pago?',
    'quiero información de mi pedido',
    'necesito información de la factura',
    'me recomendaron cambiar el agua, venía mala',
  ])('"%s" no es información general', (texto) => {
    expect(interpretar(texto).tipo_pregunta).not.toBe('informacion');
  });

  it.each(['y el sábado se puede?', 'se puede para el sábado?', 'puede ser para el jueves?'])(
    '"%s" pregunta si se entrega ese día',
    (texto) => {
      expect(interpretar(texto)).toMatchObject({ intencion: 'pregunta', tipo_pregunta: 'entrega' });
    },
  );

  it('"mañna" mal escrito es mañana y no un lugar; "xfa" solo no espera respuesta', () => {
    expect(interpretar('ola nesecito 3 vidones de 20 lt para mañna').lugar_mencionado).toBeUndefined();
    for (const texto of ['xfa', 'porfa', 'porfavor']) expect(interpretar(texto).intencion, texto).toBe('cierre');
  });
});

describe('el día con su número es una fecha (D181)', () => {
  it.each([
    ['2 de 20 para el lunes 4', 'lunes 4'],
    ['2 de 20 para el lunes 11 de enero', 'lunes 11 de enero'],
    ['3 de 20 martes 5 porfa', 'martes 5'],
    ['2 de 20 el jueves 24', 'jueves 24'],
    ['para el jueves 2 de 20', 'jueves'],
    ['para el jueves 2 bidones de 20', 'jueves'],
    ['2 de 20 para el lunes', 'lunes'],
    ['2 de 20 para mañana martes 22', 'mañana'],
  ])('"%s" → %s', (texto, fecha) => {
    expect(interpretar(texto)).toMatchObject({ intencion: 'pedido', fecha_texto: fecha });
  });

  it('"para el lunes 4", solo, no son 4 bidones; "para mañana 3" sí', () => {
    expect(interpretar('para el lunes 4').items).toEqual([]);
    expect(interpretar('para mañana 3').items).toEqual([{ tipo: 'no_especificado', cantidad: 3 }]);
  });
});

describe('más formas de decir cuántos y cuándo (D181)', () => {
  it.each([
    ['15 para mañana porfa', 15],
    ['necesito 30 para el lunes', 30],
    ['me traes 2 más el lunes?', 2],
    ['se me acabó el agua, me pueden traer hoy 2?', 2],
    ['ya 3 para el 24', 3],
    ['2 para el miércoles, dejar en conserjería si no estoy', 2],
    ['3 para mañana, gracias!', 3],
  ])('"%s" pide %i sin tamaño', (texto, cantidad) => {
    expect(interpretar(texto)).toMatchObject({ intencion: 'pedido', items: [{ tipo: 'no_especificado', cantidad }] });
  });

  it.each(['necesito 20 para mañana', '12 para el jueves', '10 para mañana', '2 para el miércoles, o no, mejor nada', 'son 15 para las 9'])(
    '"%s" es dudoso (un tamaño, una hora o algo más): no se anota',
    (texto) => {
      expect(interpretar(texto).items.some((i) => i.tipo === 'no_especificado' && i.cantidad !== null)).toBe(false);
    },
  );

  it('"¿trabajan el 24?" pregunta por la entrega de ese día', () => {
    for (const texto of ['ustedes trabajan el 24?', 'hay reparto el 31?', 'trabajan el 24 de diciembre?'])
      expect(interpretar(texto), texto).toMatchObject({ intencion: 'pregunta', tipo_pregunta: 'dia_de_reparto' });
  });

  it('un saludo de fiestas no espera respuesta', () => {
    for (const texto of ['feliz navidad!', 'Felices fiestas 🎄', 'feliz año nuevo', 'feliz navidad y próspero año nuevo, gracias'])
      expect(interpretar(texto).intencion, texto).toBe('cierre');
  });
});
