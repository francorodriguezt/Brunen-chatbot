import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { olvidarFallas } from '../src/atencion';
import { firmarHmacSha256 } from '../src/firma';
import { olvidarTokens } from '../src/google';
import { olvidarHojas } from '../src/hojas';
import bot, { type Contexto, type Env } from '../src/index';
import panel, { type EntornoPanel } from '../src/panel';
import { olvidarClavesDeAcceso } from '../src/panel/acceso';
import { AUD, DOMINIO, crearAccesoFalso, type AccesoFalso } from './acceso-falso';
import { FERIADOS_2026_2027, crearBaseSqlite, entornoGoogle, stubMundo, type MundoFalso } from './ayudas';

/**
 * Ensayo de un día completo: los clientes piden por WhatsApp, la operadora confirma y arma la ruta, el repartidor entrega
 * y el día se cierra. Todo pasa por las mismas puertas que en producción (webhook firmado, Access, RUT y clave) y sobre
 * una sola base. Los datos son ficticios.
 */
const SECRETO = 'secreto-app-prueba';
const ANA = '56900000001';
const BETO = '56900000002';
const CARLA = '56900000003';
const DIEGO = '56900000004';
const PANEL = 'https://panel.example';

const HOJAS = {
  CLIENTES: [
    ['Telefono', 'Nombre', 'Direccion', 'Comuna', 'Tipo'],
    [ANA, 'Ana Prueba', 'Calle Falsa 123', 'Ñuñoa', 'normal'],
    [BETO, 'Minimarket Beto', 'Avenida Inventada 45', 'Macul', 'mayorista'],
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
  FERIADOS: [...FERIADOS_2026_2027].map((fecha) => [fecha, 'Feriado']),
  CONFIGURACION: [
    ['BOT_ACTIVO', 'SI'],
    ['ESTADO_SERVICIO', 'normal'],
  ],
};

type Datos = Record<string, unknown>;
let mundo: MundoFalso;
let acceso: AccesoFalso;

const alas = (momento: string) => vi.setSystemTime(new Date(`${momento}-03:00`));

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  alas('2026-10-28T16:00:00');
  acceso = await crearAccesoFalso(Math.floor(Date.now() / 1000));
  acceso.instalar();
  const deAccess = globalThis.fetch;
  mundo = stubMundo({ hojas: HOJAS });
  const delResto = globalThis.fetch;
  vi.stubGlobal('fetch', (url: string, init?: RequestInit) =>
    url.startsWith(`https://${DOMINIO}`) ? deAccess(url, init) : delResto(url, init),
  );
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  olvidarHojas();
  olvidarTokens();
  olvidarFallas();
  olvidarClavesDeAcceso();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function empezar() {
  const db = crearBaseSqlite();
  const envBot = {
    WHATSAPP_VERIFY_TOKEN: 'v',
    WHATSAPP_APP_SECRET: SECRETO,
    WHATSAPP_TOKEN: 't',
    WHATSAPP_PHONE_NUMBER_ID: '000000000000000',
    GRAPH_API_VERSION: 'v99.0',
    NUMEROS_PERMITIDOS: 'TODOS',
    FLUJO_PEDIDO: 'SI',
    ESPERA_AGRUPADOR_MS: '0',
    PAGINA_SEGUIMIENTO: `${PANEL}/seguir`,
    DB: db,
    ...(await entornoGoogle()),
  } as unknown as Env;
  const envPanel = {
    DB: db,
    PANEL_SECRETO: 'x'.repeat(40),
    ACCESS_TEAM_DOMAIN: DOMINIO,
    ACCESS_AUD: AUD,
    ASSETS: { fetch: async () => new Response('archivo') },
  } as unknown as EntornoPanel;

  let n = 0;
  /** Un cliente escribe y se devuelve lo que el bot le contestó. */
  const escribe = async (de: string, texto: string): Promise<string> => {
    const antes = mundo.enviados.length;
    const cuerpo = JSON.stringify({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'WABA',
          changes: [
            {
              field: 'messages',
              value: {
                messaging_product: 'whatsapp',
                messages: [
                  {
                    id: `wamid.E${++n}`,
                    from: de,
                    timestamp: String(Math.floor(Date.now() / 1000)),
                    type: 'text',
                    text: { body: texto },
                  },
                ],
              },
            },
          ],
        },
      ],
    });
    const pendientes: Promise<unknown>[] = [];
    const ctx: Contexto = { waitUntil: (p) => pendientes.push(p) };
    const r = await bot.fetch(
      new Request('https://bot.example/webhook', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-hub-signature-256': `sha256=${await firmarHmacSha256(cuerpo, SECRETO)}`,
        },
        body: cuerpo,
      }),
      envBot,
      ctx,
    );
    expect(r.status).toBe(200);
    await Promise.all(pendientes);
    const respuestas = mundo.enviados.slice(antes);
    expect(respuestas.length, `"${texto}" recibe a lo más una respuesta`).toBeLessThanOrEqual(1);
    return respuestas[0]?.texto ?? '';
  };

  /** Una persona usando la administración o la app: con su cookie, y con Access si es la administración. */
  const persona = (zona: '/admin' | '') => {
    let cookie = '';
    return async (ruta: string, cuerpo?: Datos): Promise<{ estado: number; datos: Datos }> => {
      const ahora = Math.floor(Date.now() / 1000);
      const r = await panel.fetch(
        new Request(`${PANEL}${zona}${ruta}`, {
          method: cuerpo ? 'POST' : 'GET',
          headers: {
            cookie,
            ...(cuerpo && { 'content-type': 'application/json', 'x-panel': '1' }),
            ...(zona && { 'cf-access-jwt-assertion': await acceso.token({ iat: ahora, exp: ahora + 3600 }) }),
          },
          ...(cuerpo && { body: JSON.stringify(cuerpo) }),
        }),
        envPanel,
      );
      const nueva = r.headers.get('set-cookie');
      if (nueva) cookie = nueva.split(';')[0] as string;
      return { estado: r.status, datos: (await r.json()) as Datos };
    };
  };
  const cron = async () => {
    const pendientes: Promise<unknown>[] = [];
    await bot.scheduled({ scheduledTime: Date.now(), cron: '*/5 * * * *' } as never, envBot, { waitUntil: (p) => pendientes.push(p) });
    await Promise.all(pendientes);
  };
  return { db, escribe, operadora: persona('/admin'), repartidor: persona(''), cron };
}

describe('un día completo de trabajo', () => {
  it('del primer mensaje al cierre, y el día siguiente', async () => {
    const { escribe, operadora, repartidor, cron } = await empezar();
    const HOY = '2026-10-29';
    const lista = async (consulta: string) => (await operadora(`/api/pedidos?${consulta}`)).datos.pedidos as Datos[];
    const bien = async (respuesta: Promise<{ estado: number; datos: Datos }>) => {
      const r = await respuesta;
      expect(r.datos.error).toBeUndefined();
      expect(r.estado).toBeLessThan(300);
      return r.datos;
    };

    // Miércoles en la tarde: piden para el jueves. Lo seguro se confirma solo; lo nuevo espera a una persona.
    expect(await escribe(ANA, 'hola! quiero 3 de 20 para mañana porfa')).toMatch(
      /^¡Listo Ana! ✅ Tu pedido quedó confirmado:\n- 3 bidones de 20 L: \$9\.900/,
    );
    expect(await escribe(BETO, 'buenas, 15 bidones de 20 para mañana')).toMatch(
      /^¡Listo Minimarket Beto!.*\n- 15 bidones de 20 L: \$18\.750/,
    );
    expect(await escribe(CARLA, 'hola, quiero 2 bidones de 20 litros')).toContain('¿me dices tu nombre y tu dirección con comuna');
    expect(await escribe(CARLA, 'Carla Ficticia, Pasaje Imaginario 77 depto 12, La Reina')).toContain(
      'Una persona del equipo confirmará tu pedido',
    );
    await escribe(DIEGO, 'necesito 2 de 20');
    expect(await escribe(DIEGO, 'Diego Inventado, Los Aromos 5, Maipú')).toContain('Por ahora no despachamos a Maipú');

    // La operadora entra por primera vez, crea al repartidor y confirma lo que espera.
    await bien(operadora('/api/sesion/primer-ingreso', { rut: '11.111.111-1', nombre: 'Operadora', clave: '4821', recordar: true }));
    await bien(operadora('/api/usuarios', { rut: '12.345.678-5', nombre: 'Repartidor', clave: '7350' }));
    const pendientes = await lista('grupo=por_confirmar');
    expect(pendientes.map((p) => [p.nombre, p.estado, p.direccion])).toEqual([
      ['Carla Ficticia', 'Pendiente_Confirmacion', 'Pasaje Imaginario 77 depto 12'],
      ['Diego Inventado', 'Fuera_de_zona', 'Los Aromos 5'],
    ]);
    await bien(operadora(`/api/pedidos/${pendientes[0]?.id}/estado`, { estado: 'Confirmado', versionVista: pendientes[0]?.version }));

    // De madrugada corre la tarea programada. El jueves temprano se cobra a Beto en efectivo y se publica la ruta.
    alas('2026-10-29T03:00:00');
    await cron();
    alas('2026-10-29T08:30:00');
    const deBeto = (await lista(`grupo=todos&fecha=${HOY}`)).find((p) => p.telefono === BETO) as Datos;
    await bien(operadora(`/api/pedidos/${deBeto.id}/editar`, { formaPago: 'efectivo', versionVista: deBeto.version }));
    const ruta = await bien(operadora(`/api/ruta?fecha=${HOY}`));
    expect(await bien(operadora('/api/ruta/publicar', { fecha: HOY, orden: (ruta.plan as Datos).orden }))).toMatchObject({ paradas: 3 });
    expect((await bien(operadora(`/api/reparto?fecha=${HOY}`))).texto).toContain('Pasaje Imaginario 77 depto 12, La Reina · Carla');

    // El repartidor sale: ve sus paradas en el orden publicado y cuánto cobrar.
    await bien(repartidor('/api/sesion/entrar', { rut: '12.345.678-5', clave: '7350', recordar: true }));
    await bien(repartidor('/api/repartidor/ubicacion', { acepta: true }));
    alas('2026-10-29T10:00:00');
    await bien(repartidor('/api/repartidor/jornada', { accion: 'iniciar' }));
    const paradas = (await bien(repartidor('/api/repartidor/ruta'))).paradas as Datos[];
    expect(paradas.map((p) => [p.nombre, p.cobrar, p.vaciosEsperados])).toEqual([
      ['Minimarket Beto', 18750, 15],
      ['Carla Ficticia', null, 2],
      ['Ana Prueba', null, 3],
    ]);
    const marcar = (parada: Datos | undefined, como: string, datos: Datos) =>
      bien(repartidor(`/api/repartidor/pedidos/${parada?.idPedido}/${como}`, { ...datos, fecha: HOY }));

    // Ana pregunta y recibe el enlace; su página avanza sola con cada entrega.
    const respuesta = await escribe(ANA, 'hola, a que hora llega mi pedido?');
    expect(respuesta).toContain('antes del tuyo quedan 2 entregas.\nSíguelo aquí: https://panel.example/seguir#');
    const seguir = async () => (await bien(repartidor('/api/seguir', { token: respuesta.split('#')[1] }))).pedido;
    await marcar(paradas[0], 'entregado', { vacios: 15, cobrado: true });
    expect(await seguir()).toEqual({ tipo: 'en_reparto', antes: 1, momento: expect.any(String) });
    alas('2026-10-29T10:40:00');
    await marcar(paradas[1], 'no-se-pudo', { motivo: 'no_estaba' });
    expect(await seguir()).toMatchObject({ tipo: 'en_reparto', antes: 0 });
    // A Carla, que no estaba, no se le dice que es la próxima (D164).
    expect(await escribe(CARLA, 'a que hora llega?')).toContain('Hoy no pudimos entregarte tu pedido');
    await marcar(paradas[2], 'entregado', { vacios: 1, cobrado: false });
    expect(await seguir()).toEqual({ tipo: 'entregado' });
    expect(await escribe(ANA, 'gracias!! ya llego')).toBe(''); // no gasta un mensaje ni molesta a nadie
    await bien(repartidor('/api/repartidor/jornada', { accion: 'terminar' }));

    // El cierre: lo que se entregó, la plata, los vacíos y lo que quedó en el furgón.
    alas('2026-10-29T18:10:00');
    await cron();
    await bien(operadora('/api/reparto/sobrantes', { fecha: HOY, bidones: { '20L': 2 } }));
    expect((await bien(operadora(`/api/reparto/resumen?fecha=${HOY}`))).texto).toBe(
      [
        'Brunen · jueves 29 de octubre',
        'Entregas: 2 de 3 (1 no se pudo: hay que reagendar)',
        'Bidones entregados: 18 de 20 L',
        'Efectivo: $18.750 de $18.750',
        'Vacíos retirados: 16 de 18 (faltaron en 1 parada)', // D209: solo cuántas, sin nombres
        'Quedaron llenos en el furgón: 2 de 20 L',
        '',
        'No hay pedidos agendados para más adelante.',
      ].join('\n'),
    );

    // El viernes temprano, lo que quedó sin entregar aparece aparte para que nadie lo olvide (D165).
    expect(await lista('grupo=atrasados')).toEqual([]);
    alas('2026-10-30T08:00:00');
    expect((await lista('grupo=atrasados')).map((p) => p.nombre)).toEqual(['Carla Ficticia']);

    // Se pasa la entrega de Carla al viernes: vuelve a la ruta y lo del furgón se descuenta de la carga.
    const deCarla = (await lista(`grupo=todos&fecha=${HOY}`)).find((p) => p.telefono === CARLA) as Datos;
    await bien(operadora(`/api/pedidos/${deCarla.id}/editar`, { fechaConfirmada: '2026-10-30', versionVista: deCarla.version }));
    expect(await escribe(CARLA, 'cuando llega mi pedido?')).toContain('va en el reparto de hoy');
    expect(await lista('grupo=atrasados')).toEqual([]);
    alas('2026-10-30T09:30:00');
    const viernes = await bien(operadora('/api/reparto?fecha=2026-10-30'));
    expect(viernes.furgon).toMatchObject({ sacar: { '20L': 0 } });
    expect(((await bien(repartidor('/api/repartidor/ruta'))).paradas as Datos[]).map((p) => [p.nombre, p.estado])).toEqual([
      ['Carla Ficticia', 'pendiente'],
    ]);
    expect(await escribe(CARLA, 'cuando llega mi pedido?')).toContain('va en el reparto de hoy');

    // Una sola respuesta por mensaje, y las personas solo recibieron avisos de lo que de verdad las necesita.
    const avisos = (await bien(operadora('/api/avisos'))).avisos as Datos[];
    expect(avisos.filter((a) => a.tipo === 'error' || a.tipo === 'no_entendido')).toEqual([]);
  });
});
