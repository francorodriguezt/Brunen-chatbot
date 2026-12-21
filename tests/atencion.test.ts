import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { limpiezasDelLote, olvidarFallas } from '../src/atencion';
import type { BaseDatos } from '../src/almacen';
import { firmarHmacSha256 } from '../src/firma';
import { olvidarTokens } from '../src/google';
import { olvidarHojas } from '../src/hojas';
import worker, { procesarMensaje, type Contexto, type Env } from '../src/index';
import { RepositorioD1 } from '../src/repositorio';
import {
  FERIADOS_2026_2027,
  avisosUrgentesAlTelefono,
  crearBaseSqlite,
  entornoGoogle,
  kvFalso,
  stubMundo,
  telefonoConAvisos,
} from './ayudas';

// Miércoles 28 de octubre de 2026, 10:00 en Chile. Solo se falsea la fecha: las esperas siguen siendo reales (de 0 ms).
const HORA = new Date('2026-10-28T10:00:00-03:00');
const CLIENTE = '56900000001'; // el número de prueba
const SECRETO = 'secreto-app-prueba';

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

const HOJAS = {
  CLIENTES: [
    ['Telefono', 'Nombre', 'Direccion', 'Comuna', 'Tipo'],
    [CLIENTE, 'Ana Prueba', 'Calle Falsa 123', 'Ñuñoa', 'normal'],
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
    ['MENSAJE_EXCEPCION', ''],
  ],
};

async function entorno(cambios: Partial<Env> = {}): Promise<Env & { DB: ReturnType<typeof crearBaseSqlite> }> {
  return {
    WHATSAPP_VERIFY_TOKEN: 'v',
    WHATSAPP_APP_SECRET: SECRETO,
    WHATSAPP_TOKEN: 't',
    WHATSAPP_PHONE_NUMBER_ID: '000000000000000',
    GRAPH_API_VERSION: 'v99.0',
    NUMEROS_PERMITIDOS: CLIENTE,
    FLUJO_PEDIDO: 'SI',
    ESPERA_AGRUPADOR_MS: '0',
    DB: crearBaseSqlite(),
    ...(await entornoGoogle()),
    ...cambios,
  } as Env & { DB: ReturnType<typeof crearBaseSqlite> };
}

let contador = 0;
const texto = (cuerpo: string, de = CLIENTE) => ({
  id: `wamid.A${++contador}`,
  from: de,
  timestamp: '1793000000',
  type: 'text',
  text: { body: cuerpo },
});

function payload(...mensajes: Array<Record<string, unknown>>) {
  return {
    object: 'whatsapp_business_account',
    entry: [{ id: 'WABA', changes: [{ field: 'messages', value: { messaging_product: 'whatsapp', messages: mensajes } }] }],
  };
}

/** Un aviso de Meta firmado, procesado hasta el final (incluido lo que corre en segundo plano). */
async function enviarAviso(env: Env, ...mensajes: Array<Record<string, unknown>>) {
  const cuerpo = JSON.stringify(payload(...mensajes));
  const firma = await firmarHmacSha256(cuerpo, SECRETO);
  const pendientes: Promise<unknown>[] = [];
  const ctx: Contexto = { waitUntil: (p) => pendientes.push(p) };
  const respuesta = await worker.fetch(
    new Request('https://bot.example/webhook', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-hub-signature-256': `sha256=${firma}` },
      body: cuerpo,
    }),
    env,
    ctx,
  );
  await Promise.all(pendientes);
  return respuesta;
}

type Fila = Record<string, unknown>;
const pedidosEn = (env: { DB: ReturnType<typeof crearBaseSqlite> }) =>
  env.DB.sql('SELECT id, telefono, nombre, estado, total FROM pedidos') as Fila[];
const avisosEn = (env: { DB: ReturnType<typeof crearBaseSqlite> }) =>
  env.DB.sql('SELECT tipo, telefono, estado FROM avisos ORDER BY id') as Fila[];

describe('el flujo de pedido conectado al Worker', () => {
  it('un pedido de un cliente conocido: una respuesta, un pedido y un aviso en D1, y ningún aviso urgente', async () => {
    const mundo = stubMundo({ hojas: HOJAS });
    const env = await entorno();
    const urgentes = await avisosUrgentesAlTelefono(env);
    expect((await enviarAviso(env, texto('quiero 2 de 20 para el viernes'))).status).toBe(200);

    expect(mundo.enviados).toHaveLength(1);
    // Todo seguro (cliente conocido, en zona, precio y fecha seguros): el bot lo confirma solo (D126), en el mismo mensaje.
    expect(mundo.enviados[0]?.texto).toBe(
      '¡Listo Ana! ✅ Tu pedido quedó confirmado:\n- 2 bidones de 20 L: $6.600\n📅 Lo recibes viernes 30 de octubre.\n🕙 Despachamos entre las 10:00 y las 18:00 (no podemos dar una hora exacta).\n📍 Entrega en: Calle Falsa 123, Ñuñoa. Si cambiaste de dirección, escríbenos la nueva.\n♻️ Deja tus bidones vacíos listos para retirarlos al entregar (en conserjería si no vas a estar).\n¿Cómo prefieres pagar? 💳 Puedes pagar en efectivo al recibir o por transferencia, antes o después de la entrega. Si quieres transferir, te enviamos los datos.\nSi algo cambia, te avisamos por aquí. 🙌',
    );
    expect(pedidosEn(env)).toEqual([
      expect.objectContaining({ telefono: CLIENTE, nombre: 'Ana Prueba', estado: 'Confirmado', total: 6600 }),
    ]);
    await expect(new RepositorioD1(env.DB).obtenerPedido(pedidosEn(env)[0]?.id as string)).resolves.toMatchObject({
      confirmadoPor: 'bot',
      fechaConfirmada: '2026-10-30',
    });
    expect(avisosEn(env)).toEqual([{ tipo: 'pedido', telefono: CLIENTE, estado: 'abierto' }]);
    expect(urgentes).toEqual([]); // un pedido normal no es urgente
  });

  it('el "efectivo" o "transfiero" que contesta queda anotado en su pedido y no abre un aviso (D127)', async () => {
    const mundo = stubMundo({
      hojas: { ...HOJAS, CONFIGURACION: [...HOJAS.CONFIGURACION, ['DATOS_TRANSFERENCIA', 'Banco Prueba\nCuenta 000000']] },
    });
    const env = await entorno();
    await enviarAviso(env, texto('quiero 2 de 20 para el viernes'));
    await enviarAviso(env, texto('efectivo'));
    expect(mundo.enviados[1]?.texto).toBe('💵 ¡Anotado! Pagas en efectivo al recibir. ¡Gracias!');
    expect(env.DB.sql('SELECT forma_pago FROM pedidos')).toEqual([{ forma_pago: 'efectivo' }]);
    expect(avisosEn(env).map((a) => a.tipo)).toEqual(['pedido']); // solo el del pedido: el pago no abre otro

    await enviarAviso(env, texto('mejor transfiero'));
    expect(mundo.enviados[2]?.texto).toContain('Banco Prueba\nCuenta 000000');
    expect(env.DB.sql('SELECT forma_pago FROM pedidos')).toEqual([{ forma_pago: 'transferencia' }]);
  });

  it('si no tiene un pedido sin entregar, el "efectivo" no se anota y lo ve una persona (D127)', async () => {
    const mundo = stubMundo({ hojas: HOJAS });
    const env = await entorno();
    await enviarAviso(env, texto('efectivo'));
    expect(mundo.enviados[0]?.texto).toContain('Recibimos tu mensaje 🙌. Una persona del equipo te responderá en breve.');
    expect(mundo.enviados[0]?.texto).not.toContain('Anotado');
    expect(avisosEn(env).map((a) => a.tipo)).toEqual(['pago']);
  });

  it('si ya tiene otro pedido ese día no se confirma solo y se le dice la verdad (D76, D126)', async () => {
    const mundo = stubMundo({ hojas: HOJAS });
    const env = await entorno();
    await enviarAviso(env, texto('quiero 2 de 20 para el viernes'));
    await enviarAviso(env, texto('quiero 1 de 20 para el viernes'));

    expect(mundo.enviados).toHaveLength(2);
    expect(mundo.enviados[0]?.texto).toContain('quedó confirmado');
    expect(mundo.enviados[1]?.texto).toContain('📝 Anotamos tu pedido:');
    expect(mundo.enviados[1]?.texto).toContain('🔎 Lo estamos revisando');
    expect(mundo.enviados[1]?.texto).not.toContain('quedó confirmado');
    expect(pedidosEn(env).map((p) => p.estado)).toEqual(['Confirmado', 'Pendiente_Confirmacion']);
    expect(avisosEn(env).map((a) => a.tipo)).toEqual(['pedido', 'pedido_revision']);
  });

  it('cada respuesta que sale se cuenta en el mes y, al llegar a 800, avisa en el panel y al teléfono (D113)', async () => {
    stubMundo({ hojas: HOJAS });
    const env = await entorno();
    const urgentes = await avisosUrgentesAlTelefono(env);
    env.DB.sql("INSERT INTO uso_mensajes (mes, enviados) VALUES ('2026-10', 798)");
    await enviarAviso(env, texto('quiero 2 de 20 para el viernes')); // el mensaje 799: sin aviso
    expect(urgentes).toEqual([]);
    await enviarAviso(env, texto('quiero 1 de 20 para el viernes')); // el 800
    expect(env.DB.sql('SELECT enviados FROM uso_mensajes')).toEqual([{ enviados: 800 }]);
    expect(urgentes).toHaveLength(1);
    const [aviso] = env.DB.sql("SELECT tipo, resumen FROM avisos WHERE origen = 'mensajes-aviso:2026-10'") as Fila[];
    expect(aviso).toMatchObject({ tipo: 'error', resumen: expect.stringContaining('800 mensajes') });
  });

  it('el mismo mensaje procesado dos veces (reintento de Meta) deja un solo pedido, un solo aviso y una sola respuesta', async () => {
    const mundo = stubMundo({ hojas: HOJAS });
    const env = await entorno();
    const mensaje = texto('quiero 2 de 20');
    await enviarAviso(env, mensaje);
    await enviarAviso(env, mensaje);
    expect(pedidosEn(env)).toHaveLength(1);
    expect(avisosEn(env)).toHaveLength(1);
    expect(mundo.enviados).toHaveLength(1);
  });

  it('un reclamo: respuesta inmediata, aviso en D1 y en el teléfono, porque es urgente', async () => {
    const mundo = stubMundo({ hojas: HOJAS });
    const env = await entorno();
    const urgentes = await avisosUrgentesAlTelefono(env);
    await enviarAviso(env, texto('el bidón de ayer venía con el sello roto'));

    expect(mundo.enviados[0]?.texto).toContain('Lamentamos el inconveniente');
    expect(avisosEn(env)).toEqual([{ tipo: 'reclamo', telefono: CLIENTE, estado: 'abierto' }]);
    expect(pedidosEn(env)).toEqual([]);
    expect(urgentes).toHaveLength(1);
    expect(env.DB.sql("SELECT texto FROM avisos WHERE tipo = 'reclamo'")).toEqual([{ texto: 'el bidón de ayer venía con el sello roto' }]);
  });

  it('un reclamo también llega como notificación al teléfono, con texto genérico, y un pedido normal no (D115)', async () => {
    const mundo = stubMundo({ hojas: HOJAS });
    const par = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign'])) as CryptoKeyPair;
    const telefono = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
    const base64url = (b: ArrayBuffer | Uint8Array) =>
      btoa(String.fromCharCode(...new Uint8Array(b)))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
    const env = await entorno({
      VAPID_PUBLIC_KEY: base64url((await crypto.subtle.exportKey('raw', par.publicKey)) as ArrayBuffer),
      VAPID_PRIVATE_KEY: (await crypto.subtle.exportKey('jwk', par.privateKey)).d as string,
      VAPID_SUBJECT: 'mailto:avisos@brunen.test',
    });
    env.DB.sql(
      "INSERT INTO suscripciones_push (endpoint, p256dh, auth, correo, creado_en) VALUES ('https://web.push.apple.com/tel', ?1, ?2, 'ana@brunen.test', 1)",
      base64url((await crypto.subtle.exportKey('raw', telefono.publicKey)) as ArrayBuffer),
      base64url(crypto.getRandomValues(new Uint8Array(16))),
    );
    const base = globalThis.fetch;
    const enviadosAlTelefono: Array<{ cuerpo: Uint8Array; cabeceras: Record<string, string> }> = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (url.startsWith('https://web.push.apple.com')) {
        enviadosAlTelefono.push({ cuerpo: init?.body as Uint8Array, cabeceras: init?.headers as Record<string, string> });
        return new Response(null, { status: 201 });
      }
      return base(url, init);
    });

    await enviarAviso(env, texto('quiero 2 de 20 para el viernes'));
    expect(enviadosAlTelefono).toHaveLength(0); // un pedido normal no es urgente

    await enviarAviso(env, texto('el bidón de ayer venía con el sello roto'));
    expect(enviadosAlTelefono).toHaveLength(1);
    expect(enviadosAlTelefono[0]?.cabeceras.Authorization).toMatch(/^vapid t=/);
    // Va cifrado: lo que escribió el cliente no se puede leer en lo que viaja.
    expect(new TextDecoder('latin1').decode(enviadosAlTelefono[0]?.cuerpo)).not.toContain('sello');
  });

  it('un pedido por revisar y un cliente que espera llegan al teléfono de quien pidió todos los avisos (D152)', async () => {
    const mundo = stubMundo({ hojas: HOJAS });
    const env = await entorno();
    const telefono = await telefonoConAvisos(env.DB);
    Object.assign(env, telefono.variables);
    telefono.escuchar();

    await enviarAviso(env, texto('quiero 2 de 20 para el viernes')); // se confirma solo: nadie tiene que hacer nada
    expect(telefono.avisos).toHaveLength(0);
    await enviarAviso(env, texto('quiero 1 de 20 para el viernes')); // otro pedido ese día: lo revisa una persona
    expect(avisosEn(env).map((a) => a.tipo)).toEqual(['pedido', 'pedido_revision']);
    expect(telefono.avisos).toHaveLength(1);
    await enviarAviso(env, texto('mmm qsy')); // no se entiende: lo contesta una persona
    expect(telefono.avisos).toHaveLength(2);
    expect(mundo.enviados).toHaveLength(3);
  });

  it('con CONFIRMAR_SOLO apagado, un pedido normal también avisa al teléfono: lo confirma una persona (D152)', async () => {
    stubMundo({ hojas: { ...HOJAS, CONFIGURACION: [...HOJAS.CONFIGURACION, ['CONFIRMAR_SOLO', 'NO']] } });
    const env = await entorno();
    const telefono = await telefonoConAvisos(env.DB);
    Object.assign(env, telefono.variables);
    telefono.escuchar();
    await enviarAviso(env, texto('quiero 2 de 20 para el viernes'));
    expect(avisosEn(env).map((a) => a.tipo)).toEqual(['pedido']);
    expect(telefono.avisos).toHaveLength(1);
  });

  it('si Meta desconecta el número de la API, deja un aviso urgente una sola vez, aunque reintente (D116)', async () => {
    const mundo = stubMundo({ hojas: HOJAS });
    const env = await entorno();
    const urgentes = await avisosUrgentesAlTelefono(env);
    const aviso = {
      object: 'whatsapp_business_account',
      entry: [
        {
          id: '1',
          time: 1794582000,
          changes: [
            {
              field: 'account_update',
              value: { event: 'PARTNER_REMOVED', disconnection_info: { reason: 'BUSINESS_DOWNGRADE', initiated_by: 'USER' } },
            },
          ],
        },
      ],
    };
    const cuerpo = JSON.stringify(aviso);
    const firma = await firmarHmacSha256(cuerpo, SECRETO);
    for (let i = 0; i < 2; i++) {
      const pendientes: Promise<unknown>[] = [];
      const r = await worker.fetch(
        new Request('https://bot.example/webhook', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-hub-signature-256': `sha256=${firma}` },
          body: cuerpo,
        }),
        env,
        { waitUntil: (p) => pendientes.push(p) },
      );
      await Promise.all(pendientes);
      expect(r.status).toBe(200);
    }
    expect(avisosEn(env)).toEqual([{ tipo: 'error', telefono: '', estado: 'abierto' }]);
    expect(urgentes).toHaveLength(1);
    expect(String((env.DB.sql('SELECT resumen FROM avisos') as Fila[])[0]?.resumen)).toContain('desconectó el número');
    expect(mundo.enviados).toEqual([]); // no es un mensaje de un cliente: no se le responde a nadie
  });

  it('sin notificaciones configuradas, un reclamo igual se guarda y se responde', async () => {
    const mundo = stubMundo({ hojas: HOJAS });
    const env = await entorno();
    await enviarAviso(env, texto('el bidón llegó roto'));
    expect(mundo.enviados).toHaveLength(1);
    expect(avisosEn(env)).toHaveLength(1);
    expect(mundo.llamadas.some((url) => url.startsWith('https://web.push'))).toBe(false);
  });

  it('si la notificación al teléfono falla, el cliente igual recibe su respuesta', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const mundo = stubMundo({ hojas: HOJAS });
    const env = await entorno();
    const telefono = await telefonoConAvisos(env.DB);
    Object.assign(env, telefono.variables);
    const base = globalThis.fetch;
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) =>
      String(url).startsWith('https://web.push.apple.com') ? new Response(null, { status: 500 }) : base(url, init),
    );
    await enviarAviso(env, texto('el bidón llegó roto'));
    expect(mundo.enviados).toHaveLength(1);
    expect(avisosEn(env)).toEqual([{ tipo: 'reclamo', telefono: CLIENTE, estado: 'abierto' }]);
  });

  it('un pedido que pide revisión queda como aviso para revisar y no promete el precio', async () => {
    const mundo = stubMundo({
      hojas: {
        ...HOJAS,
        CLIENTES: [HOJAS.CLIENTES[0] as string[], [CLIENTE, 'Empresa Demo', 'Av. Inventada 456', 'Las Condes', 'empresa']],
      },
    });
    const env = await entorno();
    await enviarAviso(env, texto('quiero 5 de 20'));
    expect(mundo.enviados[0]?.texto).not.toContain('$');
    expect(avisosEn(env)).toEqual([{ tipo: 'pedido_revision', telefono: CLIENTE, estado: 'abierto' }]);
    expect(pedidosEn(env)[0]).toMatchObject({ estado: 'Pendiente_Confirmacion' });
  });

  it('un cliente que no está en la hoja: se anota el pedido y se le piden sus datos', async () => {
    const mundo = stubMundo({ hojas: { ...HOJAS, CLIENTES: [HOJAS.CLIENTES[0] as string[]] } });
    const env = await entorno();
    await enviarAviso(env, texto('quiero 2 de 20'));
    expect(mundo.enviados[0]?.texto).toContain('¿me dices tu nombre y tu dirección con comuna 📍?');
    expect(avisosEn(env)[0]?.tipo).toBe('cliente_nuevo');
    expect(pedidosEn(env)[0]).toMatchObject({ nombre: '', estado: 'Pendiente_Confirmacion' });
  });

  it('si no se puede leer la hoja de clientes: el pedido se anota igual, sin prometer precio, y queda para revisión (D57)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const mundo = stubMundo({ hojas: { ...HOJAS, CLIENTES: 'falla' } });
    const env = await entorno();
    await enviarAviso(env, texto('quiero 2 de 20'));
    expect(mundo.enviados[0]?.texto).toContain('Anotamos tu pedido');
    expect(mundo.enviados[0]?.texto).not.toContain('$');
    expect(pedidosEn(env)).toHaveLength(1);
    expect(avisosEn(env)).toHaveLength(1);
  });
});

describe('mensajes seguidos del mismo cliente', () => {
  it('dos mensajes en el mismo aviso de Meta reciben una sola respuesta y forman un solo pedido', async () => {
    const mundo = stubMundo({ hojas: HOJAS });
    const env = await entorno();
    await enviarAviso(env, texto('quiero 4 bidones'), texto('de 20'));
    expect(mundo.enviados).toHaveLength(1);
    expect(mundo.enviados[0]?.texto).toContain('- 4 bidones de 20 L: $11.000');
    expect(pedidosEn(env)).toHaveLength(1);
    expect(env.DB.sql('SELECT * FROM mensajes_pendientes')).toEqual([]); // no queda ningún texto guardado
  });

  it('un mensaje de otro número en el mismo aviso se atiende aparte', async () => {
    const mundo = stubMundo({ hojas: HOJAS });
    const env = await entorno({ NUMEROS_PERMITIDOS: `${CLIENTE},56900000002` });
    await enviarAviso(env, texto('hola'), texto('hola', '56900000002'));
    expect(mundo.enviados.map((e) => e.para).sort()).toEqual([CLIENTE, '56900000002']);
  });

  it('con NUMEROS_PERMITIDOS = TODOS atiende a un número que no estaba en ninguna lista (D130)', async () => {
    const mundo = stubMundo({ hojas: HOJAS });
    const env = await entorno({ NUMEROS_PERMITIDOS: 'TODOS' });
    await enviarAviso(env, texto('hola', '56900000009'));
    expect(mundo.enviados.map((e) => e.para)).toEqual(['56900000009']);
  });

  it('la pregunta del bot y la respuesta corta en avisos distintos: el pedido a medias se recuerda', async () => {
    const mundo = stubMundo({ hojas: HOJAS });
    const env = await entorno();
    await enviarAviso(env, texto('quiero 4 bidones'));
    expect(mundo.enviados[0]?.texto).toBe('💧 ¿De cuántos litros son los bidones: 20, 12 o 10?');
    await enviarAviso(env, texto('20'));
    expect(mundo.enviados[1]?.texto).toContain('- 4 bidones de 20 L: $11.000');
    expect(pedidosEn(env)).toHaveLength(1);
  });
});

describe('el aviso de privacidad a un cliente nuevo (D171)', () => {
  const PAGINA = 'https://panel.example/privacidad';
  it('con la página configurada, va una línea al final del mismo mensaje, solo la primera vez', async () => {
    const mundo = stubMundo({ hojas: { ...HOJAS, CLIENTES: [['Telefono', 'Nombre']] } });
    const env = await entorno({ PAGINA_PRIVACIDAD: PAGINA });
    await enviarAviso(env, texto('hola quiero 2 de 20'));
    await enviarAviso(env, texto('soy Ana Prueba, Calle Falsa 123, Ñuñoa'));
    expect(mundo.enviados[0]?.texto).toContain('¿me dices tu nombre y tu dirección');
    expect(mundo.enviados[0]?.texto.endsWith(`Usamos tus datos solo para tus pedidos: ${PAGINA}`)).toBe(true);
    for (const otro of mundo.enviados.slice(1)) expect(otro.texto).not.toContain(PAGINA);
  });
  it('a un cliente conocido no se le repite, y sin la página no se agrega nada', async () => {
    const mundo = stubMundo({ hojas: HOJAS });
    await enviarAviso(await entorno({ PAGINA_PRIVACIDAD: PAGINA }), texto('quiero 2 de 20'));
    stubMundo({ hojas: { ...HOJAS, CLIENTES: [['Telefono', 'Nombre']] } });
    expect(mundo.enviados[0]?.texto).not.toContain(PAGINA);
  });
});

describe('un cliente nuevo da su nombre y su dirección (D37)', () => {
  const NUEVO = '56900000002'; // no está en la hoja CLIENTES

  it('de punta a punta: pregunta, completa el pedido en D1 y confirma, con 2 mensajes y sin IA', async () => {
    const mundo = stubMundo({ hojas: HOJAS });
    const env = await entorno({ NUMEROS_PERMITIDOS: `${CLIENTE},${NUEVO}`, GROQ_API_KEY: 'k' });
    await enviarAviso(env, texto('quiero 2 de 20', NUEVO));
    await enviarAviso(env, texto('Juan Pérez, Los Leones 123, Providencia', NUEVO));

    expect(mundo.enviados.map((m) => m.texto)).toEqual([
      '¡Hola! 👋 Anotamos tu pedido de 2 bidones de 20 L. Para coordinar la entrega, ¿me dices tu nombre y tu dirección con comuna 📍? Si es departamento, también el edificio y el número.',
      'Gracias, anotamos tu dirección 📍. Una persona del equipo confirmará tu pedido.',
    ]);
    expect(pedidosEn(env)).toEqual([expect.objectContaining({ telefono: NUEVO, nombre: 'Juan Pérez', estado: 'Pendiente_Confirmacion' })]);
    const [pedido] = env.DB.sql('SELECT comuna, direccion, observaciones FROM pedidos') as Fila[];
    expect(pedido).toMatchObject({ comuna: 'Providencia', direccion: 'Los Leones 123' });
    expect(String(pedido?.observaciones)).toContain('Datos que escribió el cliente');
    expect(avisosEn(env).map((a) => a.tipo)).toEqual(['cliente_nuevo', 'cliente_nuevo']);
    expect(env.DB.sql('SELECT * FROM conversaciones')).toEqual([]); // ya no espera nada
    expect(mundo.llamadas.some((url) => url.startsWith('https://api.groq.com'))).toBe(false);
  });

  it('si contesta que el edificio no tiene nombre: queda anotado, sin respuesta y sin aviso de "no entendido"', async () => {
    const mundo = stubMundo({ hojas: HOJAS });
    const env = await entorno({ NUMEROS_PERMITIDOS: `${CLIENTE},${NUEVO}` });
    await enviarAviso(env, texto('quiero 2 de 20', NUEVO));
    await enviarAviso(env, texto('Ana Torres, Av. Irarrázaval 2345 depto 502, Ñuñoa', NUEVO));
    await enviarAviso(env, texto('No tiene nombre, gracias', NUEVO));
    expect(mundo.enviados).toHaveLength(2); // la pregunta y la confirmación: nada más
    expect(avisosEn(env).map((a) => a.tipo)).toEqual(['cliente_nuevo', 'cliente_nuevo']);
    const [pedido] = env.DB.sql('SELECT observaciones FROM pedidos') as Fila[];
    expect(String(pedido?.observaciones)).toContain('Sobre el edificio dijo: «No tiene nombre, gracias»');
    expect(env.DB.sql('SELECT * FROM conversaciones')).toEqual([]);
  });

  it('el nombre y la dirección en mensajes seguidos se juntan en una sola respuesta', async () => {
    const mundo = stubMundo({ hojas: HOJAS });
    const env = await entorno({ NUMEROS_PERMITIDOS: `${CLIENTE},${NUEVO}` });
    await enviarAviso(env, texto('quiero 2 de 20', NUEVO));
    await enviarAviso(env, texto('Juan Pérez', NUEVO), texto('Los Leones 123, Providencia', NUEVO));
    expect(mundo.enviados).toHaveLength(2);
    expect(pedidosEn(env)[0]).toMatchObject({ nombre: 'Juan Pérez' });
  });

  it('un cliente sin ficha que ya hizo un pedido no vuelve a recibir la pregunta de datos (D40)', async () => {
    const mundo = stubMundo({ hojas: HOJAS });
    const env = await entorno({ NUMEROS_PERMITIDOS: `${CLIENTE},${NUEVO}` });
    await enviarAviso(env, texto('quiero 2 de 20', NUEVO));
    await enviarAviso(env, texto('Ana Torres, Av. Independencia 1500, Recoleta', NUEVO));
    await enviarAviso(env, texto('quiero 3 de 20', NUEVO));
    expect(mundo.enviados).toHaveLength(3);
    expect(mundo.enviados[2]?.texto).toContain('Anotamos tu pedido:');
    expect(mundo.enviados[2]?.texto).not.toContain('tu nombre y tu dirección');
    const datos = { nombre: 'Ana Torres', direccion: 'Av. Independencia 1500', comuna: 'Recoleta' };
    expect(env.DB.sql('SELECT nombre, direccion, comuna FROM pedidos')).toEqual([datos, datos]);
    expect(avisosEn(env).map((a) => a.tipo)).toEqual(['cliente_nuevo', 'cliente_nuevo', 'pedido_revision']);
  });

  it('si el pedido ya no existe cuando llegan los datos, no se le promete nada al cliente', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const mundo = stubMundo({ hojas: HOJAS });
    const env = await entorno({ NUMEROS_PERMITIDOS: `${CLIENTE},${NUEVO}` });
    const urgentes = await avisosUrgentesAlTelefono(env);
    await enviarAviso(env, texto('quiero 2 de 20', NUEVO));
    env.DB.sql('DELETE FROM pedidos');
    await enviarAviso(env, texto('Juan Pérez, Los Leones 123, Providencia', NUEVO));
    expect(mundo.enviados[1]?.texto).toBe('Recibimos tu mensaje 🙌. Una persona del equipo te responderá en breve.');
    expect(urgentes).toHaveLength(1); // la falla sale como aviso urgente, como cuando D1 no responde
  });
});

describe('lo que no es texto', () => {
  it('un audio: el bot no responde y queda un aviso para que lo responda la operadora (D36)', async () => {
    const mundo = stubMundo({ hojas: HOJAS });
    const env = await entorno();
    const urgentes = await avisosUrgentesAlTelefono(env);
    await enviarAviso(env, { id: 'wamid.AU1', from: CLIENTE, timestamp: '1793000000', type: 'audio' });
    expect(mundo.enviados).toEqual([]);
    expect(avisosEn(env)).toEqual([{ tipo: 'escalamiento', telefono: CLIENTE, estado: 'abierto' }]);
    expect(urgentes).toEqual([]); // un audio no es urgente: se ve en el panel
    expect(mundo.anotadasEnPlanilla.some((fila) => fila.includes('sin_respuesta'))).toBe(true);
  });

  it('una imagen: se responde y queda un aviso de posible comprobante', async () => {
    const mundo = stubMundo({ hojas: HOJAS });
    const env = await entorno();
    await enviarAviso(env, { id: 'wamid.IM1', from: CLIENTE, timestamp: '1793000000', type: 'image' });
    expect(mundo.enviados[0]?.texto).toBe('Recibimos tu imagen 📸. Una persona del equipo la revisará.');
    expect(avisosEn(env)).toEqual([{ tipo: 'pago', telefono: CLIENTE, estado: 'abierto' }]);
  });

  it('varias fotos seguidas reciben una sola respuesta, y cada una deja su aviso (D177)', async () => {
    const mundo = stubMundo({ hojas: HOJAS });
    const env = await entorno();
    for (const id of ['wamid.RAF1', 'wamid.RAF2', 'wamid.RAF3'])
      await enviarAviso(env, { id, from: CLIENTE, timestamp: '1793000000', type: id === 'wamid.RAF3' ? 'document' : 'image' });
    expect(mundo.enviados.map((e) => e.texto)).toEqual(['Recibimos tu imagen 📸. Una persona del equipo la revisará.']);
    expect(avisosEn(env)).toHaveLength(3);
    // Pasado un rato es otra cosa: se le vuelve a responder.
    vi.setSystemTime(new Date(HORA.getTime() + 11 * 60_000));
    await enviarAviso(env, { id: 'wamid.RAF4', from: CLIENTE, timestamp: '1793000000', type: 'image' });
    expect(mundo.enviados).toHaveLength(2);
  });

  it('un documento (los bancos mandan el comprobante en PDF): se responde y queda un aviso de posible comprobante', async () => {
    const mundo = stubMundo({ hojas: HOJAS });
    const env = await entorno();
    await enviarAviso(env, { id: 'wamid.DO1', from: CLIENTE, timestamp: '1793000000', type: 'document' });
    expect(mundo.enviados[0]?.texto).toBe('Recibimos tu archivo 📎. Una persona del equipo lo revisará.');
    expect(avisosEn(env)).toEqual([{ tipo: 'pago', telefono: CLIENTE, estado: 'abierto' }]);
  });

  it('un comprobante se asocia al pedido sin pagar más antiguo y nombra los otros (D100)', async () => {
    stubMundo({ hojas: HOJAS });
    const env = await entorno();
    const repositorio = new RepositorioD1(env.DB);
    const ahora = Math.floor(HORA.getTime() / 1000);
    const pedido = (idPedido: string, fechaEntrega: string) => ({
      idPedido,
      telefono: CLIENTE,
      nombre: 'Ana Prueba',
      lineas: [{ tipo: '20L' as const, cantidad: 2, precioUnitario: 3300, subtotal: 6600 }],
      fechaEntrega,
      estado: 'Pendiente_Confirmacion' as const,
      comuna: 'Ñuñoa',
      direccion: 'Calle Uno 1',
      notasRepartidor: '',
      envasesARetirar: 0,
      observaciones: '',
    });
    await repositorio.guardarPedido(pedido('P261020-PAGAD', '2026-10-20'), ahora - 8 * 86400);
    await repositorio.guardarPedido(pedido('P261022-VIEJO', '2026-10-22'), ahora - 6 * 86400);
    await repositorio.guardarPedido(pedido('P261027-NUEVO', '2026-10-27'), ahora - 86400);
    env.DB.sql("UPDATE pedidos SET estado_pago = 'pagado' WHERE id = 'P261020-PAGAD'");
    await enviarAviso(env, { id: 'wamid.IM2', from: CLIENTE, timestamp: '1793000000', type: 'image' });
    const [aviso] = env.DB.sql("SELECT id_pedido, motivos FROM avisos WHERE tipo = 'pago'") as Array<{
      id_pedido: string;
      motivos: string;
    }>;
    expect(aviso?.id_pedido).toBe('P261022-VIEJO');
    expect(aviso?.motivos).toContain('También tiene sin pagar: P261027-NUEVO');
  });

  describe('la foto del comprobante queda para el panel (D132)', () => {
    /** Además del mundo falso, Meta entrega la foto del mensaje (dos pasos: datos del medio y el archivo). */
    function conFoto(mime = 'image/jpeg') {
      const mundo = stubMundo({ hojas: HOJAS });
      const base = globalThis.fetch;
      vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
        if (url.endsWith('/MEDIA1'))
          return new Response(JSON.stringify({ url: 'https://lookaside.example/foto', mime_type: mime, file_size: 3 }));
        if (url.startsWith('https://lookaside.example')) return new Response(new Uint8Array([1, 2, 3]));
        return base(url, init);
      });
      return mundo;
    }
    const foto = (id: string) => ({
      id,
      from: CLIENTE,
      timestamp: '1793000000',
      type: 'image',
      image: { id: 'MEDIA1', mime_type: 'image/jpeg' },
    });

    it('con KV se guarda con su plazo y el aviso dice cómo verla; el cliente recibe la misma respuesta', async () => {
      const mundo = conFoto();
      const kv = kvFalso();
      const env = await entorno({ COMPROBANTES: kv });
      await enviarAviso(env, foto('wamid.FOTO1'));
      expect(mundo.enviados[0]?.texto).toBe('Recibimos tu imagen 📸. Una persona del equipo la revisará.');
      expect(kv.valores.get('comprobante:wamid.FOTO1')).toMatchObject({ mime: 'image/jpeg', ttl: 60 * 86_400 });
      const [aviso] = env.DB.sql("SELECT resumen, comprobante_hasta FROM avisos WHERE tipo = 'pago'") as Array<{
        resumen: string;
        comprobante_hasta: number;
      }>;
      expect(aviso?.resumen).toContain('Ver comprobante');
      expect(aviso?.comprobante_hasta).toBe(Math.floor(HORA.getTime() / 1000) + 60 * 86_400);
    });

    it('si KV falla, el aviso queda igual y dice que se mire en el chat', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      conFoto();
      const env = await entorno({ COMPROBANTES: kvFalso({ fallar: true }) });
      await enviarAviso(env, foto('wamid.FOTO2'));
      expect(env.DB.sql("SELECT resumen, comprobante_hasta FROM avisos WHERE tipo = 'pago'")).toEqual([
        { resumen: 'Envió una imagen (posible comprobante de pago). Míralo en su chat.', comprobante_hasta: null },
      ]);
    });

    it('sin la migración 0024 el aviso se guarda igual, sin la foto', async () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      conFoto();
      const env = await entorno({ COMPROBANTES: kvFalso(), DB: crearBaseSqlite('0024') });
      await enviarAviso(env, foto('wamid.FOTO3'));
      expect(env.DB.sql("SELECT tipo FROM avisos WHERE tipo = 'pago'")).toEqual([{ tipo: 'pago' }]);
    });

    it('un archivo que no es foto ni PDF no se guarda', async () => {
      conFoto('text/html');
      const kv = kvFalso();
      const env = await entorno({ COMPROBANTES: kv });
      await enviarAviso(env, foto('wamid.FOTO4'));
      expect(kv.valores.size).toBe(0);
      expect(env.DB.sql("SELECT comprobante_hasta FROM avisos WHERE tipo = 'pago'")).toEqual([{ comprobante_hasta: null }]);
    });
  });

  it('un comprobante sin pedidos por pagar queda como aviso suelto', async () => {
    stubMundo({ hojas: HOJAS });
    const env = await entorno();
    await enviarAviso(env, { id: 'wamid.IM3', from: CLIENTE, timestamp: '1793000000', type: 'image' });
    expect(env.DB.sql("SELECT id_pedido FROM avisos WHERE tipo = 'pago'")).toEqual([{ id_pedido: null }]);
  });

  it('un aviso de sistema de WhatsApp (el cliente cambió de número) no se le responde al cliente: queda para revisar su ficha', async () => {
    const mundo = stubMundo({ hojas: HOJAS });
    const env = await entorno();
    await enviarAviso(env, { id: 'wamid.SY1', from: CLIENTE, timestamp: '1793000000', type: 'system' });
    expect(mundo.enviados).toEqual([]);
    expect(avisosEn(env)).toEqual([{ tipo: 'escalamiento', telefono: CLIENTE, estado: 'abierto' }]);
  });

  it('una reacción o un sticker no se responden ni generan aviso', async () => {
    const mundo = stubMundo({ hojas: HOJAS });
    const env = await entorno();
    await enviarAviso(
      env,
      { id: 'wamid.RE1', from: CLIENTE, timestamp: '1793000000', type: 'reaction' },
      { id: 'wamid.ST1', from: CLIENTE, timestamp: '1793000000', type: 'sticker' },
    );
    expect(mundo.enviados).toEqual([]);
    expect(avisosEn(env)).toEqual([]);
  });

  it('un video, un contacto, un botón o un pedido de catálogo: respuesta fija y un aviso con el tipo, sin pedido', async () => {
    const mundo = stubMundo({ hojas: HOJAS });
    const env = await entorno();
    const tipos = ['video', 'contacts', 'interactive', 'button', 'order'];
    for (const tipo of tipos) await enviarAviso(env, { id: `wamid.OTRO-${tipo}`, from: CLIENTE, timestamp: '1793000000', type: tipo });
    expect(mundo.enviados.map((enviado) => enviado.texto)).toEqual(
      tipos.map(() => 'Recibimos tu mensaje 🙌. Una persona del equipo te responderá en breve.'),
    );
    expect(avisosEn(env)).toEqual(tipos.map(() => ({ tipo: 'escalamiento', telefono: CLIENTE, estado: 'abierto' })));
    expect(env.DB.sql('SELECT resumen FROM avisos ORDER BY id')).toEqual(
      tipos.map((tipo) => ({ resumen: `Envió un mensaje de tipo "${tipo}"` })),
    );
    expect(pedidosEn(env)).toEqual([]);
  });

  it('un mensaje que WhatsApp entrega sin contenido ("unsupported"): se le pide escribirlo de nuevo, y queda el aviso (46h)', async () => {
    const mundo = stubMundo({ hojas: HOJAS });
    const env = await entorno();
    await enviarAviso(env, { id: 'wamid.VACIO', from: CLIENTE, timestamp: '1793000000', type: 'unsupported' });
    expect(mundo.enviados.map((enviado) => enviado.texto)).toEqual(['No pudimos ver tu mensaje 🙏. ¿Nos lo escribes de nuevo?']);
    expect(env.DB.sql('SELECT tipo, resumen FROM avisos')).toEqual([
      { tipo: 'escalamiento', resumen: 'WhatsApp no dejó ver su mensaje: se le pidió escribirlo de nuevo' },
    ]);
  });

  it('de noche, lo que espera a una persona dice el horario del equipo; el mensaje sin contenido no, porque el bot lo atiende (regla 10)', async () => {
    vi.setSystemTime(new Date('2026-10-28T00:34:00-03:00'));
    const mundo = stubMundo({ hojas: HOJAS });
    const env = await entorno();
    await enviarAviso(env, { id: 'wamid.NOCHE-video', from: CLIENTE, timestamp: '1793000000', type: 'video' });
    await enviarAviso(env, { id: 'wamid.NOCHE-vacio', from: CLIENTE, timestamp: '1793000000', type: 'unsupported' });
    expect(mundo.enviados.map((enviado) => enviado.texto)).toEqual([
      'Recibimos tu mensaje 🙌. Una persona del equipo te responderá en breve.\n\n🕗 Nuestro equipo atiende de 8:00 a 21:00: te respondemos apenas abramos.',
      'No pudimos ver tu mensaje 🙏. ¿Nos lo escribes de nuevo?',
    ]);
  });

  it('una ubicación de un cliente con dirección queda como el punto de esa dirección, sin aviso (D77)', async () => {
    const mundo = stubMundo({ hojas: HOJAS });
    const env = await entorno();
    await new RepositorioD1(env.DB).guardarPedido(
      {
        idPedido: 'P261027-UBICA',
        telefono: CLIENTE,
        nombre: 'Ana Prueba',
        lineas: [{ tipo: '20L', cantidad: 2, precioUnitario: 3300, subtotal: 6600 }],
        fechaEntrega: '2026-10-28',
        estado: 'Pendiente_Confirmacion',
        comuna: 'Ñuñoa',
        direccion: 'Calle Falsa 123',
        notasRepartidor: '',
        envasesARetirar: 0,
        observaciones: '',
      },
      1793000000 - 3600,
    );
    await enviarAviso(env, {
      id: 'wamid.LO2',
      from: CLIENTE,
      timestamp: '1793000000',
      type: 'location',
      location: { latitude: -33.4569, longitude: -70.5978 },
    });
    expect(mundo.enviados[0]?.texto).toBe('¡Gracias! 📍 Guardamos tu ubicación para que el repartidor llegue directo.');
    expect(env.DB.sql('SELECT lat, lng, origen FROM puntos')).toEqual([{ lat: -33.4569, lng: -70.5978, origen: 'cliente' }]);
    expect(avisosEn(env)).toEqual([]);
  });

  it('una ubicación sin dirección conocida se agradece y la ve una persona, con el enlace al mapa (D77)', async () => {
    const mundo = stubMundo({ hojas: HOJAS });
    const env = await entorno();
    await enviarAviso(env, {
      id: 'wamid.LO3',
      from: CLIENTE,
      timestamp: '1793000000',
      type: 'location',
      location: { latitude: -33.4569, longitude: -70.5978 },
    });
    expect(mundo.enviados[0]?.texto).toBe('¡Gracias! 📍 Guardamos tu ubicación para que el repartidor llegue directo.');
    expect(env.DB.sql('SELECT texto FROM avisos')).toEqual([{ texto: 'https://www.google.com/maps?q=-33.4569,-70.5978' }]);
  });

  it('otro tipo (por ejemplo una ubicación sin coordenadas) lo ve una persona', async () => {
    const mundo = stubMundo({ hojas: HOJAS });
    const env = await entorno();
    await enviarAviso(env, { id: 'wamid.LO1', from: CLIENTE, timestamp: '1793000000', type: 'location' });
    expect(mundo.enviados[0]?.texto).toBe('Recibimos tu mensaje 🙌. Una persona del equipo te responderá en breve.');
    expect(avisosEn(env)).toEqual([{ tipo: 'escalamiento', telefono: CLIENTE, estado: 'abierto' }]);
  });
});

describe('cuando algo falla por dentro', () => {
  /** Una base que falla al guardar pedidos y avisos, como si D1 estuviera caída para escribir. */
  function dbQueFalla(db: BaseDatos): BaseDatos {
    return {
      prepare: (sql) => {
        const real = db.prepare(sql);
        return {
          bind: (...valores) => ({
            run: async () => {
              if (/INSERT (OR IGNORE )?INTO (pedidos|avisos)/.test(sql)) throw new Error('D1 no responde');
              return real.bind(...valores).run();
            },
          }),
        };
      },
    };
  }

  it('si no se puede guardar el pedido, al cliente no se le dice que quedó anotado y la falla sale como aviso urgente', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const mundo = stubMundo({ hojas: HOJAS });
    const base = await entorno();
    const urgentes = await avisosUrgentesAlTelefono(base);
    const env = { ...base, DB: dbQueFalla(base.DB) } as Env;
    await enviarAviso(env, texto('quiero 2 de 20'));
    expect(mundo.enviados).toHaveLength(1);
    expect(mundo.enviados[0]?.texto).toBe('Recibimos tu mensaje 🙌. Una persona del equipo te responderá en breve.');
    expect(urgentes).toHaveLength(1); // a qué teléfonos avisar se lee de la base, que sigue respondiendo las consultas
  });

  it('si WhatsApp rechaza el token: el mensaje se suelta para el reintento, el pedido ya quedó guardado y se avisa al teléfono una sola vez por hora', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    stubMundo({ hojas: HOJAS, whatsapp: 401 });
    const env = await entorno();
    const urgentes = await avisosUrgentesAlTelefono(env);
    await enviarAviso(env, texto('quiero 2 de 20'));
    await enviarAviso(env, texto('quiero 3 de 20'));
    expect(pedidosEn(env)).toHaveLength(2); // se guardan antes de responder
    expect(urgentes).toHaveLength(1);
    expect((env.DB.sql("SELECT resumen FROM avisos WHERE tipo = 'error' AND telefono = ''") as Fila[])[0]?.resumen).toContain(
      'token de WhatsApp',
    );
    // Además del aviso general del token, queda uno con el teléfono del cliente (uno por hora, no uno por mensaje):
    // cuando el token se arregle, una persona sabe a quién hay que escribirle.
    expect(
      avisosEn(env)
        .filter((a) => a.tipo === 'error')
        .map((a) => a.telefono)
        .sort(),
    ).toEqual(['', CLIENTE]);
  });

  it('con el token vencido, el aviso del cliente queda aunque su mensaje no generara un pedido', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    stubMundo({ hojas: HOJAS, whatsapp: 401 });
    const env = await entorno();
    await enviarAviso(env, texto('hola, cuánto cuesta el de 20?'));
    const delCliente = env.DB.sql("SELECT resumen FROM avisos WHERE tipo = 'error' AND telefono = ?1", CLIENTE) as Array<{
      resumen: string;
    }>;
    expect(delCliente).toHaveLength(1);
    expect(delCliente[0]?.resumen).toContain('no pudo responderle');
  });

  it('al terminar de atender, el mensaje queda marcado como atendido, con el teléfono de quien escribió', async () => {
    stubMundo({ hojas: HOJAS });
    const env = await entorno();
    await enviarAviso(env, texto('quiero 2 de 20'));
    const filas = env.DB.sql('SELECT telefono, atendido_en FROM mensajes_procesados') as Array<{
      telefono: string;
      atendido_en: number | null;
    }>;
    expect(filas).toHaveLength(1);
    expect(filas[0]?.telefono).toBe(CLIENTE);
    expect(filas[0]?.atendido_en).toBe(Math.floor(HORA.getTime() / 1000));
  });

  it('un mensaje de un número que no se atiende (modo prueba) también queda marcado: no es un mensaje colgado', async () => {
    stubMundo({ hojas: HOJAS });
    const env = await entorno();
    await enviarAviso(env, texto('hola', '56977777777'));
    expect(env.DB.sql('SELECT atendido_en FROM mensajes_procesados WHERE atendido_en IS NULL')).toEqual([]);
  });

  it('tras el fallo del envío, el reintento de Meta no duplica el pedido y esta vez sí responde', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const env = await entorno();
    const mensaje = texto('quiero 2 de 20');
    stubMundo({ hojas: HOJAS, whatsapp: 500 });
    await enviarAviso(env, mensaje);
    olvidarHojas();
    olvidarTokens();
    const mundo = stubMundo({ hojas: HOJAS });
    await enviarAviso(env, mensaje);
    expect(pedidosEn(env)).toHaveLength(1);
    expect(avisosEn(env).filter((a) => a.tipo === 'pedido')).toHaveLength(1); // el aviso de la falla del envío es aparte
    expect(mundo.enviados).toHaveLength(1);
  });

  it('si WhatsApp falla por otra razón, no se calla: queda un aviso de falla con el teléfono del cliente para una persona', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    stubMundo({ hojas: HOJAS, whatsapp: 500 });
    const env = await entorno();
    const urgentes = await avisosUrgentesAlTelefono(env);
    await enviarAviso(env, texto('quiero 2 de 20'));
    const fallas = avisosEn(env).filter((a) => a.tipo === 'error');
    expect(fallas).toEqual([{ tipo: 'error', telefono: CLIENTE, estado: 'abierto' }]);
    expect(urgentes).toHaveLength(1);
    expect(String((env.DB.sql("SELECT resumen FROM avisos WHERE tipo = 'error'") as Fila[])[0]?.resumen)).toContain('No se pudo responder');
  });
});

describe('limpieza al terminar un lote', () => {
  it('borra también la memoria vencida: conversaciones de más de 12 horas y últimos pedidos de más de 180 días', async () => {
    const db = crearBaseSqlite();
    const ahora = Math.floor(HORA.getTime() / 1000);
    const dia = 24 * 3600;
    await db
      .prepare('INSERT INTO conversaciones (telefono, estado, actualizado_en) VALUES (?1, ?2, ?3)')
      .bind('56911111111', '{}', ahora - 13 * 3600)
      .run();
    await db
      .prepare('INSERT INTO conversaciones (telefono, estado, actualizado_en) VALUES (?1, ?2, ?3)')
      .bind('56922222222', '{}', ahora - 3600)
      .run();
    await db
      .prepare('INSERT INTO ultimos_pedidos (telefono, items, actualizado_en) VALUES (?1, ?2, ?3)')
      .bind('56911111111', '[]', ahora - 181 * dia)
      .run();
    await db
      .prepare('INSERT INTO ultimos_pedidos (telefono, items, actualizado_en) VALUES (?1, ?2, ?3)')
      .bind('56922222222', '[]', ahora - 10 * dia)
      .run();
    await limpiezasDelLote({ DB: db }, () => 0);
    expect(db.sql('SELECT telefono FROM conversaciones')).toEqual([{ telefono: '56922222222' }]);
    expect(db.sql('SELECT telefono FROM ultimos_pedidos')).toEqual([{ telefono: '56922222222' }]);
  });
});

describe('registro de mensajes en la planilla', () => {
  it('con REGISTRO_PLANILLA = NO no se escribe en la planilla (ahorra CPU); por defecto sí', async () => {
    const sinRegistro = stubMundo({ hojas: HOJAS });
    await enviarAviso(await entorno({ REGISTRO_PLANILLA: 'NO' }), texto('quiero 2 de 20'));
    expect(sinRegistro.anotadasEnPlanilla).toEqual([]);

    olvidarHojas();
    olvidarTokens();
    const conRegistro = stubMundo({ hojas: HOJAS });
    await enviarAviso(await entorno(), texto('quiero 2 de 20'));
    expect(conRegistro.anotadasEnPlanilla.length).toBeGreaterThan(0);
  });
});

describe('el interruptor y los límites de la prueba', () => {
  it('sin FLUJO_PEDIDO el bot sigue en modo prueba y no escribe en D1', async () => {
    const mundo = stubMundo({ hojas: HOJAS });
    const env = await entorno({ FLUJO_PEDIDO: undefined });
    await enviarAviso(env, texto('quiero 2 de 20'));
    expect(mundo.enviados[0]?.texto).toMatch(/^Modo prueba\. Entendí: pedido/);
    expect(pedidosEn(env)).toEqual([]);
    expect(avisosEn(env)).toEqual([]);
  });

  it('con FLUJO_PEDIDO pero sin base de datos, sigue en modo prueba', async () => {
    const mundo = stubMundo({ hojas: HOJAS });
    const env = { ...(await entorno()), DB: undefined } as Env;
    await enviarAviso(env, texto('hola'));
    expect(mundo.enviados[0]?.texto).toMatch(/^Modo prueba\./);
  });

  it('un número que no es de prueba no recibe respuesta ni queda nada guardado de lo que escribió', async () => {
    const mundo = stubMundo({ hojas: HOJAS });
    const env = await entorno();
    await enviarAviso(env, texto('quiero 2 de 20', '56999999999'));
    expect(mundo.enviados).toEqual([]);
    expect(pedidosEn(env)).toEqual([]);
    expect(env.DB.sql('SELECT * FROM mensajes_pendientes')).toEqual([]);
  });

  it('BOT_ACTIVO = NO apaga también el flujo', async () => {
    const mundo = stubMundo({ hojas: HOJAS });
    const env = await entorno({ BOT_ACTIVO: 'NO' });
    await enviarAviso(env, texto('quiero 2 de 20'));
    expect(mundo.enviados).toEqual([]);
    expect(pedidosEn(env)).toEqual([]);
  });

  it('procesarMensaje de un solo mensaje espera por su cuenta y responde', async () => {
    const mundo = stubMundo({ hojas: HOJAS });
    const env = await entorno();
    const r = await procesarMensaje({ id: 'wamid.SOLO', de: CLIENTE, timestamp: 1793000000, tipo: 'text', texto: 'hola' }, env);
    expect(r).toEqual({ resultado: 'respondido', intencion: 'saludo' });
    expect(mundo.enviados[0]?.texto).toMatch(/^¡Hola Ana!/);
  });

  it('un "gracias" no se responde y queda anotado como "sin respuesta" en la planilla', async () => {
    const mundo = stubMundo({ hojas: HOJAS });
    const env = await entorno();
    await enviarAviso(env, texto('ok perfecto gracias'));
    expect(mundo.enviados).toEqual([]);
    expect(mundo.anotadasEnPlanilla.some((fila) => fila.includes('sin_respuesta'))).toBe(true);
  });

  it('el mensaje que se juntó con otro queda anotado como "agrupado" en la planilla', async () => {
    const mundo = stubMundo({ hojas: HOJAS });
    const env = await entorno();
    await enviarAviso(env, texto('quiero 4 bidones'), texto('de 20'));
    expect(mundo.anotadasEnPlanilla.some((fila) => fila.includes('agrupado'))).toBe(true);
  });
});

describe('lo que ve el panel después', () => {
  it('lo guardado por el bot se puede confirmar con el repositorio, que es lo que usa el panel', async () => {
    // Con CONFIRMAR_SOLO = NO el pedido espera a la operadora, como antes de D126.
    stubMundo({ hojas: { ...HOJAS, CONFIGURACION: [...HOJAS.CONFIGURACION, ['CONFIRMAR_SOLO', 'NO']] } });
    const env = await entorno();
    await enviarAviso(env, texto('quiero 2 de 20'));
    const repositorio = new RepositorioD1(env.DB);
    const [pedido] = await repositorio.listarPedidos({ estados: ['Pendiente_Confirmacion'] });
    expect(pedido?.lineas).toEqual([{ tipo: '20L', cantidad: 2, precioUnitario: 3300, subtotal: 6600 }]);
    expect(pedido?.mensajeCliente).toBe('quiero 2 de 20');
    expect(await repositorio.resumen()).toMatchObject({ porConfirmar: 1, avisosAbiertos: 0 }); // el aviso del pedido se ve en el pedido
    const confirmado = await repositorio.cambiarEstado(pedido?.id ?? '', 'Confirmado', 'operadora@brunen.test', 1793000100);
    expect(confirmado).toMatchObject({ ok: true, valor: { estado: 'Confirmado', confirmadoPor: 'operadora@brunen.test' } });
    expect(await repositorio.resumen()).toMatchObject({ porConfirmar: 0, avisosAbiertos: 0 });
  });
});

describe('el tamaño de siempre, de punta a punta (D176)', () => {
  it('con tres pedidos de 20 L en su historia, "me traes 3 para el viernes" queda confirmado solo', async () => {
    const mundo = stubMundo({ hojas: HOJAS });
    const env = await entorno();
    const r = new RepositorioD1(env.DB);
    const ahora = Math.floor(HORA.getTime() / 1000);
    for (const [i, hace] of [40, 25, 10].entries())
      await r.guardarPedido(
        {
          idPedido: `P2610-SIEMPRE${i}`,
          telefono: CLIENTE,
          nombre: 'Ana Prueba',
          lineas: [{ tipo: '20L', cantidad: 4, precioUnitario: 2750, subtotal: 11000 }],
          fechaEntrega: '2026-10-10',
          estado: 'Entregado' as 'Pendiente_Confirmacion',
          comuna: 'Ñuñoa',
          direccion: 'Calle Falsa 123',
          notasRepartidor: '',
          envasesARetirar: 0,
          observaciones: '',
        },
        ahora - hace * 86_400,
      );
    await enviarAviso(env, {
      id: 'wamid.SIEMPRE',
      from: CLIENTE,
      timestamp: '1793000000',
      type: 'text',
      text: { body: 'hola, me traes 3 para el viernes porfa' },
    });
    expect(mundo.enviados).toHaveLength(1);
    expect(mundo.enviados[0]?.texto).toContain('Los anotamos de 20 L, como siempre.');
    expect(env.DB.sql("SELECT estado, confirmado_por, total FROM pedidos WHERE fecha_entrega = '2026-10-30'")).toEqual([
      { estado: 'Confirmado', confirmado_por: 'bot', total: 9900 },
    ]);
  });
});

// Un cliente con respuesta automática en su WhatsApp y el bot se contestarían entre sí hasta gastar los 1.000 mensajes
// gratis del mes (D180).
describe('un ida y vuelta con una respuesta automática', () => {
  const AUTOMATICA =
    'Hola, somos Minimarket Prueba. Nuestro horario de atención es de lunes a viernes de 9:00 a 19:00. Déjanos tu mensaje y te contactaremos.';
  const avisosDeFreno = (env: { DB: ReturnType<typeof crearBaseSqlite> }) =>
    (env.DB.sql('SELECT resumen, telefono, tipo FROM avisos') as Fila[]).filter((a) => String(a.resumen).includes('dejó de contestarle'));
  const despues = (minutos: number) => vi.setSystemTime(new Date(HORA.getTime() + minutos * 60_000));

  it('contesta tres veces el mismo mensaje largo; después calla y deja un solo aviso', async () => {
    const mundo = stubMundo({ hojas: HOJAS });
    const env = await entorno();
    for (let i = 0; i < 6; i++) {
      despues(i);
      await enviarAviso(env, texto(AUTOMATICA));
    }
    expect(mundo.enviados).toHaveLength(3);
    expect(avisosDeFreno(env)).toMatchObject([{ telefono: CLIENTE, tipo: 'escalamiento' }]);
  });

  it('a ese mismo cliente le sigue contestando cuando escribe otra cosa, y su pedido se anota', async () => {
    const mundo = stubMundo({ hojas: HOJAS });
    const env = await entorno();
    for (let i = 0; i < 5; i++) await enviarAviso(env, texto(AUTOMATICA));
    await enviarAviso(env, texto('2 de 20 para el viernes'));
    expect(mundo.enviados).toHaveLength(4);
    expect(mundo.enviados.at(-1)?.texto).toContain('$6.600');
    expect(pedidosEn(env)).toHaveLength(1);
  });

  it('una respuesta corta repetida ("hola", "sí") no cuenta como automática', async () => {
    const mundo = stubMundo({ hojas: HOJAS });
    const env = await entorno();
    for (let i = 0; i < 5; i++) await enviarAviso(env, texto('hola'));
    expect(mundo.enviados).toHaveLength(5);
    expect(avisosDeFreno(env)).toEqual([]);
  });

  it('con mensajes distintos se detiene a las 60 respuestas en un día, y al día siguiente vuelve a contestar', async () => {
    const mundo = stubMundo({ hojas: HOJAS });
    const env = await entorno();
    const segundos = Math.floor(HORA.getTime() / 1000);
    for (let i = 0; i < 60; i++)
      env.DB.sql(
        `INSERT INTO bitacora_bot (wamid, creado_en, telefono, texto, respuesta) VALUES ('w${i}', ${segundos - 600 + i}, '${CLIENTE}', 't${i}', 'r')`,
      );
    await enviarAviso(env, texto('2 de 20 para el viernes'));
    expect(mundo.enviados).toEqual([]);
    expect(pedidosEn(env)).toHaveLength(1); // el pedido no se pierde: lo ve una persona
    expect(avisosDeFreno(env)).toHaveLength(1);
    despues(24 * 60 + 1);
    await enviarAviso(env, texto('hola'));
    expect(mundo.enviados).toHaveLength(1);
  });

  it('si la bitácora falla, contesta igual', async () => {
    const mundo = stubMundo({ hojas: HOJAS });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const env = await entorno();
    env.DB.sql('DROP TABLE bitacora_bot');
    await enviarAviso(env, texto('hola'));
    expect(mundo.enviados).toHaveLength(1);
  });
});
