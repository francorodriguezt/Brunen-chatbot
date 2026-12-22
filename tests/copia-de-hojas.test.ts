import { afterEach, describe, expect, it, vi } from 'vitest';
import { buscarCliente } from '../src/clientes';
import { leerConfiguracion } from '../src/configuracion';
import { RANGOS, copiarHojas, olvidarCopia, type EspacioDeHojas } from '../src/copiaDeHojas';
import { cargarFeriados } from '../src/feriados';
import { olvidarTokens } from '../src/google';
import { olvidarHojas } from '../src/hojas';
import { cargarTablaPrecios } from '../src/preciosHoja';
import { entornoGoogle, stubMundo } from './ayudas';

const AHORA = 1_797_900_000;
const HOJAS = {
  CONFIGURACION: [['ESTADO_SERVICIO', 'reducido']],
  CLIENTES: [
    ['Telefono', 'Nombre'],
    ['56900000101', 'Ana Ficticia'],
  ],
  PRECIOS: [
    ['Tipo', 'Desde', 'Hasta', 'Precio'],
    ['20L', '1', '', '4500'],
  ],
  FERIADOS: [['2026-12-25', 'Navidad']],
};

/** KV de mentira que cuenta lecturas y escrituras. */
function espacio(fallar = false) {
  const datos = new Map<string, string>();
  const kv = {
    datos,
    lecturas: 0,
    escrituras: 0,
    async get(clave: string) {
      kv.lecturas += 1;
      if (fallar) throw new Error('KV caído');
      return JSON.parse(datos.get(clave) ?? 'null') as unknown;
    },
    async put(clave: string, valor: string) {
      kv.escrituras += 1;
      datos.set(clave, valor);
    },
  };
  return kv satisfies EspacioDeHojas;
}

const reiniciar = () => {
  olvidarHojas();
  olvidarTokens();
  olvidarCopia();
};
afterEach(() => {
  reiniciar();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const leerTodo = async (env: Parameters<typeof leerConfiguracion>[0], ahora: number) => ({
  reducido: (await leerConfiguracion(env, ahora))?.servicio.reducido,
  cliente: (await buscarCliente(env, '56900000101', ahora)).estado,
  precios: (await cargarTablaPrecios(env, ahora)).origen,
  feriados: [...(await cargarFeriados(env, ahora))],
});
const COMPLETO = { reducido: true, cliente: 'encontrado', precios: 'hoja', feriados: ['2026-12-25'] };

describe('copia de las hojas en KV (D206)', () => {
  it('la tarea programada las lee de una vez, y un mensaje no llama a Google', async () => {
    const kv = espacio();
    const env = { ...(await entornoGoogle()), HOJAS: kv };
    const cron = stubMundo({ hojas: HOJAS });
    await copiarHojas(env, AHORA);
    expect(cron.llamadas.filter((u) => u.includes('sheets.googleapis.com'))).toHaveLength(1);

    reiniciar(); // el mensaje llega a un proceso nuevo
    const mensaje = stubMundo({ hojas: {} });
    kv.lecturas = 0;
    expect(await leerTodo(env, AHORA + 280)).toEqual(COMPLETO);
    expect(mensaje.llamadas).toEqual([]);
    expect(kv.lecturas).toBe(1);
  });

  it('sin copia, con una vieja o con KV caído, se lee la planilla como siempre', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const conCopiaVieja = espacio();
    const base = await entornoGoogle();
    stubMundo({ hojas: { ...HOJAS, CONFIGURACION: [['ESTADO_SERVICIO', 'normal']] } });
    await copiarHojas({ ...base, HOJAS: conCopiaVieja }, AHORA - 21 * 60);
    for (const HOJAS_KV of [undefined, espacio(), espacio(true), conCopiaVieja]) {
      reiniciar();
      stubMundo({ hojas: HOJAS });
      expect(await leerTodo({ ...base, HOJAS: HOJAS_KV }, AHORA)).toEqual(COMPLETO);
    }
  });

  it('si un mensaje se corta a medio leer, los que llegan a la vez no quedan esperando su lectura', async () => {
    const base = await entornoGoogle();
    const alDia = espacio();
    stubMundo({ hojas: HOJAS });
    await copiarHojas({ ...base, HOJAS: alDia }, AHORA);
    reiniciar();
    void leerTodo({ ...base, HOJAS: { ...alDia, get: () => new Promise(() => {}) } }, AHORA); // el que se corta nunca termina
    expect(await leerTodo({ ...base, HOJAS: alDia }, AHORA)).toEqual(COMPLETO);
  });

  it('sin cambios no gasta escrituras; con un cambio escribe enseguida, y antes de vencer la renueva', async () => {
    const kv = espacio();
    const env = { ...(await entornoGoogle()), HOJAS: kv };
    stubMundo({ hojas: HOJAS });
    await copiarHojas(env, AHORA);
    await copiarHojas(env, AHORA + 300);
    expect(kv.escrituras).toBe(1);
    await copiarHojas(env, AHORA + 600);
    expect(kv.escrituras).toBe(2);
    stubMundo({ hojas: { ...HOJAS, CONFIGURACION: [['BOT_ACTIVO', 'NO']] } });
    await copiarHojas(env, AHORA + 900);
    expect(kv.escrituras).toBe(3);
  });

  it('si Google falla queda la copia anterior', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const kv = espacio();
    const env = { ...(await entornoGoogle()), HOJAS: kv };
    stubMundo({ hojas: HOJAS });
    await copiarHojas(env, AHORA);
    const antes = [...kv.datos];
    stubMundo({ hojas: { ...HOJAS, PRECIOS: 'falla' } });
    await copiarHojas(env, AHORA + 700);
    expect([...kv.datos]).toEqual(antes);
    expect(error).toHaveBeenCalled();
  });

  it('una clave de Google mal escrita no aparece en el registro', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    await copiarHojas({ GOOGLE_SHEET_ID: 'P', GOOGLE_SERVICE_ACCOUNT_JSON: 'clave-secreta', HOJAS: espacio() }, AHORA);
    expect(JSON.stringify(error.mock.calls)).not.toContain('clave-secreta');
  });

  it('una hoja CLIENTES solo con el encabezado es normal (las fichas viven en el panel): no llena el registro de errores', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    stubMundo({ hojas: { CLIENTES: [['Telefono', 'Nombre']] } });
    expect((await buscarCliente(await entornoGoogle(), '56900000101', AHORA)).estado).toBe('nuevo');
    expect(error).not.toHaveBeenCalled();
  });

  it('copia los cuatro rangos que lee el bot', () => {
    expect(Object.keys(RANGOS)).toEqual(['CONFIGURACION', 'CLIENTES', 'PRECIOS', 'FERIADOS']);
  });
});
