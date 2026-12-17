import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { olvidarFallas } from '../src/atencion';
import { RepositorioClientes } from '../src/fichas';
import { firmarHmacSha256 } from '../src/firma';
import { olvidarTokens } from '../src/google';
import { olvidarHojas } from '../src/hojas';
import bot, { type Contexto, type Env } from '../src/index';
import { extraerEcos, extraerMensajes } from '../src/whatsapp';
import { crearBaseSqlite, entornoGoogle, stubMundo, type MundoFalso } from './ayudas';

/**
 * Clientes con nombre de usuario de WhatsApp (D169): Meta ya no manda su teléfono, sino un identificador (BSUID). Los
 * avisos tienen la forma de la documentación de Meta, revisada el 2026-12-16:
 * https://developers.facebook.com/documentation/business-messaging/whatsapp/business-scoped-user-ids
 * Los datos son ficticios.
 */
const SECRETO = 'secreto-app-prueba';
const ANA = '56900000001';
const USUARIO = 'CL.13491208655302741918';

type Mensaje = Record<string, unknown>;
const aviso = (mensaje: Mensaje, contacto: Mensaje, campo = 'messages') => ({
  object: 'whatsapp_business_account',
  entry: [{ id: '1', changes: [{ field: campo, value: { messaging_product: 'whatsapp', contacts: [contacto], messages: [mensaje] } }] }],
});
const ahora = () => String(Math.floor(Date.now() / 1000));
const DE_USUARIO = { profile: { name: 'Ana', username: 'anita.agua' }, user_id: USUARIO };
let n = 0;
const texto = (body: string, extra: Mensaje = {}): Mensaje => ({
  from_user_id: USUARIO,
  id: `wamid.u${++n}`,
  timestamp: ahora(),
  type: 'text',
  text: { body },
  ...extra,
});
const contacto = (telefono: string, origin: string): Mensaje => ({
  from_user_id: USUARIO,
  id: `wamid.u${++n}`,
  timestamp: ahora(),
  type: 'contacts',
  contacts: [{ origin, phones: [{ phone: `+${telefono}`, wa_id: telefono, type: 'CELL' }] }],
});

let mundo: MundoFalso;
const HOJAS = {
  CLIENTES: [
    ['Telefono', 'Nombre', 'Direccion', 'Comuna', 'Tipo'],
    [ANA, 'Ana Prueba', 'Calle Falsa 123', 'Ñuñoa', 'normal'],
  ],
  PRECIOS: [
    ['Tipo', 'Desde', 'Hasta', 'Precio'],
    ['20L', '1', '1', '4500'],
    ['20L', '2', '3', '3300'],
    ['20L', '4', '', '2750'],
  ],
  FERIADOS: [['2026-12-25', 'Navidad']],
  CONFIGURACION: [['BOT_ACTIVO', 'SI']],
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-14T16:00:00-03:00'));
  mundo = stubMundo({ hojas: HOJAS });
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

async function empezar(cambios: Partial<Env> = {}, antesDe?: string) {
  const db = crearBaseSqlite(antesDe);
  const env = {
    WHATSAPP_VERIFY_TOKEN: 'v',
    WHATSAPP_APP_SECRET: SECRETO,
    WHATSAPP_TOKEN: 't',
    WHATSAPP_PHONE_NUMBER_ID: '111',
    GRAPH_API_VERSION: 'v25.0',
    NUMEROS_PERMITIDOS: 'TODOS',
    FLUJO_PEDIDO: 'SI',
    ESPERA_AGRUPADOR_MS: '0',
    DB: db,
    ...(await entornoGoogle()),
    ...cambios,
  } as Env;
  const llega = async (mensaje: Mensaje, de: Mensaje = DE_USUARIO, campo?: string) => {
    const cuerpo = JSON.stringify(aviso(mensaje, de, campo));
    const tareas: Promise<unknown>[] = [];
    const ctx: Contexto = { waitUntil: (t) => void tareas.push(t) };
    const firma = await firmarHmacSha256(cuerpo, SECRETO);
    const r = await bot.fetch(
      new Request('https://bot.example/webhook', { method: 'POST', body: cuerpo, headers: { 'x-hub-signature-256': `sha256=${firma}` } }),
      env,
      ctx,
    );
    expect(r.status).toBe(200);
    await Promise.all(tareas);
  };
  const avisos = () => db.sql('SELECT tipo, telefono, resumen, texto, estado, resuelto_por FROM avisos ORDER BY id') as Mensaje[];
  const pedidos = () => db.sql('SELECT telefono, lineas, direccion FROM pedidos') as Array<{ telefono: string; lineas: string }>;
  return { db, env, llega, avisos, pedidos };
}

describe('leer el aviso de Meta', () => {
  it('sin teléfono, el mensaje no se pierde: viene con el identificador del usuario', () => {
    expect(extraerMensajes(aviso(texto('hola'), DE_USUARIO))).toMatchObject([
      { de: USUARIO, usuario: USUARIO, arroba: 'anita.agua', tipo: 'text', texto: 'hola' },
    ]);
  });
  it('con teléfono, sigue mandando el teléfono', () => {
    const [m] = extraerMensajes(aviso(texto('hola', { from: ANA }), { wa_id: ANA, user_id: USUARIO, profile: { name: 'Ana' } }));
    expect(m).toMatchObject({ de: ANA, usuario: USUARIO });
    expect(m?.arroba).toBeUndefined();
  });
  it('sin teléfono ni un identificador válido se ignora', () => {
    expect(extraerMensajes(aviso(texto('hola', { from_user_id: 'cualquier cosa; DROP' }), {}))).toEqual([]);
  });
  it('lo que una persona escribe desde la app a un usuario sin teléfono también se reconoce', () => {
    const eco = {
      object: 'whatsapp_business_account',
      entry: [
        {
          changes: [
            {
              field: 'smb_message_echoes',
              value: { contacts: [DE_USUARIO], message_echoes: [{ to_user_id: USUARIO, id: 'wamid.e', timestamp: ahora(), type: 'text' }] },
            },
          ],
        },
      ],
    };
    expect(extraerEcos(eco)).toMatchObject([{ para: USUARIO }]);
  });
});

describe('un cliente que escribe sin mostrar su teléfono', () => {
  it('recibe un botón para compartirlo, una sola vez, y queda un aviso para el equipo', async () => {
    const b = await empezar();
    await b.llega(texto('hola quiero 3 de 20'));
    await b.llega(texto('para mañana'));
    expect(mundo.pedidosAMeta).toHaveLength(1);
    expect(mundo.pedidosAMeta[0]).toMatchObject({
      recipient: USUARIO,
      type: 'interactive',
      interactive: { type: 'request_contact_info', action: { name: 'request_contact_info' } },
    });
    expect(mundo.pedidosAMeta[0]).not.toHaveProperty('to');
    expect(b.pedidos()).toEqual([]);
    expect(b.avisos()).toMatchObject([
      { tipo: 'escalamiento', telefono: '', estado: 'abierto', texto: 'hola quiero 3 de 20\npara mañana' },
    ]);
    expect(String(b.avisos()[0]?.resumen)).toContain('@anita.agua');
  });

  it('cuando lo comparte, su pedido se toma solo con lo que ya había escrito, y el aviso se cierra', async () => {
    const b = await empezar();
    await b.llega(texto('hola quiero 3 de 20'));
    await b.llega(contacto(ANA, 'contact_request'));
    expect(b.pedidos()).toMatchObject([{ telefono: ANA }]);
    expect(JSON.parse(b.pedidos()[0]?.lineas ?? '[]')).toMatchObject([{ tipo: '20L', cantidad: 3 }]);
    expect(mundo.enviados.at(-1)).toMatchObject({ para: ANA, texto: expect.stringContaining('3 bidones de 20 L') });
    expect(b.avisos()[0]).toMatchObject({ estado: 'resuelto', resuelto_por: 'bot' });
    expect(b.db.sql('SELECT * FROM conversaciones WHERE telefono = ?1', USUARIO)).toEqual([]);
  });

  it('da igual si el aviso de compartir ya trae el teléfono: también se atiende lo que había escrito', async () => {
    const b = await empezar();
    await b.llega(texto('hola quiero 3 de 20'));
    await b.llega({ ...contacto(ANA, 'contact_request'), from: ANA }, { ...DE_USUARIO, wa_id: ANA });
    expect(b.pedidos()).toMatchObject([{ telefono: ANA }]);
    expect(b.avisos()[0]).toMatchObject({ estado: 'resuelto', resuelto_por: 'bot' });
  });

  it('desde ahí se le reconoce, aunque Meta siga sin mandar su teléfono', async () => {
    const b = await empezar();
    await b.llega(contacto(ANA, 'contact_request'));
    const antes = mundo.enviados.length;
    await b.llega(texto('necesito 2 de 20'));
    expect(b.pedidos()).toMatchObject([{ telefono: ANA }]);
    expect(mundo.enviados.slice(antes)).toMatchObject([{ para: ANA }]);
  });

  it('quien alguna vez escribió con teléfono y usuario a la vez también queda reconocido', async () => {
    const b = await empezar();
    await b.llega(texto('hola', { from: ANA }), { ...DE_USUARIO, wa_id: ANA });
    await b.llega(texto('quiero 2 de 20'));
    expect(b.pedidos()).toMatchObject([{ telefono: ANA }]);
  });

  it('un teléfono escrito a mano no sirve para reconocerlo: podría ser el de otra persona', async () => {
    const b = await empezar();
    await b.llega(texto('quiero 2 de 20'));
    await b.llega(texto('mi numero es 9 0000 0001'));
    expect(b.pedidos()).toEqual([]);
    expect(mundo.enviados).toHaveLength(2);
    expect(mundo.enviados[1]?.texto).toContain('persona');
    expect(mundo.enviados.map((m) => m.texto).join(' ')).not.toContain('Calle Falsa');
    expect(b.avisos().some((a) => String(a.texto).includes('9 0000 0001'))).toBe(true);
    // Si insiste, no se le repite.
    await b.llega(texto('9 0000 0001'));
    expect(mundo.enviados).toHaveLength(2);
  });

  it('compartir el contacto de otra persona tampoco', async () => {
    const b = await empezar();
    await b.llega(contacto(ANA, 'other'));
    await b.llega(texto('quiero 2 de 20'));
    expect(b.pedidos()).toEqual([]);
  });

  it('si Meta no acepta el botón, se le responde con un texto y el aviso queda igual', async () => {
    mundo = stubMundo({ hojas: HOJAS, sinBotones: true });
    const b = await empezar();
    await b.llega(texto('quiero 2 de 20'));
    expect(mundo.enviados).toMatchObject([{ para: USUARIO, texto: expect.stringContaining('persona') }]);
    expect(b.avisos()).toMatchObject([{ estado: 'abierto' }]);
  });

  it('una reacción, un sticker o un aviso del sistema no piden el teléfono', async () => {
    const b = await empezar();
    for (const type of ['reaction', 'sticker', 'system'])
      await b.llega({ from_user_id: USUARIO, id: `wamid.${type}`, timestamp: ahora(), type });
    expect(mundo.enviados).toEqual([]);
    expect(b.avisos()).toEqual([]);
  });

  it('el mensaje cuenta en el contador del mes (D113)', async () => {
    const b = await empezar();
    await b.llega(texto('hola'));
    expect(b.db.sql('SELECT SUM(enviados) AS n FROM uso_mensajes')).toEqual([{ n: 1 }]);
  });
});

describe('a quién se le pide', () => {
  it('con la lista de prueba, a nadie que no esté en ella', async () => {
    const b = await empezar({ NUMEROS_PERMITIDOS: ANA });
    await b.llega(texto('hola quiero 3 de 20'));
    expect(mundo.enviados).toEqual([]);
    expect(b.avisos()).toEqual([]);
  });

  it('en modo copiloto deja el aviso y no escribe nada (D157)', async () => {
    const b = await empezar({ NUMEROS_PERMITIDOS: ANA, MODO_COPILOTO: 'SI' });
    await b.llega(texto('hola quiero 3 de 20'));
    expect(mundo.enviados).toEqual([]);
    expect(b.avisos()).toHaveLength(1);
  });

  it('si una persona le está escribiendo desde la app, el bot no se mete', async () => {
    const b = await empezar();
    await b.llega(texto('hola', {}), DE_USUARIO);
    const antes = mundo.enviados.length;
    b.db.sql(
      `INSERT INTO conversaciones_tomadas (telefono, hasta, ultimo_eco_en) VALUES ('${USUARIO}', ${Number(ahora()) + 3600}, ${ahora()})`,
    );
    b.db.sql('DELETE FROM conversaciones');
    await b.llega(texto('quiero 2 de 20'));
    expect(mundo.enviados).toHaveLength(antes);
  });
});

describe('la base', () => {
  it('sin la migración 0031 igual se toma el pedido cuando comparte su teléfono', async () => {
    const b = await empezar({}, '0031');
    await b.llega(texto('quiero 2 de 20'));
    await b.llega(contacto(ANA, 'contact_request'));
    expect(b.pedidos()).toMatchObject([{ telefono: ANA }]);
  });

  it('si el cliente pide borrar sus datos, se borra también su usuario (D87)', async () => {
    const b = await empezar();
    await b.llega(contacto(ANA, 'contact_request'));
    b.db.sql("INSERT INTO clientes (id, nombre, creado_en, actualizado_en) VALUES (1, 'Ana', 1, 1)");
    b.db.sql(`INSERT INTO telefonos_cliente (telefono, cliente_id, agregado_en) VALUES ('${ANA}', 1, 1)`);
    expect(b.db.sql('SELECT telefono FROM usuarios_whatsapp')).toEqual([{ telefono: ANA }]);
    expect((await new RepositorioClientes(b.db).olvidar(1, 'x', 2)).ok).toBe(true);
    expect(b.db.sql('SELECT telefono FROM usuarios_whatsapp')).toEqual([]);
  });
});
