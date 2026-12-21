/**
 * El tablero del panel y sus finanzas (D172). Franco pidió que el panel sea "como un dashboard", con métricas y finanzas
 * (2026-12-20), siguiendo las maquetas V07 y V08.
 *
 * Reglas, para que ninguna cifra mienta:
 *  - **Vendido** es lo entregado: la suma del total de los pedidos entregados en el período, por su día de entrega.
 *  - **Cobrado** es lo que el cliente pagó de eso: el total si el pedido está "pagado" (así cuentan los del Excel, que
 *    llegan pagados sin pagos anotados) y, si no, lo informado (abonos y pagos por verificar).
 *  - **Verificado** es lo que una persona vio llegar: el total si está "pagado" y, si no, lo verificado.
 *  - **Por cobrar** es lo vendido menos lo cobrado en el período. La **deuda de los clientes** es la de siempre, con la
 *    misma condición que "Lo que deben los clientes" en Cobros (`saldos`, src/cobros.ts).
 *  - Un pedido sin precio no suma pesos: se cuenta aparte para que una persona le ponga precio.
 *  - La **caja** sale de las rendiciones del efectivo (D107): lo cobrado en efectivo, la bencina pagada con él y lo que
 *    el repartidor entregó. No hay otros gastos registrados, así que no se calcula utilidad ni margen.
 *
 * Las sumas se hacen en la base (SQL), no en el Worker: así el tiempo de CPU del plan gratis no crece con el historial.
 * Cada consulta lee solo el rango de días que pide, por el índice del día de entrega (`idx_pedidos_dia`).
 */

import type { BaseDatos } from './almacen';
import { sumarDias } from './despacho';
import { TIPOS } from './estadisticas';
import { NOMBRE_DEL_NEGOCIO } from './negocio';
import type { TipoBidon } from './precios';

export type Bidones = Record<TipoBidon, number> & { total: number };

export interface TableroDelDia {
  fecha: string;
  pedidos: { total: number; porConfirmar: number; confirmados: number; enRuta: number; entregados: number; noEntregados: number };
  /** Bidones de todos los pedidos del día que siguen en pie (sin los cancelados). */
  bidones: Bidones;
  /** Bidones de los pedidos ya entregados. */
  entregados: Bidones;
  dinero: { vendido: number; cobrado: number; sinPrecio: number };
  /** El mismo día de la semana pasada, para comparar sin inventar tendencias. */
  semanaPasada: { fecha: string; pedidos: number; bidones: number };
  /** Los últimos 14 días, del más antiguo a hoy: bidones entregados y lo vendido. */
  dias: Array<{ fecha: string; bidones: number; vendido: number }>;
}

export type NombreDePeriodo = '7d' | '30d' | 'mes' | 'mes-anterior' | 'anio';
export const PERIODOS: readonly NombreDePeriodo[] = ['7d', '30d', 'mes', 'mes-anterior', 'anio'];

export interface Periodo {
  nombre: string;
  desde: string;
  hasta: string;
  agrupar: 'dia' | 'mes';
}

export interface Grupo {
  clave: string;
  pedidos: number;
  vendido: number;
  bidones: number;
}

export interface Finanzas {
  periodo: Periodo;
  dinero: { vendido: number; cobrado: number; verificado: number; porCobrar: number; sinPrecio: number };
  /** Pedidos entregados en el período. */
  pedidos: number;
  bidones: Bidones;
  serie: Array<{ clave: string; vendido: number; cobrado: number; bidones: number }>;
  porFormaDePago: Grupo[];
  porTipoDeCliente: Grupo[];
  /** Las comunas con más venta, como mucho 12 (las que atiende Brunen). */
  porComuna: Grupo[];
  clientes: { activos: number; nuevos: number };
  /** Quién confirmó los pedidos entregados: el bot solo (D126), una persona, o el Excel histórico (D168). */
  confirmacion: { bot: number; personas: number; historial: number };
  caja: { dias: number; efectivo: number; bencina: number; entregado: number };
  /** Lo que deben los clientes hoy, de cualquier fecha. */
  deudaDeClientes: number;
}

const DIAS_DEL_TABLERO = 14;
const MAX_COMUNAS = 12;

const cero = (): Bidones => ({ '20L': 0, '12L': 0, '10L': 0, total: 0 });
const numero = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : Number(v) || 0);
const esTipo = (t: unknown): t is TipoBidon => typeof t === 'string' && (TIPOS as readonly string[]).includes(t);

async function filas(db: BaseDatos, sql: string, ...valores: unknown[]): Promise<Array<Record<string, unknown>>> {
  const r = await db
    .prepare(sql)
    .bind(...valores)
    .run();
  return (r.results ?? []) as Array<Record<string, unknown>>;
}

/** Las líneas de un pedido; una fila dañada cuenta como pedido sin bidones, no rompe la cuenta. */
function lineasDe(texto: unknown): Array<{ tipo: unknown; cantidad: unknown }> {
  if (typeof texto !== 'string') return [];
  try {
    const lineas: unknown = JSON.parse(texto);
    return Array.isArray(lineas) ? (lineas as Array<{ tipo: unknown; cantidad: unknown }>) : [];
  } catch {
    return [];
  }
}

function sumarLineas(destino: Bidones, texto: unknown): number {
  let suma = 0;
  for (const l of lineasDe(texto)) {
    const cantidad = numero(l.cantidad);
    if (!esTipo(l.tipo) || cantidad <= 0) continue;
    destino[l.tipo] += cantidad;
    destino.total += cantidad;
    suma += cantidad;
  }
  return suma;
}

// Las mismas expresiones en todas las consultas, para que el tablero, la serie y los totales calcen entre sí.
const DIA = 'COALESCE(fecha_confirmada, fecha_entrega)';
const DIA_DE_Q = 'COALESCE(q.fecha_confirmada, q.fecha_entrega)';
const LINEAS_VALIDAS = "CASE WHEN json_valid(lineas) THEN lineas ELSE '[]' END";
const COBRADO = "CASE WHEN total IS NULL THEN 0 WHEN estado_pago = 'pagado' THEN total ELSE MIN(monto_pagado, total) END";
const VERIFICADO = "CASE WHEN total IS NULL THEN 0 WHEN estado_pago = 'pagado' THEN total ELSE MIN(monto_verificado, total) END";
/** Bidones de una fila de `e` (solo los tres tamaños que vende Brunen). */
const BIDONES_DE_LA_FILA = `(SELECT COALESCE(SUM(json_extract(l.value, '$.cantidad')), 0) FROM json_each(e.lineas) l
  WHERE json_extract(l.value, '$.tipo') IN ('20L', '12L', '10L') AND json_extract(l.value, '$.cantidad') > 0)`;
/** Los pedidos entregados entre ?1 y ?2, con lo que necesitan las sumas. `+estado` deja que SQLite use el índice del día. */
const ENTREGADOS = `WITH e AS (
  SELECT ${DIA} AS dia, total, estado_pago, monto_pagado, monto_verificado, forma_pago, tipo_cliente, comuna, telefono,
         cliente_id, confirmado_por, ${LINEAS_VALIDAS} AS lineas
  FROM pedidos WHERE +estado = 'Entregado' AND ${DIA} BETWEEN ?1 AND ?2)`;

export async function tableroDelDia(db: BaseDatos, fecha: string): Promise<TableroDelDia> {
  const haceUnaSemana = sumarDias(fecha, -7);
  const primerDia = sumarDias(fecha, -(DIAS_DEL_TABLERO - 1));
  const [delDia, deLaSemanaPasada, porDia] = await Promise.all([
    filas(
      db,
      `SELECT estado, no_entregado_en, total, estado_pago, monto_pagado, lineas FROM pedidos
       WHERE ${DIA} = ?1 AND estado != 'Cancelado' LIMIT 500`,
      fecha,
    ),
    filas(db, `SELECT lineas FROM pedidos WHERE ${DIA} = ?1 AND estado != 'Cancelado' LIMIT 500`, haceUnaSemana),
    filas(
      db,
      `${ENTREGADOS} SELECT dia, COALESCE(SUM(total), 0) AS vendido, COALESCE(SUM(${BIDONES_DE_LA_FILA}), 0) AS bidones
       FROM e GROUP BY dia`,
      primerDia,
      fecha,
    ),
  ]);

  const pedidos = { total: 0, porConfirmar: 0, confirmados: 0, enRuta: 0, entregados: 0, noEntregados: 0 };
  const bidones = cero();
  const entregados = cero();
  const dinero = { vendido: 0, cobrado: 0, sinPrecio: 0 };
  for (const p of delDia) {
    pedidos.total++;
    sumarLineas(bidones, p.lineas);
    const estado = String(p.estado);
    if (estado === 'Entregado') {
      pedidos.entregados++;
      sumarLineas(entregados, p.lineas);
      if (p.total === null || p.total === undefined) dinero.sinPrecio++;
      else {
        const total = numero(p.total);
        dinero.vendido += total;
        dinero.cobrado += p.estado_pago === 'pagado' ? total : Math.min(numero(p.monto_pagado), total);
      }
    } else if (p.no_entregado_en !== null && p.no_entregado_en !== undefined) pedidos.noEntregados++;
    else if (estado === 'Pendiente_Confirmacion' || estado === 'Fuera_de_zona') pedidos.porConfirmar++;
    else if (estado === 'Confirmado') pedidos.confirmados++;
    else if (estado === 'En_Ruta') pedidos.enRuta++;
  }

  const semana = cero();
  for (const p of deLaSemanaPasada) sumarLineas(semana, p.lineas);

  const delRango = new Map(porDia.map((f) => [String(f.dia), f]));
  const dias = Array.from({ length: DIAS_DEL_TABLERO }, (_, i) => {
    const dia = sumarDias(primerDia, i);
    const f = delRango.get(dia);
    return { fecha: dia, bidones: numero(f?.bidones), vendido: numero(f?.vendido) };
  });

  return {
    fecha,
    pedidos,
    bidones,
    entregados,
    dinero,
    semanaPasada: { fecha: haceUnaSemana, pedidos: deLaSemanaPasada.length, bidones: semana.total },
    dias,
  };
}

/** El primer día del mes de `fecha` (YYYY-MM-01). */
const inicioDeMes = (fecha: string): string => `${fecha.slice(0, 7)}-01`;

export function periodoDe(nombre: string, hoy: string): Periodo | null {
  switch (nombre) {
    case '7d':
      return { nombre, desde: sumarDias(hoy, -6), hasta: hoy, agrupar: 'dia' };
    case '30d':
      return { nombre, desde: sumarDias(hoy, -29), hasta: hoy, agrupar: 'dia' };
    case 'mes':
      return { nombre, desde: inicioDeMes(hoy), hasta: hoy, agrupar: 'dia' };
    case 'mes-anterior': {
      const finDelAnterior = sumarDias(inicioDeMes(hoy), -1);
      return { nombre, desde: inicioDeMes(finDelAnterior), hasta: finDelAnterior, agrupar: 'dia' };
    }
    case 'anio':
      return { nombre, desde: `${hoy.slice(0, 4)}-01-01`, hasta: hoy, agrupar: 'mes' };
    default:
      return null;
  }
}

/** Las claves de la serie, sin huecos: cada día del período, o cada mes. */
function clavesDe(periodo: Periodo): string[] {
  const claves: string[] = [];
  if (periodo.agrupar === 'dia') {
    for (let d = periodo.desde; d <= periodo.hasta && claves.length < 400; d = sumarDias(d, 1)) claves.push(d);
    return claves;
  }
  let [anio, mes] = periodo.desde.split('-').map(Number) as [number, number];
  const fin = periodo.hasta.slice(0, 7);
  for (;;) {
    const clave = `${anio}-${String(mes).padStart(2, '0')}`;
    if (clave > fin || claves.length >= 36) return claves;
    claves.push(clave);
    mes++;
    if (mes > 12) {
      mes = 1;
      anio++;
    }
  }
}

/** Suma a un grupo (forma de pago, tipo de cliente o comuna) y devuelve la lista ordenada por lo vendido. */
function acumular(mapa: Map<string, Grupo>, clave: string, f: { pedidos: number; vendido: number; bidones: number }): void {
  const g = mapa.get(clave) ?? { clave, pedidos: 0, vendido: 0, bidones: 0 };
  g.pedidos += f.pedidos;
  g.vendido += f.vendido;
  g.bidones += f.bidones;
  mapa.set(clave, g);
}
const ordenados = (mapa: Map<string, Grupo>, limite = 50): Grupo[] =>
  [...mapa.values()].sort((a, b) => b.vendido - a.vendido || b.pedidos - a.pedidos || a.clave.localeCompare(b.clave)).slice(0, limite);

export async function finanzasDe(db: BaseDatos, periodo: Periodo): Promise<Finanzas> {
  const { desde, hasta } = periodo;
  const largoDeClave = periodo.agrupar === 'mes' ? 7 : 10;
  // Lo del pedido se cuenta una vez, en su primera línea (o en la fila sin líneas, por el LEFT JOIN); los bidones, por línea.
  const unaVez = (expresion: string) => `SUM(CASE WHEN COALESCE(l.key, 0) = 0 THEN ${expresion} ELSE 0 END)`;
  const deTipo = (tipo: TipoBidon) =>
    `SUM(CASE WHEN json_extract(l.value, '$.tipo') = '${tipo}' AND json_extract(l.value, '$.cantidad') > 0
      THEN json_extract(l.value, '$.cantidad') ELSE 0 END)`;
  const [agrupado, clientes, caja, deuda] = await Promise.all([
    // Una sola pasada por los pedidos entregados del período: cada fila trae un grupo (día o mes, forma de pago, tipo de
    // cliente, comuna y quién confirmó) con sus sumas. Así se lee el período una vez, no una por cada desglose.
    filas(
      db,
      `${ENTREGADOS}
       SELECT substr(e.dia, 1, ${largoDeClave}) AS clave, e.forma_pago AS forma, e.tipo_cliente AS tipo, e.comuna AS comuna,
         CASE WHEN e.confirmado_por = 'bot' THEN 'bot' WHEN e.confirmado_por = 'Excel histórico' THEN 'historial' ELSE 'personas' END AS quien,
         ${unaVez('1')} AS pedidos, ${unaVez('COALESCE(total, 0)')} AS vendido, ${unaVez(COBRADO)} AS cobrado,
         ${unaVez(VERIFICADO)} AS verificado, ${unaVez('CASE WHEN total IS NULL THEN 1 ELSE 0 END')} AS sin_precio,
         ${deTipo('20L')} AS b20, ${deTipo('12L')} AS b12, ${deTipo('10L')} AS b10
       FROM e LEFT JOIN json_each(e.lineas) l
       GROUP BY clave, forma, tipo, comuna, quien`,
      desde,
      hasta,
    ),
    // Activo: recibió al menos un pedido en el período. Nuevo: además, nunca antes había recibido uno (ni por su teléfono
    // ni por su ficha). Una persona se identifica por su ficha si la tiene y, si no, por su teléfono.
    filas(
      db,
      `${ENTREGADOS}, quienes AS (
         SELECT MAX(telefono) AS telefono, MAX(cliente_id) AS cliente_id FROM e GROUP BY COALESCE('c' || cliente_id, 't' || telefono))
       SELECT COUNT(*) AS activos, COALESCE(SUM(CASE
         WHEN EXISTS (SELECT 1 FROM pedidos q WHERE q.telefono = quienes.telefono AND +q.estado = 'Entregado' AND ${DIA_DE_Q} < ?1) THEN 0
         WHEN quienes.cliente_id IS NOT NULL AND EXISTS (
           SELECT 1 FROM pedidos q WHERE q.cliente_id = quienes.cliente_id AND +q.estado = 'Entregado' AND ${DIA_DE_Q} < ?1) THEN 0
         ELSE 1 END), 0) AS nuevos
       FROM quienes`,
      desde,
      hasta,
    ),
    filas(
      db,
      `SELECT COUNT(*) AS dias, COALESCE(SUM(efectivo_cobrado), 0) AS efectivo, COALESCE(SUM(bencina), 0) AS bencina,
         COALESCE(SUM(entregado), 0) AS entregado
       FROM rendiciones WHERE fecha BETWEEN ?1 AND ?2`,
      desde,
      hasta,
    ),
    // La misma condición que `saldos` en cobros.ts, escrita igual para que use el índice parcial de la migración 0030.
    filas(
      db,
      `SELECT COALESCE(SUM(total - monto_pagado), 0) AS deuda FROM pedidos
       WHERE estado = 'Entregado' AND total IS NOT NULL AND estado_pago != 'pagado' AND monto_pagado < total`,
    ),
  ]);

  const dinero = { vendido: 0, cobrado: 0, verificado: 0, porCobrar: 0, sinPrecio: 0 };
  const bidones = cero();
  const confirmacion = { bot: 0, personas: 0, historial: 0 };
  const serie = new Map<string, { vendido: number; cobrado: number; bidones: number }>();
  const porForma = new Map<string, Grupo>();
  const porTipo = new Map<string, Grupo>();
  const porComuna = new Map<string, Grupo>();
  let pedidos = 0;
  for (const f of agrupado) {
    const suma = { '20L': numero(f.b20), '12L': numero(f.b12), '10L': numero(f.b10) };
    const deLaFila = {
      pedidos: numero(f.pedidos),
      vendido: numero(f.vendido),
      bidones: suma['20L'] + suma['12L'] + suma['10L'],
    };
    const cobrado = numero(f.cobrado);
    pedidos += deLaFila.pedidos;
    dinero.vendido += deLaFila.vendido;
    dinero.cobrado += cobrado;
    dinero.verificado += numero(f.verificado);
    dinero.sinPrecio += numero(f.sin_precio);
    for (const tipo of TIPOS) bidones[tipo] += suma[tipo];
    bidones.total += deLaFila.bidones;
    const quien = String(f.quien) as keyof typeof confirmacion;
    if (quien in confirmacion) confirmacion[quien] += deLaFila.pedidos;
    const clave = String(f.clave);
    const punto = serie.get(clave) ?? { vendido: 0, cobrado: 0, bidones: 0 };
    punto.vendido += deLaFila.vendido;
    punto.cobrado += cobrado;
    punto.bidones += deLaFila.bidones;
    serie.set(clave, punto);
    acumular(porForma, String(f.forma ?? ''), deLaFila);
    acumular(porTipo, String(f.tipo ?? ''), deLaFila);
    acumular(porComuna, String(f.comuna ?? ''), deLaFila);
  }
  dinero.porCobrar = Math.max(0, dinero.vendido - dinero.cobrado);
  const c = caja[0] ?? {};
  const q = clientes[0] ?? {};

  return {
    periodo,
    dinero,
    pedidos,
    bidones,
    serie: clavesDe(periodo).map((clave) => ({ clave, ...(serie.get(clave) ?? { vendido: 0, cobrado: 0, bidones: 0 }) })),
    porFormaDePago: ordenados(porForma),
    porTipoDeCliente: ordenados(porTipo),
    porComuna: ordenados(porComuna, MAX_COMUNAS),
    clientes: { activos: numero(q.activos), nuevos: numero(q.nuevos) },
    confirmacion,
    caja: { dias: numero(c.dias), efectivo: numero(c.efectivo), bencina: numero(c.bencina), entregado: numero(c.entregado) },
    deudaDeClientes: numero(deuda[0]?.deuda),
  };
}

function celda(valor: string | number): string {
  const texto = String(valor);
  // Lo que escribió una persona y empieza como una fórmula queda como texto en Excel (como en datosDelCliente.ts).
  const seguro = typeof valor === 'string' && /^[=+\-@]/.test(texto) ? `'${texto}` : texto;
  return /[";\r\n]/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro;
}

const NOMBRES_DE_GRUPO: Record<string, string> = { '': 'Sin dato' };

/** Las finanzas del período en un CSV para Excel (separado por punto y coma, con BOM para los acentos). */
export function csvDeFinanzas(f: Finanzas): string {
  const filasCsv: Array<Array<string | number>> = [
    [`${NOMBRE_DEL_NEGOCIO} · Finanzas`, `${f.periodo.desde} a ${f.periodo.hasta}`],
    [],
    ['Resumen', 'Valor'],
    ['Vendido (entregado)', f.dinero.vendido],
    ['Cobrado', f.dinero.cobrado],
    ['Verificado', f.dinero.verificado],
    ['Por cobrar del período', f.dinero.porCobrar],
    ['Deuda total de los clientes', f.deudaDeClientes],
    ['Pedidos entregados', f.pedidos],
    ['Pedidos entregados sin precio', f.dinero.sinPrecio],
    ['Bidones entregados', f.bidones.total],
    ...TIPOS.map((tipo) => [`Bidones de ${tipo.replace('L', ' L')}`, f.bidones[tipo]] as Array<string | number>),
    ['Clientes activos', f.clientes.activos],
    ['Clientes nuevos', f.clientes.nuevos],
    ['Efectivo rendido', f.caja.efectivo],
    ['Bencina pagada con efectivo', f.caja.bencina],
    ['Efectivo entregado por el repartidor', f.caja.entregado],
    [],
    [f.periodo.agrupar === 'mes' ? 'Mes' : 'Día', 'Vendido', 'Cobrado', 'Bidones'],
    ...f.serie.map((s) => [s.clave, s.vendido, s.cobrado, s.bidones]),
  ];
  for (const [titulo, lista] of [
    ['Forma de pago', f.porFormaDePago],
    ['Tipo de cliente', f.porTipoDeCliente],
    ['Comuna', f.porComuna],
  ] as const) {
    filasCsv.push([], [titulo, 'Pedidos', 'Vendido', 'Bidones']);
    for (const g of lista) filasCsv.push([NOMBRES_DE_GRUPO[g.clave] ?? g.clave, g.pedidos, g.vendido, g.bidones]);
  }
  return `\ufeff${filasCsv.map((fila) => fila.map(celda).join(';')).join('\r\n')}\r\n`;
}
