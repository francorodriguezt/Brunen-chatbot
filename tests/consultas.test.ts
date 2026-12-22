import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BaseDatos } from '../src/almacen';
import { juntarConsultas } from '../src/consultas';
import { firmarHmacSha256 } from '../src/firma';
import { olvidarTokens } from '../src/google';
import { olvidarHojas } from '../src/hojas';
import worker, { type Env } from '../src/index';
import { pausarBot, reanudarBot } from '../src/pausa';
import { crearBaseSqlite, entornoGoogle, stubMundo } from './ayudas';

/** La base de prueba, contando los viajes: cada `run` suelto o cada lote es uno. */
function contada() {
  const base = crearBaseSqlite();
  const viajes: number[] = [];
  const lote = base.batch as NonNullable<typeof base.batch>;
  const db = {
    prepare: (sql: string) => ({
      bind: (...valores: unknown[]) => {
        const sentencia = base.prepare(sql).bind(...valores);
        return Object.assign(Object.create(sentencia) as typeof sentencia, {
          run: () => {
            viajes.push(1);
            return sentencia.run();
          },
        });
      },
    }),
    batch: (sentencias: Parameters<typeof lote>[0]) => {
      viajes.push(sentencias.length);
      return lote(sentencias);
    },
  };
  return { base, db: juntarConsultas(db), suelta: db as BaseDatos, viajes };
}

const contar = 'SELECT COUNT(*) AS n FROM mensajes_procesados WHERE wamid != ?1';
const anotar = 'INSERT INTO mensajes_procesados (wamid, recibido_en, telefono) VALUES (?1, ?2, ?3)';

describe('consultas a D1 en un solo viaje (D206)', () => {
  it('las que se piden a la vez van juntas, y cada una recibe lo suyo', async () => {
    const { db, viajes } = contada();
    const [escrita, leida] = await Promise.all([db.prepare(anotar).bind('w1', 1, '').run(), db.prepare(contar).bind('').run()]);
    expect(viajes).toEqual([2]);
    expect(escrita.meta?.changes).toBe(1);
    expect(leida.results).toEqual([{ n: 1 }]); // en orden: la lectura ve lo que escribió la anterior
  });

  it('las que se piden después de esperar otra van en otro viaje', async () => {
    const { db, viajes } = contada();
    await db.prepare(contar).bind('').run();
    await db.prepare(contar).bind('').run();
    expect(viajes).toEqual([1, 1]);
  });

  it('una consulta mala no se lleva a las demás: el lote se deshace y cada una corre sola', async () => {
    const { base, db } = contada();
    const [buena, mala] = await Promise.allSettled([
      db.prepare(anotar).bind('w1', 1, '').run(),
      db.prepare('SELECT * FROM una_tabla_que_no_existe WHERE x = ?1').bind(1).run(),
    ]);
    expect(buena.status).toBe('fulfilled');
    expect(mala.status).toBe('rejected');
    expect(base.sql('SELECT wamid FROM mensajes_procesados')).toEqual([{ wamid: 'w1' }]);
  });

  it('si se corta la conexión no se repite: no se sabe si alcanzó a guardar', async () => {
    let intentos = 0;
    const db = juntarConsultas({
      prepare: () => ({ bind: () => ({ run: () => Promise.reject(new Error('no debería correr sola')) }) }),
      batch: () => {
        intentos += 1;
        return Promise.reject(new Error('D1_ERROR: Network connection lost.'));
      },
    });
    const r = await Promise.allSettled([db.prepare(anotar).bind('w1', 1, '').run(), db.prepare(contar).bind('').run()]);
    expect(intentos).toBe(1);
    expect(r.map((x) => (x.status === 'rejected' ? String(x.reason) : 'bien'))).toEqual([
      'Error: D1_ERROR: Network connection lost.',
      'Error: D1_ERROR: Network connection lost.',
    ]);
  });

  it('una base sin lotes se usa tal cual', () => {
    const simple = { prepare: () => ({ bind: () => ({ run: () => Promise.resolve({}) }) }) };
    expect(juntarConsultas(simple)).toBe(simple);
  });
});

describe('cuántos viajes a la base hace cada mensaje (D206)', () => {
  const ANA = '56900000101';
  const HOJAS = {
    CLIENTES: [
      ['Telefono', 'Nombre', 'Direccion', 'Comuna', 'Tipo'],
      [ANA, 'Ana Ficticia', 'Calle Inventada 123', 'Ñuñoa', 'normal'],
    ],
    PRECIOS: [
      ['Tipo', 'Desde', 'Hasta', 'Precio'],
      ['20L', '1', '1', '4500'],
      ['20L', '2', '3', '3300'],
      ['20L', '4', '', '2750'],
    ],
    FERIADOS: [
      ['Fecha', 'Nombre'],
      ['2026-12-25', 'Navidad'],
      ['2027-01-01', 'Año Nuevo'],
    ],
    CONFIGURACION: [['BOT_ACTIVO', 'SI']],
  };

  afterEach(() => {
    olvidarHojas();
    olvidarTokens();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  async function escribir(texto: string, antes: (base: ReturnType<typeof crearBaseSqlite>) => Promise<void> = async () => {}) {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-14T18:00:00Z'));
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(Math, 'random').mockReturnValue(0.9); // sin las limpiezas al azar
    const { base, suelta, viajes } = contada();
    await antes(base);
    const mundo = stubMundo({ hojas: HOJAS });
    const env: Env = {
      DB: suelta,
      WHATSAPP_VERIFY_TOKEN: 'v',
      WHATSAPP_APP_SECRET: 's',
      WHATSAPP_TOKEN: 't',
      WHATSAPP_PHONE_NUMBER_ID: '1',
      GRAPH_API_VERSION: 'v25.0',
      NUMEROS_PERMITIDOS: 'TODOS',
      FLUJO_PEDIDO: 'SI',
      REGISTRO_PLANILLA: 'NO',
      ESPERA_AGRUPADOR_MS: '0',
      ...(await entornoGoogle()),
    };
    const cuerpo = JSON.stringify({
      object: 'whatsapp_business_account',
      entry: [
        {
          changes: [
            {
              field: 'messages',
              value: { messages: [{ id: 'wamid.V1', from: ANA, timestamp: '1', type: 'text', text: { body: texto } }] },
            },
          ],
        },
      ],
    });
    const tareas: Promise<unknown>[] = [];
    const respuesta = await worker.fetch(
      new Request('https://bot.example/webhook', {
        method: 'POST',
        headers: { 'x-hub-signature-256': `sha256=${await firmarHmacSha256(cuerpo, 's')}` },
        body: cuerpo,
      }),
      env,
      { waitUntil: (p) => tareas.push(p) },
    );
    expect(respuesta.status).toBe(200);
    await Promise.all(tareas);
    return { base, viajes, enviados: mundo.enviados };
  }

  it('un pedido que se confirma solo', async () => {
    const { base, viajes, enviados } = await escribir('Hola, me trae 3 de 20 para mañana');
    expect(enviados).toHaveLength(1);
    expect(base.sql('SELECT estado, confirmado_por, fecha_confirmada FROM pedidos')).toEqual([
      { estado: 'Confirmado', confirmado_por: 'bot', fecha_confirmada: '2026-12-15' },
    ]);
    expect(base.sql('SELECT quien, accion, detalle FROM historial_pedidos ORDER BY id')).toEqual([
      { quien: 'bot', accion: 'creado', detalle: '' },
      { quien: 'bot', accion: 'estado: Pendiente_Confirmacion -> Confirmado', detalle: 'automático: todo seguro' },
    ]);
    expect(viajes.length).toBeLessThanOrEqual(9);
  });

  it('en pausa desde el panel no contesta ni anota, y al encenderlo vuelve a atender', async () => {
    const enPausa = await escribir('Hola, me trae 3 de 20 para mañana', (base) => pausarBot(base, 'operadora@brunen.test', 1));
    expect(enPausa.enviados).toEqual([]);
    expect(enPausa.base.sql('SELECT id FROM pedidos')).toEqual([]);
    olvidarHojas();
    const encendido = await escribir('Hola, me trae 3 de 20 para mañana', async (base) => {
      await pausarBot(base, 'operadora@brunen.test', 1);
      await reanudarBot(base);
    });
    expect(encendido.enviados).toHaveLength(1);
  });

  it('una pregunta', async () => {
    const { viajes, enviados } = await escribir('¿Cuánto sale el de 20?');
    expect(enviados).toHaveLength(1);
    expect(viajes.length).toBeLessThanOrEqual(6);
  });
});
