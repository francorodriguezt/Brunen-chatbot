import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BaseDatos } from '../src/almacen';
import worker, { type Contexto, type Env } from '../src/index';
import { leerLatido, vigilarAlBot } from '../src/latido';
import panel, { type EntornoPanel } from '../src/panel/index';
import { crearBaseSqlite } from './ayudas';

// Vigilancia cruzada (D158): el bot anota su latido y el Worker de la administración avisa si se detiene.
const AHORA = new Date('2026-11-10T10:00:00-03:00');
const T = Math.floor(AHORA.getTime() / 1000);

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

type Base = ReturnType<typeof crearBaseSqlite>;
const avisos = (db: Base) => db.sql('SELECT tipo, resumen, estado, resuelto_por FROM avisos ORDER BY id');
const anotar = (db: Base, hace: number) =>
  db.sql(`INSERT OR REPLACE INTO estado_sistema (clave, valor, actualizado_en) VALUES ('bot', '{}', ${T - hace})`);
const responde = (...estados: number[]) => {
  const fetch = vi.fn(async () => new Response('x', { status: estados.length > 1 ? estados.shift() : (estados[0] ?? 200) }));
  return { fetch };
};

describe('el latido del bot', () => {
  const correr = async (cambios: Partial<Env>) => {
    const env: Env = {
      WHATSAPP_TOKEN: 't',
      WHATSAPP_PHONE_NUMBER_ID: '1',
      GRAPH_API_VERSION: 'v25.0',
      WHATSAPP_VERIFY_TOKEN: 'v',
      WHATSAPP_APP_SECRET: 's',
      ...cambios,
    };
    const tareas: Promise<unknown>[] = [];
    const ctx: Contexto = { waitUntil: (p) => void tareas.push(p) };
    await worker.scheduled({ scheduledTime: AHORA.getTime(), cron: '*/5 * * * *' }, env, ctx);
    await Promise.all(tareas);
  };

  it('cada vuelta de la tarea programada lo anota, con el modo en que está el bot y sin ningún teléfono', async () => {
    const db = crearBaseSqlite();
    await correr({ DB: db as BaseDatos, NUMEROS_PERMITIDOS: '56900000001, 56900000002', MODO_COPILOTO: 'SI', FLUJO_PEDIDO: 'SI' });
    expect(await leerLatido(db as BaseDatos)).toEqual({ en: T, modo: 'copiloto', numeros: 2, encendido: true });
    expect(JSON.stringify(db.sql('SELECT valor FROM estado_sistema'))).not.toContain('569');
    await correr({ DB: db as BaseDatos, NUMEROS_PERMITIDOS: 'TODOS', BOT_ACTIVO: 'NO' });
    expect(await leerLatido(db as BaseDatos)).toEqual({ en: T, modo: 'todos', numeros: null, encendido: false });
    await correr({ DB: db as BaseDatos, NUMEROS_PERMITIDOS: '56900000001' });
    expect(await leerLatido(db as BaseDatos)).toMatchObject({ modo: 'lista', numeros: 1 });
  });

  it('sin la migración 0027 la tarea programada corre igual', async () => {
    const db = crearBaseSqlite();
    db.sql('DROP TABLE estado_sistema');
    await correr({ DB: db as BaseDatos });
    expect(await leerLatido(db as BaseDatos)).toBeNull();
  });
});

describe('la administración vigila al bot', () => {
  it('con el latido fresco y /salud respondiendo no avisa nada', async () => {
    const db = crearBaseSqlite();
    anotar(db, 300);
    const bot = responde(200);
    expect(await vigilarAlBot({ DB: db as BaseDatos, BOT: bot }, AHORA)).toBe('bien');
    expect(bot.fetch).toHaveBeenCalledTimes(1);
    expect(avisos(db)).toEqual([]);
  });

  it('si el latido lleva más de 20 minutos, deja un solo aviso mientras dure y lo cierra cuando vuelve', async () => {
    const db = crearBaseSqlite();
    anotar(db, 25 * 60);
    const env = { DB: db as BaseDatos, BOT: responde(200) };
    expect(await vigilarAlBot(env, AHORA)).toBe('detenido');
    expect(await vigilarAlBot(env, new Date(AHORA.getTime() + 600_000))).toBe('detenido');
    expect(avisos(db)).toEqual([
      { tipo: 'error', estado: 'abierto', resuelto_por: null, resumen: expect.stringContaining('no da señales desde hace 25 minutos') },
    ]);
    db.sql(`UPDATE estado_sistema SET actualizado_en = ${T + 1200}`);
    expect(await vigilarAlBot(env, new Date(AHORA.getTime() + 1_200_000))).toBe('bien');
    expect(avisos(db)).toMatchObject([{ estado: 'resuelto', resuelto_por: 'sistema' }]);
  });

  it('si /salud falla dos veces seguidas avisa; un solo tropiezo no', async () => {
    const db = crearBaseSqlite();
    anotar(db, 60);
    expect(await vigilarAlBot({ DB: db as BaseDatos, BOT: responde(503, 200) }, AHORA)).toBe('bien');
    expect(avisos(db)).toEqual([]);
    const caido = { fetch: vi.fn(async () => Promise.reject(new Error('sin respuesta'))) };
    expect(await vigilarAlBot({ DB: db as BaseDatos, BOT: caido }, AHORA)).toBe('detenido');
    expect(caido.fetch).toHaveBeenCalledTimes(2);
    expect(avisos(db)).toMatchObject([{ tipo: 'error', resumen: expect.stringContaining('no responde') }]);
  });

  it('sin latido anotado (recién publicado, o sin la migración) no inventa una falla', async () => {
    const db = crearBaseSqlite();
    expect(await vigilarAlBot({ DB: db as BaseDatos, BOT: responde(200) }, AHORA)).toBe('bien');
    db.sql('DROP TABLE estado_sistema');
    expect(await vigilarAlBot({ DB: db as BaseDatos }, AHORA)).toBe('bien');
    expect(avisos(db)).toEqual([]);
  });

  it('la tarea programada del panel hace la revisión', async () => {
    const db = crearBaseSqlite();
    anotar(db, 3600);
    const tareas: Promise<unknown>[] = [];
    const env = { DB: db as BaseDatos, ASSETS: { fetch: async () => new Response('') }, BOT: responde(200) } as EntornoPanel;
    await panel.scheduled({ scheduledTime: AHORA.getTime() }, env, { waitUntil: (p) => void tareas.push(p) });
    await Promise.all(tareas);
    expect(avisos(db)).toHaveLength(1);
  });
});
