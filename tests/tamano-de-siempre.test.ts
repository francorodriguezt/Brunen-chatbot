import { describe, expect, it } from 'vitest';
import type { PedidoARegistrar } from '../src/pedidos';
import type { TipoBidon } from '../src/precios';
import { armarReparto } from '../src/reparto';
import { RepositorioD1 } from '../src/repositorio';
import { crearBaseSqlite } from './ayudas';

// Todo ficticio. El tamaño que un cliente pide siempre (D176): sale de sus últimos pedidos, no de uno solo.
const ANA = '56911111111';
const AHORA = Math.floor(new Date('2026-12-21T08:00:00-03:00').getTime() / 1000);
const DIA = 86_400;

let n = 0;
async function con(...pedidos: Array<{ tipos: TipoBidon[]; hace: number; estado?: PedidoARegistrar['estado'] | 'Cancelado' }>) {
  const db = crearBaseSqlite();
  const r = new RepositorioD1(db);
  for (const { tipos, hace, estado } of pedidos) {
    const id = `P2612-${String(++n).padStart(5, '0')}`;
    await r.guardarPedido(
      {
        idPedido: id,
        telefono: ANA,
        nombre: 'Ana Prueba',
        lineas: tipos.map((tipo) => ({ tipo, cantidad: 2, precioUnitario: 3300, subtotal: 6600 })),
        fechaEntrega: '2026-12-21',
        estado: 'Pendiente_Confirmacion',
        comuna: 'Ñuñoa',
        direccion: 'Calle Falsa 123',
        notasRepartidor: '',
        envasesARetirar: 0,
        observaciones: '',
      },
      AHORA - hace * DIA,
    );
    if (estado) db.sql('UPDATE pedidos SET estado = ?1 WHERE id = ?2', estado, id);
  }
  return r;
}

describe('el tamaño de siempre de un cliente (D176)', () => {
  it('con tres pedidos o más, todos de un tamaño, es ese', async () => {
    const r = await con({ tipos: ['20L'], hace: 60 }, { tipos: ['20L'], hace: 30 }, { tipos: ['20L'], hace: 7 });
    expect(await r.tamanoDeSiempre(ANA, AHORA)).toBe('20L');
    const doce = await con({ tipos: ['12L'], hace: 60 }, { tipos: ['12L'], hace: 30 }, { tipos: ['12L'], hace: 7 });
    expect(await doce.tamanoDeSiempre(ANA, AHORA)).toBe('12L');
  });

  it('con menos de tres no alcanza para asegurarlo', async () => {
    expect(await (await con({ tipos: ['20L'], hace: 30 }, { tipos: ['20L'], hace: 7 })).tamanoDeSiempre(ANA, AHORA)).toBeNull();
    expect(await (await con()).tamanoDeSiempre(ANA, AHORA)).toBeNull();
  });

  it('si en los últimos cinco hay otro tamaño, o uno mezclado, no hay un tamaño de siempre', async () => {
    const veinte = [50, 40, 30, 20].map((hace) => ({ tipos: ['20L' as const], hace }));
    expect(await (await con(...veinte, { tipos: ['12L'], hace: 10 })).tamanoDeSiempre(ANA, AHORA)).toBeNull();
    expect(await (await con(...veinte, { tipos: ['20L', '12L'], hace: 10 })).tamanoDeSiempre(ANA, AHORA)).toBeNull();
    // Uno distinto, pero más viejo que los últimos cinco, ya no pesa.
    expect(await (await con({ tipos: ['12L'], hace: 90 }, ...veinte, { tipos: ['20L'], hace: 10 })).tamanoDeSiempre(ANA, AHORA)).toBe(
      '20L',
    );
  });

  it('los cancelados, los fuera de zona y los de hace más de un año no cuentan', async () => {
    const dos = [
      { tipos: ['20L' as const], hace: 30 },
      { tipos: ['20L' as const], hace: 7 },
    ];
    expect(await (await con(...dos, { tipos: ['20L'], hace: 5, estado: 'Cancelado' })).tamanoDeSiempre(ANA, AHORA)).toBeNull();
    expect(await (await con(...dos, { tipos: ['20L'], hace: 5, estado: 'Fuera_de_zona' })).tamanoDeSiempre(ANA, AHORA)).toBeNull();
    expect(await (await con(...dos, { tipos: ['20L'], hace: 400 })).tamanoDeSiempre(ANA, AHORA)).toBeNull();
    expect(
      await (await con(...dos, { tipos: ['20L'], hace: 20 }, { tipos: ['12L'], hace: 5, estado: 'Cancelado' })).tamanoDeSiempre(ANA, AHORA),
    ).toBe('20L');
  });

  it('una línea dañada no da un tamaño', async () => {
    const db = crearBaseSqlite();
    const otro = new RepositorioD1(db);
    db.sql(
      "INSERT INTO pedidos (id, creado_en, telefono, fecha_entrega, estado, lineas, actualizado_en) VALUES ('X1', ?1, ?2, '2026-12-21', 'Entregado', 'no es json', ?1), ('X2', ?1, ?2, '2026-12-21', 'Entregado', '[]', ?1), ('X3', ?1, ?2, '2026-12-21', 'Entregado', '[]', ?1)",
      AHORA - DIA,
      ANA,
    );
    expect(await otro.tamanoDeSiempre(ANA, AHORA)).toBeNull();
  });
});

describe('avisoQueSeMudo (D181)', () => {
  it('cuenta el aviso abierto de una mudanza, de ese teléfono y reciente; al resolverlo deja de contar', async () => {
    const db = crearBaseSqlite();
    const r = new RepositorioD1(db);
    const de = '56911111111';
    const aviso = (resumen: string, telefono = de) => ({ tipo: 'no_entendido' as const, telefono, resumen, motivos: [], texto: '' });
    await r.guardarAviso(aviso('El bot no entendió el mensaje'), 'wamid.1', 1000);
    await r.guardarAviso(aviso('Avisa que cambió de dirección: corrígela', '56922222222'), 'wamid.2', 1000);
    expect(await r.avisoQueSeMudo(de, 0)).toBe(false);
    await r.guardarAviso(aviso('Avisa que cambió de dirección: corrígela en su último pedido'), 'wamid.3', 1000);
    expect(await r.avisoQueSeMudo(de, 0)).toBe(true);
    expect(await r.avisoQueSeMudo(de, 1001)).toBe(false);
    db.sql("UPDATE avisos SET estado = 'resuelto'");
    expect(await r.avisoQueSeMudo(de, 0)).toBe(false);
  });
});

describe('el horario en que recibe el cliente y los bidones del día (D185)', () => {
  it('la lista del día trae el horario de su ficha; sin horario, nada cambia', async () => {
    const r = await con({ tipos: ['20L'], hace: 0 });
    const { db } = r as unknown as { db: ReturnType<typeof crearBaseSqlite> };
    db.sql("INSERT INTO clientes (id, nombre, creado_en, actualizado_en) VALUES (7, 'Ana', 1, 1)");
    db.sql("UPDATE pedidos SET cliente_id = 7, estado = 'Confirmado'");
    expect((await r.pedidosDelDia('2026-12-21'))[0]).not.toHaveProperty('recibe');
    for (const [desde, hasta, dice] of [
      ['09:00', '13:00', 'Recibe de 9:00 a 13:00'],
      ['15:30', '', 'Recibe desde las 15:30'],
      ['', '11:00', 'Recibe hasta las 11:00'],
    ]) {
      db.sql('UPDATE clientes SET recibe_desde = ?1, recibe_hasta = ?2', desde, hasta);
      expect(armarReparto(await r.pedidosDelDia('2026-12-21'), '2026-12-21').paradas[0]?.notas).toBe(dice);
    }
  });

  it('cuenta los bidones de 20 L del día, sin los cancelados', async () => {
    const r = await con({ tipos: ['20L', '12L'], hace: 0 }, { tipos: ['20L'], hace: 1 }, { tipos: ['20L'], hace: 2, estado: 'Cancelado' });
    expect(await r.bidonesDelDia('2026-12-21')).toBe(4);
    expect(await r.bidonesDelDia('2026-12-22')).toBe(0);
  });
});
