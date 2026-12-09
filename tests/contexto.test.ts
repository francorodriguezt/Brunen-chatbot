import { describe, expect, it } from 'vitest';
import type { EstadoConversacion } from '../src/conversacion';
import { fusionarConEstado, responderEnContexto } from '../src/contexto';
import { interpretar } from '../src/interprete';

const SIN_TAMANO: EstadoConversacion = { espera: 'tipo', items: [{ tipo: 'no_especificado', cantidad: 4 }], fecha_texto: 'viernes' };
const SIN_CANTIDAD: EstadoConversacion = { espera: 'cantidad', items: [{ tipo: '20L', cantidad: null }] };
const SIN_NADA: EstadoConversacion = { espera: 'pedido', items: [] };

const interpretacionDe = (texto: string, estado: EstadoConversacion) => {
  const r = responderEnContexto(texto, estado);
  return r?.tipo === 'interpretacion' ? r.interpretacion : null;
};

describe('responderEnContexto: el bot preguntó el tamaño', () => {
  it.each(['20', 'de 20', 'los de 20', 'de 20 litros', '20 lts', 'de veinte', 'Los de 20, por favor', '20!', 'quiero 20'])(
    'entiende "%s" como 20 litros',
    (texto) => {
      expect(interpretacionDe(texto, SIN_TAMANO)).toEqual({
        intencion: 'pedido',
        items: [{ tipo: '20L', cantidad: 4 }],
        fecha_texto: 'viernes',
      });
    },
  );

  it('entiende 12 y 10 litros', () => {
    expect(interpretacionDe('12', SIN_TAMANO)?.items).toEqual([{ tipo: '12L', cantidad: 4 }]);
    expect(interpretacionDe('los de 10 litros', SIN_TAMANO)?.items).toEqual([{ tipo: '10L', cantidad: 4 }]);
  });

  it('conserva la fecha y la comuna que ya había dicho', () => {
    const estado: EstadoConversacion = { ...SIN_TAMANO, comuna_mencionada: 'Providencia' };
    expect(interpretacionDe('20', estado)).toMatchObject({ fecha_texto: 'viernes', comuna_mencionada: 'Providencia' });
  });

  it('si además faltaba la cantidad, sigue preguntando la cantidad', () => {
    const estado: EstadoConversacion = { espera: 'tipo', items: [{ tipo: 'no_especificado', cantidad: null }] };
    expect(interpretacionDe('20', estado)).toMatchObject({ items: [{ tipo: '20L', cantidad: null }], accion: 'preguntar_cantidad' });
  });

  it('un tamaño dado a un ítem sin tamaño se suma al ítem del mismo tamaño que ya había', () => {
    const estado: EstadoConversacion = {
      espera: 'tipo',
      items: [
        { tipo: '20L', cantidad: 2 },
        { tipo: 'no_especificado', cantidad: 3 },
      ],
    };
    expect(interpretacionDe('de 20', estado)?.items).toEqual([{ tipo: '20L', cantidad: 5 }]);
  });

  it.each(['mañana a las 10', 'para el 12', '20 y 12', 'cuanto sale', 'quiero 2 de 20', 'hola', 'no sé'])(
    'no confunde "%s" con una respuesta de tamaño',
    (texto) => {
      expect(responderEnContexto(texto, SIN_TAMANO)).toBeNull();
    },
  );
});

describe('responderEnContexto: respuestas como se escriben en Chile (D121)', () => {
  const SIEMPRE: EstadoConversacion = { espera: 'lo_de_siempre', items: [{ tipo: '20L', cantidad: 3 }] };
  const COTIZADO: EstadoConversacion = { espera: 'cotizacion', items: [{ tipo: '20L', cantidad: 3 }] };

  it.each(['los grandes', 'de los grandes porfa', '20 nomas', 'de 20 po'])('al preguntar el tamaño, "%s" es 20 litros', (texto) => {
    expect(interpretacionDe(texto, SIN_TAMANO)?.items).toEqual([{ tipo: '20L', cantidad: 4 }]);
  });

  it.each(['unos 3', '3 no mas', 'con 3 esta bien'])('al preguntar la cantidad, "%s" son 3', (texto) => {
    expect(interpretacionDe(texto, SIN_CANTIDAD)?.items).toEqual([{ tipo: '20L', cantidad: 3 }]);
  });

  it.each(['sipo', 'ya po', '👍', 'si, mandalo'])('a "¿lo de siempre?", "%s" es que sí', (texto) => {
    expect(interpretacionDe(texto, SIEMPRE)?.items).toEqual([{ tipo: '20L', cantidad: 3 }]);
  });

  it('a una cotización solo un sí claro la anota: "sipo anotalo" sí, "ya" o un pulgar no', () => {
    expect(interpretacionDe('sipo anotalo', COTIZADO)?.items).toEqual([{ tipo: '20L', cantidad: 3 }]);
    expect(responderEnContexto('ya', COTIZADO)).toBeNull();
    expect(responderEnContexto('👍', COTIZADO)).toBeNull();
  });
});

describe('responderEnContexto: más formas de contestar el tamaño y la cantidad (exploración de conversaciones, D151)', () => {
  it.each(['de a 12', 'ah, de 12', 'ahh de 12 litros', 'eh, los de 12'])('al preguntar el tamaño, "%s" son 12 litros', (texto) => {
    expect(interpretacionDe(texto, SIN_TAMANO)?.items, texto).toEqual([{ tipo: '12L', cantidad: 4 }]);
  });

  it.each(['a las 12', 'a 12', 'ah, mañana', 'ah, a las 10'])('al preguntar el tamaño, "%s" no es un tamaño', (texto) => {
    expect(responderEnContexto(texto, SIN_TAMANO), texto).toBeNull();
  });

  it.each([
    ['6 de esos', 6],
    ['5 y ya', 5],
    ['que sean 6', 6],
    ['mándame 4', 4],
    ['tráeme 3', 3],
    ['me traes 2 porfa', 2],
    ['quisiera 5', 5],
    ['3 y listo', 3],
  ])('al preguntar la cantidad, "%s" son %i', (texto, cantidad) => {
    expect(interpretacionDe(texto, SIN_CANTIDAD)?.items, texto).toEqual([{ tipo: '20L', cantidad }]);
  });

  it.each(['que sean las 5', 'mándame 4 para el lunes', 'a las 5', 'mándame los de 12'])(
    'al preguntar la cantidad, "%s" no es solo una cantidad',
    (texto) => {
      expect(responderEnContexto(texto, SIN_CANTIDAD), texto).toBeNull();
    },
  );
});

describe('fusionarConEstado: la cantidad suelta conserva el tamaño que ya había dicho (exploración de conversaciones, D151)', () => {
  it('"mándame 4 para mañana" a "¿cuántos?" son 4 del tamaño que ya dijo, para mañana', () => {
    const r = fusionarConEstado(interpretar('mándame 4 para mañana'), SIN_CANTIDAD);
    expect(r.items).toEqual([{ tipo: '20L', cantidad: 4 }]);
    expect(r.fecha_texto).toBe('mañana');
  });

  it('no toca un pedido que ya trae tamaño y cantidad', () => {
    const r = fusionarConEstado(interpretar('quiero 2 de 12'), SIN_CANTIDAD);
    expect(r.items).toEqual([{ tipo: '12L', cantidad: 2 }]);
  });

  it('no adivina con dos tamaños sin cantidad ni sin estado', () => {
    const dos: EstadoConversacion = {
      espera: 'cantidad',
      items: [
        { tipo: '20L', cantidad: null },
        { tipo: '12L', cantidad: null },
      ],
    };
    expect(fusionarConEstado(interpretar('mándame 4 para mañana'), dos).items).toEqual([{ tipo: 'no_especificado', cantidad: 4 }]);
    expect(fusionarConEstado(interpretar('mándame 4 para mañana'), null).items).toEqual([{ tipo: 'no_especificado', cantidad: 4 }]);
  });
});

describe('responderEnContexto: el bot preguntó qué necesita (D121)', () => {
  it('solo la cantidad: pregunta después el tamaño', () => {
    for (const texto of ['3', 'tres', 'son 3 porfa']) {
      expect(interpretacionDe(texto, SIN_NADA), texto).toMatchObject({
        items: [{ tipo: 'no_especificado', cantidad: 3 }],
        accion: 'preguntar_tipo',
      });
    }
  });

  it('solo el tamaño: pregunta después la cantidad', () => {
    for (const texto of ['de 20', 'de los grandes', '12 litros']) {
      expect(interpretacionDe(texto, SIN_NADA)?.accion, texto).toBe('preguntar_cantidad');
    }
    expect(interpretacionDe('de 12', SIN_NADA)?.items).toEqual([{ tipo: '12L', cantidad: null }]);
  });
});

describe('responderEnContexto: cambiar de idea no es dar la dirección (D121)', () => {
  const PIDE_DATOS: EstadoConversacion = { espera: 'datos', items: [], id_pedido: 'P261028-AAAAA', intentos: 0 };

  it.each(['no, mejor 3', 'mejor 2 de 12', 'mejor que sean 2, Calle Falsa 5', 'ya transferí 5000', 'el bidón llegó roto, Los Leones 5'])(
    '"%s" no se guarda como dirección',
    (texto) => {
      expect(responderEnContexto(texto, PIDE_DATOS)).toBeNull();
    },
  );
});

describe('responderEnContexto: el bot preguntó la cantidad', () => {
  it.each([
    ['2', 2],
    ['dos', 2],
    ['son 3', 3],
    ['necesito 4 bidones', 4],
    ['uno', 1],
    ['un par', 2],
    ['5 por favor', 5],
  ])('entiende "%s" como %i bidones', (texto, cantidad) => {
    expect(interpretacionDe(texto, SIN_CANTIDAD)).toEqual({ intencion: 'pedido', items: [{ tipo: '20L', cantidad }] });
  });

  it('no decide si hay dos tamaños sin cantidad: no sabe a cuál se refiere', () => {
    const estado: EstadoConversacion = {
      espera: 'cantidad',
      items: [
        { tipo: '20L', cantidad: null },
        { tipo: '12L', cantidad: null },
      ],
    };
    expect(responderEnContexto('2', estado)).toBeNull();
  });

  it('completa solo el ítem que faltaba', () => {
    const estado: EstadoConversacion = {
      espera: 'cantidad',
      items: [
        { tipo: '20L', cantidad: 2 },
        { tipo: '12L', cantidad: null },
      ],
    };
    expect(interpretacionDe('3', estado)?.items).toEqual([
      { tipo: '20L', cantidad: 2 },
      { tipo: '12L', cantidad: 3 },
    ]);
  });

  it.each(['cuantos hay', 'hola', 'mañana', '1000', '2 de 20'])('no confunde "%s" con una cantidad', (texto) => {
    expect(responderEnContexto(texto, SIN_CANTIDAD)).toBeNull();
  });
});

describe('responderEnContexto: cancelar y otros casos', () => {
  it.each(['no', 'No gracias', 'nada', 'cancela', 'olvídalo', 'ya no', 'mejor no', 'dejalo'])(
    '"%s" cancela el pedido a medias',
    (texto) => {
      for (const estado of [SIN_TAMANO, SIN_CANTIDAD, SIN_NADA]) expect(responderEnContexto(texto, estado)).toEqual({ tipo: 'cancelar' });
    },
  );

  it('si esperaba un pedido completo, deja que el camino normal lo interprete', () => {
    expect(responderEnContexto('2 de 20', SIN_NADA)).toBeNull();
    expect(responderEnContexto('20', SIN_NADA)).toBeNull();
  });
});

describe('fusionarConEstado', () => {
  it('un pedido nuevo hereda la fecha y la comuna del pedido a medias', () => {
    const nuevo = interpretar('quiero 2 de 20');
    expect(fusionarConEstado(nuevo, { ...SIN_TAMANO, comuna_mencionada: 'Macul' })).toMatchObject({
      fecha_texto: 'viernes',
      comuna_mencionada: 'Macul',
    });
  });

  it('lo que el cliente dice ahora gana sobre lo anterior', () => {
    const nuevo = interpretar('quiero 2 de 20 para el sábado');
    expect(fusionarConEstado(nuevo, SIN_TAMANO).fecha_texto).toBe('sábado');
  });

  it('solo se aplica a pedidos y con estado', () => {
    const pregunta = interpretar('cuanto sale el bidon de 20?');
    expect(fusionarConEstado(pregunta, SIN_TAMANO)).toBe(pregunta);
    const pedido = interpretar('quiero 2 de 20');
    expect(fusionarConEstado(pedido, null)).toBe(pedido);
  });
});

describe('responderEnContexto: el bot pidió los datos del cliente (D37)', () => {
  const PIDE_DATOS: EstadoConversacion = { espera: 'datos', items: [], id_pedido: 'P261028-AAAAA', intentos: 0 };
  const PIDE_EDIFICIO: EstadoConversacion = { espera: 'edificio', items: [], id_pedido: 'P261028-AAAAA' };

  it('una dirección con nombre y comuna se lee como datos, sin pasar por el intérprete', () => {
    expect(responderEnContexto('Juan Pérez, Los Leones 123, Providencia', PIDE_DATOS)).toMatchObject({
      tipo: 'datos',
      datos: { nombre: 'Juan Pérez', comuna: { nombre: 'Providencia' } },
    });
  });

  it.each(['no', 'nada', 'gracias', 'quiero 2 bidones de 20', 'hola'])(
    '"%s" no son datos: sigue el camino normal, y un "no" no cancela un pedido que ya está anotado',
    (texto) => {
      expect(responderEnContexto(texto, PIDE_DATOS)).toBeNull();
    },
  );

  it('el nombre del edificio se lee como edificio', () => {
    expect(responderEnContexto('Torre Norte', PIDE_EDIFICIO)).toEqual({ tipo: 'edificio', edificio: 'Torre Norte' });
  });

  it.each(['No tiene nombre, gracias', 'no sé', 'no', 'es una casa'])('"%s" dice que el edificio no tiene nombre', (texto) => {
    expect(responderEnContexto(texto, PIDE_EDIFICIO)).toEqual({ tipo: 'sin_edificio' });
  });

  it.each(['gracias', 'ok', 'quiero 2 bidones de 20'])(
    '"%s" no es un edificio ni una respuesta sobre él: sigue el camino normal',
    (texto) => {
      expect(responderEnContexto(texto, PIDE_EDIFICIO)).toBeNull();
    },
  );
});
