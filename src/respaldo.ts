/**
 * Respaldo de la base en Google Sheets (D66). Franco pidió no depender solo de la base: si D1 fallara, los pedidos y
 * los clientes siguen en la planilla de Brunen, legibles por una persona y suficientes para reconstruir la base
 * (`scripts/restaurar-respaldo.mjs`).
 *
 * - RESPALDO_PEDIDOS: cada 30 minutos se agregan al final los pedidos nuevos o que cambiaron, con todos sus datos.
 *   Nunca se borra ni se reescribe nada: es un registro. El estado vigente de un pedido es su última fila.
 * - RESPALDO_CLIENTES: cada noche, una copia completa de las fichas (teléfonos, dirección vigente y condiciones).
 * - RESPALDO_PAGOS y RESPALDO_RENDICIONES: cada noche, una copia completa (D118). Completa y no por cambios, porque un
 *   pago puede desaparecer de la base y en un registro quedaría contado dos veces al restaurar.
 * - RESPALDO_PEDIDOS_FIJOS y RESPALDO_DIAS_SIN_REPARTO: cada noche, una copia completa (D136). Son pocos registros,
 *   pero sin ellos, al restaurar, los clientes con plan dejarían de recibir su pedido y el bot ofrecería días cerrados.
 * - Las copias nocturnas van por tandas, una en cada vuelta de la tarea (D120): copiar una hoja entera de una vez
 *   se pasaba de la CPU del plan gratis con unos cientos de pagos.
 *
 * Las celdas se escriben "tal cual" (RAW): un nombre que empieza con "=" queda como texto, no como fórmula. No se
 * respaldan las cuentas del panel ni sus claves. Si Google falla, se reintenta en una vuelta siguiente desde el mismo
 * punto, y si pasa un día sin respaldo con cambios pendientes, o sin completarse una copia nocturna, la revisión diaria
 * deja un aviso.
 */

import type { BaseDatos } from './almacen';
import { fechaHoraLocal } from './despacho';
import { ClienteSheets, type CuentaServicio } from './google';

/** La planilla de Brunen como destino del respaldo, o null si no está configurada. */
export function hojasDeRespaldo(env: { GOOGLE_SERVICE_ACCOUNT_JSON?: string; GOOGLE_SHEET_ID?: string }): HojasDeRespaldo | null {
  if (!env.GOOGLE_SERVICE_ACCOUNT_JSON || !env.GOOGLE_SHEET_ID) return null;
  try {
    const cuenta = JSON.parse(env.GOOGLE_SERVICE_ACCOUNT_JSON) as Partial<CuentaServicio>;
    if (!cuenta.client_email || !cuenta.private_key) return null;
    const cliente = new ClienteSheets({ client_email: cuenta.client_email, private_key: cuenta.private_key }, env.GOOGLE_SHEET_ID);
    return {
      titulosDeHojas: () => cliente.titulosDeHojas(),
      crearHoja: (titulo) => cliente.crearHoja(titulo),
      prepararHoja: (titulo, filas) => cliente.prepararHoja(titulo, filas),
      agregarFilas: (hoja, filas) => cliente.agregarFilas(hoja, filas),
      escribirRango: (rango, filas) => cliente.escribirRango(rango, filas),
      limpiarRango: (rango) => cliente.limpiarRango(rango),
    };
  } catch {
    return null;
  }
}

export const HOJA_PEDIDOS = 'RESPALDO_PEDIDOS';
export const HOJA_CLIENTES = 'RESPALDO_CLIENTES';
export const HOJA_PAGOS = 'RESPALDO_PAGOS';
export const HOJA_RENDICIONES = 'RESPALDO_RENDICIONES';
export const HOJA_PEDIDOS_FIJOS = 'RESPALDO_PEDIDOS_FIJOS';
export const HOJA_DIAS_SIN_REPARTO = 'RESPALDO_DIAS_SIN_REPARTO';
/** Filas con que se crea cada copia completa (encabezado incluido): a unos 20 pagos por día, más de dos años. */
export const FILAS_DE_COPIA = 20_000;
/**
 * Filas de las copias chicas (D136): un pedido fijo por cliente como máximo y unos pocos días sin reparto al año. Más
 * filas de las necesarias gastan celdas: la planilla entera admite 10 millones.
 */
export const FILAS_DE_COPIA_CHICA = 5_000;
/** Registros por tanda de las copias nocturnas (D120): con más, una vuelta se acerca a los 10 ms de CPU del plan gratis. */
export const FILAS_POR_VUELTA = 400;
/** Pedidos por vuelta (cada 30 minutos): con el historial cargado (unos 7.000), la primera copia completa toma unas 12 horas. */
export const PEDIDOS_POR_VUELTA = 300;
/** Más de esto sin respaldar, con cambios pendientes, deja un aviso. */
export const ATRASO_PARA_AVISAR_S = 26 * 3600;

export const ENCABEZADO_PEDIDOS = [
  'Respaldado_En',
  'ID_Pedido',
  'Creado',
  'Fecha_Entrega',
  'Fecha_Confirmada',
  'Estado',
  'Nombre',
  'Telefono',
  'Direccion',
  'Comuna',
  'Bidones',
  'Total',
  'Forma_Pago',
  'Estado_Pago',
  'Documento',
  'Numero_Documento',
  'Tipo_Cliente',
  'Notas_Repartidor',
  'Envases_A_Retirar',
  'Vacios_Retirados',
  'Cobrado_En_Entrega',
  'Entregado',
  'No_Entregado_Motivo',
  'Observaciones',
  'Confirmado_Por',
  'Lineas_JSON',
  'Creado_Unix',
  'Actualizado_Unix',
  'Entregado_Unix',
  'No_Entregado_Unix',
  'Cliente_Id',
] as const;

export const ENCABEZADO_CLIENTES = [
  'Cliente_Id',
  'Nombre',
  'Tipo_Cliente',
  'Telefonos',
  'Direccion_Vigente',
  'Comuna',
  'Notas_Repartidor',
  'Direcciones_Usadas',
  'Notas',
  'Actualizado',
  'Precio_Especial_20L',
  'Vacios_Pendientes',
  'Bloqueado',
  'Credito',
  'Actualizado_Unix',
  'Recibe_Desde',
  'Recibe_Hasta',
] as const;

export const ENCABEZADO_PAGOS = [
  'ID_Pago',
  'ID_Pedido',
  'Monto',
  'Forma',
  'Origen',
  'Fecha',
  'Estado',
  'Nota',
  'Informado_Por',
  'Informado',
  'Verificado_Por',
  'Verificado',
  'Informado_Unix',
  'Verificado_Unix',
] as const;

export const ENCABEZADO_RENDICIONES = [
  'Fecha',
  'Efectivo_Cobrado',
  'Bencina',
  'Entregado',
  'Nota',
  'Registrado_Por',
  'Registrado',
  'Registrado_Unix',
] as const;

export const ENCABEZADO_PEDIDOS_FIJOS = [
  'Fijo_Id',
  'Cliente_Id',
  'Nombre',
  'Telefono',
  'Bidones',
  'Cada_Dias',
  'Proxima_Fecha',
  'Activo',
  'Notas',
  'Lineas_JSON',
  'Actualizado',
  'Creado_Unix',
  'Actualizado_Unix',
] as const;

export const ENCABEZADO_DIAS_SIN_REPARTO = ['Fecha', 'Motivo', 'Creado_Por', 'Creado', 'Creado_Unix'] as const;

/** Lo que el respaldo necesita de la planilla (en las pruebas, un doble en memoria). */
export interface HojasDeRespaldo {
  titulosDeHojas(): Promise<string[]>;
  crearHoja(titulo: string): Promise<void>;
  /** La crea o la agranda para que tenga al menos esas filas. */
  prepararHoja(titulo: string, filas: number): Promise<void>;
  agregarFilas(hoja: string, filas: ReadonlyArray<ReadonlyArray<string | number>>): Promise<void>;
  escribirRango(rango: string, filas: ReadonlyArray<ReadonlyArray<string | number>>): Promise<void>;
  limpiarRango(rango: string): Promise<void>;
}

type Celda = string | number;
type Fila = Record<string, unknown>;

const COLUMNAS_SQL = `id, creado_en, telefono, nombre, comuna, direccion, fecha_entrega, fecha_confirmada, estado, lineas, total,
  notas_repartidor, envases_a_retirar, observaciones, confirmado_por, actualizado_en, forma_pago, estado_pago, documento,
  numero_documento, tipo_cliente, cliente_id, entregado_en, vacios_retirados, cobrado_en_entrega, no_entregado_en, no_entregado_motivo`;

const texto = (valor: unknown): string => (valor === null || valor === undefined ? '' : String(valor));
const numero = (valor: unknown): Celda => (typeof valor === 'number' && Number.isFinite(valor) ? valor : '');

/** "2026-11-14 10:32", en hora de Santiago. */
export function fechaHoraLegible(segundos: unknown): string {
  if (typeof segundos !== 'number' || !Number.isFinite(segundos) || segundos <= 0) return '';
  const desfase = desfaseDelDia(segundos);
  if (desfase === null) {
    const local = fechaHoraLocal(new Date(segundos * 1000));
    return `${local.fecha} ${String(local.hora).padStart(2, '0')}:${String(local.minuto).padStart(2, '0')}`;
  }
  return new Date((segundos + desfase) * 1000).toISOString().slice(0, 16).replace('T', ' ');
}

/**
 * Cuántos segundos hay que sumarle a la hora UTC para tener la de Santiago, por día UTC. Convertir cada fecha con Intl
 * gasta CPU (500 pedidos son 1.500 fechas, unos 10 ms: todo el plan gratis), y el desfase solo cambia dos veces al año.
 * null = ese día cambia el horario (verano o invierno): esas fechas se convierten una por una.
 */
const desfasesPorDia = new Map<number, number | null>();

function desfaseDelDia(segundos: number): number | null {
  const dia = Math.floor(segundos / 86_400);
  let desfase = desfasesPorDia.get(dia);
  if (desfase === undefined) {
    const inicio = desfaseEn(dia * 86_400);
    desfase = inicio === desfaseEn(dia * 86_400 + 86_399) ? inicio : null;
    if (desfasesPorDia.size > 5000) desfasesPorDia.clear();
    desfasesPorDia.set(dia, desfase);
  }
  return desfase;
}

function desfaseEn(segundos: number): number {
  const local = fechaHoraLocal(new Date(segundos * 1000));
  const [ano, mes, dia] = local.fecha.split('-').map(Number) as [number, number, number];
  const comoUtc = Date.UTC(ano, mes - 1, dia, local.hora, local.minuto) / 1000;
  return comoUtc - (segundos - (segundos % 60));
}

/** "3 × 20 L, 1 × 12 L" a partir de las líneas guardadas. */
export function bidonesEnTexto(lineasJson: unknown): string {
  try {
    const lineas = JSON.parse(texto(lineasJson)) as Array<{ tipo?: unknown; cantidad?: unknown }>;
    return Array.isArray(lineas) ? lineas.map((l) => `${texto(l.cantidad)} × ${texto(l.tipo).replace('L', ' L')}`).join(', ') : '';
  } catch {
    return '';
  }
}

/** Una fila de RESPALDO_PEDIDOS, en el orden de `ENCABEZADO_PEDIDOS`. */
export function filaDePedido(p: Fila, respaldadoEn: number): Celda[] {
  return [
    fechaHoraLegible(respaldadoEn),
    texto(p.id),
    fechaHoraLegible(p.creado_en),
    texto(p.fecha_entrega),
    texto(p.fecha_confirmada),
    texto(p.estado),
    texto(p.nombre),
    texto(p.telefono),
    texto(p.direccion),
    texto(p.comuna),
    bidonesEnTexto(p.lineas),
    numero(p.total),
    texto(p.forma_pago),
    texto(p.estado_pago),
    texto(p.documento),
    texto(p.numero_documento),
    texto(p.tipo_cliente),
    texto(p.notas_repartidor),
    numero(p.envases_a_retirar),
    numero(p.vacios_retirados),
    numero(p.cobrado_en_entrega),
    fechaHoraLegible(p.entregado_en),
    texto(p.no_entregado_motivo),
    texto(p.observaciones),
    texto(p.confirmado_por),
    texto(p.lineas),
    numero(p.creado_en),
    numero(p.actualizado_en),
    numero(p.entregado_en),
    numero(p.no_entregado_en),
    numero(p.cliente_id),
  ];
}

/**
 * Hasta dónde llegó el respaldo de una hoja. En RESPALDO_PEDIDOS, `hasta` y `ultimoId` son el último pedido copiado. En
 * las copias nocturnas, `hasta` es la noche (20261114), `ultimoId` el último registro de la tanda (o `FIN`) y `filas`
 * las que lleva esa copia.
 */
interface Marca {
  hasta: number;
  ultimoId: string;
  filas: number;
  ultimoOk: number | null;
  ultimoError: string;
}

/** En `ultimoId`, que la copia de esa noche ya terminó. */
const FIN = 'fin';

export class RepositorioRespaldo {
  constructor(private readonly db: BaseDatos) {}

  async marca(hoja: string): Promise<Marca> {
    const [fila] = ((
      await this.db.prepare('SELECT hasta, ultimo_id, filas, ultimo_ok, ultimo_error FROM respaldos WHERE hoja = ?1').bind(hoja).run()
    ).results ?? []) as Fila[];
    return {
      hasta: Number(fila?.hasta ?? 0),
      ultimoId: texto(fila?.ultimo_id),
      filas: Number(fila?.filas ?? 0),
      ultimoOk: typeof fila?.ultimo_ok === 'number' ? fila.ultimo_ok : null,
      ultimoError: texto(fila?.ultimo_error),
    };
  }

  /** Anota que empieza la copia de una noche, antes de hacer nada: si la tarea se corta, queda rastro de que no terminó. */
  async empezarCopia(hoja: string, noche: number, inicio: string): Promise<void> {
    await this.db
      .prepare(
        `INSERT INTO respaldos (hoja, hasta, ultimo_id, filas) VALUES (?1, ?2, ?3, 0) ON CONFLICT (hoja) DO UPDATE SET hasta = ?2, ultimo_id = ?3, filas = 0`,
      )
      .bind(hoja, noche, inicio)
      .run();
  }

  /** Anota una tanda que salió bien. `completaEn` solo viene cuando fue la última. */
  async anotarTanda(hoja: string, noche: number, ultimoId: string, filas: number, completaEn: number | null): Promise<void> {
    await this.db
      .prepare(
        `INSERT INTO respaldos (hoja, hasta, ultimo_id, filas, ultimo_ok, ultimo_error) VALUES (?1, ?2, ?3, ?4, ?5, '')
         ON CONFLICT (hoja) DO UPDATE SET hasta = ?2, ultimo_id = ?3, filas = ?4, ultimo_ok = COALESCE(?5, respaldos.ultimo_ok), ultimo_error = ''`,
      )
      .bind(hoja, noche, ultimoId, filas, completaEn)
      .run();
  }

  async avanzar(hoja: string, hasta: number, ultimoId: string, filasNuevas: number, ahora: number): Promise<void> {
    await this.db
      .prepare(
        `INSERT INTO respaldos (hoja, hasta, ultimo_id, filas, ultimo_ok, ultimo_error) VALUES (?1, ?2, ?3, ?4, ?5, '')
         ON CONFLICT (hoja) DO UPDATE SET hasta = ?2, ultimo_id = ?3, filas = respaldos.filas + ?4, ultimo_ok = ?5, ultimo_error = ''`,
      )
      .bind(hoja, hasta, ultimoId, filasNuevas, ahora)
      .run();
  }

  async anotarError(hoja: string, error: string): Promise<void> {
    await this.db
      .prepare(`INSERT INTO respaldos (hoja, ultimo_error) VALUES (?1, ?2) ON CONFLICT (hoja) DO UPDATE SET ultimo_error = ?2`)
      .bind(hoja, error.slice(0, 300))
      .run();
  }

  /** Los pedidos que cambiaron después de la marca, del más antiguo al más nuevo. */
  async pedidosDesde(hasta: number, ultimoId: string, limite: number): Promise<Fila[]> {
    const r = await this.db
      .prepare(
        `SELECT ${COLUMNAS_SQL} FROM pedidos WHERE actualizado_en > ?1 OR (actualizado_en = ?1 AND id > ?2)
         ORDER BY actualizado_en, id LIMIT ?3`,
      )
      .bind(hasta, ultimoId, limite)
      .run();
    return (r.results ?? []) as Fila[];
  }

  /** ¿Hay pedidos sin respaldar? (Para no avisar de un atraso cuando no hubo nada que copiar.) */
  async hayPendientes(hasta: number, ultimoId: string): Promise<boolean> {
    return (await this.pedidosDesde(hasta, ultimoId, 1)).length > 0;
  }

  /** Una página de todos los pedidos, por número, para la descarga en Excel del panel. */
  async pagina(despuesDe: string, limite: number): Promise<Fila[]> {
    const r = await this.db.prepare(`SELECT ${COLUMNAS_SQL} FROM pedidos WHERE id > ?1 ORDER BY id LIMIT ?2`).bind(despuesDe, limite).run();
    return (r.results ?? []) as Fila[];
  }

  /** Cómo va el respaldo de cada hoja, para mostrarlo en el panel. */
  async estado(): Promise<Array<{ hoja: string; filas: number; ultimoOk: number | null; ultimoError: string }>> {
    const r = await this.db.prepare('SELECT hoja, filas, ultimo_ok, ultimo_error FROM respaldos ORDER BY hoja').bind().run();
    return ((r.results ?? []) as Fila[]).map((f) => ({
      hoja: texto(f.hoja),
      filas: Number(f.filas ?? 0),
      ultimoOk: typeof f.ultimo_ok === 'number' ? f.ultimo_ok : null,
      ultimoError: texto(f.ultimo_error),
    }));
  }

  /** Las fichas que siguen a `despuesDe`, por número. */
  async clientes(despuesDe: number, limite: number): Promise<Fila[]> {
    const r = await this.db
      .prepare(
        `SELECT c.id, c.nombre, c.tipo_cliente, c.notas, c.actualizado_en,
           c.precio_especial_20l, c.vacios_pendientes, c.bloqueado, c.credito, c.recibe_desde, c.recibe_hasta,
           (SELECT group_concat(t.telefono, ' ') FROM telefonos_cliente t WHERE t.cliente_id = c.id) AS telefonos,
           d.direccion, d.comuna, d.notas_repartidor,
           (SELECT COUNT(*) FROM direcciones_cliente x WHERE x.cliente_id = c.id) AS direcciones
         FROM clientes c
         LEFT JOIN direcciones_cliente d ON d.id = (
           SELECT id FROM direcciones_cliente WHERE cliente_id = c.id ORDER BY ultimo_uso DESC, id DESC LIMIT 1)
         WHERE c.id > ?1 ORDER BY c.id LIMIT ?2`,
      )
      .bind(despuesDe, limite)
      .run();
    return (r.results ?? []) as Fila[];
  }

  /** Los pagos anteriores a `antesDe`. Los más nuevos primero: si algún día no caben, quedan fuera los más antiguos. */
  async pagos(antesDe: number, limite: number): Promise<Fila[]> {
    const r = await this.db
      .prepare(
        `SELECT id, pedido_id, monto, forma, origen, fecha, estado, nota, informado_por, informado_en, verificado_por, verificado_en
         FROM pagos WHERE id < ?1 ORDER BY id DESC LIMIT ?2`,
      )
      .bind(antesDe, limite)
      .run();
    return (r.results ?? []) as Fila[];
  }

  /** Las rendiciones de días anteriores a `antesDe`, de la más nueva a la más antigua. */
  async rendiciones(antesDe: string, limite: number): Promise<Fila[]> {
    const r = await this.db
      .prepare(
        'SELECT fecha, efectivo_cobrado, bencina, entregado, nota, registrado_por, registrado_en FROM rendiciones WHERE fecha < ?1 ORDER BY fecha DESC LIMIT ?2',
      )
      .bind(antesDe, limite)
      .run();
    return (r.results ?? []) as Fila[];
  }

  /** Los pedidos fijos que siguen a `despuesDe`, por número, con el nombre de la ficha para leerlos en la planilla. */
  async pedidosFijos(despuesDe: number, limite: number): Promise<Fila[]> {
    const r = await this.db
      .prepare(
        `SELECT f.id, f.cliente_id, c.nombre, f.telefono, f.lineas, f.cada_dias, f.proxima_fecha, f.activo, f.notas, f.creado_en, f.actualizado_en
         FROM pedidos_fijos f LEFT JOIN clientes c ON c.id = f.cliente_id WHERE f.id > ?1 ORDER BY f.id LIMIT ?2`,
      )
      .bind(despuesDe, limite)
      .run();
    return (r.results ?? []) as Fila[];
  }

  /** Los días sin reparto anteriores a `antesDe`, del más nuevo al más antiguo: los que vienen quedan arriba. */
  async diasSinReparto(antesDe: string, limite: number): Promise<Fila[]> {
    const r = await this.db
      .prepare('SELECT fecha, motivo, creado_por, creado_en FROM dias_sin_reparto WHERE fecha < ?1 ORDER BY fecha DESC LIMIT ?2')
      .bind(antesDe, limite)
      .run();
    return (r.results ?? []) as Fila[];
  }
}

/** Crea la hoja con su encabezado si todavía no existe. */
async function asegurarHoja(hojas: HojasDeRespaldo, titulo: string, encabezado: readonly string[]): Promise<void> {
  if (!(await hojas.titulosDeHojas()).includes(titulo)) await hojas.crearHoja(titulo);
  await hojas.escribirRango(`${titulo}!A1`, [encabezado]);
}

/** Una vuelta del respaldo de pedidos. Devuelve cuántos pedidos copió. */
export async function respaldarPedidos(db: BaseDatos, hojas: HojasDeRespaldo, ahora: number): Promise<number> {
  const repo = new RepositorioRespaldo(db);
  const marca = await repo.marca(HOJA_PEDIDOS);
  const pedidos = await repo.pedidosDesde(marca.hasta, marca.ultimoId, PEDIDOS_POR_VUELTA);
  if (pedidos.length === 0) return 0;
  try {
    if (marca.filas === 0) await asegurarHoja(hojas, HOJA_PEDIDOS, ENCABEZADO_PEDIDOS);
    await hojas.agregarFilas(
      HOJA_PEDIDOS,
      pedidos.map((p) => filaDePedido(p, ahora)),
    );
  } catch (falla) {
    await repo.anotarError(HOJA_PEDIDOS, falla instanceof Error ? falla.message : String(falla));
    throw falla;
  }
  const ultimo = pedidos[pedidos.length - 1] as Fila;
  await repo.avanzar(HOJA_PEDIDOS, Number(ultimo.actualizado_en), texto(ultimo.id), pedidos.length, ahora);
  return pedidos.length;
}

function filaDeCliente(c: Fila): Celda[] {
  return [
    numero(c.id),
    texto(c.nombre),
    texto(c.tipo_cliente),
    texto(c.telefonos),
    texto(c.direccion),
    texto(c.comuna),
    texto(c.notas_repartidor),
    numero(c.direcciones),
    texto(c.notas),
    fechaHoraLegible(c.actualizado_en),
    numero(c.precio_especial_20l),
    numero(c.vacios_pendientes),
    numero(c.bloqueado),
    numero(c.credito),
    numero(c.actualizado_en),
    texto(c.recibe_desde),
    texto(c.recibe_hasta),
  ];
}

function filaDePago(p: Fila): Celda[] {
  return [
    numero(p.id),
    texto(p.pedido_id),
    numero(p.monto),
    texto(p.forma),
    texto(p.origen),
    texto(p.fecha),
    texto(p.estado),
    texto(p.nota),
    texto(p.informado_por),
    fechaHoraLegible(p.informado_en),
    texto(p.verificado_por),
    fechaHoraLegible(p.verificado_en),
    numero(p.informado_en),
    numero(p.verificado_en),
  ];
}

function filaDeRendicion(r: Fila): Celda[] {
  return [
    texto(r.fecha),
    numero(r.efectivo_cobrado),
    numero(r.bencina),
    numero(r.entregado),
    texto(r.nota),
    texto(r.registrado_por),
    fechaHoraLegible(r.registrado_en),
    numero(r.registrado_en),
  ];
}

function filaDePedidoFijo(f: Fila): Celda[] {
  return [
    numero(f.id),
    numero(f.cliente_id),
    texto(f.nombre),
    texto(f.telefono),
    bidonesEnTexto(f.lineas),
    numero(f.cada_dias),
    texto(f.proxima_fecha),
    numero(f.activo),
    texto(f.notas),
    texto(f.lineas),
    fechaHoraLegible(f.actualizado_en),
    numero(f.creado_en),
    numero(f.actualizado_en),
  ];
}

function filaDeDiaSinReparto(d: Fila): Celda[] {
  return [texto(d.fecha), texto(d.motivo), texto(d.creado_por), fechaHoraLegible(d.creado_en), numero(d.creado_en)];
}

/** Una de las copias que se rehacen cada noche. */
interface Copia {
  hoja: string;
  encabezado: readonly string[];
  /** El cursor de la primera tanda: desde dónde se empieza a leer. */
  inicio: string;
  leer(repo: RepositorioRespaldo, cursor: string, limite: number): Promise<Fila[]>;
  /** Lo que identifica a un registro, para seguir desde él en la tanda siguiente. */
  clave: 'id' | 'fecha';
  fila(registro: Fila): Celda[];
  /** Filas con que se crea la hoja (encabezado incluido); sin esto, `FILAS_DE_COPIA`. */
  tope?: number;
}

/** En el orden en que se hacen. */
const COPIAS: readonly Copia[] = [
  {
    hoja: HOJA_CLIENTES,
    encabezado: ENCABEZADO_CLIENTES,
    inicio: '0',
    clave: 'id',
    fila: filaDeCliente,
    leer: (r, cursor, limite) => r.clientes(Number(cursor), limite),
  },
  {
    hoja: HOJA_PAGOS,
    encabezado: ENCABEZADO_PAGOS,
    inicio: String(Number.MAX_SAFE_INTEGER),
    clave: 'id',
    fila: filaDePago,
    leer: (r, cursor, limite) => r.pagos(Number(cursor), limite),
  },
  {
    hoja: HOJA_RENDICIONES,
    encabezado: ENCABEZADO_RENDICIONES,
    inicio: '9999-99-99',
    clave: 'fecha',
    fila: filaDeRendicion,
    leer: (r, cursor, limite) => r.rendiciones(cursor, limite),
  },
  {
    hoja: HOJA_PEDIDOS_FIJOS,
    encabezado: ENCABEZADO_PEDIDOS_FIJOS,
    inicio: '0',
    clave: 'id',
    fila: filaDePedidoFijo,
    tope: FILAS_DE_COPIA_CHICA,
    leer: (r, cursor, limite) => r.pedidosFijos(Number(cursor), limite),
  },
  {
    hoja: HOJA_DIAS_SIN_REPARTO,
    encabezado: ENCABEZADO_DIAS_SIN_REPARTO,
    inicio: '9999-99-99',
    clave: 'fecha',
    fila: filaDeDiaSinReparto,
    tope: FILAS_DE_COPIA_CHICA,
    leer: (r, cursor, limite) => r.diasSinReparto(cursor, limite),
  },
];

export interface Tanda {
  hoja: string;
  /** Las filas que lleva la copia de esta noche. */
  filas: number;
  terminada: boolean;
}

/**
 * Hace la siguiente tanda de las copias de esta noche, o devuelve null si todas ya están. Una copia que falló deja
 * pasar a las otras y se reintenta desde el mismo punto.
 */
export async function copiarTanda(db: BaseDatos, hojas: HojasDeRespaldo, ahora: number): Promise<Tanda | null> {
  const repo = new RepositorioRespaldo(db);
  const noche = Number(fechaHoraLocal(new Date(ahora * 1000)).fecha.replaceAll('-', ''));
  const pendientes: Array<{ copia: Copia; marca: Marca }> = [];
  for (const copia of COPIAS) {
    const marca = await repo.marca(copia.hoja);
    if (marca.hasta !== noche || marca.ultimoId !== FIN) pendientes.push({ copia, marca });
  }
  const turno = pendientes.find((p) => !p.marca.ultimoError) ?? pendientes[0];
  if (!turno) return null;
  const { copia, marca } = turno;
  const nueva = marca.hasta !== noche;
  const cursor = nueva ? copia.inicio : marca.ultimoId;
  const escritas = nueva ? 0 : marca.filas;
  const tope = copia.tope ?? FILAS_DE_COPIA;
  const limite = Math.min(FILAS_POR_VUELTA, tope - 2 - escritas);
  try {
    if (nueva) await repo.empezarCopia(copia.hoja, noche, cursor);
    const registros = await copia.leer(repo, cursor, limite);
    const filas = registros.map(copia.fila);
    const total = escritas + filas.length;
    // Primero se escribe lo nuevo encima de la copia anterior y solo al final se borra lo que sobra abajo.
    if (escritas === 0) {
      await hojas.prepararHoja(copia.hoja, tope);
      await hojas.escribirRango(`${copia.hoja}!A1`, [copia.encabezado, ...filas]);
    } else if (filas.length > 0) {
      await hojas.escribirRango(`${copia.hoja}!A${escritas + 2}`, filas);
    }
    const terminada = filas.length < limite || total >= tope - 2;
    if (terminada) await hojas.limpiarRango(`${copia.hoja}!A${total + 2}:Z`);
    await repo.anotarTanda(
      copia.hoja,
      noche,
      terminada ? FIN : texto(registros[registros.length - 1]?.[copia.clave]),
      total,
      terminada ? ahora : null,
    );
    return { hoja: copia.hoja, filas: total, terminada };
  } catch (falla) {
    await repo.anotarError(copia.hoja, falla instanceof Error ? falla.message : String(falla));
    throw falla;
  }
}

/**
 * Las copias nocturnas que llevan más de `ATRASO_PARA_AVISAR_S` sin completarse (o que empezaron y nunca terminaron),
 * con el primer error anotado; si no hay ninguna, null. Lo usa la revisión diaria.
 */
export async function copiasAtrasadas(db: BaseDatos, ahora: number): Promise<{ hojas: string[]; error: string } | null> {
  const repo = new RepositorioRespaldo(db);
  const hojas: string[] = [];
  let error = '';
  for (const { hoja } of COPIAS) {
    const marca = await repo.marca(hoja);
    // `hasta` en 0: todavía no ha empezado ninguna (recién publicado). No se avisa.
    if (marca.hasta === 0 || (marca.ultimoOk !== null && ahora - marca.ultimoOk < ATRASO_PARA_AVISAR_S)) continue;
    hojas.push(hoja);
    error ||= marca.ultimoError;
  }
  return hojas.length > 0 ? { hojas, error } : null;
}

/**
 * Segundos desde el último respaldo de pedidos que salió bien, si hay pedidos esperando y pasó más de
 * `ATRASO_PARA_AVISAR_S`; si no, null. Lo usa la revisión diaria para avisar.
 */
export async function respaldoAtrasado(db: BaseDatos, ahora: number): Promise<{ segundos: number; error: string } | null> {
  const repo = new RepositorioRespaldo(db);
  const marca = await repo.marca(HOJA_PEDIDOS);
  if (!(await repo.hayPendientes(marca.hasta, marca.ultimoId))) return null;
  const desde = marca.ultimoOk ?? 0;
  if (marca.ultimoOk !== null && ahora - desde < ATRASO_PARA_AVISAR_S) return null;
  // Nunca respaldado y sin error: todavía no corrió la primera vuelta (recién publicado). No se avisa.
  if (marca.ultimoOk === null && !marca.ultimoError) return null;
  return { segundos: ahora - desde, error: marca.ultimoError };
}
