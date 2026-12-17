import { describe, expect, it } from 'vitest';
import { registrarNumero } from '../scripts/conectar/numero-nuevo.mjs';

// Registrar un número nuevo solo para el bot (D170), con respuestas falsas de Meta. Datos ficticios.
const PRUEBA = {
  id: '1000000001',
  display_phone_number: '+1 555 000 0000',
  code_verification_status: 'VERIFIED',
  platform_type: 'CLOUD_API',
  status: 'CONNECTED',
};
const NUEVO = {
  id: '1000000002',
  display_phone_number: '+56 9 0000 0002',
  code_verification_status: 'VERIFIED',
  platform_type: 'NOT_APPLICABLE',
  status: 'PENDING',
};
const TOKEN = 'token-ficticio-de-prueba-largo';
const ENTRADAS = { version: 'v25.0', token: TOKEN, waba: '2000000001', pin: '123456' };

function meta({ numeros = [PRUEBA, NUEVO], registro = { success: true }, despues = 'CONNECTED' } = {}) {
  const llamadas = [];
  const fetchFalso = async (url, opciones = {}) => {
    const ruta = String(url).replace('https://graph.facebook.com/v25.0/', '');
    llamadas.push([opciones.method ?? 'GET', ruta, opciones.body ? JSON.parse(opciones.body) : undefined]);
    const r = (cuerpo, status = 200) => new Response(JSON.stringify(cuerpo), { status });
    if (ruta.startsWith('2000000001/phone_numbers')) return r({ data: numeros });
    if (ruta.endsWith('/register')) return r(registro, registro.error ? 400 : 200);
    if (ruta.endsWith('/subscribed_apps')) return r({ success: true });
    return r({ id: NUEVO.id, status: despues, verified_name: 'Brunen' });
  };
  return { llamadas, fetch: fetchFalso };
}
const correr = (m, entradas = {}, extra = {}) =>
  registrarNumero({ ...ENTRADAS, ...entradas }, { fetch: m.fetch, guardar: () => true, ...extra });

describe('registrar un número nuevo', () => {
  it('elige solo el que falta conectar, lo registra, suscribe la app y recién ahí cambia el número del bot', async () => {
    const m = meta();
    const guardados = [];
    const r = await correr(m, {}, { guardar: (id) => (guardados.push([id, m.llamadas.length]), true) });
    expect(r).toMatchObject({ id: NUEVO.id, numero: '+56 9 0000 0002', conectado: true });
    expect(m.llamadas.map(([metodo, ruta]) => `${metodo} ${ruta.split('?')[0]}`)).toEqual([
      'GET 2000000001/phone_numbers',
      'POST 1000000002/register',
      'POST 2000000001/subscribed_apps',
      'GET 1000000002',
    ]);
    expect(m.llamadas[1][2]).toEqual({ messaging_product: 'whatsapp', pin: '123456' });
    expect(guardados).toEqual([[NUEVO.id, 4]]);
  });

  it('con dos números por conectar no adivina', async () => {
    const otro = { ...NUEVO, id: '1000000003', display_phone_number: '+56 9 0000 0003' };
    const m = meta({ numeros: [PRUEBA, NUEVO, otro] });
    await expect(correr(m)).rejects.toThrow(/2 números.*--telefono/s);
    expect(m.llamadas).toHaveLength(1);
    expect((await correr(meta({ numeros: [PRUEBA, NUEVO, otro] }), { telefono: NUEVO.id })).id).toBe(NUEVO.id);
  });

  it('sin el código de verificación hecho, dice dónde hacerlo y no registra nada', async () => {
    const m = meta({ numeros: [{ ...NUEVO, code_verification_status: 'NOT_VERIFIED' }] });
    await expect(correr(m)).rejects.toThrow(/verifica/i);
    expect(m.llamadas).toHaveLength(1);
  });

  it('si Meta rechaza el registro, no cambia el número del bot ni muestra el token', async () => {
    const guardados = [];
    const m = meta({ registro: { error: { message: `PIN incorrecto para ${TOKEN}`, code: 133005 } } });
    const falla = await correr(m, {}, { guardar: (id) => guardados.push(id) }).catch((e) => e);
    expect(falla.message).toContain('133005');
    expect(falla.message).not.toContain(TOKEN);
    expect(guardados).toEqual([]);
  });

  it('si queda sin conectar, no cambia el número del bot', async () => {
    const guardados = [];
    await expect(correr(meta({ despues: 'PENDING' }), {}, { guardar: (id) => guardados.push(id) })).rejects.toThrow(/PENDING/);
    expect(guardados).toEqual([]);
  });

  it('revisa los datos antes de llamar a Meta', async () => {
    for (const mal of [{ pin: '12345' }, { waba: 'abc' }, { token: '' }]) {
      const m = meta();
      await expect(correr(m, mal)).rejects.toThrow();
      expect(m.llamadas).toEqual([]);
    }
  });
});
