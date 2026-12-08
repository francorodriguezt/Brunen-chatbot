import { describe, expect, it } from 'vitest';
import type { BusquedaCliente, Cliente } from '../src/clientes';
import { MemoriaConversaciones } from '../src/conversacion';
import { proponerEntrega } from '../src/entrega';
import { atenderTexto, type Puertos } from '../src/flujo';
import { interpretar, type Interpretacion } from '../src/interprete';
import { POLITICAS, type Decision } from '../src/motor';
import { TABLA_PRECIOS } from '../src/precios';
import type { TablaPrecios } from '../src/preciosHoja';
import { FERIADOS_2026_2027, crearBaseSqlite } from './ayudas';

/**
 * Mensajes armados al azar con jerga chilena, faltas, emojis y basura (semilla fija: si algo falla, se repite igual).
 * No busca que el bot entienda todo: busca que NUNCA falle por dentro, nunca deje un texto roto y nunca confirme solo
 * algo que no es seguro. Todo es ficticio.
 */

/** Generador con semilla (mulberry32): el mismo número da siempre la misma secuencia. */
function azar(semilla: number): () => number {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CANTIDADES = [
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '8',
  '10',
  '12',
  '15',
  '20',
  '25',
  '50',
  '100',
  '0',
  '00',
  '007',
  '99999',
  'dos',
  'tres',
  'cuatro',
  'cinco',
  'seis',
  'diez',
  'un',
  'una',
  'medio',
  '-3',
  '2.5',
  '2,5',
  '1e3',
  '⁵',
  '٣',
];
const PRODUCTOS = [
  'de 20',
  'de 12',
  'de 10',
  'bidones',
  'bidon',
  'bidones de 20 litros',
  'bidón de 12 lts',
  'botellones',
  'botellón',
  'recargas',
  'recarga',
  '20L',
  '20 L',
  '12lts',
  '10 litros',
  'grandes',
  'pequeños',
  'chicos',
  'de los grandes',
  'envases',
  'aguas',
  'agua',
];
const VERBOS = [
  'quiero',
  'quisiera',
  'necesito',
  'necesitamos',
  'mándame',
  'mandame',
  'me trae',
  'me traes',
  'me puede traer',
  'pásame',
  'tráeme',
  'anótame',
  'ponme',
  'dame',
  'envíame',
  'encargo',
  'pido',
  'hola',
  'buenas tardes',
  'buenos días',
  'buen día',
  'estimados',
  'oye',
  'disculpa',
  'porfa',
  'porfis',
  'por favor',
  'gracias',
  'po',
  'altiro',
  'al tiro',
  'cachai',
  'weno',
  'bacán',
  'ya',
  'dale',
  'ok',
  'listo',
  'sip',
  'siii',
  'nop',
  'no',
];
const CUANDO = [
  'hoy',
  'mañana',
  'pasado mañana',
  'el lunes',
  'el martes',
  'el miércoles',
  'el jueves',
  'el viernes',
  'el sábado',
  'el domingo',
  'para el lunes',
  'para hoy',
  'para mañana',
  'esta semana',
  'la próxima semana',
  'antes de las 12',
  'después de las 3',
  'en la tarde',
  'en la mañana',
  'el 25 de diciembre',
  'el 15',
  'el 31/12',
  'en 3 días',
  'cuando puedan',
  'lo antes posible',
  'urgente',
];
const LUGARES = [
  'para la oficina',
  'para mi casa',
  'para el local',
  'para la bodega',
  'a Macul',
  'en Providencia',
  'Las Condes',
  'Ñuñoa',
  'Pudahuel',
  'Maipú',
  'Puente Alto',
  'Vitacura',
  'La Reina',
  'Peñalolén',
  'San Joaquín',
  'Santiago Centro',
  'Recoleta',
  'Huechuraba',
  'Lo Barnechea',
  'Av. Irarrázaval 2345 depto 12',
  'Calle Falsa 123',
  'en la conserjería',
  'con el conserje',
  'Pedro de Valdivia 100, Ñuñoa',
];
const OTRAS = [
  'lo de siempre',
  'lo mismo de siempre',
  'igual que la otra vez',
  'lo mismo',
  'cuánto sale',
  'cuánto es',
  'cuánto cuesta el de 20',
  'a qué precio',
  'cuándo llega',
  'a qué hora llegan',
  'tienen despacho',
  'hacen despacho a Maipú',
  'cuál es el horario',
  'hasta qué hora',
  'trabajan el domingo',
  'hay mínimo',
  'cómo pago',
  'pago con tarjeta',
  'transfiero',
  'ya transferí',
  'pago en efectivo',
  'efectivo',
  'transferencia',
  'te pago al recibir',
  'mi comprobante',
  'tengo 3 vacíos',
  'dejé los vacíos en conserjería',
  'no tengo envases',
  'soy cliente nuevo',
  'quiero ser cliente',
  'somos una empresa',
  'plan mensual',
  'necesito factura',
  'boleta por favor',
  'un reclamo',
  'el bidón venía con poca agua',
  'llegó menos de lo pedido',
  'no me llegó',
  'cancelar el pedido',
  'mejor cancela',
  'quiero cambiar el pedido',
  'agrega 2 más',
  'mejor que sean 3',
  'me cambié de casa',
  'nueva dirección',
  'soy proveedor',
  'me llamo Ana',
  'mi nombre es Pedro',
  '👍',
  '🙏',
  '💧',
  '😊',
  '😡',
  '❤️',
  'gracias, saludos',
  'ok gracias',
  'chao',
  'nada',
  'jajaja',
  '?',
  '!!',
  '...',
  '😀😀😀',
];
const BASURA = [
  '',
  ' ',
  '\n',
  '\t',
  '\u0000',
  '​',
  '‮',
  'undefined',
  'null',
  'NaN',
  '[object Object]',
  '<script>alert(1)</script>',
  "'; DROP TABLE pedidos;--",
  '{{7*7}}',
  '${7*7}',
  '%s%s%s',
  'a'.repeat(300),
  '😀'.repeat(50),
  '\\',
  '"',
  '`',
  '\r\n',
];
const SEPARADORES = [' ', ' ', ' ', ', ', '\n', ' y ', '. ', ' - ', '  '];

function mensaje(r: () => number): string {
  const elegir = <T>(lista: readonly T[]): T => lista[Math.floor(r() * lista.length)] as T;
  const partes: string[] = [];
  const cuantas = 1 + Math.floor(r() * 7);
  for (let i = 0; i < cuantas; i++) {
    const n = r();
    if (n < 0.2) partes.push(`${elegir(CANTIDADES)} ${elegir(PRODUCTOS)}`);
    else if (n < 0.4) partes.push(elegir(VERBOS));
    else if (n < 0.52) partes.push(elegir(CUANDO));
    else if (n < 0.64) partes.push(elegir(LUGARES));
    else if (n < 0.94) partes.push(elegir(OTRAS));
    else partes.push(elegir(BASURA));
  }
  let texto = partes[0] ?? '';
  for (const parte of partes.slice(1)) texto += elegir(SEPARADORES) + parte;
  // A veces todo en mayúsculas o sin tildes, como escriben desde el celular.
  const forma = r();
  if (forma < 0.1) return texto.toUpperCase();
  if (forma < 0.25) return texto.normalize('NFD').replace(/\p{M}/gu, '');
  return texto;
}

/**
 * Un pedido claro y corto ("necesito 3 de 20 para el viernes"): sin ellos casi ningún mensaje al azar se confirma solo y la
 * revisión de lo que sí se confirma quedaría vacía.
 */
function pedidoClaro(r: () => number): string {
  const elegir = <T>(lista: readonly T[]): T => lista[Math.floor(r() * lista.length)] as T;
  const cantidad = elegir(['1', '2', '3', '4', '5', '6', '10', '15', '20', '21', '25', 'dos', 'tres', 'cuatro', 'un']);
  const producto = elegir(['de 20', 'de 20', 'bidones de 20', 'de 12', 'de 10', 'recargas de 20', 'bidones de 12 litros']);
  const cuando = elegir(['', '', 'para el viernes', 'para mañana', 'el lunes', 'para hoy', 'para el domingo', 'para el 8 de diciembre']);
  const extra = elegir(['', '', '', 'por favor', 'gracias', 'pago en efectivo', 'pago por transferencia', 'para la oficina']);
  return [elegir(['quiero', 'necesito', 'mándame', 'me traes', 'hola, quiero', 'buenas, necesito']), cantidad, producto, cuando, extra]
    .filter(Boolean)
    .join(' ');
}

const INTENCIONES = new Set([
  'pedido',
  'repetir_pedido',
  'pregunta',
  'reclamo',
  'factura',
  'proveedor',
  'pago',
  'envases',
  'cambio',
  'saludo',
  'cierre',
  'desconocido',
]);
const TIPOS = new Set(['20L', '12L', '10L', 'no_especificado']);
const ACCIONES = new Set(['escalar', 'preguntar_tipo', 'preguntar_cantidad', 'preguntar_pedido']);

function revisarInterpretacion(texto: string, i: Interpretacion): void {
  expect(INTENCIONES.has(i.intencion), `intención ${i.intencion} de ${JSON.stringify(texto)}`).toBe(true);
  for (const item of i.items) {
    expect(TIPOS.has(item.tipo), `tipo ${item.tipo} de ${JSON.stringify(texto)}`).toBe(true);
    if (item.cantidad !== null) {
      expect(Number.isSafeInteger(item.cantidad) && item.cantidad >= 1, `cantidad ${item.cantidad} de ${JSON.stringify(texto)}`).toBe(true);
    }
  }
  if (i.accion !== undefined) expect(ACCIONES.has(i.accion), `acción ${i.accion} de ${JSON.stringify(texto)}`).toBe(true);
  // Debe poder guardarse y volver a leerse como JSON sin perder nada (va a la memoria del bot y a la IA de respaldo).
  expect(JSON.parse(JSON.stringify(i)), JSON.stringify(texto)).toEqual(i);
}

describe('el intérprete con mensajes al azar', () => {
  // Solo no es lento (unos 2 s), pero junto a las otras pruebas, en una máquina cargada, pasa del tope de 5 s: de ahí el plazo largo.
  it('nunca lanza un error y siempre devuelve algo válido (10.000 mensajes)', { timeout: 60_000 }, () => {
    const r = azar(20261208);
    for (let n = 0; n < 10000; n++) {
      const texto = mensaje(r);
      revisarInterpretacion(texto, interpretar(texto));
    }
  });

  it('es determinista: el mismo mensaje da siempre lo mismo', { timeout: 60_000 }, () => {
    const r = azar(7);
    for (let n = 0; n < 2000; n++) {
      const texto = mensaje(r);
      expect(interpretar(texto)).toEqual(interpretar(texto));
    }
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// El flujo completo, con la memoria del bot en una base SQLite real, conversando varios mensajes seguidos.

const ANA: Cliente = {
  telefono: '56911111111',
  nombre: 'Ana Prueba',
  direccion: 'Calle Falsa 123',
  comuna: 'Ñuñoa',
  tipo: 'normal',
  precioEspecial20L: null,
  envasesPendientes: 0,
  avisoHora: false,
  credito: '',
  notas: '',
  estado: 'activo',
  avisos: [],
};
const PRECIOS: TablaPrecios = { tabla: TABLA_PRECIOS, origen: 'hoja', problemas: [] };
const SERVICIO = { reducido: false, mensajeExcepcion: '', confirmarSolo: true, datosDeTransferencia: 'Banco Prueba\nCuenta 000000' };

// Un día de cada tipo: antes y después del corte de las 9:00, sábado, domingo, noche, feriado (8 de diciembre) y un lunes antes del feriado.
const MOMENTOS = [
  '2026-10-28T08:30:00-03:00',
  '2026-10-28T10:00:00-03:00',
  '2026-10-30T20:00:00-03:00',
  '2026-10-31T11:00:00-03:00',
  '2026-11-01T11:00:00-03:00',
  '2026-12-07T10:00:00-03:00',
  '2026-12-08T09:30:00-03:00',
  '2026-12-24T08:00:00-03:00',
].map((s) => new Date(s));

/** El precio de cada línea de un cliente normal, escrito a mano desde el documento de conocimiento (no desde el código). */
function precioEsperado(tipo: string, cantidad: number): number {
  if (tipo === '20L') return cantidad === 1 ? 4500 : cantidad <= 3 ? 3300 : 2750;
  if (tipo === '12L') return cantidad === 1 ? 2500 : 2400;
  return 2200; // 10L
}

function fechaLocal(d: Date): string {
  const p = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Santiago',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d);
  return `${p.find((x) => x.type === 'year')?.value}-${p.find((x) => x.type === 'month')?.value}-${p.find((x) => x.type === 'day')?.value}`;
}

interface Situacion {
  nombre: string;
  cliente: BusquedaCliente;
  /** Solo un cliente normal, conocido y sin avisos puede recibir un "confirmado" del bot. */
  puedeConfirmarSolo: boolean;
  /** Un cliente bloqueado no recibe pedidos. */
  sinPedidos?: boolean;
}

const SITUACIONES: Situacion[] = [
  { nombre: 'cliente con ficha', cliente: { estado: 'encontrado', cliente: ANA }, puedeConfirmarSolo: true },
  { nombre: 'cliente nuevo', cliente: { estado: 'nuevo' }, puedeConfirmarSolo: false },
  { nombre: 'hoja de clientes caída', cliente: { estado: 'no_disponible' }, puedeConfirmarSolo: false },
  { nombre: 'empresa', cliente: { estado: 'encontrado', cliente: { ...ANA, tipo: 'empresa' } }, puedeConfirmarSolo: false },
  {
    nombre: 'cliente con aviso en la ficha',
    cliente: { estado: 'encontrado', cliente: { ...ANA, avisos: ['Precio especial sin definir'] } },
    puedeConfirmarSolo: false,
  },
  {
    nombre: 'cliente bloqueado',
    cliente: { estado: 'encontrado', cliente: { ...ANA, estado: 'bloqueado' } },
    puedeConfirmarSolo: false,
    sinPedidos: true,
  },
];

function revisarDecision(texto: string, ahora: Date, d: Decision, s: Situacion): void {
  const donde = `${s.nombre} · ${ahora.toISOString()} · ${JSON.stringify(texto)}`;
  // 1. El flujo no se cayó por dentro (si no, el cliente recibe la respuesta genérica y el equipo un aviso de error).
  expect(d.alerta?.tipo, donde).not.toBe('error');
  // 2. Nunca un texto roto ni vacío.
  if (d.respuesta !== null) {
    expect(d.respuesta.trim().length, donde).toBeGreaterThan(0);
    expect(d.respuesta.length, donde).toBeLessThan(2000);
    // Si el cliente escribió "undefined" o "[object Object]", el bot puede repetirlo (por ejemplo en una dirección); lo que no puede
    // es inventarlo él.
    for (const roto of ['undefined', 'NaN', 'null', '[object Object]']) {
      if (!texto.toLowerCase().includes(roto.toLowerCase()))
        expect(d.respuesta.toLowerCase(), `${roto}: ${donde}`).not.toContain(roto.toLowerCase());
    }
  }
  const pedido = d.pedido;
  if (s.sinPedidos) expect(pedido, donde).toBeUndefined();
  if (!pedido) return;
  // 3. Un pedido anotado es coherente.
  expect(pedido.telefono, donde).toBe(ANA.telefono);
  expect(pedido.lineas.length, donde).toBeGreaterThan(0);
  for (const linea of pedido.lineas) {
    expect(Number.isSafeInteger(linea.cantidad) && linea.cantidad >= 1, donde).toBe(true);
    if (linea.subtotal !== null) expect(linea.subtotal, donde).toBe((linea.precioUnitario ?? 0) * linea.cantidad);
  }
  // La fecha de entrega es un día de despacho: de lunes a sábado, sin feriados, y no en el pasado.
  expect(pedido.fechaEntrega, donde).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(new Date(`${pedido.fechaEntrega}T12:00:00Z`).getUTCDay(), donde).not.toBe(0);
  expect(FERIADOS_2026_2027.has(pedido.fechaEntrega), donde).toBe(false);
  expect(pedido.fechaEntrega >= fechaLocal(ahora), donde).toBe(true);
  // 4. Si el bot dijo "confirmado", todo era seguro.
  if (pedido.confirmarSolo) {
    expect(s.puedeConfirmarSolo, `confirmó solo a: ${donde}`).toBe(true);
    // Solo el aviso informativo de que entró un pedido: ningún motivo de revisión.
    expect(d.alerta?.tipo ?? 'pedido', donde).toBe('pedido');
    expect(d.alerta?.motivos ?? [], donde).toEqual([]);
    for (const linea of pedido.lineas) {
      expect(linea.cantidad, donde).toBeLessThanOrEqual(POLITICAS.cantidadInusual);
      expect(linea.precioUnitario, `precio de ${linea.cantidad} de ${linea.tipo}: ${donde}`).toBe(
        precioEsperado(linea.tipo, linea.cantidad),
      );
    }
    expect(d.respuestaSiNoSeConfirma, donde).toBeTypeOf('string');
  }
  // 5. Si no se confirma solo, la respuesta nunca dice "confirmado" del pedido.
  if (!pedido.confirmarSolo && d.respuesta) expect(d.respuesta, donde).not.toContain('quedó confirmado');
}

describe('el flujo completo con mensajes al azar', () => {
  it.each(SITUACIONES)('$nombre: nunca falla, nunca deja un texto roto y nunca confirma de más', { timeout: 60_000 }, async (situacion) => {
    const db = crearBaseSqlite();
    const memoria = new MemoriaConversaciones(db);
    const r = azar(1000 + SITUACIONES.indexOf(situacion));
    let n = 0;
    let confirmados = 0;
    for (let i = 0; i < 600; i++) {
      const ahora = MOMENTOS[Math.floor(r() * MOMENTOS.length)] as Date;
      const texto = r() < 0.4 ? pedidoClaro(r) : mensaje(r);
      const puertos: Puertos = {
        memoria,
        buscarCliente: async () => situacion.cliente,
        cargarPrecios: async () => PRECIOS,
        proponerEntrega: (solicitada) => proponerEntrega({}, ahora, { cargar: async () => FERIADOS_2026_2027, solicitada }),
        servicio: async () => SERVICIO,
        interpretar: async (t) => ({ interpretacion: interpretar(t), conIa: false }),
      };
      const { decision } = await atenderTexto({ texto, telefono: ANA.telefono, wamid: `wamid.R${++n}`, ahora }, puertos);
      revisarDecision(texto, ahora, decision, situacion);
      if (decision.pedido?.confirmarSolo) confirmados++;
    }
    // Para que la revisión de lo confirmado no sea vacía: el cliente con ficha tiene que haber recibido varios "confirmado".
    if (situacion.puedeConfirmarSolo) expect(confirmados).toBeGreaterThanOrEqual(20);
    else expect(confirmados).toBe(0);
  });
});
