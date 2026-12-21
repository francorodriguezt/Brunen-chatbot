// Charlas completas contra el bot entero (D191): cada prueba manda de 3 a 5 mensajes
// firmados al webhook, como lo haría WhatsApp, y revisa qué pedido quedó anotado, si
// se confirmó solo y qué aviso le quedó al equipo. No compara el texto entero de las
// respuestas: solo lo que importa para el negocio, para que cambiar una palabra no
// rompa la prueba. Todos los clientes, nombres, teléfonos y direcciones son inventados.
//
// Las charlas marcadas con `it.fails` muestran un error del bot que no se corrige en
// este cambio (se describe en el pull request y en D191). Cuando alguien lo arregle,
// la prueba empieza a "fallar al revés" y avisa que hay que pasarla a `it`.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { olvidarFallas } from '../src/atencion';
import { RepositorioClientes } from '../src/fichas';
import { firmarHmacSha256 } from '../src/firma';
import { olvidarTokens } from '../src/google';
import { olvidarHojas } from '../src/hojas';
import worker, { type Contexto, type Env } from '../src/index';
import { RepositorioD1 } from '../src/repositorio';
import { FERIADOS_2026_2027, crearBaseSqlite, entornoGoogle, stubMundo } from './ayudas';

const SECRETO = 'secreto-de-prueba';

// Teléfonos de mentira (569 0000 0xxx no se asigna a nadie).
const ANA = '56900000101';
const BETO = '56900000102';
const MINIMARKET = '56900000103';
const EMPRESA = '56900000104';
const DANI = '56900000105';
const NUEVO = '56900000199';

const HOJAS = {
  CLIENTES: [
    ['Telefono', 'Nombre', 'Direccion', 'Comuna', 'Tipo'],
    [ANA, 'Ana Ficticia', 'Calle Inventada 123', 'Ñuñoa', 'normal'],
    [BETO, 'Beto Ficticio', 'Pasaje Imaginario 45', 'Providencia', 'normal'],
    [MINIMARKET, 'Minimarket Ficticio', 'Av. Supuesta 900', 'Macul', 'mayorista'],
    [EMPRESA, 'Empresa Ficticia', 'Av. Simulada 1000', 'Las Condes', 'empresa'],
    [DANI, 'Dani Ficticio', 'Calle Uno 10', 'Ñuñoa', 'normal'],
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
  FERIADOS: [...FERIADOS_2026_2027].map((f) => [f, 'Feriado']),
  CONFIGURACION: [
    ['BOT_ACTIVO', 'SI'],
    ['ESTADO_SERVICIO', 'normal'],
    ['MENSAJE_EXCEPCION', ''],
    ['DATOS_TRANSFERENCIA', 'Banco Ficticio\nCuenta 000000'],
  ],
};

// Tipo de cliente que quedó en la ficha (D159): sin él, el cliente cuenta como nuevo.
const TIPO_EN_FICHA: Record<string, string> = {
  [ANA]: 'hogar',
  [BETO]: 'hogar',
  [MINIMARKET]: 'minimarket',
  [EMPRESA]: 'empresa',
  [DANI]: 'hogar',
};

/** Un pedido entregado de antes: teléfono, tamaño, hace cuántos días y "dirección|comuna". */
type PedidoAnterior = [telefono: string, tipo: '20L' | '12L', haceDias: number, lugar?: string];

interface Linea {
  tipo: string;
  cantidad: number;
  precioUnitario: number | null;
}
interface Pedido {
  nombre: string;
  direccion: string;
  comuna: string;
  fecha: string;
  fechaConfirmada: string | null;
  estado: string;
  lineas: Linea[];
  total: number | null;
  notas: string;
  observaciones: string;
  confirmadoPor: string | null;
  formaPago: string;
}
interface Aviso {
  tipo: string;
  resumen: string;
}
interface Resultado {
  pedidos: Pedido[];
  avisos: Aviso[];
  /** Lo que el bot contestó a cada turno ('' si no contestó). */
  respuestas: string[];
}

let correlativo = 0;

afterEach(() => {
  olvidarHojas();
  olvidarTokens();
  olvidarFallas();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/**
 * Corre una charla entera: arma la base con los pedidos de antes del cliente, le manda
 * cada mensaje al webhook con 90 segundos entre uno y otro y devuelve cómo quedó todo.
 */
async function charla(inicio: string, de: string, turnos: string[], anteriores: PedidoAnterior[] = []): Promise<Resultado> {
  vi.useFakeTimers({ toFake: ['Date'] });
  let ahora = new Date(inicio).getTime();
  vi.setSystemTime(ahora);
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  const mundo = stubMundo({ hojas: HOJAS });
  const env = {
    WHATSAPP_VERIFY_TOKEN: 'v',
    WHATSAPP_APP_SECRET: SECRETO,
    WHATSAPP_TOKEN: 't',
    WHATSAPP_PHONE_NUMBER_ID: '000000000000000',
    GRAPH_API_VERSION: 'v99.0',
    NUMEROS_PERMITIDOS: [ANA, BETO, MINIMARKET, EMPRESA, DANI, NUEVO].join(','),
    FLUJO_PEDIDO: 'SI',
    ESPERA_AGRUPADOR_MS: '0',
    DB: crearBaseSqlite(),
    ...(await entornoGoogle()),
  } as Env & { DB: ReturnType<typeof crearBaseSqlite> };

  // Historia: pedidos entregados, como los que deja el reparto.
  const repositorio = new RepositorioD1(env.DB);
  let n = 0;
  for (const [telefono, tipo, haceDias, lugar] of anteriores) {
    const [direccion, comuna] = (lugar ?? 'Calle Inventada 123|Ñuñoa').split('|');
    const precio = tipo === '20L' ? 3300 : 2400;
    await repositorio.guardarPedido(
      {
        idPedido: `P-H${++n}-${telefono.slice(-3)}`,
        telefono,
        nombre: 'Cliente de antes',
        lineas: [{ tipo, cantidad: 3, precioUnitario: precio, subtotal: precio * 3 }],
        fechaEntrega: new Date(ahora - haceDias * 86_400_000).toISOString().slice(0, 10),
        estado: 'Entregado' as 'Pendiente_Confirmacion',
        comuna: comuna!,
        direccion: direccion!,
        notasRepartidor: '',
        envasesARetirar: 0,
        observaciones: '',
      },
      Math.floor(ahora / 1000) - haceDias * 86_400,
    );
  }
  // Las fichas y sus direcciones las arma la tarea programada a partir de esos pedidos.
  const fichas = new RepositorioClientes(env.DB);
  for (let vuelta = 0; vuelta < 5; vuelta++) {
    if ((await fichas.vincularPendientes(Math.floor(ahora / 1000))) === 0) break;
  }
  for (const [telefono, tipo] of Object.entries(TIPO_EN_FICHA)) {
    env.DB.sql(
      'UPDATE clientes SET tipo_cliente = ?1 WHERE id IN (SELECT cliente_id FROM telefonos_cliente WHERE telefono = ?2)',
      tipo,
      telefono,
    );
  }

  const respuestas: string[] = [];
  for (const texto of turnos) {
    ahora += 90_000;
    vi.setSystemTime(ahora);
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
                    id: `wamid.charla${++correlativo}`,
                    from: de,
                    timestamp: String(Math.floor(ahora / 1000)),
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
    const firma = await firmarHmacSha256(cuerpo, SECRETO);
    const pendientes: Promise<unknown>[] = [];
    const antes = mundo.enviados.length;
    const respuesta = await worker.fetch(
      new Request('https://bot.test/webhook', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-hub-signature-256': `sha256=${firma}` },
        body: cuerpo,
      }),
      env,
      { waitUntil: (p: Promise<unknown>) => pendientes.push(p) } as Contexto,
    );
    expect(respuesta.status).toBe(200);
    await Promise.all(pendientes);
    respuestas.push(
      mundo.enviados
        .slice(antes)
        .map((e) => e.texto)
        .join('\n'),
    );
  }

  const filas = env.DB.sql(
    `SELECT nombre, direccion, comuna, fecha_entrega, fecha_confirmada, estado, lineas, total,
            notas_repartidor, observaciones, confirmado_por, forma_pago
       FROM pedidos WHERE id NOT LIKE 'P-H%' ORDER BY creado_en, id`,
  ) as Array<Record<string, unknown>>;
  const pedidos = filas.map((f) => ({
    nombre: String(f.nombre ?? ''),
    direccion: String(f.direccion ?? ''),
    comuna: String(f.comuna ?? ''),
    fecha: String(f.fecha_entrega ?? ''),
    fechaConfirmada: (f.fecha_confirmada as string | null) ?? null,
    estado: String(f.estado),
    lineas: (JSON.parse(String(f.lineas)) as Linea[]).map(({ tipo, cantidad, precioUnitario }) => ({ tipo, cantidad, precioUnitario })),
    total: (f.total as number | null) ?? null,
    notas: String(f.notas_repartidor ?? ''),
    observaciones: String(f.observaciones ?? ''),
    confirmadoPor: (f.confirmado_por as string | null) ?? null,
    formaPago: String(f.forma_pago ?? ''),
  }));
  const avisos = env.DB.sql('SELECT tipo, resumen FROM avisos ORDER BY id') as Aviso[];
  return { pedidos, avisos, respuestas };
}

/** Tres pedidos de 20 L (o del tamaño dado) en los últimos 40 días: cliente con tamaño de siempre (D176). */
const historia = (telefono: string, tipo: '20L' | '12L' = '20L', lugar?: string): PedidoAnterior[] =>
  [40, 25, 10].map((dias) => [telefono, tipo, dias, lugar]);

const soloLineas = (p: Pedido) => p.lineas.map((l) => `${l.cantidad}x${l.tipo}`).join(' + ');
const confirmadoSolo = (p: Pedido) => p.estado === 'Confirmado' && p.confirmadoPor === 'bot';
const tiposDeAviso = (r: Resultado) => r.avisos.map((a) => a.tipo);
const hayAviso = (r: Resultado, tipo: string, texto: RegExp) => r.avisos.some((a) => a.tipo === tipo && texto.test(a.resumen));

// Miércoles 28 de octubre de 2026. El viernes 30 se reparte; el sábado 31 es feriado.
const MIERCOLES = '2026-10-28T10:00:00-03:00';
const MIERCOLES_8 = '2026-10-28T08:00:00-03:00';

describe('charlas: pedir y agregar', () => {
  it('pide 3 de 20 y después agrega uno de 12: el primero se confirma solo y el de 12 queda para revisar', async () => {
    const r = await charla(MIERCOLES, ANA, ['hola', 'quiero 3 de 20 para el viernes', 'y agrégame uno de 12', 'gracias'], historia(ANA));
    expect(r.pedidos).toHaveLength(2);
    const [primero, agregado] = r.pedidos;
    expect(soloLineas(primero!)).toBe('3x20L');
    expect(primero!.fecha).toBe('2026-10-30');
    expect(confirmadoSolo(primero!)).toBe(true);
    expect(soloLineas(agregado!)).toBe('1x12L');
    expect(agregado!.fecha).toBe('2026-10-30');
    expect(agregado!.estado).toBe('Pendiente_Confirmacion');
    expect(r.respuestas[3]).toBe('');
  });

  it('"agrégame uno más" va al mismo día y "¿cuánto es?" muestra los dos pedidos', async () => {
    const r = await charla(MIERCOLES, ANA, ['2 de 20 para el viernes', 'agrégame uno más porfa', '¿cuánto es?'], historia(ANA));
    expect(r.pedidos.map(soloLineas)).toEqual(['2x20L', '1x20L']);
    expect(r.pedidos.map((p) => p.fecha)).toEqual(['2026-10-30', '2026-10-30']);
    expect(confirmadoSolo(r.pedidos[0]!)).toBe(true);
    expect(r.pedidos[1]!.estado).toBe('Pendiente_Confirmacion');
    expect(r.respuestas[2]).toContain('6.600');
    expect(r.respuestas[2]).toContain('4.500');
  });

  it('cotiza "¿cuánto salen 3 de 20?" y con un "sí" queda anotado y confirmado', async () => {
    const r = await charla(MIERCOLES, ANA, ['¿cuánto salen 3 de 20?', 'sí', 'gracias'], historia(ANA));
    expect(r.respuestas[0]).toContain('9.900');
    expect(r.pedidos).toHaveLength(1);
    expect(soloLineas(r.pedidos[0]!)).toBe('3x20L');
    expect(r.pedidos[0]!.fecha).toBe('2026-10-29');
    expect(confirmadoSolo(r.pedidos[0]!)).toBe(true);
  });

  it('un cliente de 12 L que no dice el tamaño recibe 12 L con su precio (tamaño de siempre)', async () => {
    const r = await charla(
      MIERCOLES,
      BETO,
      ['hola', 'me traes 2 para el viernes?', 'gracias'],
      historia(BETO, '12L', 'Pasaje Imaginario 45|Providencia'),
    );
    expect(r.pedidos).toHaveLength(1);
    expect(soloLineas(r.pedidos[0]!)).toBe('2x12L');
    expect(r.pedidos[0]!.total).toBe(4800);
    expect(confirmadoSolo(r.pedidos[0]!)).toBe(true);
  });

  it('dos pedidos para días distintos se confirman y "¿cuánto es?" muestra ambos', async () => {
    const r = await charla(MIERCOLES, ANA, ['2 de 20 para el viernes', 'y otros 3 de 20 para el lunes', '¿cuánto es?'], historia(ANA));
    expect(r.pedidos.map((p) => p.fecha)).toEqual(['2026-10-30', '2026-11-02']);
    expect(r.respuestas[2]).toContain('6.600');
    expect(r.respuestas[2]).toContain('9.900');
  });
});

describe('charlas: correcciones', () => {
  it('"*4" no cambia el pedido solo: queda como estaba y una persona ve la corrección', async () => {
    const r = await charla(MIERCOLES, ANA, ['buenas', '2 de 20 para el viernes', '*4'], historia(ANA));
    expect(r.pedidos).toHaveLength(1);
    expect(soloLineas(r.pedidos[0]!)).toBe('2x20L');
    expect(hayAviso(r, 'escalamiento', /cambiar o mover/i)).toBe(true);
  });

  it('"perdón, de 12" tampoco cambia el pedido: lo ve una persona', async () => {
    const r = await charla(MIERCOLES, ANA, ['buenas', '2 de 20 para el viernes', 'perdón, de 12'], historia(ANA));
    expect(r.pedidos).toHaveLength(1);
    expect(soloLineas(r.pedidos[0]!)).toBe('2x20L');
    expect(hayAviso(r, 'escalamiento', /cambiar o mover/i)).toBe(true);
  });

  // F2 (arreglado en D192): "mejor para el jueves" se lee como un cambio de día.
  it('F2: "mejor para el jueves" después de pedir se marca como un cambio de día', async () => {
    const r = await charla(MIERCOLES, ANA, ['2 de 20 para el viernes', 'mejor para el jueves', 'gracias'], historia(ANA));
    expect(hayAviso(r, 'escalamiento', /cambiar o mover/i)).toBe(true);
    expect(r.pedidos[0]!.estado).toBe('Pendiente_Confirmacion');
  });

  // F3 (arreglado en D192): lo que llega después y mueve el pedido lo devuelve a "Por confirmar".
  it('F3: un pedido escrito en pedazos queda para el día que el cliente dijo al final', async () => {
    const r = await charla(MIERCOLES, ANA, ['hola', 'quiero 2', 'de 20', 'para el viernes'], historia(ANA));
    // "quiero 2" se confirmó solo, pero "para el viernes" lo cambia: vuelve a "Por confirmar" y una persona ve el aviso.
    expect(r.pedidos).toHaveLength(1);
    expect(r.pedidos[0]!.estado).toBe('Pendiente_Confirmacion');
    expect(hayAviso(r, 'escalamiento', /cambiar o mover/i)).toBe(true);
  });
});

describe('charlas: mudanza y varias direcciones', () => {
  it('avisa que se cambió con la dirección nueva y pide: no se confirma ni se promete la dirección anterior', async () => {
    const r = await charla(
      MIERCOLES,
      ANA,
      ['hola, me cambié, ahora estoy en Los Aromos 55, Macul', '2 de 20 para el viernes', 'efectivo'],
      historia(ANA),
    );
    expect(r.pedidos).toHaveLength(1);
    expect(r.pedidos[0]!.estado).toBe('Pendiente_Confirmacion');
    expect(r.pedidos[0]!.formaPago).toBe('efectivo');
    expect(r.respuestas.join('\n')).not.toContain('Calle Inventada');
    expect(hayAviso(r, 'no_entendido', /cambió de dirección/i)).toBe(true);
  });

  it('"me cambié de casa" y después pide: queda por confirmar y "¿lo anotaste?" lo dice', async () => {
    const r = await charla(MIERCOLES, ANA, ['me cambié de casa', 'quiero 2 de 20 para el viernes', '¿lo anotaste?'], historia(ANA));
    expect(r.pedidos).toHaveLength(1);
    expect(r.pedidos[0]!.estado).toBe('Pendiente_Confirmacion');
    expect(r.respuestas[1]).not.toContain('Calle Inventada');
    expect(r.respuestas[2]).toMatch(/revisando/i);
  });

  it('cliente que recibe en dos lugares y no dice dónde: lo confirma una persona', async () => {
    const r = await charla(
      MIERCOLES,
      DANI,
      ['hola', '3 de 20 para el viernes', 'gracias'],
      [
        [DANI, '20L', 40, 'Calle Uno 10|Ñuñoa'],
        [DANI, '20L', 30, 'Av. Dos 200|Las Condes'],
        [DANI, '20L', 20, 'Calle Uno 10|Ñuñoa'],
        [DANI, '20L', 10, 'Av. Dos 200|Las Condes'],
      ],
    );
    expect(r.pedidos).toHaveLength(1);
    expect(r.pedidos[0]!.estado).toBe('Pendiente_Confirmacion');
  });

  it('cliente que recibe en dos lugares y nombra la comuna: se usa esa dirección y se confirma', async () => {
    const r = await charla(
      MIERCOLES,
      DANI,
      ['hola', '3 de 20 para el viernes en Las Condes', 'gracias'],
      [
        [DANI, '20L', 40, 'Calle Uno 10|Ñuñoa'],
        [DANI, '20L', 30, 'Av. Dos 200|Las Condes'],
        [DANI, '20L', 20, 'Calle Uno 10|Ñuñoa'],
        [DANI, '20L', 10, 'Av. Dos 200|Las Condes'],
      ],
    );
    expect(r.pedidos).toHaveLength(1);
    expect(r.pedidos[0]!.direccion).toBe('Av. Dos 200');
    expect(r.pedidos[0]!.comuna).toBe('Las Condes');
    expect(confirmadoSolo(r.pedidos[0]!)).toBe(true);
  });
});

describe('charlas: cliente nuevo', () => {
  it('da nombre y dirección en un mensaje y el edificio después: queda todo anotado y por confirmar', async () => {
    const r = await charla(MIERCOLES, NUEVO, [
      'hola, quiero 3 de 20 para el viernes',
      'soy Juana Inventada, Calle Falsa 742, depto 12, Ñuñoa',
      'Edificio Torre Imaginaria',
    ]);
    expect(r.pedidos).toHaveLength(1);
    const p = r.pedidos[0]!;
    expect(p.nombre).toBe('Juana Inventada');
    expect(p.direccion).toBe('Calle Falsa 742, depto 12');
    expect(p.comuna).toBe('Ñuñoa');
    expect(p.notas).toContain('Torre Imaginaria');
    expect(p.estado).toBe('Pendiente_Confirmacion');
    expect(r.respuestas[2]).toBe('');
  });

  it('"quiero ser cliente" recibe la pregunta de cuántos y termina en un pedido por confirmar', async () => {
    const r = await charla(MIERCOLES, NUEVO, ['quiero ser cliente', '3', 'de 20', 'soy Juana Inventada, Calle Falsa 742, Ñuñoa']);
    expect(r.pedidos).toHaveLength(1);
    expect(soloLineas(r.pedidos[0]!)).toBe('3x20L');
    expect(r.pedidos[0]!.nombre).toBe('Juana Inventada');
    expect(r.pedidos[0]!.direccion).toBe('Calle Falsa 742');
    expect(r.pedidos[0]!.estado).toBe('Pendiente_Confirmacion');
  });

  it('da la dirección por partes: la dirección y la comuna quedan en el pedido', async () => {
    const r = await charla(MIERCOLES, NUEVO, ['hola, quiero 2 de 20 para el viernes', 'Juan Inventado', 'Los Aromos 55', 'Macul']);
    expect(r.pedidos).toHaveLength(1);
    expect(r.pedidos[0]!.direccion).toBe('Los Aromos 55');
    expect(r.pedidos[0]!.comuna).toBe('Macul');
    expect(r.pedidos[0]!.estado).toBe('Pendiente_Confirmacion');
  });

  // F1 (arreglado en D193): el nombre mandado solo se anota y no cuenta como una dirección mal escrita.
  it('F1: el nombre mandado solo antes de la dirección queda en el pedido', async () => {
    const r = await charla(MIERCOLES, NUEVO, ['hola, quiero 2 de 20 para el viernes', 'Juan Inventado', 'Los Aromos 55', 'Macul']);
    expect(r.pedidos[0]!.nombre).toBe('Juan Inventado');
    expect(r.pedidos[0]!.direccion).toBe('Los Aromos 55');
    expect(r.respuestas[1]).not.toMatch(/no alcanc/i);
  });
});

describe('charlas: fechas, feriados y fines de semana', () => {
  it('"lunes 11 de enero" es esa fecha y, por ser lejana, la confirma una persona', async () => {
    const r = await charla(MIERCOLES, ANA, ['hola', '2 de 20 para el lunes 11 de enero', 'gracias'], historia(ANA));
    expect(r.pedidos).toHaveLength(1);
    expect(r.pedidos[0]!.fecha).toBe('2027-01-11');
    expect(r.pedidos[0]!.estado).toBe('Pendiente_Confirmacion');
  });

  it('"martes 11 de enero" no calza: la fecha queda sin confirmar y lo ve una persona', async () => {
    const r = await charla(MIERCOLES, ANA, ['hola', '2 de 20 para el martes 11 de enero', 'gracias'], historia(ANA));
    expect(r.pedidos).toHaveLength(1);
    expect(r.pedidos[0]!.estado).toBe('Pendiente_Confirmacion');
    expect(r.pedidos[0]!.fechaConfirmada).toBeNull();
    expect(r.pedidos[0]!.observaciones).toMatch(/fecha/i);
  });

  it('"3 para el 24" queda para el 24 de noviembre, con su precio, y "¿cuánto es?" da el total', async () => {
    const r = await charla(MIERCOLES, ANA, ['3 para el 24', '¿cuánto es?', 'ok'], historia(ANA));
    expect(r.pedidos).toHaveLength(1);
    expect(r.pedidos[0]!.fecha).toBe('2026-11-24');
    expect(soloLineas(r.pedidos[0]!)).toBe('3x20L');
    expect(r.pedidos[0]!.estado).toBe('Pendiente_Confirmacion');
    expect(r.respuestas[1]).toContain('9.900');
  });

  it('pide para el sábado feriado: se le propone el lunes y lo revisa una persona', async () => {
    const r = await charla(MIERCOLES, ANA, ['¿trabajan el sábado?', '2 de 20 para el sábado', 'gracias'], historia(ANA));
    expect(r.pedidos).toHaveLength(1);
    expect(r.pedidos[0]!.fecha).toBe('2026-11-02');
    expect(r.pedidos[0]!.estado).toBe('Pendiente_Confirmacion');
  });

  it('pide para el domingo: queda para el lunes y lo revisa una persona', async () => {
    const r = await charla(MIERCOLES, ANA, ['hola', '2 de 20 para el domingo', 'gracias'], historia(ANA));
    expect(r.pedidos).toHaveLength(1);
    expect(r.pedidos[0]!.fecha).toBe('2026-11-02');
    expect(r.pedidos[0]!.estado).toBe('Pendiente_Confirmacion');
  });

  it('el 24 de diciembre pide "para mañana" (Navidad): queda para el 26', async () => {
    const r = await charla('2026-12-24T10:00:00-03:00', ANA, ['2 de 20 para mañana', 'ok', 'gracias'], historia(ANA));
    expect(r.pedidos).toHaveLength(1);
    expect(r.pedidos[0]!.fecha).toBe('2026-12-26');
    expect(r.pedidos[0]!.estado).toBe('Pendiente_Confirmacion');
  });
});

describe('charlas: indicaciones después de pedir', () => {
  it('"el timbre está malo" va a las notas del repartidor y el pedido sigue confirmado', async () => {
    const r = await charla(MIERCOLES, ANA, ['2 de 20 para el viernes', 'el timbre está malo, golpeen fuerte', 'gracias'], historia(ANA));
    expect(r.pedidos).toHaveLength(1);
    expect(r.pedidos[0]!.notas).toMatch(/timbre/i);
    expect(confirmadoSolo(r.pedidos[0]!)).toBe(true);
  });

  it('"déjalos en conserjería" va a las notas y "¿cuánto es?" da el total', async () => {
    const r = await charla(
      MIERCOLES,
      ANA,
      ['3 de 20 para el viernes', 'no voy a estar, déjalos en conserjería', '¿cuánto es?'],
      historia(ANA),
    );
    expect(r.pedidos).toHaveLength(1);
    expect(r.pedidos[0]!.notas).toMatch(/conserjer/i);
    expect(r.respuestas[2]).toContain('9.900');
  });

  it('pedido para hoy antes de las 9 con una indicación: notas anotadas y aviso para hoy', async () => {
    const r = await charla(MIERCOLES_8, ANA, ['2 de 20 para hoy', 'el timbre está malo, golpeen fuerte', 'gracias'], historia(ANA));
    expect(r.pedidos).toHaveLength(1);
    expect(r.pedidos[0]!.fecha).toBe('2026-10-28');
    expect(r.pedidos[0]!.estado).toBe('Pendiente_Confirmacion');
    expect(r.pedidos[0]!.notas).toMatch(/timbre/i);
    expect(hayAviso(r, 'escalamiento', /entrega de hoy/i)).toBe(true);
  });
});

describe('charlas: reclamos, pagos y cancelaciones', () => {
  it('reclamo en medio de un pedido: el pedido sigue confirmado y el reclamo llega al equipo', async () => {
    const r = await charla(
      MIERCOLES,
      ANA,
      ['2 de 20 para el viernes', 'oye, el bidón de la vez pasada venía con mal olor', 'gracias'],
      historia(ANA),
    );
    expect(r.pedidos).toHaveLength(1);
    expect(confirmadoSolo(r.pedidos[0]!)).toBe(true);
    expect(tiposDeAviso(r)).toContain('reclamo');
    expect(r.respuestas[2]).toBe('');
  });

  it('"no me ha llegado" es un reclamo, y el pedido que hace después se anota igual', async () => {
    const r = await charla(
      MIERCOLES,
      ANA,
      ['no me ha llegado el pedido', 'bueno, mándame 2 de 20 para el viernes', 'gracias'],
      historia(ANA),
    );
    expect(tiposDeAviso(r)).toContain('reclamo');
    expect(r.pedidos).toHaveLength(1);
    expect(soloLineas(r.pedidos[0]!)).toBe('2x20L');
    expect(confirmadoSolo(r.pedidos[0]!)).toBe(true);
  });

  it('"te transfiero" anota la forma de pago y "ya te transferí" deja el aviso de pago', async () => {
    const r = await charla(MIERCOLES, ANA, ['2 de 20 para el viernes', 'te transfiero', 'listo, ya te transferí'], historia(ANA));
    expect(r.pedidos).toHaveLength(1);
    expect(r.pedidos[0]!.formaPago).toBe('transferencia');
    expect(hayAviso(r, 'pago', /pagó o transfirió/i)).toBe(true);
  });

  it('un minimarket paga mayorista, se confirma solo y anota la transferencia', async () => {
    const r = await charla(
      MIERCOLES,
      MINIMARKET,
      ['10 de 20 para el viernes', '¿cuánto es?', 'transferencia'],
      historia(MINIMARKET, '20L', 'Av. Supuesta 900|Macul'),
    );
    expect(r.pedidos).toHaveLength(1);
    expect(r.pedidos[0]!.lineas[0]!.precioUnitario).toBe(1250);
    expect(r.pedidos[0]!.total).toBe(12500);
    expect(confirmadoSolo(r.pedidos[0]!)).toBe(true);
    expect(r.respuestas[1]).toContain('12.500');
    expect(r.pedidos[0]!.formaPago).toBe('transferencia');
  });

  it('una empresa no se confirma sola ni recibe un total', async () => {
    const r = await charla(
      MIERCOLES,
      EMPRESA,
      ['20 de 20 para el viernes', '¿cuánto es?', 'ok'],
      historia(EMPRESA, '20L', 'Av. Simulada 1000|Las Condes'),
    );
    expect(r.pedidos).toHaveLength(1);
    expect(r.pedidos[0]!.estado).toBe('Pendiente_Confirmacion');
    expect(r.respuestas[1]).not.toContain('55.000');
  });

  it('"quiero cancelar mi pedido" lo gestiona una persona: el pedido no se cancela solo', async () => {
    const r = await charla(MIERCOLES, ANA, ['2 de 20 para el viernes', 'quiero cancelar mi pedido', 'ya no lo necesito'], historia(ANA));
    // No se cancela solo: vuelve a "Por confirmar" (D192) para que una persona decida.
    expect(r.pedidos).toHaveLength(1);
    expect(r.pedidos[0]!.estado).toBe('Pendiente_Confirmacion');
    expect(hayAviso(r, 'escalamiento', /cancelar/i)).toBe(true);
  });

  // F4 (arreglado en D192): "mejor cancélalo" entra al camino de cancelar.
  it('F4: "mejor cancélalo" entra al camino de cancelar', async () => {
    const r = await charla(MIERCOLES, ANA, ['2 de 20 para el viernes', 'mejor cancélalo', 'gracias'], historia(ANA));
    expect(hayAviso(r, 'escalamiento', /cancelar/i)).toBe(true);
  });
});

// Lo que mostró la ronda de 30 charlas de la auditoría (D198): la semana de Navidad, con el 25 en la hoja FERIADOS.
describe('charlas de la auditoría (D198)', () => {
  const LUNES = '2026-12-21T19:00:00Z'; // 16:00 en Santiago
  const deAna = (...turnos: string[]) => charla(LUNES, ANA, turnos, historia(ANA));

  it.each(['ya perdona, si los quiero', 'no, no lo canceles', 'mejor déjalo igual'])(
    'cancela y se arrepiente ("%s"): no se sigue con la cancelación',
    async (arrepentido) => {
      const r = await deAna('2 de 20 para mañana', 'cancela', arrepentido);
      expect(r.respuestas[2]).not.toMatch(/tu cancelación/);
      expect(r.respuestas[2]).toMatch(/no cancelamos/i);
      expect(hayAviso(r, 'escalamiento', /se arrepintió/i)).toBe(true);
      expect(r.pedidos).toHaveLength(1);
    },
  );

  it('"cancela" y el motivo de siempre sigue llegando como motivo', async () => {
    const r = await deAna('2 de 20 para mañana', 'cancela', 'ya no los quiero, compré en el súper');
    expect(hayAviso(r, 'escalamiento', /por qué quiere cancelar/)).toBe(true);
  });

  it.each([
    ['2 para mañana pero después de las 3 porque trabajo', 'después de las 3'],
    ['3 para mañana en la tarde', 'en la tarde'],
    ['2 para el miércoles porque el martes no estoy', null],
  ])('"%s" se anota', async (texto, hora) => {
    const r = await deAna(texto);
    expect(r.pedidos).toHaveLength(1);
    expect(r.pedidos[0]!.lineas[0]!.tipo).toBe('20L');
    // Con una hora pedida lo confirma una persona: el despacho es durante el día.
    if (hora) {
      expect(r.pedidos[0]!.estado).toBe('Pendiente_Confirmacion');
      expect(r.pedidos[0]!.notas).toContain(hora);
    }
  });

  it.each(['van a repartir el 24?', 'reparten el 24?', 'trabajan el jueves?', 'van a repartir para nochebuena?'])(
    '"%s": sí, ese día se reparte',
    async (texto) => {
      const r = await deAna(texto);
      expect(r.respuestas[0]).toContain('jueves 24 de diciembre');
      expect(r.respuestas[0]).toMatch(/Sí/);
      expect(r.avisos).toHaveLength(0);
    },
  );

  it.each(['trabajan el 25?', 'atienden el viernes?', 'van a repartir en navidad?'])('"%s": es feriado y lo dice', async (texto) => {
    const r = await deAna(texto);
    expect(r.respuestas[0]).toMatch(/El viernes 25 de diciembre es feriado/);
    expect(r.respuestas[0]).toContain('sábado 26 de diciembre');
    expect(r.avisos).toHaveLength(0);
  });

  it('"¿reparten el domingo?" dice que los domingos no', async () => {
    const r = await deAna('reparten el domingo?');
    expect(r.respuestas[0]).toMatch(/domingos no/);
  });

  it('"¿cuánto vale el primero si no tengo envase?" no muestra solo el precio de la recarga', async () => {
    const r = await charla(LUNES, NUEVO, ['cuánto vale el primero si no tengo envase?']);
    expect(r.respuestas[0]).toMatch(/carga inicial/);
    expect(r.respuestas[0]).not.toContain('4.500');
    expect(hayAviso(r, 'envases', /carga inicial/)).toBe(true);
  });

  it.each(['el agua tiene gusto raro', 'el agua salió mala', 'no tocaron el timbre'])('"%s" es un reclamo', async (texto) => {
    const r = await deAna(texto);
    expect(r.avisos.map((a) => a.tipo)).toEqual(['reclamo']);
  });

  it('"¿para hoy se puede?" después de pedir no vuelve a preguntar cuántos', async () => {
    const r = await deAna('2 de 20 para mañana', 'para hoy se puede?');
    expect(r.respuestas[1]).not.toMatch(/¿Cuántos bidones/);
    expect(r.respuestas[1]).toMatch(/Tu pedido (?:sigue|está) anotado para el martes 22 de diciembre/);
    expect(r.pedidos).toHaveLength(1);
  });

  it('"me llamo Pedro" después de dar la dirección queda en el pedido', async () => {
    const r = await charla(LUNES, NUEVO, ['quiero 1 de 20 para probar', 'calle ficticia 55 Macul', 'me llamo Pedro Ficticio']);
    expect(r.pedidos[0]!.nombre).toBe('Pedro Ficticio');
    expect(r.avisos.some((a) => a.tipo === 'no_entendido')).toBe(false);
  });

  it.each([
    ['una docena de 20', 12],
    ['media docena de 20 para mañana', 6],
    ['me mandas dos docenas de 20', 24],
  ])('"%s" son %i', async (texto, cantidad) => {
    const r = await deAna(texto);
    expect(r.pedidos[0]!.lineas).toMatchObject([{ tipo: '20L', cantidad }]);
  });

  it.each(['borren mi número por favor', 'quiero que eliminen mis datos', 'no me escriban más'])(
    '"%s": el aviso dice que pide borrar sus datos',
    async (texto) => {
      const r = await deAna(texto);
      expect(hayAviso(r, 'escalamiento', /borr/i)).toBe(true);
    },
  );

  it.each(['quiero que me traigan 3 todos los miércoles', '3 de 20 todos los miércoles', 'quiero 2 de 20 cada 15 días'])(
    '"%s": es un pedido que se repite y lo ve una persona',
    async (texto) => {
      const r = await deAna(texto);
      expect(r.pedidos.some((p) => p.confirmadoPor === 'bot')).toBe(false);
      expect([...r.avisos.map((a) => a.resumen), ...r.pedidos.map((p) => p.observaciones)].join(' ')).toMatch(/se repita/);
    },
  );

  it.each(['feliz navidad para todo el equipo!', 'que pasen una linda navidad', 'feliz año a todos, igualmente'])(
    '"%s" no gasta una respuesta ni deja un aviso',
    async (texto) => {
      const r = await deAna(texto);
      expect(r.respuestas[0]).toBe('');
      expect(r.avisos).toHaveLength(0);
    },
  );
});

// Revisión de la fila 36 de PRUEBAS.md (D200): con el tamaño de siempre (D176) el bot anota de 20 e invita a escribir si es
// otro; "de a 12" es esa respuesta, no un mensaje que no se entiende.
describe('corrige el tamaño de siempre (D200)', () => {
  it.each(['de a 12', 'no, de 12', 'los de 12 litros'])('"%s" después de anotar de 20 vuelve a revisión', async (tamano) => {
    const r = await charla('2026-12-21T19:00:00Z', ANA, ['quiero 3 bidones para mañana', tamano], historia(ANA));
    expect(r.respuestas[0]).toMatch(/como siempre/);
    expect(r.pedidos).toHaveLength(1);
    expect(r.pedidos[0]!.estado).toBe('Pendiente_Confirmacion');
    expect(hayAviso(r, 'escalamiento', /cambiar/)).toBe(true);
    expect(r.avisos.some((a) => a.tipo === 'no_entendido')).toBe(false);
  });

  it('un tamaño suelto sin pedido vivo sigue el camino de siempre', async () => {
    const r = await charla('2026-12-21T19:00:00Z', ANA, ['de 12'], historia(ANA));
    expect(r.pedidos).toHaveLength(0);
  });
});
