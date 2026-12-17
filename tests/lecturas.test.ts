import { describe, expect, it } from 'vitest';
// @ts-expect-error: módulo de la pantalla, en JavaScript sin tipos
import { debeRecargar } from '../panel/admin/modulos/comun.js';
import type { BaseDatos } from '../src/almacen';
import { RepositorioCobros } from '../src/cobros';
import { RepositorioClientes } from '../src/fichas';
import type { PedidoARegistrar } from '../src/pedidos';
import { RepositorioD1 } from '../src/repositorio';
import { crearBaseSqlite } from './ayudas';

/**
 * Cuántas filas lee la base con el historial cargado (D167). El plan gratis permite 5 millones al día y, al pasarlas, la
 * base falla para todos, también para el bot. Aquí se comprueba que lo que se repite usa un índice y no recorre los
 * pedidos enteros.
 */
const AHORA = 1793000000; // 2026-10-26
const DIA = 86400;
const ANA = '56911111111';
const BETO = '56922222222';
/** Un pedido nunca nace entregado ni cancelado: aquí se anota así para no repetir el camino completo. */
const ENTREGADO = 'Entregado' as PedidoARegistrar['estado'];
const CANCELADO = 'Cancelado' as PedidoARegistrar['estado'];

function pedido(id: string, cambios: Partial<PedidoARegistrar> = {}): PedidoARegistrar {
  return {
    idPedido: id,
    telefono: ANA,
    nombre: 'Ana Prueba',
    lineas: [{ tipo: '20L', cantidad: 2, precioUnitario: 3300, subtotal: 6600 }],
    fechaEntrega: '2026-10-29',
    estado: ENTREGADO,
    comuna: 'Ñuñoa',
    direccion: 'Calle Falsa 123',
    notasRepartidor: '',
    envasesARetirar: 0,
    observaciones: '',
    ...cambios,
  };
}

/** Una base que anota cada consulta, para mirar después cómo la resolvió SQLite. */
function espiada() {
  const db = crearBaseSqlite();
  const consultas: Array<[string, unknown[]]> = [];
  const espia = {
    prepare: (sql: string) => ({ bind: (...v: unknown[]) => (consultas.push([sql, v]), db.prepare(sql).bind(...v)) }),
  } as BaseDatos;
  const planes = () =>
    consultas.map(([sql, valores]) =>
      db
        .sql(`EXPLAIN QUERY PLAN ${sql}`, ...valores)
        .map((fila) => String((fila as { detail: unknown }).detail))
        .join(' | '),
    );
  return { db, espia, consultas, planes };
}

/** Recorrer la tabla de pedidos sin ningún índice que acote. */
const RECORRE_PEDIDOS = /SCAN (p|pedidos)\b(?! USING INDEX idx_pedidos_dia)/;

async function vincularTodo(clientes: RepositorioClientes) {
  while ((await clientes.vincularPendientes(AHORA)) > 0);
}

describe('la pestaña Clientes', () => {
  it('con muchos clientes muestra los 50 que pidieron hace menos, en el mismo orden de siempre, sin recorrer todos', async () => {
    const { db, espia, consultas, planes } = espiada();
    const pedidos = new RepositorioD1(db, () => 1);
    const clientes = new RepositorioClientes(espia);
    for (let i = 0; i < 70; i++) {
      const dia = String(1 + (i % 28)).padStart(2, '0');
      await pedidos.guardarPedido(
        pedido(`P1-${i}`, {
          telefono: `569${String(10000000 + i)}`,
          nombre: `Cliente ${i}`,
          fechaEntrega: `2026-${i < 35 ? '09' : '10'}-${dia}`,
        }),
        AHORA - DIA + i,
      );
    }
    await vincularTodo(clientes);
    consultas.length = 0;
    const lista = await clientes.listar();
    expect(lista).toHaveLength(50);
    const dias = lista.map((c) => c.ultimoPedido ?? '');
    expect(dias).toEqual([...dias].sort().reverse());
    expect(dias[0]).toBe('2026-10-28');
    expect(lista[0]).toMatchObject({ pedidos: 1, telefonos: [expect.stringMatching(/^569/)] });
    expect(planes().join(' || ')).not.toMatch(/SCAN c\b/); // la lista sale de los últimos pedidos, no de todas las fichas
  });

  it('con pocos clientes muestra todos, también los que nunca pidieron', async () => {
    const { db } = espiada();
    const clientes = new RepositorioClientes(db);
    await new RepositorioD1(db, () => 1).guardarPedido(pedido('P1'), AHORA);
    await vincularTodo(clientes);
    db.sql("INSERT INTO clientes (nombre, creado_en, actualizado_en) VALUES ('Sin Pedidos', 1, 1)");
    expect((await clientes.listar()).map((c) => c.nombre)).toEqual(['Ana Prueba', 'Sin Pedidos']);
  });
});

describe('"Les toca pedir"', () => {
  async function conRitmo() {
    const e = espiada();
    const pedidos = new RepositorioD1(e.db, () => 1);
    const clientes = new RepositorioClientes(e.espia);
    let n = 0;
    for (const [telefono, nombre] of [
      [ANA, 'Ana Prueba'],
      [BETO, 'Beto Prueba'],
    ] as const)
      for (const fechaEntrega of ['2026-09-01', '2026-09-08', '2026-09-15', '2026-09-22', '2026-10-01'])
        await pedidos.guardarPedido(pedido(`P${++n}`, { telefono, nombre, fechaEntrega }), AHORA - 40 * DIA + n);
    await vincularTodo(clientes);
    e.consultas.length = 0;
    return { ...e, pedidos, clientes };
  }

  it('se calcula una vez y se reutiliza: abrir el panel muchas veces no recorre el historial cada vez', async () => {
    const { clientes, planes, consultas, db } = await conRitmo();
    const primera = await clientes.porPedirGuardado('2026-10-26', AHORA);
    expect(primera.clientes.map((c) => c.nombre).sort()).toEqual(['Ana Prueba', 'Beto Prueba']);
    consultas.length = 0;
    expect(await clientes.porPedirGuardado('2026-10-26', AHORA + 3600)).toEqual(primera);
    expect(planes().join(' || ')).not.toMatch(RECORRE_PEDIDOS);
    // Lo guardado no lleva nombres ni teléfonos: solo números de ficha.
    const [fila] = db.sql("SELECT valor FROM estado_sistema WHERE clave = 'por_pedir'") as Array<{ valor: string }>;
    expect(fila?.valor).not.toMatch(/Ana|Beto|569/);
  });

  it('quien pide después de calcularla sale de la lista en el momento', async () => {
    const { clientes, pedidos } = await conRitmo();
    await clientes.porPedirGuardado('2026-10-26', AHORA);
    await pedidos.guardarPedido(pedido('P90', { telefono: ANA, estado: 'Pendiente_Confirmacion', fechaEntrega: '2026-10-27' }), AHORA + 60);
    await pedidos.guardarPedido(pedido('P91', { telefono: BETO, estado: CANCELADO, fechaEntrega: '2026-10-27' }), AHORA + 60);
    await vincularTodo(clientes);
    expect((await clientes.porPedirGuardado('2026-10-26', AHORA + 120)).clientes.map((c) => c.nombre)).toEqual(['Beto Prueba']);
  });

  it('al otro día, o pasadas 6 horas, se calcula de nuevo', async () => {
    const { clientes, pedidos, db } = await conRitmo();
    await clientes.porPedirGuardado('2026-10-26', AHORA);
    const guardadaEn = () =>
      (db.sql("SELECT actualizado_en AS en FROM estado_sistema WHERE clave = 'por_pedir'") as Array<{ en: number }>)[0]?.en;
    await clientes.porPedirGuardado('2026-10-26', AHORA + 5 * 3600);
    expect(guardadaEn()).toBe(AHORA);
    await clientes.porPedirGuardado('2026-10-26', AHORA + 7 * 3600);
    expect(guardadaEn()).toBe(AHORA + 7 * 3600);
    await clientes.porPedirGuardado('2026-10-27', AHORA + 8 * 3600);
    expect(guardadaEn()).toBe(AHORA + 8 * 3600);
    void pedidos;
  });

  it('sin la tabla de estado (antes de la migración 0027) se calcula igual', async () => {
    const db = crearBaseSqlite('0027');
    expect(await new RepositorioClientes(db).porPedirGuardado('2026-10-26', AHORA)).toEqual({ clientes: [], inactivos: 0 });
  });
});

describe('cada mensaje del bot', () => {
  it('buscar el último pedido de un número usa sus índices, aunque el número sea nuevo', async () => {
    const { db, espia, planes } = espiada();
    await new RepositorioD1(db, () => 1).guardarPedido(pedido('P1'), AHORA);
    await vincularTodo(new RepositorioClientes(db));
    const r = new RepositorioD1(espia, () => 1);
    expect(await r.datosDelUltimoPedido(BETO, AHORA)).toBeNull();
    expect(await r.datosDelUltimoPedido(ANA, AHORA)).toMatchObject({ idPedido: 'P1' });
    for (const plan of planes()) expect(plan).not.toMatch(RECORRE_PEDIDOS);
    expect(planes()[0]).toContain('idx_pedidos_telefono');
    expect(planes()[0]).toContain('idx_pedidos_cliente');
  });
});

describe('la pestaña Cobros', () => {
  it('lo que deben los clientes lee solo los pedidos por cobrar', async () => {
    const { db, espia, planes } = espiada();
    await new RepositorioD1(db, () => 1).guardarPedido(pedido('P1'), AHORA);
    expect(await new RepositorioCobros(espia).saldos()).toMatchObject([{ saldo: 6600, pedidos: 1 }]);
    expect(planes()[0]).toContain('idx_pedidos_por_cobrar');
  });
});

describe('cuándo se recarga la pantalla sola', () => {
  const nada = { vista: 'hoy', oculta: false, volvio: false, cambio: false, hace: 5000 };
  it('con la ventana a la vista: si algo cambió, si volvió la señal o si pasó un minuto', () => {
    expect(debeRecargar(nada)).toBe(false);
    expect(debeRecargar({ ...nada, cambio: true })).toBe(true);
    expect(debeRecargar({ ...nada, volvio: true })).toBe(true);
    expect(debeRecargar({ ...nada, hace: 61_000 })).toBe(true);
  });
  it('escondida no se recarga nunca: solo se pregunta si hay novedades', () => {
    expect(debeRecargar({ ...nada, oculta: true, cambio: true, volvio: true, hace: 999_000 })).toBe(false);
  });
  it('Clientes espera 10 minutos, porque su lista es la que más lee; Bot no se recarga sola (D157)', () => {
    expect(debeRecargar({ ...nada, vista: 'clientes', hace: 61_000 })).toBe(false);
    expect(debeRecargar({ ...nada, vista: 'clientes', cambio: true, hace: 61_000 })).toBe(false);
    expect(debeRecargar({ ...nada, vista: 'clientes', hace: 601_000 })).toBe(true);
    expect(debeRecargar({ ...nada, vista: 'bot', cambio: true, hace: 999_000 })).toBe(false);
  });
});
