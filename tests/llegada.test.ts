import { describe, expect, it } from 'vitest';
import { estadoDeMiPedido, preguntaPorLlegada, preguntaPorTotal, totalesDeMisPedidos, ultimoPedidoVivo } from '../src/llegada';
import type { PedidoARegistrar } from '../src/pedidos';
import { RepositorioEntregas } from '../src/entregas';
import { RepositorioPuntos } from '../src/puntos';
import { RepositorioD1 } from '../src/repositorio';
import { crearBaseSqlite } from './ayudas';
import * as textos from '../src/textos';

// Todo ficticio.
const HOY = '2026-11-18';
const AHORA = Math.floor(new Date('2026-11-18T08:00:00-03:00').getTime() / 1000);
const ANA = '56911111111';

function pedido(id: string, telefono: string, cambios: Partial<PedidoARegistrar> = {}): PedidoARegistrar {
  return {
    idPedido: id,
    telefono,
    nombre: 'Cliente',
    lineas: [{ tipo: '20L', cantidad: 2, precioUnitario: 3300, subtotal: 6600 }],
    fechaEntrega: HOY,
    estado: 'Pendiente_Confirmacion',
    comuna: 'Ñuñoa',
    direccion: `Calle ${id}`,
    notasRepartidor: '',
    envasesARetirar: 0,
    observaciones: '',
    ...cambios,
  };
}

describe('qué cuenta como "¿cuándo llega?" (D78)', () => {
  it('reconoce las formas de preguntar', () => {
    for (const texto of [
      '¿Cuándo llega mi pedido?',
      'a que hora llegan?',
      'hola, ya viene?',
      '¿falta mucho?',
      'por donde va el repartidor',
      'mi pedido viene hoy?',
      'ya va en camino?',
      'Hola, ya pasaron?',
      'hola, habrán pasado ya ?',
      '¿pasarían durante la mañana?',
      'gracias, ¿ya pasaron?',
    ]) {
      expect(preguntaPorLlegada(texto), texto).toBe(true);
    }
  });

  it('reconoce más formas de preguntar (D121)', () => {
    for (const texto of ['¿cuánto falta?', 'llega hoy?', 'se demora mucho?', 'me traen hoy?', 'a que hora van a pasar?']) {
      expect(preguntaPorLlegada(texto), texto).toBe(true);
    }
    // Con bidones, es un pedido y no una pregunta por el que ya tiene.
    for (const texto of ['me traen hoy 2 de 20', '2 de 20 para hoy', 'llega hoy el de 12? quiero 2']) {
      expect(preguntaPorLlegada(texto), texto).toBe(false);
    }
  });

  it('reconoce "en cuánto rato llegan", "van a venir hoy" y "pasan hoy"', () => {
    for (const texto of ['en cuanto rato llegan', 'van a venir hoy?', 'pasan hoy?']) {
      expect(preguntaPorLlegada(texto), texto).toBe(true);
    }
  });

  it('reconoce "alguna novedad con mi pedido" y "cómo va mi pedido"; "qué pasó con mi pedido" lo ve una persona', () => {
    for (const texto of ['alguna novedad con mi pedido?', 'cómo va mi pedido?']) {
      expect(preguntaPorLlegada(texto), texto).toBe(true);
    }
    expect(preguntaPorLlegada('qué pasó con mi pedido?')).toBe(false);
  });

  it('un "no llegó" es un reclamo, no una pregunta: sigue por el camino de siempre', () => {
    for (const texto of ['mi pedido no llegó', 'no me ha llegado el pedido', 'todavía no llegan', 'nunca vinieron']) {
      expect(preguntaPorLlegada(texto), texto).toBe(false);
    }
    expect(preguntaPorLlegada('quiero 3 de 20')).toBe(false);
    expect(preguntaPorLlegada('Sí, ya pasaron, gracias')).toBe(false);
  });
});

describe('en qué está el pedido del cliente (D78)', () => {
  it('sin pedidos de hoy en adelante: null (se responde lo de siempre)', async () => {
    const db = crearBaseSqlite();
    await new RepositorioD1(db).guardarPedido(pedido('P261110-AAAAA', ANA, { fechaEntrega: '2026-11-10' }), AHORA - 900000);
    expect(await estadoDeMiPedido(db, ANA, HOY)).toBeNull();
  });

  it('por confirmar o agendado para otro día', async () => {
    const db = crearBaseSqlite();
    const r = new RepositorioD1(db);
    await r.guardarPedido(pedido('P261118-AAAAA', ANA, { fechaEntrega: '2026-11-20' }), AHORA);
    expect(await estadoDeMiPedido(db, ANA, HOY)).toEqual({ tipo: 'por_confirmar', fecha: '2026-11-20' });
    await r.cambiarEstado('P261118-AAAAA', 'Confirmado', 'prueba', AHORA + 1);
    expect(await estadoDeMiPedido(db, ANA, HOY)).toEqual({ tipo: 'agendado', fecha: '2026-11-20' });
  });

  it('en el reparto de hoy: con la ruta publicada dice cuántas entregas quedan antes; sin publicar, no', async () => {
    const db = crearBaseSqlite();
    const r = new RepositorioD1(db);
    for (const [id, tel] of [
      ['P261118-AAAAA', '56922222222'],
      ['P261118-BBBBB', '56933333333'],
      ['P261118-CCCCC', ANA],
    ] as const) {
      await r.guardarPedido(pedido(id, tel), AHORA);
      await r.cambiarEstado(id, 'Confirmado', 'prueba', AHORA + 1);
    }
    expect(await estadoDeMiPedido(db, ANA, HOY)).toEqual({ tipo: 'en_reparto', antes: null });
    db.sql("UPDATE pedidos SET orden_ruta = CASE id WHEN 'P261118-AAAAA' THEN 1 WHEN 'P261118-BBBBB' THEN 2 ELSE 3 END");
    expect(await estadoDeMiPedido(db, ANA, HOY)).toEqual({ tipo: 'en_reparto', antes: 2 });
    await r.cambiarEstado('P261118-AAAAA', 'Entregado', 'prueba', AHORA + 2);
    expect(await estadoDeMiPedido(db, ANA, HOY)).toEqual({ tipo: 'en_reparto', antes: 1 });
    await r.cambiarEstado('P261118-CCCCC', 'Entregado', 'prueba', AHORA + 3);
    expect(await estadoDeMiPedido(db, ANA, HOY)).toEqual({ tipo: 'entregado' });
  });
});

describe('la entrega que no se pudo hacer (D164)', () => {
  const REPARTIDOR = { fecha: HOY, quien: 'Repartidor: Prueba', ahora: AHORA + 10 };
  async function dosParadas() {
    const db = crearBaseSqlite();
    const r = new RepositorioD1(db);
    for (const [id, tel] of [
      ['P261118-AAAAA', '56922222222'],
      ['P261118-CCCCC', ANA],
    ] as const) {
      await r.guardarPedido(pedido(id, tel), AHORA);
      await r.cambiarEstado(id, 'Confirmado', 'prueba', AHORA + 1);
    }
    db.sql("UPDATE pedidos SET orden_ruta = CASE id WHEN 'P261118-AAAAA' THEN 1 ELSE 2 END");
    return { db, entregas: new RepositorioEntregas(db) };
  }

  it('si pasaron y no había nadie, no le dice que es la próxima entrega', async () => {
    const { db, entregas } = await dosParadas();
    await entregas.noEntregado('P261118-CCCCC', { motivo: 'no_estaba', detalle: '' }, REPARTIDOR);
    expect(await estadoDeMiPedido(db, ANA, HOY, AHORA + 20)).toEqual({ tipo: 'no_se_pudo' });
  });

  it('la parada que no se pudo de otro cliente ya no cuenta entre las que quedan antes', async () => {
    const { db, entregas } = await dosParadas();
    await entregas.noEntregado('P261118-AAAAA', { motivo: 'no_estaba', detalle: '' }, REPARTIDOR);
    expect(await estadoDeMiPedido(db, ANA, HOY, AHORA + 20)).toMatchObject({ tipo: 'en_reparto', antes: 0 });
  });

  it('con la jornada terminada y sin entregar, tampoco dice que va en camino', async () => {
    const { db } = await dosParadas();
    db.sql(`INSERT INTO jornadas (usuario_id, fecha, iniciada_en, terminada_en) VALUES (1, '${HOY}', ${AHORA}, NULL)`);
    expect(await estadoDeMiPedido(db, ANA, HOY, AHORA + 20)).toMatchObject({ tipo: 'en_reparto' });
    db.sql(`UPDATE jornadas SET terminada_en = ${AHORA + 15}`);
    expect(await estadoDeMiPedido(db, ANA, HOY, AHORA + 20)).toEqual({ tipo: 'no_se_pudo' });
  });
});

describe('la hora de llegada, solo para la siguiente parada (D80)', () => {
  it('si su parada es la que sigue y hay una entrega reciente, da una ventana de hora', async () => {
    const db = crearBaseSqlite();
    const r = new RepositorioD1(db);
    const puntos = new RepositorioPuntos(db);
    const paradas = [
      ['P261118-AAAAA', '56922222222', 'Calle Uno 1', -33.4569, -70.5976],
      ['P261118-BBBBB', ANA, 'Calle Dos 2', -33.487, -70.599],
    ] as const;
    for (const [id, tel, direccion, lat, lng] of paradas) {
      await r.guardarPedido(pedido(id, tel, { direccion }), AHORA);
      await r.cambiarEstado(id, 'Confirmado', 'prueba', AHORA + 1);
      await puntos.guardar(direccion, 'Ñuñoa', { lat, lng, origen: 'manual' }, AHORA);
    }
    await r.publicarOrdenDeRuta(HOY, ['P261118-AAAAA', 'P261118-BBBBB']);
    const once = AHORA + 3 * 3600; // 11:00
    // Antes de que entregue la primera, no es la siguiente: sin hora.
    expect(await estadoDeMiPedido(db, ANA, HOY, once)).toEqual({ tipo: 'en_reparto', antes: 1 });
    await new RepositorioEntregas(db).entregar(
      'P261118-AAAAA',
      { vacios: 2, cobrado: false },
      { fecha: HOY, quien: 'prueba', ahora: once - 300 },
    );
    const estado = await estadoDeMiPedido(db, ANA, HOY, once);
    expect(estado).toMatchObject({ tipo: 'en_reparto', antes: 0, ventana: { desde: expect.any(Number), hasta: expect.any(Number) } });
  });
});

describe('"¿a qué hora llega?" cuando todavía quedan entregas antes (D185)', () => {
  async function tresParadas(hora: number) {
    const db = crearBaseSqlite();
    const r = new RepositorioD1(db);
    const ids = ['P261118-AAAAA', 'P261118-CCCCC', 'P261118-BBBBB'];
    for (const [i, id] of ids.entries()) {
      const direccion = `Calle ${i} 10`;
      await r.guardarPedido(pedido(id, i === 2 ? ANA : `5692222222${i}`, { direccion }), AHORA);
      await r.cambiarEstado(id, 'Confirmado', 'prueba', AHORA + 1);
      await new RepositorioPuntos(db).guardar(direccion, 'Ñuñoa', { lat: -33.45 - i / 100, lng: -70.6, origen: 'manual' }, AHORA);
    }
    await r.publicarOrdenDeRuta(HOY, ids);
    await new RepositorioEntregas(db).entregar(
      ids[0] as string,
      { vacios: 2, cobrado: false },
      { fecha: HOY, quien: 'p', ahora: hora - 300 },
    );
    return estadoDeMiPedido(db, ANA, HOY, hora);
  }

  it('dice "en la mañana" o "en la tarde" según la ruta, como lo hace el equipo; nunca una hora', async () => {
    expect(await tresParadas(AHORA + 2 * 3600)).toEqual({ tipo: 'en_reparto', antes: 1, momento: 'en la mañana' }); // 10:00
    expect(await tresParadas(AHORA + 7 * 3600)).toEqual({ tipo: 'en_reparto', antes: 1, momento: 'en la tarde' }); // 15:00
    expect(await tresParadas(AHORA + 5 * 3600 - 900)).toMatchObject({ antes: 1, momento: 'cerca del mediodía' }); // 12:45
  });

  it('la respuesta lo dice como aproximado', () => {
    expect(textos.estadoDeMiPedido({ tipo: 'en_reparto', antes: 3, momento: 'en la tarde' })).toBe(
      '🚚 Tu pedido va en el reparto de hoy: antes del tuyo quedan 3 entregas. Llegaría en la tarde, aprox.',
    );
  });
});

describe('lo que sigue a un pedido ya hecho (D181)', () => {
  it('"¿lo anotaste?" pregunta por su pedido; contar otra cosa, no', () => {
    for (const texto of ['lo anotaste?', '¿Me lo anotaron?', 'anotaron mi pedido?', 'los agendaste', 'tomaron el pedido?'])
      expect(preguntaPorLlegada(texto), texto).toBe(true);
    for (const texto of ['anotaron mal mi pedido', 'lo anotaron para el lunes y era el martes', 'me lo anotas para mañana'])
      expect(preguntaPorLlegada(texto), texto).toBe(false);
  });

  it('el último pedido que hizo, si sigue vivo y no salió a reparto', async () => {
    const db = crearBaseSqlite();
    const r = new RepositorioD1(db);
    expect(await ultimoPedidoVivo(db, ANA, HOY)).toBeNull();
    await r.guardarPedido(pedido('P261118-NUEVO', ANA, { fechaEntrega: '2026-11-19' }), AHORA + 60);
    await r.guardarPedido(pedido('P261118-LEJOS', ANA, { fechaEntrega: '2026-11-25' }), AHORA);
    expect(await ultimoPedidoVivo(db, ANA, HOY)).toEqual({ id: 'P261118-NUEVO', fecha: '2026-11-19' });
    db.sql("UPDATE pedidos SET estado = 'En_Ruta' WHERE id = 'P261118-NUEVO'");
    expect(await ultimoPedidoVivo(db, ANA, HOY)).toEqual({ id: 'P261118-LEJOS', fecha: '2026-11-25' });
  });
});

describe('"¿cuánto es?" de un cliente con pedido (D174)', () => {
  it('cuenta las formas de preguntar el total, sin cantidades ni deudas', () => {
    for (const texto of [
      'cuánto es?',
      'Cuanto es',
      '¿cuánto sería?',
      'cuanto seria en total',
      'cuál es el total?',
      'cuánto sale mi pedido',
      'cuanto te transfiero?',
      'cuánto le pago al repartidor',
      'cuanto tengo que pagar',
      'y cuánto es todo?',
      'entonces son 6600?',
      'son $9.900 en total?',
      'serían 10 mil?',
    ])
      expect(preguntaPorTotal(texto), texto).toBe(true);
    for (const texto of [
      'cuánto salen 3 de 20?', // una cotización (D95)
      'cuanto cuesta el bidón de 12',
      'cuanto le debo', // lo que debe de antes: lo ve una persona
      'cuánto debo de los meses anteriores',
      'cuándo llega mi pedido',
      'cuanto demora',
      'son 3?',
      'son 4 para el jueves?',
    ])
      expect(preguntaPorTotal(texto), texto).toBe(false);
  });

  const SIN_PRECIO = { lineas: [{ tipo: '20L' as const, cantidad: 2, precioUnitario: null, subtotal: null }] };

  it('el total del pedido, con sus líneas; sin precio o sin pedido, nada', async () => {
    const db = crearBaseSqlite();
    const r = new RepositorioD1(db);
    expect(await totalesDeMisPedidos(db, ANA, HOY)).toEqual([]);
    await r.guardarPedido(pedido('P261118-TOTAL', ANA, { fechaEntrega: '2026-11-19' }), AHORA);
    expect(await totalesDeMisPedidos(db, ANA, HOY)).toEqual([{ fecha: '2026-11-19', lineas: [{ tipo: '20L', cantidad: 2 }], total: 6600 }]);
    await r.guardarPedido(pedido('P261118-SINPR', '56922222222', SIN_PRECIO), AHORA);
    expect(await totalesDeMisPedidos(db, '56922222222', HOY)).toEqual([]);
  });

  it('con varios pedidos los trae todos, por fecha: el más próximo puede no ser el que acaba de pedir (D181)', async () => {
    const db = crearBaseSqlite();
    const r = new RepositorioD1(db);
    await r.guardarPedido(pedido('P261118-CERCA', ANA, { fechaEntrega: '2026-11-19' }), AHORA);
    await r.guardarPedido(
      pedido('P261118-NUEVO', ANA, {
        fechaEntrega: '2026-11-21',
        lineas: [{ tipo: '20L', cantidad: 3, precioUnitario: 3300, subtotal: 9900 }],
      }),
      AHORA + 60,
    );
    await r.guardarPedido(pedido('P261118-SINPR', ANA, { fechaEntrega: '2026-11-23', ...SIN_PRECIO }), AHORA + 90);
    expect((await totalesDeMisPedidos(db, ANA, HOY)).map((p) => [p.fecha, p.total])).toEqual([
      ['2026-11-19', 6600],
      ['2026-11-21', 9900],
      ['2026-11-23', null],
    ]);
  });
});
