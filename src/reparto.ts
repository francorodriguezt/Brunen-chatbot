/**
 * Reparto del día (fase P2 del panel). Responde a las dos primeras prioridades del dueño: dejar de armar a mano la
 * base del día siguiente y tener la lista del repartidor lista para copiar a la app de rutas.
 *
 * Parte de los pedidos guardados en D1 (los que ve el panel) y solo arma datos: no lee ni escribe nada. Las paradas
 * salen ordenadas por comuna y dirección, para que los vecinos queden juntos; la app de rutas hace el orden final.
 *
 * Tres salidas con los mismos datos: el texto para mandarle al repartidor por WhatsApp, las filas para pegar en Excel
 * (separadas por tabuladores) y el archivo CSV para descargar. Las columnas son provisionales: se ajustan cuando se
 * conozca el archivo de importación de la app de rutas (ver `docs/PENDIENTES.md`).
 */

import { fechaEnPalabras } from './fechas';
import { CAPACIDAD_DEL_FURGON } from './negocio';
import { horarioEnPalabras, type HorarioDeRecepcion } from './pedidos';
import { formatearCLP, type TipoBidon } from './precios';
import type { EstadoDePedido, PedidoGuardado } from './repositorio';

/** De mayor a menor: así se cargan y así los nombra el negocio. */
const TAMANOS: readonly TipoBidon[] = ['20L', '12L', '10L'];
const litros = (tipo: TipoBidon): string => tipo.replace('L', ' L');

const SALEN_A_REPARTO: ReadonlySet<EstadoDePedido> = new Set<EstadoDePedido>(['Confirmado', 'En_Ruta', 'Entregado']);
const POR_CONFIRMAR: ReadonlySet<EstadoDePedido> = new Set<EstadoDePedido>(['Pendiente_Confirmacion', 'Fuera_de_zona']);
const ESTADO_EN_PALABRAS: Readonly<Partial<Record<EstadoDePedido, string>>> = {
  Confirmado: 'Confirmado',
  En_Ruta: 'En ruta',
  Entregado: 'Entregado',
};

export interface ParadaDeReparto {
  orden: number;
  idPedido: string;
  estado: EstadoDePedido;
  telefono: string;
  nombre: string;
  direccion: string;
  comuna: string;
  /** Cuántos bidones de cada tamaño se dejan en esta parada. */
  bidones: Record<TipoBidon, number>;
  totalBidones: number;
  envasesARetirar: number;
  notas: string;
  /** Lo que se cobra; null si al pedido le falta algún precio. */
  total: number | null;
  /** Lo que el repartidor cobra en la puerta: pedidos en efectivo todavía sin pagar. null si no cobra nada ahí. */
  cobrarEnEfectivo: number | null;
  /** Versión del pedido: la pantalla la devuelve al marcarlo en ruta o entregado, para no pisar un cambio ajeno. */
  actualizadoEn: number;
  /** El horario en que recibe, para calcular la ruta (D186); en las notas ya va en palabras. */
  recibe?: HorarioDeRecepcion;
  /** En qué viaje del furgón va (1, 2...): el furgón lleva como máximo `CAPACIDAD_FURGON` bidones (fase C, D60). */
  carga: number;
}

/** Un viaje del furgón: las paradas `desde`..`hasta` (por su número de orden). */
export interface CargaDelFurgon {
  numero: number;
  desde: number;
  hasta: number;
  /** Todos los bidones del viaje, de cualquier tamaño. */
  totalBidones: number;
  /** Los de 20 L: son los que cuentan para la capacidad del furgón (D111). */
  de20L: number;
  /** Un solo pedido con más bidones de los que caben: hay que repartirlo en dos viajes a mano. */
  excedeFurgon: boolean;
}

/**
 * Bidones de 20 L que caben en el furgón: unos 60 a 65 (Franco, 2026-11-27, respuesta 47). Los de 12 y 10 L van encima
 * sin problema, así que **no cuentan** para la capacidad (D111). Antes se contaban todos por igual mientras no se supiera.
 * En 267 de 504 días del Excel se pasó de 65 bidones: lo normal es hacer más de un viaje en el día.
 */
export const CAPACIDAD_FURGON = CAPACIDAD_DEL_FURGON;

/** Lo que de una parada ocupa lugar en el furgón: solo sus bidones de 20 L (D111). */
export const bidonesEnFurgon = (parada: { bidones: Record<TipoBidon, number> }): number => parada.bidones['20L'];

export interface RepartoDelDia {
  fecha: string;
  paradas: ParadaDeReparto[];
  /** Lo que hay que subir al furgón: los bidones de todas las paradas, por tamaño. */
  carga: Record<TipoBidon, number>;
  totalBidones: number;
  envasesARetirar: number;
  /** Paradas que ya se entregaron. */
  entregadas: number;
  /** Pedidos de ese día que nadie ha confirmado todavía: no están en la lista. */
  sinConfirmar: number;
  /** Paradas que confirmó el bot solo (D126), sin que una persona las mirara: la operadora puede darles una mirada (D145). */
  confirmadasPorElBot: number;
  /** Los viajes del furgón, en el orden de las paradas. */
  cargas: CargaDelFurgon[];
  /** true si alguien publicó el orden de la ruta de este día; si no, las paradas van por comuna y dirección. */
  publicada: boolean;
}

/** Lo que cambió en la ruta de un día desde que se publicó, sin volver a publicarla (D102). */
export interface CambiosSinPublicar {
  /** Paradas que no estaban al publicar (un pedido confirmado después): van al final de la ruta. */
  agregadas: Array<{ idPedido: string; nombre: string; comuna: string }>;
  /** Pedidos que estaban al publicar y ya no están (cancelados, movidos a otro día o devueltos a "por confirmar"). */
  quitadas: string[];
}

/**
 * Compara la ruta de hoy con la que se publicó (los viajes guardados al publicar, D86). null si no se publicó o si no
 * hay viajes guardados (una publicación anterior a D86): no se sabe qué había.
 */
export function cambiosDesdeLaPublicacion(reparto: RepartoDelDia, viajes: ReadonlyMap<string, number>): CambiosSinPublicar | null {
  if (!reparto.publicada || viajes.size === 0) return null;
  const ahora = new Set(reparto.paradas.map((p) => p.idPedido));
  return {
    agregadas: reparto.paradas
      .filter((p) => !viajes.has(p.idPedido) && p.estado !== 'Entregado')
      .map((p) => ({ idPedido: p.idPedido, nombre: p.nombre, comuna: p.comuna })),
    quitadas: [...viajes.keys()].filter((id) => !ahora.has(id)).sort(),
  };
}

/** Lo que ven la app y el panel: quién se agregó y quién ya no está, con su nombre y comuna. null si no cambió nada. */
export interface CambiosConNombre {
  agregadas: Array<{ nombre: string; comuna: string }>;
  quitadas: Array<{ nombre: string; comuna: string }>;
}

const MAXIMO_NOMBRADOS = 10;

/** Busca el nombre de los pedidos quitados (ya no están en la lista del día). Nunca falla: sin nombre, va vacío. */
export async function nombrarCambios(
  pedidos: { obtenerPedido(id: string): Promise<{ nombre: string; comuna: string } | null> },
  cambios: CambiosSinPublicar | null,
): Promise<CambiosConNombre | null> {
  if (!cambios || (cambios.agregadas.length === 0 && cambios.quitadas.length === 0)) return null;
  const quitadas = await Promise.all(
    cambios.quitadas.slice(0, MAXIMO_NOMBRADOS).map(async (id) => {
      const pedido = await pedidos.obtenerPedido(id).catch(() => null);
      return { nombre: pedido?.nombre ?? '', comuna: pedido?.comuna ?? '' };
    }),
  );
  // Si hay más de 10 quitadas, las demás van sin nombre: lo que importa es que se note el cambio.
  for (let i = MAXIMO_NOMBRADOS; i < cambios.quitadas.length; i++) quitadas.push({ nombre: '', comuna: '' });
  return { agregadas: cambios.agregadas.map(({ nombre, comuna }) => ({ nombre, comuna })), quitadas };
}

/**
 * Parte las paradas en viajes de hasta `capacidad` bidones, sin cambiar su orden: cuando la siguiente parada no cabe,
 * empieza otro viaje. Un pedido más grande que el furgón va solo en su viaje y queda marcado.
 *
 * Con `viajes` (los guardados al publicar la ruta, D86), cada parada publicada va en su viaje aunque después cambie una
 * cantidad o se cancele un pedido: así no se mueven paradas de un viaje a otro en plena ruta. Lo que llegó después de
 * publicar sigue por capacidad, a continuación. Un viaje que quedó sobre el tope se marca igual.
 */
export function armarCargas(
  paradas: ParadaDeReparto[],
  capacidad: number = CAPACIDAD_FURGON,
  viajes?: ReadonlyMap<string, number>,
): CargaDelFurgon[] {
  const cargas: CargaDelFurgon[] = [];
  let actual: CargaDelFurgon | null = null;
  let viajeGuardado: number | null = null;
  for (const parada of paradas) {
    const guardado = viajes?.get(parada.idPedido) ?? null;
    const empieza =
      !actual || (guardado !== null ? guardado !== viajeGuardado : actual.de20L > 0 && actual.de20L + bidonesEnFurgon(parada) > capacidad);
    if (empieza) {
      actual = { numero: cargas.length + 1, desde: parada.orden, hasta: parada.orden, totalBidones: 0, de20L: 0, excedeFurgon: false };
      cargas.push(actual);
      viajeGuardado = guardado;
    }
    if (!actual) continue;
    actual.hasta = parada.orden;
    actual.totalBidones += parada.totalBidones;
    actual.de20L += bidonesEnFurgon(parada);
    actual.excedeFurgon = actual.de20L > capacidad;
    parada.carga = actual.numero;
  }
  return cargas;
}

let comparador: Intl.Collator | undefined;
/** Orden de diccionario en español (la Ñ después de la N), sin distinguir mayúsculas y con "Calle 9" antes que "Calle 10". */
const comparar = (a: string, b: string): number =>
  (comparador ??= new Intl.Collator('es', { numeric: true, sensitivity: 'base' })).compare(a, b);

const sinBidones = (): Record<TipoBidon, number> => ({ '20L': 0, '12L': 0, '10L': 0 });

/** Lo que falta cobrar de un pedido: el total menos lo pagado; null si no hay precio o ya no falta nada (D107). */
export function saldoPorCobrar(pedido: Pick<PedidoGuardado, 'total' | 'montoPagado' | 'estadoPago'>): number | null {
  if (pedido.total === null || pedido.estadoPago === 'pagado') return null;
  const falta = pedido.total - pedido.montoPagado;
  return falta > 0 ? falta : null;
}

/**
 * Los pedidos de un día (YYYY-MM-DD) que salen a reparto. La fecha que cuenta es la confirmada; si no hay, la que propuso
 * el bot. `viajes`: los guardados al publicar la ruta (D86); se usan solo si cubren todas las paradas publicadas.
 */
export function armarReparto(pedidos: readonly PedidoGuardado[], fecha: string, viajes?: ReadonlyMap<string, number>): RepartoDelDia {
  const paradas: ParadaDeReparto[] = [];
  const confirmadoPorElBot = new Set<string>();
  let sinConfirmar = 0;
  for (const pedido of pedidos) {
    if ((pedido.fechaConfirmada ?? pedido.fechaEntrega) !== fecha) continue;
    if (POR_CONFIRMAR.has(pedido.estado)) sinConfirmar += 1;
    if (!SALEN_A_REPARTO.has(pedido.estado)) continue;
    if (pedido.confirmadoPor === 'bot') confirmadoPorElBot.add(pedido.id);
    const bidones = sinBidones();
    for (const linea of pedido.lineas) bidones[linea.tipo] += linea.cantidad;
    paradas.push({
      orden: 0,
      idPedido: pedido.id,
      estado: pedido.estado,
      telefono: pedido.telefono,
      nombre: pedido.nombre,
      direccion: pedido.direccion,
      comuna: pedido.comuna,
      bidones,
      totalBidones: TAMANOS.reduce((suma, tipo) => suma + bidones[tipo], 0),
      envasesARetirar: pedido.envasesARetirar,
      // El horario en que recibe va primero (D185): así llega igual a la app, a la lista, al mensaje por parada y al Excel.
      notas: [pedido.recibe && horarioEnPalabras(pedido.recibe), pedido.notasRepartidor].filter(Boolean).join('. '),
      ...(pedido.recibe && { recibe: pedido.recibe }),
      total: pedido.total,
      // Lo que falta por cobrar (D107): el total menos los abonos. Pagado, o informado del todo, ya no hay nada que cobrar.
      cobrarEnEfectivo: pedido.formaPago === 'efectivo' && saldoPorCobrar(pedido) !== null ? saldoPorCobrar(pedido) : null,
      actualizadoEn: pedido.actualizadoEn,
      carga: 1,
    });
  }
  // La ruta publicada manda; lo que llegó después de publicar va al final, por comuna y dirección.
  const posicion = new Map(pedidos.map((p) => [p.id, p.ordenRuta]));
  paradas.sort((a, b) => {
    const pa = posicion.get(a.idPedido) ?? null;
    const pb = posicion.get(b.idPedido) ?? null;
    if (pa !== null && pb !== null && pa !== pb) return pa - pb;
    if ((pa === null) !== (pb === null)) return pa === null ? 1 : -1;
    return comparar(a.comuna, b.comuna) || comparar(a.direccion, b.direccion) || comparar(a.idPedido, b.idPedido);
  });
  const publicada = paradas.some((parada) => posicion.get(parada.idPedido) != null);
  paradas.forEach((parada, i) => (parada.orden = i + 1));
  const publicadas = paradas.filter((parada) => posicion.get(parada.idPedido) != null);
  const conViajes = viajes !== undefined && publicadas.length > 0 && publicadas.every((parada) => viajes.has(parada.idPedido));
  const cargas = armarCargas(paradas, CAPACIDAD_FURGON, conViajes ? viajes : undefined);

  const carga = sinBidones();
  for (const parada of paradas) for (const tipo of TAMANOS) carga[tipo] += parada.bidones[tipo];
  return {
    fecha,
    paradas,
    carga,
    totalBidones: TAMANOS.reduce((suma, tipo) => suma + carga[tipo], 0),
    envasesARetirar: paradas.reduce((suma, parada) => suma + parada.envasesARetirar, 0),
    entregadas: paradas.filter((parada) => parada.estado === 'Entregado').length,
    sinConfirmar,
    confirmadasPorElBot: paradas.filter((parada) => confirmadoPorElBot.has(parada.idPedido)).length,
    cargas,
    publicada,
  };
}

/** "60 bidones de 20 L" o, si lleva otros tamaños encima, "60 de 20 L y 8 de 12 y 10 L". */
export function textoDeCarga(carga: Pick<CargaDelFurgon, 'totalBidones' | 'de20L'>): string {
  const otros = carga.totalBidones - carga.de20L;
  if (otros <= 0) return `${carga.de20L} ${carga.de20L === 1 ? 'bidón' : 'bidones'} de 20 L`;
  return carga.de20L > 0 ? `${carga.de20L} de 20 L y ${otros} de 12 y 10 L` : `${otros} de 12 y 10 L`;
}

const plural = (cantidad: number, uno: string, varios: string): string => `${cantidad} ${cantidad === 1 ? uno : varios}`;
// `envasesARetirar` son los vacíos que el cliente debe de antes, ADEMÁS del cambio de cada bidón (D72).
const envases = (cantidad: number): string => plural(cantidad, 'vacío extra', 'vacíos extra');

/**
 * Cuántos vacíos debería traer el repartidor de una parada (D72): casi siempre el cliente entrega un vacío por cada bidón
 * lleno que recibe, más los que debía de antes. A veces entrega menos o más: por eso el repartidor anota lo que retiró.
 */
export function vaciosEsperados(parada: { totalBidones: number; envasesARetirar: number }): number {
  return parada.totalBidones + parada.envasesARetirar;
}

/** "a", "a y b", "a, b y c": una sola "y", antes del último (D135). */
export function enLista(partes: readonly string[]): string {
  return partes.length <= 1 ? partes.join('') : `${partes.slice(0, -1).join(', ')} y ${partes.at(-1)}`;
}

/**
 * El mensaje de una parada, con el formato que hoy se escribe a mano para el repartidor (D64, conocimiento §17): número y
 * nombre; dirección con comuna y notas; teléfono; cantidad y, si paga en efectivo, cuánto cobrar. Uno por parada, para
 * mandarlos por WhatsApp en el orden de la ruta mientras la aplicación del repartidor convive con la de hoy.
 */
export function mensajeDeParada(p: ParadaDeReparto): string {
  const bidones = enLista(TAMANOS.filter((tipo) => p.bidones[tipo] > 0).map((tipo) => `${p.bidones[tipo]} de ${litros(tipo)}`));
  return [
    `${p.orden}. ${p.nombre || 'Sin nombre'}`,
    [[p.direccion, p.comuna].filter(Boolean).join(', ') || 'Sin dirección', p.notas].filter(Boolean).join('. '),
    p.telefono ? `+${p.telefono}` : '',
    [
      bidones,
      p.envasesARetirar > 0 ? `retirar ${envases(p.envasesARetirar)}` : '',
      p.cobrarEnEfectivo !== null ? `*efectivo ${formatearCLP(p.cobrarEnEfectivo)}*` : '',
    ]
      .filter(Boolean)
      .join(' · '),
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Texto para copiar y mandar al repartidor: el día, la carga y una línea por parada. Con `sacar` (D160) dice además cuántos
 * sacar de la planta, descontados los llenos que ya están en el furgón.
 */
export function textoDeReparto(reparto: RepartoDelDia, sacar: Record<TipoBidon, number> | null = null): string {
  const titulo = `Reparto del ${fechaEnPalabras(reparto.fecha)}`;
  if (reparto.paradas.length === 0) return `${titulo}\nSin entregas confirmadas para este día.`;

  const desglose = TAMANOS.filter((tipo) => reparto.carga[tipo] > 0)
    .map((tipo) => `${reparto.carga[tipo]} de ${litros(tipo)}`)
    .join(', ');
  const resumen = [
    plural(reparto.paradas.length, 'parada', 'paradas'),
    `${plural(reparto.totalBidones, 'bidón', 'bidones')} (${desglose})`,
    reparto.envasesARetirar > 0 ? `retirar ${envases(reparto.envasesARetirar)}` : '',
    reparto.cargas.length > 1 ? `${reparto.cargas.length} cargas (el furgón lleva ${CAPACIDAD_FURGON} de 20 L)` : '',
  ].filter(Boolean);

  const conCargas = reparto.cargas.length > 1;
  const lineas = reparto.paradas.flatMap((p) => {
    const carga = conCargas ? reparto.cargas.find((c) => c.desde === p.orden) : undefined;
    const encabezado = carga
      ? [`— Carga ${carga.numero}: ${textoDeCarga(carga)}${carga.excedeFurgon ? ' (no cabe en un viaje)' : ''} —`]
      : [];
    return [
      ...encabezado,
      [
        `${p.orden}. ${[p.direccion, p.comuna].filter(Boolean).join(', ') || 'sin dirección'}`,
        p.nombre,
        TAMANOS.filter((tipo) => p.bidones[tipo] > 0)
          .map((tipo) => `${p.bidones[tipo]} × ${litros(tipo)}`)
          .join(', '),
        p.total === null ? 'sin precio' : formatearCLP(p.total),
        p.cobrarEnEfectivo !== null ? `*efectivo ${formatearCLP(p.cobrarEnEfectivo)}*` : '',
        p.telefono ? `+${p.telefono}` : '',
        p.notas,
        p.envasesARetirar > 0 ? `Retirar ${envases(p.envasesARetirar)}` : '',
        p.estado === 'Entregado' ? 'ENTREGADO' : '',
      ]
        .filter(Boolean)
        .join(' · '),
    ];
  });
  const quedaron = sacar !== null && TAMANOS.some((tipo) => sacar[tipo] < reparto.carga[tipo]);
  const deLaPlanta = quedaron
    ? [
        `Sacar de la planta: ${
          TAMANOS.filter((tipo) => sacar[tipo] > 0)
            .map((tipo) => `${sacar[tipo]} de ${litros(tipo)}`)
            .join(', ') || 'nada'
        } (el resto ya está en el furgón)`,
      ]
    : [];
  return [titulo, resumen.join(' · '), ...deLaPlanta, '', ...lineas].join('\n');
}

const ENCABEZADO = [
  'Orden',
  'Pedido',
  'Nombre',
  'Teléfono',
  'Dirección',
  'Comuna',
  '20 L',
  '12 L',
  '10 L',
  'Bidones',
  'Vacíos extra por retirar',
  'Total',
  'Notas',
  'Estado',
] as const;

/**
 * Lo que escribe un cliente (su nombre, su dirección) termina en una celda de Excel: si empieza con =, +, - o @, Excel lo
 * leería como una fórmula. Con un apóstrofo adelante queda como texto.
 */
const comoTexto = (valor: string): string => (/^[=+\-@]/.test(valor) ? `'${valor}` : valor);

/** Encabezado y una fila por parada. El teléfono va sin "+" y el total sin "$", para que Excel los lea como número. */
function tablaDeReparto(reparto: RepartoDelDia): string[][] {
  return [
    [...ENCABEZADO],
    ...reparto.paradas.map((p) => [
      String(p.orden),
      p.idPedido,
      comoTexto(p.nombre),
      p.telefono.replace(/\D/g, ''),
      comoTexto(p.direccion),
      comoTexto(p.comuna),
      ...TAMANOS.map((tipo) => String(p.bidones[tipo])),
      String(p.totalBidones),
      String(p.envasesARetirar),
      p.total === null ? '' : String(p.total),
      comoTexto(p.notas),
      ESTADO_EN_PALABRAS[p.estado] ?? p.estado,
    ]),
  ];
}

/** Para pegar en Excel o en Google Sheets: columnas separadas por tabuladores. */
export function tsvDeReparto(reparto: RepartoDelDia): string {
  return tablaDeReparto(reparto)
    .map((fila) => fila.map((celda) => celda.replace(/[\t\r\n]+/g, ' ')).join('\t'))
    .join('\n');
}

/**
 * Archivo CSV para descargar. Excel en español separa con punto y coma, y necesita la marca del inicio (BOM) para leer
 * bien los acentos.
 */
export function csvDeReparto(reparto: RepartoDelDia): string {
  const celda = (valor: string): string => (/[";\r\n]/.test(valor) ? `"${valor.replace(/"/g, '""')}"` : valor);
  return `﻿${tablaDeReparto(reparto)
    .map((fila) => `${fila.map(celda).join(';')}\r\n`)
    .join('')}`;
}
