/**
 * Pedidos y avisos en D1 (migrations/0004_pedidos_y_avisos.sql). Lo usan el bot, que escribe lo que decide
 * el motor (`motor.ts`), y el panel, que muestra, confirma y cambia (D32).
 *
 * Reglas que protegen al negocio:
 *  - Anotar es idempotente: un reintento de Meta no duplica el pedido ni el aviso.
 *  - Un pedido sin precio completo no se puede confirmar: la operadora lo completa con "cambiar" y recién ahí confirma.
 *  - Un pedido no salta de estado como sea (una entrega no se "des-entrega"), y cambiar el estado compara el
 *    estado que se vio, para que dos personas no se pisen.
 *  - Todo cambio queda en el historial con quién lo hizo.
 */

import { TIPOS_DE_AVISO_DE_PEDIDO, type Alerta, type TipoAlerta } from './alertas';
import type { BaseDatos } from './almacen';
import { fechaHoraLocal, sumarDias } from './despacho';
import { sinComunaAlFinal } from './identidad';
import type { EntregaParaContar } from './estadisticas';
import {
  AVISO_DE_MUDANZA,
  type CompletarPedido,
  type HorarioDeRecepcion,
  type DatosPrevios,
  type LineaPedido,
  type PedidoARegistrar,
} from './pedidos';
import type { ItemPedido, TipoBidon } from './precios';

export type EstadoDePedido = 'Pendiente_Confirmacion' | 'Fuera_de_zona' | 'Confirmado' | 'En_Ruta' | 'Entregado' | 'Cancelado';

export const ESTADOS_DE_PEDIDO: readonly EstadoDePedido[] = [
  'Pendiente_Confirmacion',
  'Fuera_de_zona',
  'Confirmado',
  'En_Ruta',
  'Entregado',
  'Cancelado',
];

/** A qué estados se puede pasar desde cada uno. "Cancelado" se puede reabrir por si fue un error. */
const TRANSICIONES: Readonly<Record<EstadoDePedido, readonly EstadoDePedido[]>> = {
  Pendiente_Confirmacion: ['Confirmado', 'Cancelado'],
  Fuera_de_zona: ['Pendiente_Confirmacion', 'Confirmado', 'Cancelado'],
  // Volver a como estaba (por confirmar o fuera de zona) es el "Deshacer" del panel (D70): se confirmó el que no era.
  Confirmado: ['En_Ruta', 'Entregado', 'Cancelado', 'Pendiente_Confirmacion', 'Fuera_de_zona'],
  En_Ruta: ['Entregado', 'Cancelado'],
  Entregado: [],
  Cancelado: ['Pendiente_Confirmacion'],
};

export interface PedidoGuardado {
  id: string;
  creadoEn: number;
  telefono: string;
  nombre: string;
  comuna: string;
  direccion: string;
  fechaEntrega: string;
  fechaConfirmada: string | null;
  estado: EstadoDePedido;
  lineas: LineaPedido[];
  total: number | null;
  notasRepartidor: string;
  envasesARetirar: number;
  observaciones: string;
  confirmadoPor: string | null;
  actualizadoEn: number;
  /** Lo que escribió el cliente, tomado del aviso del pedido (vacío si ya pasaron 90 días o no hubo texto). */
  mensajeCliente: string;
  /** Vacío = todavía no se sabe. Valores posibles en `OPCIONES_DE_PEDIDO`. */
  formaPago: FormaDePago | '';
  estadoPago: EstadoDePago;
  documento: Documento | '';
  numeroDocumento: string;
  tipoCliente: TipoDeCliente | '';
  /** El tipo que dice la ficha de ese teléfono (D159): si ya lo tiene, la tarjeta no lo pregunta. */
  tipoDeFicha: TipoDeCliente | '';
  /** Posición de la parada en la ruta publicada de su día (fase C, D63); null = sin publicar. */
  ordenRuta: number | null;
  /** Lo pagado (informado o verificado) y lo verificado, en pesos (D107). Sin pagos anotados, 0. */
  montoPagado: number;
  montoVerificado: number;
  /** Cuándo mandó el repartidor la foto de la entrega (D199); null = sin foto. */
  fotoEntregaEn?: number | null;
  /** Su horario de recepción (D185). Solo lo trae la lista de un día, y solo para quien tiene uno en su ficha. */
  recibe?: HorarioDeRecepcion;
}

/**
 * Lo que el Excel de control de pedidos guarda y antes no estaba en la base (D52). Listas cerradas, sacadas de los
 * valores que de verdad aparecen en el Excel: allí la forma de pago se escribía de 16 maneras distintas.
 */
export const OPCIONES_DE_PEDIDO = {
  formaPago: ['transferencia', 'efectivo', 'redcompra', 'webpay', 'plan', 'otro'],
  // Los que una persona puede elegir a mano. "abonado" e "informado" los pone el sistema al sumar los pagos (D107).
  estadoPago: ['pendiente', 'pagado'],
  documento: ['boleta', 'factura'],
  tipoCliente: ['hogar', 'minimarket', 'empresa'],
} as const;
export type FormaDePago = (typeof OPCIONES_DE_PEDIDO.formaPago)[number];
export type EstadoDePago = (typeof OPCIONES_DE_PEDIDO.estadoPago)[number] | 'abonado' | 'informado';
export type Documento = (typeof OPCIONES_DE_PEDIDO.documento)[number];
export type TipoDeCliente = (typeof OPCIONES_DE_PEDIDO.tipoCliente)[number];

/** Datos de pago y documento de un pedido; todos opcionales al cambiar o al anotar. */
export interface DatosDePago {
  formaPago?: FormaDePago | '';
  estadoPago?: EstadoDePago;
  documento?: Documento | '';
  numeroDocumento?: string;
  tipoCliente?: TipoDeCliente | '';
}

const DE_LA_LISTA = (lista: readonly string[], valor: unknown, vacioPermitido = true): boolean =>
  typeof valor === 'string' && ((vacioPermitido && valor === '') || lista.includes(valor));

/** null si algún valor no está en su lista o el número de documento es raro. */
function datosDePagoValidos(d: DatosDePago): boolean {
  if (d.formaPago !== undefined && !DE_LA_LISTA(OPCIONES_DE_PEDIDO.formaPago, d.formaPago)) return false;
  if (d.estadoPago !== undefined && !DE_LA_LISTA(OPCIONES_DE_PEDIDO.estadoPago, d.estadoPago, false)) return false;
  if (d.documento !== undefined && !DE_LA_LISTA(OPCIONES_DE_PEDIDO.documento, d.documento)) return false;
  if (d.tipoCliente !== undefined && !DE_LA_LISTA(OPCIONES_DE_PEDIDO.tipoCliente, d.tipoCliente)) return false;
  if (d.numeroDocumento !== undefined && (typeof d.numeroDocumento !== 'string' || !/^[0-9A-Za-z -]{0,20}$/.test(d.numeroDocumento.trim())))
    return false;
  return true;
}

export interface AvisoGuardado {
  id: number;
  creadoEn: number;
  tipo: TipoAlerta;
  telefono: string;
  nombre: string;
  resumen: string;
  motivos: string[];
  texto: string;
  idPedido: string | null;
  estado: 'abierto' | 'resuelto';
  resueltoPor: string | null;
  resueltoEn: number | null;
  /** Hasta cuándo se puede ver la foto del comprobante en el panel (D132); null si no tiene. */
  comprobanteHasta: number | null;
}

export interface LineaEditable {
  tipo: TipoBidon;
  cantidad: number;
  /** null = todavía sin precio. */
  precioUnitario: number | null;
}

export interface CambiosDePedido extends DatosDePago {
  fechaConfirmada?: string | null;
  comuna?: string;
  direccion?: string;
  notasRepartidor?: string;
  envasesARetirar?: number;
  lineas?: LineaEditable[];
}

/** Un pedido que una persona anota en el panel: el que llegó por teléfono, por un audio o de una empresa con plan mensual. */
export interface PedidoManual extends DatosDePago {
  /** Solo dígitos, con código de país, o vacío si todavía no se sabe. */
  telefono: string;
  nombre: string;
  comuna: string;
  direccion: string;
  /** Día de entrega (YYYY-MM-DD). */
  fecha: string;
  lineas: LineaEditable[];
  notasRepartidor: string;
  envasesARetirar: number;
  /** true = queda confirmado de una vez, si todas las líneas tienen precio. */
  confirmar: boolean;
}

export type ErrorDeRepositorio =
  'no_existe' | 'transicion_invalida' | 'falta_precio' | 'conflicto' | 'fecha_invalida' | 'datos_invalidos' | 'pedido_cerrado';

export type ResultadoRepo<T> = { ok: true; valor: T } | { ok: false; error: ErrorDeRepositorio };

const TIPOS: ReadonlySet<string> = new Set<TipoBidon>(['10L', '12L', '20L']);
/** Hasta cuándo un pedido anterior sirve para reconocer al cliente sin preguntarle sus datos (D40, D55). */
/** Tiempo en que un cambio del cliente devuelve a revisión lo que el bot confirmó solo (D192). */
export const SEGUNDOS_PARA_CORREGIR_LO_CONFIRMADO = 30 * 60;
export const VIGENCIA_DEL_PEDIDO_ANTERIOR_SEGUNDOS = 365 * 24 * 3600;
const CLAVES_DE_PAGO: ReadonlySet<string> = new Set(['formaPago', 'estadoPago', 'documento', 'numeroDocumento']);
const MAX_TEXTO = 500;

/** La observación de un pedido que se suma a otro del mismo cliente y día (D76). */
const avisoDeRepetido = (otros: readonly string[]): string =>
  `Ya tiene ${otros.length === 1 ? 'otro pedido' : `${otros.length} pedidos`} para ese día (${otros.join(', ')}): revisar si es el mismo o si se suma.`;
const MAX_LINEAS = 5;
const INTENTOS_DE_ID = 5;
const RETENCION_TEXTO_SEGUNDOS = 90 * 24 * 3600;
const PROBABILIDAD_LIMPIEZA = 0.02;

/** El total solo existe si todas las líneas tienen precio. */
export function calcularTotal(lineas: readonly LineaPedido[]): number | null {
  if (lineas.length === 0) return null;
  let suma = 0;
  for (const linea of lineas) {
    if (linea.subtotal === null) return null;
    suma += linea.subtotal;
  }
  return suma;
}

function fechaValida(texto: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false;
  const fecha = new Date(`${texto}T00:00:00Z`);
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString().slice(0, 10) === texto;
}

/** Las líneas tal como las manda la pantalla, ya revisadas y con su subtotal; null si alguna no es válida. */
function aLineasValidadas(lineas: readonly LineaEditable[]): LineaPedido[] | null {
  if (lineas.length === 0 || lineas.length > MAX_LINEAS) return null;
  const validas: LineaPedido[] = [];
  for (const l of lineas) {
    if (typeof l !== 'object' || l === null) return null;
    const cantidadOk = Number.isInteger(l.cantidad) && l.cantidad >= 1 && l.cantidad <= 999;
    const precioOk =
      l.precioUnitario === null || (Number.isInteger(l.precioUnitario) && l.precioUnitario >= 0 && l.precioUnitario <= 1_000_000);
    if (!TIPOS.has(l.tipo) || !cantidadOk || !precioOk) return null;
    validas.push({
      tipo: l.tipo,
      cantidad: l.cantidad,
      precioUnitario: l.precioUnitario,
      subtotal: l.precioUnitario === null ? null : l.precioUnitario * l.cantidad,
    });
  }
  return validas;
}

function jsonODefecto<T>(texto: unknown, defecto: T): T {
  if (typeof texto !== 'string') return defecto;
  try {
    return JSON.parse(texto) as T;
  } catch {
    return defecto;
  }
}

function aLineas(texto: unknown): LineaPedido[] {
  const crudo = jsonODefecto<unknown>(texto, []);
  if (!Array.isArray(crudo)) return [];
  return crudo.flatMap((l): LineaPedido[] => {
    const { tipo, cantidad, precioUnitario, subtotal } = (l ?? {}) as Record<string, unknown>;
    if (typeof tipo !== 'string' || !TIPOS.has(tipo) || typeof cantidad !== 'number') return [];
    return [
      {
        tipo: tipo as TipoBidon,
        cantidad,
        precioUnitario: typeof precioUnitario === 'number' ? precioUnitario : null,
        subtotal: typeof subtotal === 'number' ? subtotal : null,
      },
    ];
  });
}

const texto = (valor: unknown): string => (typeof valor === 'string' ? valor : '');
const numero = (valor: unknown): number => (typeof valor === 'number' ? valor : 0);

function aPedido(fila: Record<string, unknown>): PedidoGuardado {
  return {
    id: texto(fila.id),
    creadoEn: numero(fila.creado_en),
    telefono: texto(fila.telefono),
    nombre: texto(fila.nombre),
    comuna: texto(fila.comuna),
    direccion: texto(fila.direccion),
    fechaEntrega: texto(fila.fecha_entrega),
    fechaConfirmada: typeof fila.fecha_confirmada === 'string' ? fila.fecha_confirmada : null,
    estado: texto(fila.estado) as EstadoDePedido,
    lineas: aLineas(fila.lineas),
    total: typeof fila.total === 'number' ? fila.total : null,
    notasRepartidor: texto(fila.notas_repartidor),
    envasesARetirar: numero(fila.envases_a_retirar),
    observaciones: texto(fila.observaciones),
    confirmadoPor: typeof fila.confirmado_por === 'string' ? fila.confirmado_por : null,
    actualizadoEn: numero(fila.actualizado_en),
    mensajeCliente: texto(fila.mensaje_cliente),
    formaPago: texto(fila.forma_pago) as FormaDePago | '',
    estadoPago: ['pagado', 'abonado', 'informado'].includes(texto(fila.estado_pago))
      ? (texto(fila.estado_pago) as EstadoDePago)
      : 'pendiente',
    documento: texto(fila.documento) as Documento | '',
    numeroDocumento: texto(fila.numero_documento),
    tipoCliente: texto(fila.tipo_cliente) as TipoDeCliente | '',
    tipoDeFicha: texto(fila.ficha_tipo) as TipoDeCliente | '',
    ordenRuta: typeof fila.orden_ruta === 'number' ? fila.orden_ruta : null,
    montoPagado: numero(fila.monto_pagado),
    montoVerificado: numero(fila.monto_verificado),
    fotoEntregaEn: typeof fila.foto_entrega_en === 'number' ? fila.foto_entrega_en : null,
  };
}

function aAviso(fila: Record<string, unknown>): AvisoGuardado {
  const motivos = jsonODefecto<unknown>(fila.motivos, []);
  return {
    id: numero(fila.id),
    creadoEn: numero(fila.creado_en),
    tipo: texto(fila.tipo) as TipoAlerta,
    telefono: texto(fila.telefono),
    nombre: texto(fila.nombre),
    resumen: texto(fila.resumen),
    motivos: Array.isArray(motivos) ? motivos.filter((m): m is string => typeof m === 'string') : [],
    texto: texto(fila.texto),
    idPedido: typeof fila.id_pedido === 'string' ? fila.id_pedido : null,
    estado: fila.estado === 'resuelto' ? 'resuelto' : 'abierto',
    resueltoPor: typeof fila.resuelto_por === 'string' ? fila.resuelto_por : null,
    resueltoEn: typeof fila.resuelto_en === 'number' ? fila.resuelto_en : null,
    comprobanteHasta: typeof fila.comprobante_hasta === 'number' ? fila.comprobante_hasta : null,
  };
}

/** La base todavía no tiene una columna de una migración nueva (se aplica a mano, antes de publicar). */
export function esFaltaDeColumna(falla: unknown): boolean {
  return /no such column|has no column named/i.test(falla instanceof Error ? falla.message : String(falla));
}

/** Los tipos son constantes del código (no vienen del usuario), así que se pueden escribir directo en el SQL. */
const TIPOS_DE_PEDIDO_SQL = TIPOS_DE_AVISO_DE_PEDIDO.map((tipo) => `'${tipo}'`).join(', ');

// `mensaje_cliente`: lo que escribió al hacer el pedido, del aviso que nació con él (no de un reclamo o pago posterior).
const COLUMNAS_PEDIDO = `id, creado_en, telefono, nombre, comuna, direccion, fecha_entrega, fecha_confirmada, estado, lineas, total, notas_repartidor, envases_a_retirar, observaciones, confirmado_por, actualizado_en,
  forma_pago, estado_pago, documento, numero_documento, tipo_cliente, orden_ruta, monto_pagado, monto_verificado, foto_entrega_en,
  (SELECT c.tipo_cliente FROM telefonos_cliente t JOIN clientes c ON c.id = t.cliente_id WHERE t.telefono = pedidos.telefono) AS ficha_tipo,
  (SELECT texto FROM avisos WHERE avisos.id_pedido = pedidos.id AND avisos.tipo IN (${TIPOS_DE_PEDIDO_SQL}) AND avisos.texto != '' ORDER BY avisos.id LIMIT 1) AS mensaje_cliente`;

export interface FiltroDePedidos {
  estados?: readonly EstadoDePedido[];
  /** Entrega propuesta o confirmada para ese día (YYYY-MM-DD). */
  fecha?: string;
  /** Solo los cambiados desde ese instante (segundos): acota "Cerrados" y "Todos" cuando no se elige un día (D135). */
  cambiadosDesde?: number;
  /** Solo los de un día de entrega anterior a este (YYYY-MM-DD): lo que quedó sin entregar (D165). */
  antesDe?: string;
  limite?: number;
}

export interface ResumenDelPanel {
  porConfirmar: number;
  avisosAbiertos: number;
  /** Para que la pantalla note que llegó algo nuevo sin traer las listas. */
  ultimaActualizacionDePedidos: number;
  ultimoAviso: number;
}

/**
 * Lo que el panel pregunta cada pocos segundos mientras está abierto. D1 gratis permite 5 millones de filas leídas por
 * día y esta consulta se repite miles de veces: cada parte tiene que resolverse con un índice (la prueba lo vigila).
 */
/** Un aviso en el historial de atención de un cliente (D145): solo lo que identifica el caso, sin lo que escribió. */
export interface AvisoDeCliente {
  id: number;
  creadoEn: number;
  tipo: string;
  resumen: string;
  estado: string;
  resueltoPor: string | null;
}

export const SQL_RESUMEN = `SELECT
  (SELECT COUNT(*) FROM pedidos WHERE estado IN ('Pendiente_Confirmacion', 'Fuera_de_zona')) AS por_confirmar,
  (SELECT COUNT(*) FROM avisos WHERE estado = 'abierto' AND tipo NOT IN (${TIPOS_DE_PEDIDO_SQL})) AS avisos_abiertos,
  (SELECT COALESCE(MAX(actualizado_en), 0) FROM pedidos) AS ultima_actualizacion,
  (SELECT COALESCE(MAX(id), 0) FROM avisos) AS ultimo_aviso`;

/** Paradas que caben en una ruta publicada: una consulta de D1 admite 100 valores. */
export const MAXIMO_DE_PARADAS_PUBLICADAS = 90;

/** La versión de la ruta publicada de un día y la última que confirmó la app del repartidor (D94). */
export interface PublicacionDeRuta {
  version: number;
  publicadaEn: number;
  vistaVersion: number | null;
  vistaEn: number | null;
}

/** Para el tamaño de siempre (D176): cuántos pedidos se miran y cuántos hacen falta para darlo por seguro. */
const PEDIDOS_QUE_SE_MIRAN = 5;
const PEDIDOS_PARA_ASEGURAR = 3;

/** Los bidones de un pedido guardado; lista vacía si las líneas están dañadas. */
function itemsDeLasLineas(guardadas: unknown): ItemPedido[] {
  let lineas: unknown;
  try {
    lineas = JSON.parse(texto(guardadas));
  } catch {
    return [];
  }
  return (Array.isArray(lineas) ? lineas : [])
    .map((l) => l as { tipo?: unknown; cantidad?: unknown })
    .filter(
      (l): l is ItemPedido =>
        (l.tipo === '20L' || l.tipo === '12L' || l.tipo === '10L') && Number.isInteger(l.cantidad) && (l.cantidad as number) > 0,
    )
    .map((l) => ({ tipo: l.tipo, cantidad: l.cantidad }));
}

export class RepositorioD1 {
  constructor(
    private readonly db: BaseDatos,
    private readonly azar: () => number = Math.random,
  ) {}

  private async filas(sql: string, ...valores: unknown[]): Promise<Array<Record<string, unknown>>> {
    const r = await this.db
      .prepare(sql)
      .bind(...valores)
      .run();
    return (r.results ?? []) as Array<Record<string, unknown>>;
  }

  private async cambios(sql: string, ...valores: unknown[]): Promise<number> {
    const r = await this.db
      .prepare(sql)
      .bind(...valores)
      .run();
    return r.meta?.changes ?? 0;
  }

  private async anotarHistorial(pedidoId: string, en: number, quien: string, accion: string, detalle = ''): Promise<void> {
    await this.cambios(
      'INSERT INTO historial_pedidos (pedido_id, en, quien, accion, detalle) VALUES (?1, ?2, ?3, ?4, ?5)',
      pedidoId,
      en,
      quien,
      accion,
      detalle.slice(0, MAX_TEXTO),
    );
  }

  // ---- Lo que escribe el bot ----

  /** true si el pedido era nuevo; false si ya estaba (un reintento del mismo mensaje). */
  /**
   * Pedidos vivos (sin entregar ni cancelar) del mismo teléfono para el mismo día (D76): un cliente que vuelve a escribir
   * "mándame 3" pudo pedir lo mismo dos veces o querer sumar. No se decide solo: se anota para que una persona lo vea.
   */
  async otrosPedidosDelDia(telefono: string, fecha: string, excepto = ''): Promise<string[]> {
    if (!telefono) return [];
    const filas = await this.filas(
      `SELECT id FROM pedidos WHERE telefono = ?1 AND COALESCE(fecha_confirmada, fecha_entrega) = ?2
         AND estado NOT IN ('Entregado', 'Cancelado') AND id != ?3 ORDER BY creado_en LIMIT 5`,
      telefono,
      fecha,
      excepto,
    );
    return filas.map((f) => texto(f.id));
  }

  async guardarPedido(p: PedidoARegistrar, ahoraSegundos: number): Promise<boolean> {
    return (await this.guardarPedidoDelBot(p, ahoraSegundos)).nuevo;
  }

  /**
   * Guarda el pedido que armó el bot. Si el motor lo marcó `confirmarSolo` (D126), queda confirmado de una vez por "bot", con
   * su fecha propuesta, salvo que el cliente ya tenga otro pedido ese día (D76) o no haya precio: ahí queda por confirmar y
   * `confirmado` es false, para que quien lo llamó corrija lo que le dijo al cliente.
   *
   * El pedido y su historial van juntos (D206). El historial solo se escribe si ese pedido no lo tenía: un reintento del
   * mismo mensaje no lo repite.
   */
  async guardarPedidoDelBot(
    p: PedidoARegistrar,
    ahoraSegundos: number,
  ): Promise<{ nuevo: boolean; confirmado: boolean; repetido: boolean }> {
    const otros = await this.otrosPedidosDelDia(p.telefono, p.fechaEntrega, p.idPedido);
    if (otros.length > 0) p = { ...p, observaciones: [p.observaciones, avisoDeRepetido(otros)].filter(Boolean).join(' | ') };
    const total = calcularTotal(p.lineas);
    const confirmar =
      Boolean(p.confirmarSolo) &&
      p.estado === 'Pendiente_Confirmacion' &&
      otros.length === 0 &&
      total !== null &&
      fechaValida(p.fechaEntrega);
    const historial = (accion: string, detalle: string) =>
      this.cambios(
        `INSERT INTO historial_pedidos (pedido_id, en, quien, accion, detalle) SELECT ?1, ?2, 'bot', ?3, ?4
         WHERE NOT EXISTS (SELECT 1 FROM historial_pedidos WHERE pedido_id = ?1 AND accion = ?3)`,
        p.idPedido,
        ahoraSegundos,
        accion,
        detalle,
      );
    const [insertados] = await Promise.all([
      this.cambios(
        `INSERT INTO pedidos (id, creado_en, telefono, nombre, comuna, direccion, fecha_entrega, estado, lineas, total, notas_repartidor, envases_a_retirar, observaciones, actualizado_en, forma_pago, fecha_confirmada, confirmado_por)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?2, ?14, ?15, ?16) ON CONFLICT(id) DO NOTHING`,
        p.idPedido,
        ahoraSegundos,
        p.telefono,
        p.nombre,
        p.comuna,
        sinComunaAlFinal(p.direccion, p.comuna),
        p.fechaEntrega,
        confirmar ? 'Confirmado' : p.estado,
        JSON.stringify(p.lineas),
        total,
        p.notasRepartidor,
        p.envasesARetirar,
        p.observaciones,
        p.formaPago ?? '',
        confirmar ? p.fechaEntrega : null,
        confirmar ? 'bot' : null,
      ),
      historial('creado', ''),
      confirmar && historial('estado: Pendiente_Confirmacion -> Confirmado', 'automático: todo seguro'),
    ]);
    const nuevo = insertados > 0;
    return { nuevo, confirmado: nuevo && confirmar, repetido: otros.length > 0 };
  }

  /**
   * El cliente contestó cómo paga (D127): se anota en su pedido sin entregar más reciente y queda en el historial. Devuelve
   * el número del pedido, o null si no tiene ninguno (quien llama deja el caso a una persona).
   */
  async anotarFormaDePago(telefono: string, forma: 'efectivo' | 'transferencia', ahoraSegundos: number): Promise<string | null> {
    const filas = await this.filas(
      `SELECT id FROM pedidos WHERE telefono = ?1 AND estado IN ('Pendiente_Confirmacion', 'Confirmado', 'En_Ruta')
       ORDER BY creado_en DESC, rowid DESC LIMIT 1`,
      telefono,
    );
    const id = filas[0] ? texto(filas[0].id) : '';
    if (!id) return null;
    const hecho = await this.cambios(
      'UPDATE pedidos SET forma_pago = ?1, actualizado_en = MAX(actualizado_en + 1, ?2) WHERE id = ?3',
      forma,
      ahoraSegundos,
      id,
    );
    if (hecho === 0) return null;
    await this.anotarHistorial(id, ahoraSegundos, 'bot', 'forma de pago', forma);
    return id;
  }

  /** true si el aviso era nuevo. `origen` es el wamid del mensaje: el mismo mensaje no genera dos avisos del mismo tipo. */
  async guardarAviso(a: Alerta, origen: string | null, ahoraSegundos: number): Promise<boolean> {
    const valores = [
      ahoraSegundos,
      a.tipo,
      a.telefono,
      a.nombre ?? '',
      a.resumen.slice(0, MAX_TEXTO),
      JSON.stringify(a.motivos),
      (a.texto ?? '').slice(0, MAX_TEXTO),
      a.idPedido ?? null,
      origen,
    ];
    const sinFoto =
      'INSERT OR IGNORE INTO avisos (creado_en, tipo, telefono, nombre, resumen, motivos, texto, id_pedido, origen) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)';
    if (a.comprobanteHasta === undefined) return (await this.cambios(sinFoto, ...valores)) > 0;
    try {
      return (
        (await this.cambios(
          'INSERT OR IGNORE INTO avisos (creado_en, tipo, telefono, nombre, resumen, motivos, texto, id_pedido, origen, comprobante_hasta) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)',
          ...valores,
          a.comprobanteHasta,
        )) > 0
      );
    } catch (falla) {
      // Sin la migración 0024 el aviso se guarda igual, sin el botón de la foto (D132): el aviso nunca se pierde por ella.
      if (!esFaltaDeColumna(falla)) throw falla;
      console.warn('Falta la migración 0024: el aviso se guarda sin la foto del comprobante.');
      return (await this.cambios(sinFoto, ...valores)) > 0;
    }
  }

  /**
   * El cliente nuevo dio sus datos (D37). Llena solo lo que está vacío (nunca pisa lo que escribió una persona), suma a
   * las notas y a las observaciones y, si la comuna no se atiende, pasa el pedido a Fuera_de_zona, pero solo si seguía
   * pendiente de confirmar. false si el pedido no existe o ya se entregó o se canceló.
   */
  async completarDatos(c: CompletarPedido, ahoraSegundos: number): Promise<boolean> {
    const hecho = await this.cambios(
      `UPDATE pedidos SET
         nombre = CASE WHEN nombre = '' THEN ?1 ELSE nombre END,
         direccion = CASE WHEN direccion = '' THEN ?2 ELSE direccion END,
         comuna = CASE WHEN comuna = '' THEN ?3 ELSE comuna END,
         notas_repartidor = CASE WHEN ?4 = '' THEN notas_repartidor WHEN notas_repartidor = '' THEN ?4 ELSE substr(notas_repartidor || '. ' || ?4, 1, ${MAX_TEXTO}) END,
         observaciones = CASE WHEN ?5 = '' THEN observaciones WHEN observaciones = '' THEN ?5 ELSE substr(observaciones || ' | ' || ?5, 1, ${MAX_TEXTO}) END,
         estado = CASE WHEN ?6 = 'Fuera_de_zona' AND estado = 'Pendiente_Confirmacion' THEN 'Fuera_de_zona' ELSE estado END,
         actualizado_en = MAX(actualizado_en + 1, ?7)
       WHERE id = ?8 AND estado NOT IN ('Entregado', 'Cancelado')`,
      (c.nombre ?? '').slice(0, 80),
      sinComunaAlFinal(c.direccion ?? '', c.comuna ?? '').slice(0, 200),
      (c.comuna ?? '').slice(0, 80),
      (c.notasRepartidor ?? '').slice(0, MAX_TEXTO),
      (c.observacion ?? '').slice(0, MAX_TEXTO),
      c.estado ?? '',
      ahoraSegundos,
      c.idPedido,
    );
    if (hecho === 0) return false;
    const partes = [
      c.nombre ? 'nombre' : '',
      c.direccion ? 'dirección' : '',
      c.comuna ? 'comuna' : '',
      c.notasRepartidor ? 'notas' : '',
      c.observacion ? 'observaciones' : '',
      c.estado ? 'zona' : '',
    ].filter(Boolean);
    await this.anotarHistorial(c.idPedido, ahoraSegundos, 'bot', 'datos del cliente', partes.join(', '));
    return true;
  }

  /**
   * El cliente cambió o canceló enseguida el pedido que el bot confirmó solo (D192): ya no es seguro y vuelve a "Por
   * confirmar". Solo si lo confirmó el bot y se creó hace menos de 30 minutos: lo que confirmó una persona, o un pedido de
   * días atrás, no se toca (lo revisa quien lea el aviso). true si lo devolvió.
   */
  async aRevisionSiLoConfirmoElBot(id: string, ahoraSegundos: number): Promise<boolean> {
    const pedido = await this.obtenerPedido(id);
    if (!pedido || pedido.estado !== 'Confirmado' || pedido.confirmadoPor !== 'bot') return false;
    if (pedido.creadoEn < ahoraSegundos - SEGUNDOS_PARA_CORREGIR_LO_CONFIRMADO) return false;
    const resultado = await this.cambiarEstado(id, 'Pendiente_Confirmacion', 'bot', ahoraSegundos, {
      motivo: 'el cliente lo cambió o lo canceló recién',
    });
    return resultado.ok;
  }

  /**
   * Los datos del último pedido de este teléfono que tiene dirección y no se canceló (D40). Sirve para reconocer a un
   * cliente que ya pidió por el bot aunque todavía no esté en la hoja CLIENTES: no se le vuelve a preguntar su dirección.
   */
  async datosDelUltimoPedido(telefono: string, ahoraSegundos: number = Math.floor(Date.now() / 1000)): Promise<DatosPrevios | null> {
    // Solo pedidos del último año: las compañías reasignan los números que dejan de usarse, y con el historial
    // cargado (D54) quien reciba un número reciclado vería la dirección del dueño anterior en "Entrega en" (D55).
    // Con ficha (fase B, D57) también cuentan los pedidos de los otros teléfonos del cliente, pero solo si este número
    // se agregó a la ficha hace menos de un año: un número viejo de la ficha pudo pasar a otra persona.
    const desde = ahoraSegundos - VIGENCIA_DEL_PEDIDO_ANTERIOR_SEGUNDOS;
    // Dos búsquedas, cada una con su índice: con un "o" SQLite recorría el año entero cuando el número era nuevo (D167).
    const ultimoPedidoCon = (condicion: string) =>
      `SELECT id FROM (SELECT id FROM pedidos WHERE ${condicion} AND direccion != '' AND estado != 'Cancelado' AND creado_en >= ?2
                       ORDER BY creado_en DESC, rowid DESC LIMIT 1)`;
    const [fila] = await this.filas(
      `SELECT p.id, p.nombre, p.direccion, p.comuna, p.notas_repartidor, p.creado_en, p.tipo_cliente,
              c.nombre AS ficha_nombre, c.tipo_cliente AS ficha_tipo, d.direccion AS ficha_direccion, d.comuna AS ficha_comuna,
              d.notas_repartidor AS ficha_notas, d.ultimo_uso AS ficha_uso
       FROM (${ultimoPedidoCon('telefono = ?1')}
             UNION ${ultimoPedidoCon('cliente_id = (SELECT cliente_id FROM telefonos_cliente WHERE telefono = ?1 AND agregado_en >= ?2)')}) u
       JOIN pedidos p ON p.id = u.id
       LEFT JOIN telefonos_cliente t ON t.telefono = ?1
       LEFT JOIN clientes c ON c.id = t.cliente_id
       LEFT JOIN direcciones_cliente d ON d.id = (
         SELECT x.id FROM direcciones_cliente x WHERE x.cliente_id = t.cliente_id ORDER BY x.ultimo_uso DESC, x.id DESC LIMIT 1)
       ORDER BY p.creado_en DESC, p.rowid DESC LIMIT 1`,
      telefono,
      desde,
    );
    if (!fila) return null;
    // La ficha manda si su dirección se usó después de ese pedido (una persona la corrigió en el panel).
    const fichaMasNueva = texto(fila.ficha_direccion) !== '' && numero(fila.ficha_uso) > numero(fila.creado_en);
    return {
      idPedido: texto(fila.id),
      nombre: texto(fila.ficha_nombre).trim() || texto(fila.nombre),
      direccion: fichaMasNueva ? texto(fila.ficha_direccion) : texto(fila.direccion),
      comuna: fichaMasNueva ? texto(fila.ficha_comuna) : texto(fila.comuna),
      notasRepartidor: fichaMasNueva ? texto(fila.ficha_notas) : texto(fila.notas_repartidor),
      tipoCliente: texto(fila.ficha_tipo) || texto(fila.tipo_cliente),
    };
  }

  /**
   * Lo que pidió en su último pedido (no cancelado ni fuera de zona) del último año, para "lo de siempre" (D57). Con el
   * mismo límite de un año que `datosDelUltimoPedido`: un número reciclado no hereda los pedidos del dueño anterior.
   */
  async itemsDelUltimoPedido(telefono: string, ahoraSegundos: number = Math.floor(Date.now() / 1000)): Promise<ItemPedido[] | null> {
    const [fila] = await this.filas(
      `SELECT lineas FROM pedidos WHERE telefono = ?1 AND estado NOT IN ('Cancelado', 'Fuera_de_zona') AND creado_en >= ?2
       ORDER BY creado_en DESC, rowid DESC LIMIT 1`,
      telefono,
      ahoraSegundos - VIGENCIA_DEL_PEDIDO_ANTERIOR_SEGUNDOS,
    );
    if (!fila) return null;
    const items = itemsDeLasLineas(fila.lineas);
    return items.length > 0 ? items : null;
  }

  /**
   * El tamaño que este teléfono pide siempre (D176): el de sus últimos pedidos (de `MINIMO` a `MIRAR`, del último año, sin
   * cancelados ni fuera de zona), solo si todos son de ese único tamaño. null si hay poca historia o pide de varios.
   */
  async tamanoDeSiempre(telefono: string, ahoraSegundos: number = Math.floor(Date.now() / 1000)): Promise<TipoBidon | null> {
    const filas = await this.filas(
      `SELECT lineas FROM pedidos WHERE telefono = ?1 AND estado NOT IN ('Cancelado', 'Fuera_de_zona') AND creado_en >= ?2
       ORDER BY creado_en DESC, rowid DESC LIMIT ${PEDIDOS_QUE_SE_MIRAN}`,
      telefono,
      ahoraSegundos - VIGENCIA_DEL_PEDIDO_ANTERIOR_SEGUNDOS,
    );
    if (filas.length < PEDIDOS_PARA_ASEGURAR) return null;
    const tamanos = new Set<TipoBidon>();
    for (const fila of filas) {
      const items = itemsDeLasLineas(fila.lineas);
      if (items.length === 0) return null; // un pedido que no se puede leer no asegura nada
      for (const { tipo } of items) tamanos.add(tipo);
    }
    return tamanos.size === 1 ? ([...tamanos][0] as TipoBidon) : null;
  }

  /** ¿Avisó desde `desde` que se cambió de casa y todavía nadie lo resolvió? Su dirección de siempre ya no vale (D181). */
  async avisoQueSeMudo(telefono: string, desde: number): Promise<boolean> {
    const filas = await this.filas(
      `SELECT 1 AS hay FROM avisos WHERE telefono = ?1 AND creado_en >= ?2 AND estado = 'abierto' AND resumen LIKE '${AVISO_DE_MUDANZA}%' LIMIT 1`,
      telefono,
      desde,
    );
    return filas.length > 0;
  }

  /** ¿Este teléfono ya mandó una foto o un archivo desde `desde`? Para contestar una sola vez una ráfaga (D177). */
  async mandoArchivoDesde(telefono: string, desde: number, origen: string): Promise<boolean> {
    const filas = await this.filas(
      `SELECT 1 AS hay FROM avisos WHERE telefono = ?1 AND creado_en >= ?2 AND tipo = 'pago' AND resumen LIKE 'Envió un%'
         AND origen IS NOT NULL AND origen != ?3 LIMIT 1`,
      telefono,
      desde,
      origen,
    );
    return filas.length > 0;
  }

  /**
   * Publica el orden de la ruta de un día (fase C, D63): la posición de cada pedido (1, 2, 3...) y quita la de los que no
   * están en la lista. Solo toca pedidos de ese día. No cambia la versión del pedido (`actualizado_en`): reordenar la
   * ruta no es editar el pedido. Devuelve cuántos quedaron con posición. Es una sola consulta: se aplica entera o no se aplica.
   */
  async publicarOrdenDeRuta(fecha: string, ids: readonly string[]): Promise<number> {
    const unicos = [...new Set(ids)];
    // D1 admite 100 valores por consulta (la fecha más un id por parada); el Excel real tiene 30 paradas al día como máximo.
    if (unicos.length > MAXIMO_DE_PARADAS_PUBLICADAS)
      throw new RangeError(`Una ruta publicada admite hasta ${MAXIMO_DE_PARADAS_PUBLICADAS} paradas`);
    // Una sola consulta: el orden anterior se borra y el nuevo se escribe juntos, o no cambia nada.
    const casos = unicos.map((_, i) => `WHEN ?${i + 2} THEN ${i + 1}`).join(' ');
    const filas = await this.filas(
      `UPDATE pedidos SET orden_ruta = ${unicos.length > 0 ? `CASE id ${casos} ELSE NULL END` : 'NULL'}
       WHERE COALESCE(fecha_confirmada, fecha_entrega) = ?1
         AND (orden_ruta IS NOT NULL${unicos.length > 0 ? ` OR id IN (${unicos.map((_, i) => `?${i + 2}`).join(', ')})` : ''})
       RETURNING orden_ruta`,
      fecha,
      ...unicos,
    );
    return filas.filter((f) => f.orden_ruta !== null).length;
  }

  /**
   * Guarda en qué viaje del furgón quedó cada parada al publicar la ruta de ese día (D86). Reemplaza lo de ese día y
   * borra lo de hace más de 30 días. 30 filas por consulta (3 valores cada una: D1 admite 100).
   */
  async guardarViajesPublicados(fecha: string, viajes: ReadonlyMap<string, number>): Promise<void> {
    await this.db.prepare('DELETE FROM viajes_publicados WHERE fecha = ?1 OR fecha < ?2').bind(fecha, sumarDias(fecha, -30)).run();
    const filas = [...viajes];
    for (let i = 0; i < filas.length; i += 30) {
      const grupo = filas.slice(i, i + 30);
      const valores = grupo.map((_, n) => `(?${n * 3 + 1}, ?${n * 3 + 2}, ?${n * 3 + 3})`).join(', ');
      await this.db
        .prepare(`INSERT OR REPLACE INTO viajes_publicados (pedido_id, fecha, viaje) VALUES ${valores}`)
        .bind(...grupo.flatMap(([id, viaje]) => [id, fecha, viaje]))
        .run();
    }
  }

  /**
   * Anota que se publicó la ruta de ese día (D94) y devuelve su versión: 1 la primera vez, y sube con cada publicación.
   * Borra lo de hace más de 30 días. Lanza si falta la migración 0017: quien publica sigue sin la versión.
   */
  async registrarPublicacion(fecha: string, ahora: number): Promise<number> {
    // Desde hoy: publicar una ruta con mucha anticipación no debe borrar la de hoy (D97).
    await this.db
      .prepare('DELETE FROM rutas_publicadas WHERE fecha < ?1')
      .bind(sumarDias(fechaHoraLocal(new Date(ahora * 1000)).fecha, -30))
      .run();
    const [fila] = await this.filas(
      `INSERT INTO rutas_publicadas (fecha, version, publicada_en) VALUES (?1, 1, ?2)
       ON CONFLICT (fecha) DO UPDATE SET version = version + 1, publicada_en = ?2
       RETURNING version`,
      fecha,
      ahora,
    );
    return Number(fila?.version ?? 1);
  }

  /** La versión publicada de la ruta de ese día y la que confirmó el repartidor (D94). Null sin publicar o sin la migración 0017. */
  async publicacionDe(fecha: string): Promise<PublicacionDeRuta | null> {
    try {
      const [fila] = await this.filas(
        'SELECT version, publicada_en, vista_version, vista_en FROM rutas_publicadas WHERE fecha = ?1',
        fecha,
      );
      if (!fila) return null;
      const numeroONulo = (v: unknown) => (typeof v === 'number' ? v : null);
      return {
        version: Number(fila.version),
        publicadaEn: Number(fila.publicada_en),
        vistaVersion: numeroONulo(fila.vista_version),
        vistaEn: numeroONulo(fila.vista_en),
      };
    } catch (falla) {
      console.error('No se pudo leer la versión de la ruta:', falla instanceof Error ? falla.message : falla);
      return null;
    }
  }

  /**
   * La app del repartidor confirma que tiene esa versión de la ruta de ese día (D94). Nunca baja: una confirmación que
   * llega tarde, de una versión anterior, no cambia nada. Falso si esa versión no existe.
   */
  async confirmarPublicacion(fecha: string, version: number, ahora: number): Promise<boolean> {
    const resultado = await this.db
      .prepare(
        `UPDATE rutas_publicadas SET
           vista_en = CASE WHEN COALESCE(vista_version, 0) < ?2 THEN ?3 ELSE vista_en END,
           vista_version = MAX(COALESCE(vista_version, 0), ?2)
         WHERE fecha = ?1 AND version >= ?2`,
      )
      .bind(fecha, version, ahora)
      .run();
    return (resultado.meta?.changes ?? 0) > 0;
  }

  /** Los viajes guardados al publicar la ruta de ese día (D86). Vacío si no hay, o si falta la migración 0016. */
  async viajesPublicados(fecha: string): Promise<Map<string, number>> {
    try {
      const filas = await this.filas('SELECT pedido_id, viaje FROM viajes_publicados WHERE fecha = ?1', fecha);
      return new Map(filas.map((f) => [String(f.pedido_id), Number(f.viaje)]));
    } catch (falla) {
      console.error('No se pudieron leer los viajes publicados:', falla instanceof Error ? falla.message : falla);
      return new Map();
    }
  }

  // ---- Lo que lee y cambia el panel ----

  async obtenerPedido(id: string): Promise<PedidoGuardado | null> {
    const [fila] = await this.filas(`SELECT ${COLUMNAS_PEDIDO} FROM pedidos WHERE id = ?1`, id);
    return fila ? aPedido(fila) : null;
  }

  async listarPedidos(filtro: FiltroDePedidos = {}): Promise<PedidoGuardado[]> {
    const condiciones: string[] = [];
    const valores: unknown[] = [];
    if (filtro.estados && filtro.estados.length > 0) {
      // Con un día o con "cambiados desde", ese es el filtro que acota: el "+" le dice a SQLite que no use el índice del
      // estado ("Entregado" son casi todos los pedidos) y recorra solo los de ese día o los cambiados hace poco (D122, D135).
      const acotado = Boolean(filtro.fecha) || filtro.cambiadosDesde !== undefined;
      condiciones.push(`${acotado ? '+' : ''}estado IN (${filtro.estados.map(() => '?').join(', ')})`);
      valores.push(...filtro.estados);
    }
    if (filtro.fecha) {
      condiciones.push('COALESCE(fecha_confirmada, fecha_entrega) = ?');
      valores.push(filtro.fecha);
    }
    if (filtro.antesDe) {
      // El "+" deja el índice del estado: los confirmados son pocos, y los días anteriores son todo el historial.
      condiciones.push('+COALESCE(fecha_confirmada, fecha_entrega) < ?');
      valores.push(filtro.antesDe);
    }
    if (filtro.cambiadosDesde !== undefined) {
      condiciones.push('actualizado_en >= ?'); // con el índice de actualizado_en
      valores.push(filtro.cambiadosDesde);
    }
    const limite = Math.min(Math.max(Math.trunc(filtro.limite ?? 100), 1), 300);
    const sql = `SELECT ${COLUMNAS_PEDIDO} FROM pedidos ${condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : ''}
      ORDER BY CASE estado WHEN 'Pendiente_Confirmacion' THEN 0 WHEN 'Fuera_de_zona' THEN 1 ELSE 2 END, creado_en DESC LIMIT ${limite}`;
    return (await this.filas(sql, ...valores)).map(aPedido);
  }

  /**
   * Los pedidos de un teléfono que no están pagados, del más antiguo al más nuevo (D100): a cuál corresponde un
   * comprobante. Sin los cancelados y solo de los últimos 90 días: un pedido más viejo sin pagar ya es una deuda que
   * revisa una persona, no el destino probable de una transferencia de hoy.
   */
  async idsSinPagar(telefono: string, ahoraSegundos: number, limite = 5): Promise<string[]> {
    const filas = await this.filas(
      `SELECT id FROM pedidos WHERE telefono = ?1 AND estado_pago != 'pagado' AND forma_pago != 'efectivo' AND estado != 'Cancelado' AND creado_en >= ?2
       ORDER BY COALESCE(fecha_confirmada, fecha_entrega), creado_en, rowid LIMIT ${Math.min(Math.max(Math.trunc(limite), 1), 20)}`,
      telefono,
      ahoraSegundos - 90 * 86400,
    );
    return filas.map((fila) => String(fila.id));
  }

  /** Los pedidos de una ficha de cliente (D53), del más nuevo al más antiguo. */
  async pedidosDeCliente(clienteId: number, limite = 30): Promise<PedidoGuardado[]> {
    const tope = Math.min(Math.max(Math.trunc(limite), 1), 1000);
    const filas = await this.filas(
      `SELECT ${COLUMNAS_PEDIDO} FROM pedidos WHERE cliente_id = ?1 ORDER BY creado_en DESC, rowid DESC LIMIT ${tope}`,
      clienteId,
    );
    return filas.map(aPedido);
  }

  /**
   * El historial de atención de un cliente (D145): lo último que pasó con él y no era un pedido normal (reclamos, facturas,
   * comprobantes, envases, mensajes que atendió una persona), del más nuevo al más antiguo. Busca por todos sus teléfonos.
   * Solo el resumen: el mensaje completo del cliente (`texto`) nunca sale de aquí. Ojo: el resumen lo arma el bot y, para el
   * motivo de una cancelación (D126), cita hasta 300 caracteres de lo que dijo; es lo mismo que ya ve la pestaña Avisos.
   */
  async avisosDeCliente(clienteId: number, limite = 10): Promise<AvisoDeCliente[]> {
    const tope = Math.min(Math.max(Math.trunc(limite), 1), 30);
    const filas = await this.filas(
      `SELECT id, creado_en, tipo, resumen, estado, resuelto_por FROM avisos
       WHERE telefono IN (SELECT telefono FROM telefonos_cliente WHERE cliente_id = ?1) AND tipo NOT IN (${TIPOS_DE_PEDIDO_SQL})
       ORDER BY creado_en DESC, id DESC LIMIT ${tope}`,
      clienteId,
    );
    return filas.map((fila) => ({
      id: numero(fila.id),
      creadoEn: numero(fila.creado_en),
      tipo: texto(fila.tipo),
      resumen: texto(fila.resumen),
      estado: texto(fila.estado),
      resueltoPor: typeof fila.resuelto_por === 'string' ? fila.resuelto_por : null,
    }));
  }

  /** Los pedidos de un día (por su fecha confirmada o, si no la hay, la propuesta), sin los cancelados: de aquí sale el reparto. */
  async pedidosDelDia(fecha: string): Promise<PedidoGuardado[]> {
    const filas = await this.filas(
      `SELECT ${COLUMNAS_PEDIDO} FROM pedidos WHERE COALESCE(fecha_confirmada, fecha_entrega) = ?1 AND estado != 'Cancelado' ORDER BY creado_en, rowid LIMIT 500`,
      fecha,
    );
    const pedidos = filas.map(aPedido);
    const horarios = await this.horariosDelDia(fecha);
    return pedidos.map((p) => {
      const recibe = horarios.get(p.id);
      return recibe ? { ...p, recibe } : p;
    });
  }

  /** En qué horario recibe cada cliente de ese día que tiene uno en su ficha (D185), por pedido. Nunca lanza: es una ayuda. */
  private async horariosDelDia(fecha: string): Promise<Map<string, HorarioDeRecepcion>> {
    try {
      const filas = await this.filas(
        `SELECT p.id, c.recibe_desde, c.recibe_hasta FROM pedidos p JOIN clientes c ON c.id = p.cliente_id
         WHERE COALESCE(p.fecha_confirmada, p.fecha_entrega) = ?1 AND p.estado != 'Cancelado' AND (c.recibe_desde != '' OR c.recibe_hasta != '')`,
        fecha,
      );
      return new Map(filas.map((f) => [String(f.id), { desde: String(f.recibe_desde), hasta: String(f.recibe_hasta) }]));
    } catch (falla) {
      console.error('No se pudo leer el horario de los clientes:', falla instanceof Error ? falla.message : falla);
      return new Map();
    }
  }

  /** Cuántos bidones de 20 L hay anotados para ese día, confirmados o por confirmar (D185): son los que llenan el furgón (D111). */
  async bidonesDelDia(fecha: string): Promise<number> {
    const [fila] = await this.filas(
      `SELECT COALESCE(SUM(json_extract(l.value, '$.cantidad')), 0) AS n FROM pedidos p, json_each(p.lineas) l
       WHERE COALESCE(p.fecha_confirmada, p.fecha_entrega) = ?1 AND p.estado NOT IN ('Cancelado', 'Fuera_de_zona')
         AND json_extract(l.value, '$.tipo') = '20L'`,
      fecha,
    );
    return numero(fila?.n);
  }

  /** El primer día después de `fecha` que tiene pedidos vivos (D161), o null. */
  async proximoDiaConPedidos(fecha: string): Promise<string | null> {
    // Con el índice por día (migración 0023): se detiene en el primero.
    const [fila] = await this.filas(
      `SELECT COALESCE(fecha_confirmada, fecha_entrega) AS dia FROM pedidos
       WHERE COALESCE(fecha_confirmada, fecha_entrega) > ?1 AND +estado IN ('Pendiente_Confirmacion', 'Confirmado', 'En_Ruta')
       ORDER BY COALESCE(fecha_confirmada, fecha_entrega) LIMIT 1`,
      fecha,
    );
    return typeof fila?.dia === 'string' ? fila.dia : null;
  }

  /**
   * Los pedidos entregados entre dos días (de entrega), con lo justo para contar bidones y vacíos (D65). Recorre la tabla
   * por fecha, así que solo corre cuando alguien abre esa sección, no en la consulta que se repite cada pocos segundos.
   */
  async entregadosEntre(desde: string, hasta: string): Promise<EntregaParaContar[]> {
    const filas = await this.filas(
      `SELECT COALESCE(fecha_confirmada, fecha_entrega) AS dia, telefono, nombre, lineas, envases_a_retirar, vacios_retirados
       FROM pedidos WHERE +estado = 'Entregado' AND COALESCE(fecha_confirmada, fecha_entrega) BETWEEN ?1 AND ?2 LIMIT 5000`,
      desde,
      hasta,
    );
    return filas.map((fila) => {
      let lineas: unknown = [];
      try {
        lineas = JSON.parse(texto(fila.lineas));
      } catch {
        /* una fila dañada no cuenta bidones */
      }
      return {
        dia: texto(fila.dia),
        telefono: texto(fila.telefono),
        nombre: texto(fila.nombre),
        lineas: (Array.isArray(lineas) ? lineas : []).map((l) => ({
          tipo: String((l as { tipo?: unknown }).tipo),
          cantidad: Number((l as { cantidad?: unknown }).cantidad),
        })),
        envasesARetirar: Number(fila.envases_a_retirar) || 0,
        vaciosRetirados: fila.vacios_retirados === null || fila.vacios_retirados === undefined ? null : Number(fila.vacios_retirados),
      };
    });
  }

  /**
   * Busca por parte del nombre, la dirección, el número de pedido o el teléfono, del más nuevo al más antiguo. Recorre
   * la tabla completa, así que solo corre cuando alguien busca (no en la consulta que se repite cada pocos segundos).
   */
  async buscarPedidos(textoBuscado: string, limite = 50): Promise<PedidoGuardado[]> {
    const limpio = textoBuscado.trim().slice(0, 60);
    if (limpio.length < 2) return [];
    // % y _ son comodines de LIKE: se escapan para buscarlos como texto.
    const patron = `%${limpio.replace(/[\\%_]/g, '\\$&')}%`;
    const digitos = limpio.replace(/\D/g, '');
    const patronTelefono = digitos.length >= 3 ? `%${digitos}%` : '';
    const tope = Math.min(Math.max(Math.trunc(limite), 1), 100);
    const filas = await this.filas(
      `SELECT ${COLUMNAS_PEDIDO} FROM pedidos
       WHERE nombre LIKE ?1 ESCAPE '\\' OR direccion LIKE ?1 ESCAPE '\\' OR id LIKE ?1 ESCAPE '\\' OR (?2 != '' AND telefono LIKE ?2)
       ORDER BY creado_en DESC, rowid DESC LIMIT ${tope}`,
      patron,
      patronTelefono,
    );
    return filas.map(aPedido);
  }

  /**
   * Anota un pedido que no llegó por el bot. `hoyLocal` es la fecha de hoy en Santiago (YYYY-MM-DD): con ella se arma el
   * número de pedido, igual que los del bot, y el final se sortea. Con `confirmar` y todos los precios, queda confirmado.
   */
  async crearPedido(p: PedidoManual, quien: string, ahoraSegundos: number, hoyLocal: string): Promise<ResultadoRepo<PedidoGuardado>> {
    if (!fechaValida(p.fecha)) return { ok: false, error: 'fecha_invalida' };
    const lineas = aLineasValidadas(p.lineas);
    const telefonoOk = p.telefono === '' || /^\d{8,15}$/.test(p.telefono);
    const envasesOk = Number.isInteger(p.envasesARetirar) && p.envasesARetirar >= 0 && p.envasesARetirar <= 999;
    if (!lineas || !telefonoOk || !envasesOk || !datosDePagoValidos(p)) return { ok: false, error: 'datos_invalidos' };

    const total = calcularTotal(lineas);
    // Si ese cliente ya tiene otro pedido ese día (D76), se anota y no se confirma solo: que una persona lo mire.
    const otros = await this.otrosPedidosDelDia(p.telefono, p.fecha);
    const observaciones = ['Anotado a mano en el panel.', otros.length > 0 ? avisoDeRepetido(otros) : ''].filter(Boolean).join(' | ');
    const prefijo = `P${hoyLocal.slice(2, 4)}${hoyLocal.slice(5, 7)}${hoyLocal.slice(8, 10)}-`;
    for (let intento = 0; intento < INTENTOS_DE_ID; intento++) {
      const id =
        prefijo +
        Array.from({ length: 5 }, () =>
          Math.min(35, Math.floor(this.azar() * 36))
            .toString(36)
            .toUpperCase(),
        ).join('');
      const creado = await this.cambios(
        `INSERT INTO pedidos (id, creado_en, telefono, nombre, comuna, direccion, fecha_entrega, estado, lineas, total, notas_repartidor, envases_a_retirar, observaciones, actualizado_en,
                              forma_pago, estado_pago, documento, numero_documento, tipo_cliente)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'Pendiente_Confirmacion', ?8, ?9, ?10, ?11, ?17, ?2, ?12, ?13, ?14, ?15, ?16) ON CONFLICT(id) DO NOTHING`,
        id,
        ahoraSegundos,
        p.telefono,
        p.nombre.trim().slice(0, 80),
        p.comuna.trim().slice(0, 80),
        sinComunaAlFinal(p.direccion.trim(), p.comuna).slice(0, 200),
        p.fecha,
        JSON.stringify(lineas),
        total,
        p.notasRepartidor.trim().slice(0, MAX_TEXTO),
        p.envasesARetirar,
        p.formaPago ?? '',
        p.estadoPago ?? 'pendiente',
        p.documento ?? '',
        (p.numeroDocumento ?? '').trim(),
        p.tipoCliente ?? '',
        observaciones,
      );
      if (creado === 0) continue; // ese número ya existe: se sortea otro
      await this.anotarHistorial(id, ahoraSegundos, quien, 'creado', 'a mano en el panel');
      if (p.confirmar && total !== null && otros.length === 0) await this.cambiarEstado(id, 'Confirmado', quien, ahoraSegundos);
      return { ok: true, valor: (await this.obtenerPedido(id)) as PedidoGuardado };
    }
    return { ok: false, error: 'conflicto' };
  }

  async historialDe(id: string): Promise<Array<{ en: number; quien: string; accion: string; detalle: string }>> {
    const filas = await this.filas('SELECT en, quien, accion, detalle FROM historial_pedidos WHERE pedido_id = ?1 ORDER BY en, id', id);
    return filas.map((f) => ({ en: numero(f.en), quien: texto(f.quien), accion: texto(f.accion), detalle: texto(f.detalle) }));
  }

  /**
   * Cambia el estado. `confirmado_por` y la fecha confirmada se llenan al confirmar. `versionVista` es el
   * `actualizadoEn` del pedido que la persona tenía en pantalla: si alguien (otra persona o el bot) lo cambió después,
   * devuelve "conflicto" y no toca nada, para que nadie confirme algo distinto de lo que vio. La versión sube con cada
   * cambio, aunque dos caigan en el mismo segundo.
   */
  async cambiarEstado(
    id: string,
    nuevo: EstadoDePedido,
    quien: string,
    ahoraSegundos: number,
    opciones: { fechaConfirmada?: string; motivo?: string; versionVista?: number } = {},
  ): Promise<ResultadoRepo<PedidoGuardado>> {
    if (!ESTADOS_DE_PEDIDO.includes(nuevo)) return { ok: false, error: 'datos_invalidos' };
    const actual = await this.obtenerPedido(id);
    if (!actual) return { ok: false, error: 'no_existe' };
    if (opciones.versionVista !== undefined && opciones.versionVista !== actual.actualizadoEn) return { ok: false, error: 'conflicto' };
    if (!TRANSICIONES[actual.estado]?.includes(nuevo)) return { ok: false, error: 'transicion_invalida' };

    let fechaConfirmada = actual.fechaConfirmada;
    if (nuevo === 'Confirmado') {
      if (actual.total === null) return { ok: false, error: 'falta_precio' };
      fechaConfirmada = opciones.fechaConfirmada ?? actual.fechaConfirmada ?? actual.fechaEntrega;
      if (!fechaValida(fechaConfirmada)) return { ok: false, error: 'fecha_invalida' };
    } else if ((nuevo === 'Pendiente_Confirmacion' || nuevo === 'Fuera_de_zona') && actual.estado === 'Confirmado') {
      // Deshacer (D70): vuelve la fecha que tenía antes de confirmar (la manda el panel) o ninguna.
      fechaConfirmada = opciones.fechaConfirmada ?? null;
      if (fechaConfirmada !== null && !fechaValida(fechaConfirmada)) return { ok: false, error: 'fecha_invalida' };
    }
    const cambiado = await this.cambios(
      `UPDATE pedidos SET estado = ?1, actualizado_en = MAX(actualizado_en + 1, ?2), fecha_confirmada = ?3,
         confirmado_por = CASE WHEN ?1 = 'Confirmado' THEN ?4 WHEN ?1 IN ('Pendiente_Confirmacion', 'Fuera_de_zona') THEN NULL ELSE confirmado_por END
       WHERE id = ?5 AND estado = ?6 AND actualizado_en = ?7`,
      nuevo,
      ahoraSegundos,
      fechaConfirmada,
      quien,
      id,
      actual.estado,
      actual.actualizadoEn,
    );
    if (cambiado === 0) return { ok: false, error: 'conflicto' };
    await this.anotarHistorial(id, ahoraSegundos, quien, `estado: ${actual.estado} -> ${nuevo}`, opciones.motivo ?? '');
    return { ok: true, valor: (await this.obtenerPedido(id)) as PedidoGuardado };
  }

  /**
   * Corrige datos del pedido. Las líneas se recalculan: el subtotal de cada una y el total salen de cantidad y precio.
   * `versionVista` funciona igual que en `cambiarEstado`.
   */
  async editarPedido(
    id: string,
    cambios: CambiosDePedido,
    quien: string,
    ahoraSegundos: number,
    versionVista?: number,
  ): Promise<ResultadoRepo<PedidoGuardado>> {
    const actual = await this.obtenerPedido(id);
    if (!actual) return { ok: false, error: 'no_existe' };
    if (versionVista !== undefined && versionVista !== actual.actualizadoEn) return { ok: false, error: 'conflicto' };
    if (!datosDePagoValidos(cambios)) return { ok: false, error: 'datos_invalidos' };
    // Sin nada que cambiar no se escribe: no sube la versión ni deja un "editado" vacío en el historial.
    if (Object.values(cambios).every((v) => v === undefined)) return { ok: true, valor: actual };
    const soloPago = Object.keys(cambios).every((clave) => CLAVES_DE_PAGO.has(clave));
    // Un pedido entregado todavía se puede marcar pagado o anotarle la factura: eso pasa después de entregar.
    if (actual.estado === 'Cancelado' || (actual.estado === 'Entregado' && !soloPago)) return { ok: false, error: 'pedido_cerrado' };

    const fechaConfirmada = cambios.fechaConfirmada === undefined ? actual.fechaConfirmada : cambios.fechaConfirmada;
    if (fechaConfirmada !== null && !fechaValida(fechaConfirmada)) return { ok: false, error: 'fecha_invalida' };

    let lineas = actual.lineas;
    if (cambios.lineas) {
      const nuevas = aLineasValidadas(cambios.lineas);
      if (!nuevas) return { ok: false, error: 'datos_invalidos' };
      lineas = nuevas;
    }
    const comuna = (cambios.comuna ?? actual.comuna).slice(0, 80);
    const direccion = sinComunaAlFinal(cambios.direccion ?? actual.direccion, cambios.comuna ?? actual.comuna).slice(0, 200);
    const notas = (cambios.notasRepartidor ?? actual.notasRepartidor).slice(0, MAX_TEXTO);
    const envases = cambios.envasesARetirar ?? actual.envasesARetirar;
    if (!Number.isInteger(envases) || envases < 0 || envases > 999) return { ok: false, error: 'datos_invalidos' };

    const hecho = await this.cambios(
      `UPDATE pedidos SET fecha_confirmada = ?1, comuna = ?2, direccion = ?3, notas_repartidor = ?4, lineas = ?5, total = ?6, actualizado_en = MAX(actualizado_en + 1, ?7), envases_a_retirar = ?10,
         forma_pago = ?11, estado_pago = ?12, documento = ?13, numero_documento = ?14, tipo_cliente = ?15
       WHERE id = ?8 AND actualizado_en = ?9`,
      fechaConfirmada,
      comuna,
      direccion,
      notas,
      JSON.stringify(lineas),
      calcularTotal(lineas),
      ahoraSegundos,
      id,
      actual.actualizadoEn,
      envases,
      cambios.formaPago ?? actual.formaPago,
      cambios.estadoPago ?? actual.estadoPago,
      cambios.documento ?? actual.documento,
      (cambios.numeroDocumento ?? actual.numeroDocumento).trim(),
      cambios.tipoCliente ?? actual.tipoCliente,
    );
    if (hecho === 0) return { ok: false, error: 'conflicto' };
    const partes = [
      cambios.lineas ? 'líneas' : '',
      cambios.fechaConfirmada !== undefined ? 'fecha' : '',
      cambios.comuna !== undefined ? 'comuna' : '',
      cambios.direccion !== undefined ? 'dirección' : '',
      cambios.notasRepartidor !== undefined ? 'notas' : '',
      cambios.envasesARetirar !== undefined ? 'envases' : '',
      cambios.formaPago !== undefined ? `forma de pago: ${cambios.formaPago || 'sin definir'}` : '',
      cambios.estadoPago !== undefined ? `pago: ${cambios.estadoPago}` : '',
      cambios.documento !== undefined ? `documento: ${cambios.documento || 'ninguno'}` : '',
      cambios.numeroDocumento !== undefined ? 'número de documento' : '',
      cambios.tipoCliente !== undefined ? `tipo de cliente: ${cambios.tipoCliente || 'sin definir'}` : '',
    ].filter(Boolean);
    await this.anotarHistorial(id, ahoraSegundos, quien, 'editado', partes.join(', '));
    return { ok: true, valor: (await this.obtenerPedido(id)) as PedidoGuardado };
  }

  /** La bandeja de avisos: sin los que nacen con un pedido, que se ven en el pedido (ver `TIPOS_DE_AVISO_DE_PEDIDO`). */
  async listarAvisos(estado: 'abierto' | 'resuelto' = 'abierto', limite = 100): Promise<AvisoGuardado[]> {
    const tope = Math.min(Math.max(Math.trunc(limite), 1), 300);
    const consulta = (foto: string) =>
      this.filas(
        `SELECT id, creado_en, tipo, telefono, nombre, resumen, motivos, texto, id_pedido, estado, resuelto_por, resuelto_en${foto} FROM avisos
         WHERE estado = ?1 AND tipo NOT IN (${TIPOS_DE_PEDIDO_SQL}) ORDER BY creado_en DESC, id DESC LIMIT ${tope}`,
        estado,
      );
    try {
      return (await consulta(', comprobante_hasta')).map(aAviso);
    } catch (falla) {
      // Sin la migración 0024 la bandeja se ve igual, sin los botones de las fotos (D132).
      if (!esFaltaDeColumna(falla)) throw falla;
      return (await consulta('')).map(aAviso);
    }
  }

  /** El wamid del mensaje que trajo el comprobante, si el aviso tiene foto vigente (D132). null si no tiene o ya venció. */
  async origenDelComprobante(id: number, ahoraSegundos: number): Promise<string | null> {
    try {
      const [fila] = await this.filas(
        'SELECT origen FROM avisos WHERE id = ?1 AND comprobante_hasta > ?2 AND origen IS NOT NULL',
        id,
        ahoraSegundos,
      );
      return fila ? String(fila.origen) : null;
    } catch (falla) {
      if (esFaltaDeColumna(falla)) return null;
      throw falla;
    }
  }

  /** false si el aviso no existe o ya estaba resuelto. */
  async resolverAviso(id: number, quien: string, ahoraSegundos: number): Promise<boolean> {
    return (
      (await this.cambios(
        "UPDATE avisos SET estado = 'resuelto', resuelto_por = ?1, resuelto_en = ?2 WHERE id = ?3 AND estado = 'abierto'",
        quien,
        ahoraSegundos,
        id,
      )) > 0
    );
  }

  /**
   * Modo copiloto (D157): el cliente pidió sin decir el tamaño o la cantidad. Queda un aviso (uno por cliente mientras siga
   * abierto) que se cierra solo cuando el pedido se completa en el chat (`cerrarPedidoAMedias`).
   */
  async avisarPedidoAMedias(telefono: string, wamid: string, escrito: string, ahoraSegundos: number): Promise<void> {
    const abierto = await this.filas(
      "SELECT 1 FROM avisos WHERE telefono = ?1 AND origen LIKE 'a-medias:%' AND estado = 'abierto' LIMIT 1",
      telefono,
    );
    if (abierto.length > 0) return;
    await this.guardarAviso(
      {
        tipo: 'escalamiento',
        telefono,
        resumen: 'Pedido a medias: falta el tamaño o la cantidad. Si lo completa en el chat, el bot lo anota; si no, anótalo tú.',
        motivos: [],
        texto: escrito,
      },
      `a-medias:${wamid}`,
      ahoraSegundos,
    );
  }

  async cerrarPedidoAMedias(telefono: string, ahoraSegundos: number): Promise<void> {
    await this.cambios(
      "UPDATE avisos SET estado = 'resuelto', resuelto_por = 'bot', resuelto_en = ?2 WHERE telefono = ?1 AND origen LIKE 'a-medias:%' AND estado = 'abierto'",
      telefono,
      ahoraSegundos,
    );
  }

  /** Deshace "Marcar resuelto": el aviso vuelve a la bandeja. */
  async reabrirAviso(id: number): Promise<boolean> {
    return (
      (await this.cambios(
        "UPDATE avisos SET estado = 'abierto', resuelto_por = NULL, resuelto_en = NULL WHERE id = ?1 AND estado = 'resuelto'",
        id,
      )) > 0
    );
  }

  async resumen(): Promise<ResumenDelPanel> {
    const [fila] = await this.filas(SQL_RESUMEN);
    return {
      porConfirmar: numero(fila?.por_confirmar),
      avisosAbiertos: numero(fila?.avisos_abiertos),
      ultimaActualizacionDePedidos: numero(fila?.ultima_actualizacion),
      ultimoAviso: numero(fila?.ultimo_aviso),
    };
  }

  /** Borra lo que el cliente escribió en los avisos de hace más de 90 días (el aviso queda, sin el texto). */
  async limpiar(ahoraSegundos: number): Promise<void> {
    if (this.azar() >= PROBABILIDAD_LIMPIEZA) return;
    await this.cambios("UPDATE avisos SET texto = '' WHERE creado_en < ?1 AND texto != ''", ahoraSegundos - RETENCION_TEXTO_SEGUNDOS);
  }
}
