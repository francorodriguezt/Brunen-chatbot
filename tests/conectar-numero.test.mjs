import { describe, expect, it } from 'vitest';
import { conectarNumero, ErrorDeConexion, taparSecretos, validarEntradas } from '../scripts/conectar/nucleo.mjs';

const ENTRADAS = {
  version: 'v27.0',
  appId: '1234567890',
  appSecret: 'secreto-de-la-app-123',
  code: 'CODIGO-DE-UN-SOLO-USO',
  waba: '555000111',
  telefono: '777000222',
};
const SIN_TELEFONO = { ...ENTRADAS, telefono: undefined };
const TOKEN = 'EAAtokendelclientedeprueba0123456789';

/** Meta falsa: guarda las llamadas y responde según la ruta; `fallar` hace que una ruta devuelva un error de Meta. */
function metaFalsa({
  fallar = {},
  numero = { is_on_biz_app: true, platform_type: 'CLOUD_API', id: '777000222' },
  numeros = [{ id: '777000222' }],
} = {}) {
  const llamadas = [];
  const fetchFalso = async (url, opciones = {}) => {
    const u = new URL(url);
    const metodo = opciones.method ?? 'GET';
    llamadas.push({
      metodo,
      ruta: u.pathname,
      consulta: u.search,
      cabeceras: opciones.headers ?? {},
      cuerpo: opciones.body ? JSON.parse(opciones.body) : null,
    });
    const clave = u.pathname
      .split('/')
      .slice(2)
      .join('/')
      .replace(/\d{5,}/, '#');
    if (fallar[clave]) return new Response(JSON.stringify({ error: fallar[clave] }), { status: 400 });
    if (u.pathname.endsWith('/oauth/access_token')) return Response.json({ access_token: TOKEN, token_type: 'bearer' });
    if (u.pathname.endsWith('/subscribed_apps')) return Response.json({ success: true });
    if (u.pathname.endsWith('/smb_app_data'))
      return Response.json({ messaging_product: 'whatsapp', request_id: `req-${JSON.parse(opciones.body).sync_type}` });
    if (u.pathname.endsWith('/phone_numbers')) return Response.json({ data: numeros });
    return Response.json(numero);
  };
  return { fetchFalso, llamadas };
}

/** Corre la conexión anotando en memoria lo que el comando guardaría en Cloudflare. */
async function conectar(meta, { entradas = ENTRADAS, ...opciones } = {}) {
  const guardados = [];
  const r = await conectarNumero(entradas, {
    fetch: meta.fetchFalso,
    esperar: async () => {},
    guardar: async (datos) => (guardados.push(datos), true),
    ...opciones,
  });
  return { ...r, guardados };
}

const rutas = (meta) => meta.llamadas.map((l) => `${l.metodo} ${l.ruta.replace(/\d{5,}/, '#')}`);

describe('conectar el número', () => {
  it('hace los pasos en orden, sin registrar el número', async () => {
    const meta = metaFalsa();
    const avances = [];
    const r = await conectar(meta, { avisar: (t) => avances.push(t) });
    expect(rutas(meta)).toEqual([
      'GET /v27.0/oauth/access_token',
      'GET /v27.0/#',
      'POST /v27.0/#/subscribed_apps',
      'POST /v27.0/#/smb_app_data',
      'POST /v27.0/#/smb_app_data',
    ]);
    expect(meta.llamadas.some((l) => l.ruta.endsWith('/register'))).toBe(false);
    expect(meta.llamadas[3].cuerpo).toEqual({ messaging_product: 'whatsapp', sync_type: 'smb_app_state_sync' });
    expect(meta.llamadas[4].cuerpo).toEqual({ messaging_product: 'whatsapp', sync_type: 'history' });
    expect(r.telefono).toBe('777000222');
    expect(r).not.toHaveProperty('token');
    expect(r.sincronizaciones).toEqual({ smb_app_state_sync: 'req-smb_app_state_sync', history: 'req-history' });
    expect(r.enLaApp).toBe(true);
    expect(avances).toHaveLength(6);
  });

  it('guarda el token antes de suscribir y sincronizar, para que una falla no lo pierda', async () => {
    const meta = metaFalsa({ fallar: { '#/subscribed_apps': { message: 'caída', code: 1 } } });
    const guardados = [];
    const guardar = async (datos) => (guardados.push({ ...datos, llamadasAntes: meta.llamadas.length }), true);
    await expect(conectar(meta, { guardar })).rejects.toThrow(/Suscripción/);
    expect(guardados).toEqual([{ token: TOKEN, telefono: '777000222', llamadasAntes: 2 }]);
  });

  it('si no se puede guardar el token, no hace nada que Meta permita una sola vez', async () => {
    const meta = metaFalsa();
    await expect(conectar(meta, { guardar: async () => false })).rejects.toThrow(/guardar/);
    expect(rutas(meta)).toEqual(['GET /v27.0/oauth/access_token', 'GET /v27.0/#']);
  });

  it('sin --telefono busca el número en la cuenta', async () => {
    const meta = metaFalsa();
    const r = await conectar(meta, { entradas: SIN_TELEFONO });
    expect(rutas(meta).slice(0, 3)).toEqual(['GET /v27.0/oauth/access_token', 'GET /v27.0/#/phone_numbers', 'GET /v27.0/#']);
    expect(r.telefono).toBe('777000222');
    expect(r.guardados).toEqual([{ token: TOKEN, telefono: '777000222' }]);
  });

  it('si la cuenta no tiene un único número, para sin guardar y pide --telefono', async () => {
    for (const numeros of [[], [{ id: '777000222' }, { id: '777000333' }]]) {
      const meta = metaFalsa({ numeros });
      await expect(conectar(meta, { entradas: SIN_TELEFONO })).rejects.toThrow(/--telefono/);
      expect(rutas(meta)).toHaveLength(2);
    }
  });

  it('reintenta una sincronización que falla antes de rendirse', async () => {
    const meta = metaFalsa();
    let fallas = 2;
    const fetchFalso = (url, opciones) =>
      String(url).endsWith('/smb_app_data') && fallas-- > 0 ? Promise.reject(new Error('red')) : meta.fetchFalso(url, opciones);
    const r = await conectar({ fetchFalso });
    expect(r.sincronizaciones.history).toBe('req-history');
  });

  it('si una sincronización no sale, dice que el token ya quedó guardado', async () => {
    const meta = metaFalsa({ fallar: { '#/smb_app_data': { message: 'caída', code: 1 } } });
    await expect(conectar(meta)).rejects.toThrow(/Sincronización smb_app_state_sync.*ya quedó guardado/s);
    expect(meta.llamadas.filter((l) => l.ruta.endsWith('/smb_app_data'))).toHaveLength(3);
  });

  it('el canje lleva el código y el secreto; los demás pasos, solo el token en la cabecera', async () => {
    const meta = metaFalsa();
    await conectar(meta);
    const canje = new URLSearchParams(meta.llamadas[0].consulta);
    expect([canje.get('client_id'), canje.get('client_secret'), canje.get('code')]).toEqual([
      '1234567890',
      'secreto-de-la-app-123',
      'CODIGO-DE-UN-SOLO-USO',
    ]);
    for (const l of meta.llamadas.slice(1)) {
      expect(l.cabeceras.authorization).toBe(`Bearer ${TOKEN}`);
      expect(l.consulta).not.toContain('secreto');
    }
  });

  it('un error de Meta se informa sin dejar pasar el secreto, el código ni el token', async () => {
    const meta = metaFalsa({
      fallar: { 'oauth/access_token': { message: 'Código CODIGO-DE-UN-SOLO-USO vencido con secreto-de-la-app-123', code: 100 } },
    });
    const falla = await conectar(meta).catch((e) => e);
    expect(falla).toBeInstanceOf(ErrorDeConexion);
    expect(falla.message).toContain('código 100');
    expect(falla.message).not.toContain('CODIGO-DE-UN-SOLO-USO');
    expect(falla.message).not.toContain('secreto-de-la-app-123');
  });

  it('si falla la suscripción no pide ninguna sincronización', async () => {
    const meta = metaFalsa({ fallar: { '#/subscribed_apps': { message: 'sin permiso', code: 200 } } });
    await expect(conectar(meta)).rejects.toThrow(/Suscripción de la app/);
    expect(meta.llamadas.some((l) => l.ruta.endsWith('/smb_app_data'))).toBe(false);
  });

  it('si el número no figura en la app WhatsApp Business, para antes de guardar y de sincronizar', async () => {
    const meta = metaFalsa({ numero: { is_on_biz_app: false, platform_type: 'CLOUD_API' } });
    const guardados = [];
    await expect(conectar(meta, { guardar: async (d) => (guardados.push(d), true) })).rejects.toThrow(/is_on_biz_app = false/);
    expect(guardados).toEqual([]);
    expect(rutas(meta)).toHaveLength(2);
  });

  it('avisa si Meta no informa el estado del número, y sigue', async () => {
    const r = await conectar(metaFalsa({ numero: { platform_type: 'NOT_APPLICABLE' } }));
    expect(r.advertencias).toHaveLength(2);
  });

  it('una caída de la red no filtra secretos', async () => {
    const fetchFalso = async (url) => {
      throw new Error(`fallo conectando a ${url}`);
    };
    const falla = await conectar({ fetchFalso }).catch((e) => e);
    expect(falla.message).not.toContain('secreto-de-la-app-123');
    expect(falla.message).not.toContain('CODIGO-DE-UN-SOLO-USO');
  });
});

describe('entradas', () => {
  it('rechaza lo que falta o está mal escrito antes de llamar a Meta', () => {
    expect(() => validarEntradas(ENTRADAS)).not.toThrow();
    expect(() => validarEntradas(SIN_TELEFONO)).not.toThrow();
    expect(() => validarEntradas({ ...ENTRADAS, appSecret: '' })).toThrow(/secreto/);
    expect(() => validarEntradas({ ...ENTRADAS, code: undefined })).toThrow(/código/);
    expect(() => validarEntradas({ ...ENTRADAS, waba: '../x' })).toThrow(/cuenta/);
    expect(() => validarEntradas({ ...ENTRADAS, telefono: '1' })).toThrow(/número/);
    expect(() => validarEntradas({ ...ENTRADAS, version: 'latest' })).toThrow(/Versión/);
    expect(() => validarEntradas({ ...ENTRADAS, appId: 'abc' })).toThrow(/app/);
  });

  it('tapa los secretos en un texto', () => {
    expect(taparSecretos('a SECRETO-LARGO b', ['SECRETO-LARGO', 'ab'])).toBe('a *** b');
  });
});
