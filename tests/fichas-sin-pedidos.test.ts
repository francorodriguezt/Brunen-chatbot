import { afterEach, describe, expect, it, vi } from 'vitest';
import { RepositorioClientes, SEGUNDOS_SIN_PEDIDOS_PARA_AVISO, SIN_PEDIDOS_DESDE } from '../src/fichas';
import type { Env } from '../src/index';
import type { PedidoARegistrar } from '../src/pedidos';
import { RepositorioD1 } from '../src/repositorio';
import { avisarFichasSinPedidos, tareaProgramada } from '../src/vigia';
import { crearBaseSqlite, stubMundo } from './ayudas';

// Fichas que llevan más de 2 años sin pedir (D187, D190). Todo inventado.
const DIA = 86_400;
/** 1 de febrero de 2027, 14:20 en Santiago (verano, UTC-3). */
const AHORA = new Date('2027-02-01T17:20:00Z');
const T = Math.floor(AHORA.getTime() / 1000);
const HACE_3_ANOS = T - 3 * 365 * DIA;
const HACE_1_ANO = T - 365 * DIA;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

type Base = ReturnType<typeof crearBaseSqlite>;

function pedido(id: string, telefono: string): PedidoARegistrar {
  return {
    idPedido: id,
    telefono,
    nombre: 'Cliente de Prueba',
    lineas: [{ tipo: '20L', cantidad: 2, precioUnitario: 3300, subtotal: 6600 }],
    fechaEntrega: '2026-01-10',
    estado: 'Pendiente_Confirmacion',
    comuna: 'Ñuñoa',
    direccion: 'Calle Falsa 123',
    notasRepartidor: '',
    envasesARetirar: 0,
    observaciones: '',
  };
}

/** Una ficha con su teléfono y, si se da, un pedido en ese instante (asociado a la ficha o no). */
async function ficha(db: Base, nombre: string, telefono: string, creada: number, pedidoEn?: number, asociado = true) {
  db.sql('INSERT INTO clientes (nombre, creado_en, actualizado_en) VALUES (?1, ?2, ?2)', nombre, creada);
  const id = (db.sql('SELECT id FROM clientes WHERE nombre = ?1', nombre) as Array<{ id: number }>)[0]?.id as number;
  db.sql('INSERT INTO telefonos_cliente (telefono, cliente_id, agregado_en) VALUES (?1, ?2, ?3)', telefono, id, creada);
  if (pedidoEn !== undefined) {
    await new RepositorioD1(db, () => 1).guardarPedido(pedido(`P-${nombre}`, telefono), pedidoEn);
    if (asociado) db.sql('UPDATE pedidos SET cliente_id = ?1 WHERE telefono = ?2', id, telefono);
  }
  return id;
}

async function mundoDePrueba() {
  const db = crearBaseSqlite();
  await ficha(db, 'Antigua', '56900000001', HACE_3_ANOS, HACE_3_ANOS + DIA); // último pedido hace casi 3 años
  await ficha(db, 'Nunca pidió', '56900000002', HACE_3_ANOS); // ficha vieja sin pedidos
  await ficha(db, 'Reciente', '56900000003', HACE_3_ANOS, HACE_1_ANO); // pidió hace un año
  await ficha(db, 'Nueva', '56900000004', T - 10 * DIA); // ficha nueva sin pedidos: todavía no
  await ficha(db, 'Sin asociar', '56900000005', HACE_3_ANOS, T - 5 * DIA, false); // pidió ayer, aún sin ficha en el pedido
  return db;
}

const avisos = (db: Base) => db.sql('SELECT tipo, telefono, resumen, origen, estado FROM avisos') as Array<Record<string, string>>;

describe('qué fichas llevan más de 2 años sin pedir', () => {
  it('cuenta las que no piden hace más de 2 años, y las viejas que nunca pidieron', async () => {
    const db = await mundoDePrueba();
    const clientes = new RepositorioClientes(db);
    const corte = T - SEGUNDOS_SIN_PEDIDOS_PARA_AVISO;
    expect(await clientes.contarSinPedidos(corte)).toBe(2);
    // Primero las que nunca pidieron, después las que llevan más tiempo.
    expect((await clientes.sinPedidos(corte)).map((c) => c.nombre)).toEqual(['Nunca pidió', 'Antigua']);
  });

  it('un pedido reciente que todavía no se asoció a la ficha igual la saca de la lista', async () => {
    const db = await mundoDePrueba();
    const nombres = (await new RepositorioClientes(db).sinPedidos(T - SEGUNDOS_SIN_PEDIDOS_PARA_AVISO)).map((c) => c.nombre);
    expect(nombres).not.toContain('Sin asociar');
  });

  it('la consulta usa índices: no recorre los pedidos', () => {
    const db = crearBaseSqlite();
    const plan = (db.sql(`EXPLAIN QUERY PLAN SELECT COUNT(*) FROM clientes c WHERE ${SIN_PEDIDOS_DESDE}`, 0) as Array<{ detail: string }>)
      .map((f) => f.detail)
      .join('\n');
    expect(plan).toMatch(/SEARCH p USING (COVERING )?INDEX idx_pedidos_cliente/);
    expect(plan).toMatch(/SEARCH q USING (COVERING )?INDEX idx_pedidos_telefono/);
    expect(plan).not.toMatch(/SCAN (p|q)\b/);
  });
});

describe('el aviso mensual (D190)', () => {
  it('deja un aviso con cuántas son, sin nombres ni teléfonos, y no borra nada', async () => {
    const db = await mundoDePrueba();
    const antes = db.sql('SELECT COUNT(*) AS n FROM clientes');
    expect(await avisarFichasSinPedidos({ DB: db } as unknown as Env, AHORA)).toBe(2);
    expect(avisos(db)).toEqual([
      {
        tipo: 'escalamiento',
        telefono: '',
        resumen:
          '2 fichas llevan más de 2 años sin pedir. Míralas en Clientes ▸ «Sin pedidos hace más de 2 años» y decide si se borran sus datos (botón de cada ficha). No se borra nada solo.',
        origen: 'fichas-sin-pedidos:2027-02',
        estado: 'abierto',
      },
    ]);
    expect(db.sql('SELECT COUNT(*) AS n FROM clientes')).toEqual(antes);
  });

  it('una vez al mes: al día siguiente no se repite, aunque se haya resuelto', async () => {
    const db = await mundoDePrueba();
    await avisarFichasSinPedidos({ DB: db } as unknown as Env, AHORA);
    db.sql("UPDATE avisos SET estado = 'resuelto'");
    expect(await avisarFichasSinPedidos({ DB: db } as unknown as Env, new Date(AHORA.getTime() + DIA * 1000))).toBeNull();
    expect(avisos(db)).toHaveLength(1);
    // El mes siguiente, otro.
    expect(await avisarFichasSinPedidos({ DB: db } as unknown as Env, new Date('2027-03-01T17:21:00Z'))).toBe(2);
    expect(avisos(db).map((a) => a.origen)).toEqual(['fichas-sin-pedidos:2027-02', 'fichas-sin-pedidos:2027-03']);
  });

  it('solo a las 14:20 de los primeros 3 días del mes: lejos de las copias de la madrugada', async () => {
    const db = await mundoDePrueba();
    const env = { DB: db } as unknown as Env;
    for (const fuera of [
      '2027-02-01T06:20:00Z', // 3:20, en plena copia
      '2027-02-01T17:00:00Z', // 14:00, la copia de los pedidos
      '2027-02-01T17:25:00Z', // 14:25, ya pasó su vuelta
      '2027-02-04T17:20:00Z', // día 4
      '2027-02-15T17:20:00Z',
    ])
      expect(await avisarFichasSinPedidos(env, new Date(fuera)), fuera).toBeNull();
    expect(avisos(db)).toEqual([]);
    expect(await avisarFichasSinPedidos(env, new Date('2027-02-03T17:24:00Z'))).toBe(2);
  });

  it('si no hay ninguna, no deja aviso', async () => {
    const db = crearBaseSqlite();
    await ficha(db, 'Reciente', '56900000003', HACE_3_ANOS, HACE_1_ANO);
    expect(await avisarFichasSinPedidos({ DB: db } as unknown as Env, AHORA)).toBe(0);
    expect(avisos(db)).toEqual([]);
  });

  it('si la base falla, no lanza', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const rota = {
      prepare: () => ({
        bind: () => ({
          run: async () => {
            throw new Error('D1 caída');
          },
        }),
      }),
    };
    expect(await avisarFichasSinPedidos({ DB: rota } as unknown as Env, AHORA)).toBeNull();
  });

  it('corre dentro de la tarea programada', async () => {
    stubMundo();
    const db = await mundoDePrueba();
    await tareaProgramada({ DB: db, FLUJO_PEDIDO: 'SI' } as unknown as Env, AHORA);
    expect(avisos(db).filter((a) => a.origen?.startsWith('fichas-sin-pedidos'))).toHaveLength(1);
  });
});
