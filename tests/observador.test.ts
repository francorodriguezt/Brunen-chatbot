import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BaseDatos } from '../src/almacen';
import { olvidarFallas } from '../src/atencion';
import { firmarHmacSha256 } from '../src/firma';
import { olvidarTokens } from '../src/google';
import { olvidarHojas } from '../src/hojas';
import worker, { observa, type Contexto, type Env } from '../src/index';
import { FERIADOS_2026_2027, crearBaseSqlite, entornoGoogle, stubMundo } from './ayudas';

// Modo copiloto (D157): con los números que no están en la lista, el bot lee y anota, pero no le escribe a nadie.
// Martes 10 de noviembre de 2026, 10:00 en Chile. Teléfonos y datos ficticios.
const HORA = new Date('2026-11-10T10:00:00-03:00');
const T = Math.floor(HORA.getTime() / 1000);
const NEGOCIO = '56900000000';
const ANA = '56900000001'; // clienta con ficha
const NUEVA = '56900000003'; // sin ficha
const PROBADOR = '56900000009'; // está en NUMEROS_PERMITIDOS
const SECRETO = 'secreto-app-prueba';

type Base = ReturnType<typeof crearBaseSqlite>;

const HOJAS = {
  CLIENTES: [
    ['Telefono', 'Nombre', 'Direccion', 'Comuna', 'Tipo'],
    [ANA, 'Ana Prueba', 'Calle Falsa 123', 'Ñuñoa', 'normal'],
    [PROBADOR, 'Pepe Prueba', 'Calle Falsa 456', 'Macul', 'normal'],
  ],
  PRECIOS: [
    ['Tipo', 'Desde', 'Hasta', 'Precio'],
    ['20L', '1', '1', '4500'],
    ['20L', '2', '3', '3300'],
    ['20L', '4', '', '2750'],
    ['12L', '1', '1', '2500'],
    ['12L', '2', '', '2400'],
    ['10L', '1', '', '2200'],
  ],
  CONFIGURACION: [['Variable', 'Valor']],
  FERIADOS: [['Fecha', 'Nombre'], ...[...FERIADOS_2026_2027].map((f) => [f, 'Feriado'])],
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(HORA);
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  olvidarHojas();
  olvidarTokens();
  olvidarFallas();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function entorno(db: Base, extra: Partial<Env> = {}): Promise<Env> {
  return {
    ...(await entornoGoogle()),
    DB: db as BaseDatos,
    WHATSAPP_TOKEN: 'token',
    WHATSAPP_PHONE_NUMBER_ID: '000000000000000',
    WHATSAPP_VERIFY_TOKEN: 'v',
    WHATSAPP_APP_SECRET: SECRETO,
    GRAPH_API_VERSION: 'v25.0',
    FLUJO_PEDIDO: 'SI',
    REGISTRO_PLANILLA: 'NO',
    ESPERA_AGRUPADOR_MS: '0',
    NUMEROS_PERMITIDOS: PROBADOR,
    MODO_COPILOTO: 'SI',
    ...extra,
  } as Env;
}

let contador = 0;

async function recibir(env: Env, campo: string, value: Record<string, unknown>): Promise<void> {
  const cuerpo = JSON.stringify({ object: 'whatsapp_business_account', entry: [{ id: 'WABA', changes: [{ field: campo, value }] }] });
  const pendientes: Promise<unknown>[] = [];
  const ctx: Contexto = { waitUntil: (p) => void pendientes.push(p) };
  const respuesta = await worker.fetch(
    new Request('https://bot.prueba/webhook', {
      method: 'POST',
      headers: { 'x-hub-signature-256': `sha256=${await firmarHmacSha256(cuerpo, SECRETO)}` },
      body: cuerpo,
    }),
    env,
    ctx,
  );
  expect(respuesta.status).toBe(200);
  await Promise.all(pendientes);
}

const escribe = (env: Env, de: string, texto: string, mensaje: Record<string, unknown> = {}) =>
  recibir(env, 'messages', {
    messages: [{ id: `wamid.OBS${++contador}`, from: de, timestamp: String(T), type: 'text', text: { body: texto }, ...mensaje }],
  });

const respondePersona = (env: Env, para: string) =>
  recibir(env, 'smb_message_echoes', {
    message_echoes: [{ from: NEGOCIO, to: para, id: `wamid.ECO${++contador}`, timestamp: String(T), type: 'text', text: { body: 'hola' } }],
  });

const pedidos = (db: Base) =>
  db.sql('SELECT telefono, estado, total, observaciones FROM pedidos ORDER BY rowid') as Array<Record<string, unknown>>;
const avisos = (db: Base) => db.sql('SELECT tipo, telefono, resumen, estado FROM avisos ORDER BY id') as Array<Record<string, unknown>>;
const bitacora = (db: Base) =>
  db.sql('SELECT telefono, texto, intencion, respuesta, enviada, id_pedido FROM bitacora_bot ORDER BY id') as Array<
    Record<string, unknown>
  >;

describe('a quién observa el bot', () => {
  it('solo a los números fuera de la lista, y solo con MODO_COPILOTO en SI y el flujo encendido', () => {
    const base = { NUMEROS_PERMITIDOS: PROBADOR, FLUJO_PEDIDO: 'SI', DB: {} as BaseDatos };
    expect(observa({ ...base, MODO_COPILOTO: 'SI' }, ANA)).toBe(true);
    expect(observa({ ...base, MODO_COPILOTO: ' si ' }, ANA)).toBe(true);
    expect(observa({ ...base, MODO_COPILOTO: 'SI' }, PROBADOR)).toBe(false);
    for (const valor of [undefined, '', 'NO', 'TODOS']) expect(observa({ ...base, MODO_COPILOTO: valor }, ANA)).toBe(false);
    expect(observa({ ...base, MODO_COPILOTO: 'SI', FLUJO_PEDIDO: 'NO' }, ANA)).toBe(false);
    expect(observa({ ...base, MODO_COPILOTO: 'SI', NUMEROS_PERMITIDOS: 'TODOS' }, ANA)).toBe(false);
  });
});

describe('modo copiloto: lee y anota sin escribirle al cliente', () => {
  it('anota el pedido por confirmar, sin responder ni gastar mensajes, y guarda lo que habría respondido', async () => {
    const db = crearBaseSqlite();
    const mundo = stubMundo({ hojas: HOJAS });
    await escribe(await entorno(db), ANA, 'hola, quiero 2 de 20 para mañana');

    expect(mundo.enviados).toEqual([]);
    expect(pedidos(db)).toMatchObject([{ telefono: ANA, estado: 'Pendiente_Confirmacion', total: 6600 }]);
    expect(String(pedidos(db)[0]?.observaciones)).toContain('El bot solo leyó el chat');
    const [fila] = bitacora(db);
    expect(fila).toMatchObject({ telefono: ANA, intencion: 'pedido', enviada: 0 });
    expect(String(fila?.respuesta)).toContain('2 bidones de 20 L');
    expect(fila?.id_pedido).toMatch(/^P\d{6}-/);
    expect(db.sql('SELECT * FROM uso_mensajes')).toEqual([]);
  });

  it('a los números de la lista les responde igual que siempre, y también queda en la bitácora', async () => {
    const db = crearBaseSqlite();
    const mundo = stubMundo({ hojas: HOJAS });
    await escribe(await entorno(db), PROBADOR, 'hola, quiero 2 de 20 para mañana');

    expect(mundo.enviados).toHaveLength(1);
    expect(pedidos(db)).toMatchObject([{ estado: 'Confirmado' }]);
    expect(bitacora(db)).toMatchObject([{ telefono: PROBADOR, enviada: 1, respuesta: mundo.enviados[0]?.texto }]);
  });

  it('sin MODO_COPILOTO, un número fuera de la lista se ignora como siempre', async () => {
    const db = crearBaseSqlite();
    const mundo = stubMundo({ hojas: HOJAS });
    await escribe(await entorno(db, { MODO_COPILOTO: undefined }), ANA, 'quiero 2 de 20');
    expect(mundo.enviados).toEqual([]);
    expect(pedidos(db)).toEqual([]);
    expect(bitacora(db)).toEqual([]);
  });

  it('que una persona le escriba desde la app no detiene la lectura ni borra lo que faltaba', async () => {
    const db = crearBaseSqlite();
    const mundo = stubMundo({ hojas: HOJAS });
    const env = await entorno(db);
    await escribe(env, ANA, 'quiero bidones de 20');
    expect(pedidos(db)).toEqual([]);
    await respondePersona(env, ANA); // "¿cuántos?"
    await escribe(env, ANA, '3');
    expect(pedidos(db)).toMatchObject([{ telefono: ANA, total: 9900 }]);
    expect(mundo.enviados).toEqual([]);
    expect(db.sql('SELECT * FROM conversaciones_tomadas')).toEqual([]); // no queda esperando "respuesta": la atiende una persona
  });

  it('un pedido a medias deja un aviso, que se cierra solo cuando el cliente lo completa', async () => {
    const db = crearBaseSqlite();
    stubMundo({ hojas: HOJAS });
    const env = await entorno(db);
    await escribe(env, ANA, 'quiero bidones de 20');
    expect(avisos(db)).toMatchObject([{ tipo: 'escalamiento', telefono: ANA, estado: 'abierto' }]);
    expect(String(avisos(db)[0]?.resumen)).toContain('a medias');
    await escribe(env, ANA, '3');
    expect(avisos(db)[0]).toMatchObject({ estado: 'resuelto' });
  });

  it('no llena el panel con lo que la persona ya está conversando, pero sí avisa reclamos y cancelaciones', async () => {
    const db = crearBaseSqlite();
    stubMundo({ hojas: HOJAS });
    const env = await entorno(db);
    await escribe(env, ANA, 'oye y como estuvo el partido ayer');
    await escribe(env, ANA, '', { type: 'video', text: undefined, video: { id: 'M1' } });
    expect(avisos(db)).toEqual([]);
    await escribe(env, ANA, 'el bidón llegó roto, quiero reclamar');
    await escribe(env, ANA, 'quiero cancelar mi pedido');
    expect(avisos(db).map((a) => a.tipo)).toEqual(['reclamo', 'escalamiento']);
  });

  it('un cliente nuevo queda anotado para confirmar y no se le pide nada', async () => {
    const db = crearBaseSqlite();
    const mundo = stubMundo({ hojas: HOJAS });
    await escribe(await entorno(db), NUEVA, 'hola, quiero 2 bidones de 20');
    expect(mundo.enviados).toEqual([]);
    expect(pedidos(db)).toMatchObject([{ telefono: NUEVA, estado: 'Pendiente_Confirmacion' }]);
    expect(avisos(db)).toMatchObject([{ tipo: 'cliente_nuevo' }]);
  });

  it('un "gracias" no se anota en la bitácora', async () => {
    const db = crearBaseSqlite();
    stubMundo({ hojas: HOJAS });
    await escribe(await entorno(db), ANA, 'gracias!');
    expect(bitacora(db)).toEqual([]);
    expect(avisos(db)).toEqual([]);
  });

  it('con BOT_ACTIVO en NO tampoco lee', async () => {
    const db = crearBaseSqlite();
    stubMundo({ hojas: HOJAS });
    await escribe(await entorno(db, { BOT_ACTIVO: 'NO' }), ANA, 'quiero 2 de 20');
    expect(pedidos(db)).toEqual([]);
  });

  it('sin la migración 0027 el bot atiende igual: solo falta la bitácora', async () => {
    const db = crearBaseSqlite('0027');
    const mundo = stubMundo({ hojas: HOJAS });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await escribe(await entorno(db), PROBADOR, 'hola, quiero 2 de 20 para mañana');
    expect(mundo.enviados).toHaveLength(1);
    expect(avisos(db).some((a) => a.tipo === 'error')).toBe(false);
  });
});
