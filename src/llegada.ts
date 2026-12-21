/**
 * "¿Cuándo llega?" (D78): el dueño necesita poder responderle a un cliente cuándo llega su pedido (conocimiento §16).
 * Si el cliente tiene un pedido vivo, el bot le dice en qué está: agendado para tal día, por confirmar, en el reparto de
 * hoy (y, si la ruta está publicada, cuántas entregas quedan antes de la suya) o ya entregado. Nunca promete una hora.
 * Sin pedido vivo, sigue la respuesta de siempre (los horarios de despacho).
 */

import type { BaseDatos } from './almacen';
import { fechaHoraLocal } from './despacho';
import { RepositorioEntregas } from './entregas';
import { armarReparto } from './reparto';
import { RepositorioD1, type EstadoDePedido } from './repositorio';
import { estimarElDia } from './seguimiento';
import type { TipoBidon } from './precios';
import { preparar } from './texto';

export type EstadoDeMiPedido =
  | { tipo: 'agendado'; fecha: string }
  | { tipo: 'por_confirmar'; fecha: string }
  /** `antes`: entregas que faltan antes de la suya en la ruta publicada; null si la ruta no está publicada. */
  /**
   * `ventana` (D80): solo cuando su parada es la que sigue (el repartidor va en camino a su dirección) y hay una
   * referencia reciente. Segundos Unix.
   */
  | {
      tipo: 'en_reparto';
      antes: number | null;
      ventana?: { desde: number; hasta: number };
      /** Con entregas antes de la suya (D185): "en la mañana", como contesta el equipo. Sin estimación, no viene. */
      momento?: string;
      /** La página para seguirlo (D163). */
      enlace?: string;
    }
  /** Pasaron y no se pudo, o el repartidor terminó el día sin entregarlo (D164): una persona coordina otro día. */
  | { tipo: 'no_se_pudo' }
  | { tipo: 'entregado' };

// "¿cuándo llega?", "¿a qué hora llegan?", "¿ya viene?", "¿falta mucho?", "¿por dónde va el repartidor?". A propósito
// no incluye "no llegó" / "no ha llegado": eso es un reclamo y lo atiende una persona por el camino de siempre.
const NO_LLEGO = /\b(?:no|nunca|todavia no|aun no) (?:me )?(?:ha |han )?(?:llego|llegaron|llegado|llega|llegan|vino|vinieron|trajeron)\b/;
const PREGUNTA_LLEGADA = new RegExp(
  [
    String.raw`\b(?:cuando|a que hora|que hora) (?:llega|llegan|llegaria|llegarian|viene|vienen|pasa|pasan|me (?:llega|traen|lo traen))\b`,
    String.raw`\bya (?:viene|vienen|salio|salieron|va en camino|vienen en camino)\b`,
    String.raw`\bfalta (?:mucho|poco|harto)\b`,
    String.raw`\b(?:donde|por donde) (?:viene|va|anda|esta) (?:el |mi )?(?:repartidor|pedido|camion|camioneta|furgon)\b`,
    String.raw`\b(?:mi )?pedido (?:llega|viene)\b`,
    String.raw`\ben camino\b`,
    // Chats reales (D103): "¿ya pasaron?", "¿habrán pasado ya?", "¿pasarían durante la mañana?".
    String.raw`\b(?:ya pasaron|ya paso|pasaron ya|habran pasado|habra pasado|pasarian|pasaran|van a pasar|vienen hoy|viene hoy)\b`,
    // D121: "¿cuánto falta?", "¿se demora mucho?".
    String.raw`\b(?:cuanto (?:falta|demora|demoran|se demora|se demoran)|se demoran? (?:mucho|harto)|demoran? mucho)\b`,
    String.raw`\ben cuanto (?:rato|tiempo) (?:mas )?(?:llega|llegan|viene|vienen|pasa|pasan)\b`,
    // "¿Me confirman el pedido?", "¿quedó agendado?" (D127): quiere saber si está confirmado.
    String.raw`\b(?:me confirman|me confirmas|me pueden confirmar|pueden confirmar|puedes confirmar|confirmenme|confirmame) (?:el |mi |la )?(?:pedido|orden|encargo|entrega)\b`,
    String.raw`\b(?:esta|ya esta|quedo|ya quedo) (?:anotado|agendado|confirmado|registrado)\b`,
    // "¿Lo anotaste?", "¿tomaron el pedido?" (D181), sin nada después: "lo anotaron para el lunes y era el martes" es otra cosa.
    String.raw`\b(?:lo|los|la|las) (?:anotaste|anotaron|agendaste|agendaron|registraste|registraron) *$`,
    String.raw`\b(?:anotaste|anotaron|agendaste|agendaron|registraron|tomaste|tomaron) (?:el|mi|nuestro) pedido *$`,
    // "¿Qué pasó con mi pedido?" no está: suele ser un reclamo y lo ve una persona.
    String.raw`\b(?:alguna novedad|hay novedades|como va) (?:con |de )?(?:el |mi )?pedido\b`,
  ].join('|'),
);
// "¿Llega hoy?", "¿me traen hoy?", "¿pasan hoy?". Con una cantidad ("me traen hoy 2 de 20") es un pedido nuevo.
const LLEGA_HOY = /\b(?:llega|llegan|llegara|llegaran|me traen|traen|pasan|van a venir|van a llegar) hoy\b/;

/** true si el mensaje pregunta por la llegada de su pedido. No mira si tiene uno: eso lo decide quien llama. */
/** El mensaje sin la frase que pregunta por la llegada ("a qué hora me traen"), para ver qué más dice (D97). */
export function sinPreguntaDeLlegada(texto: string): string {
  const t = preparar(texto)
    .replace(/[?¿!.,]/g, ' ')
    .replace(/\s+/g, ' ');
  return t.replace(new RegExp(PREGUNTA_LLEGADA.source, 'g'), ' ').replace(/\s+/g, ' ').trim();
}

export function preguntaPorLlegada(texto: string): boolean {
  // "Sí, ya pasaron, gracias" cuenta que ya le llegó (D105): sin "?" y con "gracias" no es una pregunta.
  if (!texto.includes('?') && /gracias/i.test(texto) && /ya pas|pasaron ya/.test(preparar(texto))) return false;
  const t = preparar(texto)
    .replace(/[?¿!.,]/g, ' ')
    .replace(/\s+/g, ' ');
  return (PREGUNTA_LLEGADA.test(t) || (LLEGA_HOY.test(t) && !/\d/.test(t))) && !NO_LLEGO.test(t);
}

const VIVOS: ReadonlySet<EstadoDePedido> = new Set(['Pendiente_Confirmacion', 'Fuera_de_zona', 'Confirmado', 'En_Ruta']);

export interface PedidoPorSeguir {
  id: string;
  estado: EstadoDePedido;
  /** El día de la entrega, YYYY-MM-DD. */
  fecha: string;
  /** Para "¿cuánto es?" (D174): null si el pedido no tiene precio. */
  total?: number | null;
  /** Las líneas tal como se guardaron (JSON). */
  lineas?: string;
  creado_en?: number;
}

/** Los pedidos vivos de ese teléfono de hoy en adelante y los entregados hoy, por fecha de entrega. */
async function pedidosDesdeHoy(db: BaseDatos, telefono: string, hoy: string): Promise<PedidoPorSeguir[]> {
  const r = await db
    .prepare(
      `SELECT id, estado, COALESCE(fecha_confirmada, fecha_entrega) AS fecha, total, lineas, creado_en FROM pedidos
       WHERE telefono = ?1 AND COALESCE(fecha_confirmada, fecha_entrega) >= ?2 AND estado != 'Cancelado'
       ORDER BY COALESCE(fecha_confirmada, fecha_entrega), creado_en LIMIT 10`,
    )
    .bind(telefono, hoy)
    .run();
  const filas = (r.results ?? []) as unknown as PedidoPorSeguir[];
  return filas.filter((f) => VIVOS.has(f.estado) || (f.estado === 'Entregado' && f.fecha === hoy));
}

/** El pedido más próximo de ese teléfono, de hoy en adelante (o el entregado hoy, si no queda otro). null si no tiene. */
export async function pedidoPorSeguir(db: BaseDatos, telefono: string, hoy: string): Promise<PedidoPorSeguir | null> {
  const pedidos = await pedidosDesdeHoy(db, telefono, hoy);
  return pedidos.find((p) => VIVOS.has(p.estado)) ?? pedidos[0] ?? null;
}

/**
 * El último pedido que hizo ese teléfono, si sigue vivo y no salió a reparto (D181): de él hablan "y agrégame uno de 12" y "el
 * timbre está malo". null si no tiene.
 */
export async function ultimoPedidoVivo(db: BaseDatos, telefono: string, hoy: string): Promise<{ id: string; fecha: string } | null> {
  const vivos = (await pedidosDesdeHoy(db, telefono, hoy)).filter((p) => VIVOS.has(p.estado) && p.estado !== 'En_Ruta');
  const [ultimo] = vivos.sort((a, b) => (b.creado_en ?? 0) - (a.creado_en ?? 0));
  return ultimo ? { id: ultimo.id, fecha: ultimo.fecha } : null;
}

/**
 * "¿Cuánto es?" de un cliente que ya pidió (D174): el total de su pedido. Sin cantidades (eso es cotizar, D95) y sin
 * deudas de antes ("¿cuánto le debo?"), que las revisa una persona.
 */
const PREGUNTA_TOTAL = new RegExp(
  [
    String.raw`\bcuanto (?:es|seria|saldria|sale)\b`,
    String.raw`\bcual (?:es|seria) el total\b`,
    String.raw`\bcuanto (?:sale|cuesta|vale) (?:mi|el) pedido\b`,
    String.raw`\bcuanto (?:te|le|les) (?:transfiero|pago|deposito|paso)\b`,
    String.raw`\bcuanto (?:tengo|hay) que (?:pagar|transferir|depositar)\b`,
  ].join('|'),
);
/** "¿Entonces son 6600?", "¿serían 10 mil?" (D181): repite el monto para confirmarlo. */
const CONFIRMA_EL_TOTAL =
  /^(?:(?:ya|ok|entonces|o sea|osea) )*(?:son|serian|es|seria|quedan? en) \$? ?(?:\d{1,3}[. ]?\d{3}(?: pesos)?|\d{1,3} (?:mil|lucas))(?: en total| todo)? ?\?/;
export function preguntaPorTotal(texto: string): boolean {
  if (CONFIRMA_EL_TOTAL.test(preparar(texto).trim())) return true;
  const t = preparar(texto)
    .replace(/[?¿!.,]/g, ' ')
    .replace(/\s+/g, ' ');
  return PREGUNTA_TOTAL.test(t) && !/\d/.test(t) && !/\b(?:debo|deuda|debemos)\b/.test(t);
}

export interface TotalDeMiPedido {
  fecha: string;
  lineas: Array<{ tipo: TipoBidon; cantidad: number }>;
  /** null si el precio lo tiene que confirmar una persona. */
  total: number | null;
}
const TAMANOS: ReadonlySet<string> = new Set<TipoBidon>(['20L', '12L', '10L']);

function totalDeUnPedido(pedido: PedidoPorSeguir): TotalDeMiPedido | null {
  let lineas: unknown = [];
  try {
    lineas = JSON.parse(pedido.lineas ?? '[]');
  } catch {
    return null; // sin saber qué pidió, mejor no decir un monto
  }
  if (!Array.isArray(lineas) || lineas.length === 0) return null;
  // Algo que no es un bidón (un dispensador anotado a mano) no se sabe nombrar: mejor la respuesta de siempre.
  const validas = (lineas as Array<{ tipo?: unknown; cantidad?: unknown }>).filter(
    (l) => typeof l.tipo === 'string' && TAMANOS.has(l.tipo) && Number(l.cantidad) > 0,
  );
  if (validas.length !== lineas.length) return null;
  return {
    fecha: pedido.fecha,
    lineas: validas.map((l) => ({ tipo: l.tipo as TipoBidon, cantidad: Number(l.cantidad) })),
    total: typeof pedido.total === 'number' ? pedido.total : null,
  };
}

/**
 * Lo que suma cada pedido de ese teléfono, por fecha. Van todos (D181): el más próximo puede no ser el que acaba de pedir.
 * Vacío si no tiene, si ninguno tiene precio o si alguno trae algo que no se sabe nombrar (sería una respuesta a medias).
 */
export async function totalesDeMisPedidos(db: BaseDatos, telefono: string, hoy: string): Promise<TotalDeMiPedido[]> {
  const totales = (await pedidosDesdeHoy(db, telefono, hoy)).map(totalDeUnPedido);
  const legibles = totales.filter((t) => t !== null);
  return legibles.length === totales.length && legibles.some((t) => t.total !== null) ? legibles : [];
}

/** El pedido más próximo de ese teléfono y en qué está. null si no tiene. */
export async function estadoDeMiPedido(
  db: BaseDatos,
  telefono: string,
  hoy: string,
  ahoraSegundos: number = Math.floor(Date.now() / 1000),
): Promise<EstadoDeMiPedido | null> {
  const pedido = await pedidoPorSeguir(db, telefono, hoy);
  return pedido && estadoDeUnPedido(db, pedido, hoy, ahoraSegundos);
}

/** true si hoy hubo reparto y ya nadie sigue en la calle. Sin jornadas anotadas no se sabe: false. */
async function terminoLaJornada(db: BaseDatos, hoy: string): Promise<boolean> {
  const { results } = await db
    .prepare('SELECT COUNT(*) AS jornadas, COUNT(terminada_en) AS terminadas FROM jornadas WHERE fecha = ?1')
    .bind(hoy)
    .run();
  const fila = results?.[0] as { jornadas?: number; terminadas?: number } | undefined;
  return Boolean(fila?.jornadas) && fila?.jornadas === fila?.terminadas;
}

const UNA_DE_LA_TARDE = 13;
/** La mitad del día en que caería la ventana de llegada; a caballo de las 13:00, "cerca del mediodía". */
function momentoDelDia({ desde, hasta }: { desde: number; hasta: number }): string {
  const hora = (segundos: number) => fechaHoraLocal(new Date(segundos * 1000)).hora;
  if (hora(hasta) < UNA_DE_LA_TARDE) return 'en la mañana';
  return hora(desde) >= UNA_DE_LA_TARDE ? 'en la tarde' : 'cerca del mediodía';
}

export async function estadoDeUnPedido(
  db: BaseDatos,
  vivo: PedidoPorSeguir,
  hoy: string,
  ahoraSegundos: number,
): Promise<EstadoDeMiPedido> {
  if (vivo.estado === 'Entregado') return { tipo: 'entregado' };
  if (vivo.estado === 'Pendiente_Confirmacion' || vivo.estado === 'Fuera_de_zona') return { tipo: 'por_confirmar', fecha: vivo.fecha };
  if (vivo.fecha !== hoy) return { tipo: 'agendado', fecha: vivo.fecha };

  // Es de hoy y está confirmado o en ruta: cuántas entregas quedan antes, solo si hay una ruta publicada (si no, el
  // orden de la lista es por comuna y no dice nada de cuándo pasa el repartidor).
  const entregas = await new RepositorioEntregas(db).deDia(hoy);
  if (entregas.get(vivo.id)?.noEntregado || (await terminoLaJornada(db, hoy))) return { tipo: 'no_se_pudo' };
  const reparto = armarReparto(await new RepositorioD1(db).pedidosDelDia(hoy), hoy);
  const mia = reparto.paradas.find((p) => p.idPedido === vivo.id);
  if (!reparto.publicada || !mia) return { tipo: 'en_reparto', antes: null };
  // Una parada que no se pudo entregar ya quedó atrás: no se cuenta (D164).
  const antes = reparto.paradas.filter(
    (p) => p.orden < mia.orden && p.estado !== 'Entregado' && !entregas.get(p.idPedido)?.noEntregado,
  ).length;
  const estimacion = await estimarElDia(db, hoy, ahoraSegundos);
  if (antes > 0) {
    const llegada = estimacion.llegadas.get(vivo.id);
    return { tipo: 'en_reparto', antes, ...(llegada && { momento: momentoDelDia(llegada) }) };
  }
  // Es la siguiente: va en camino a su dirección. Solo entonces se da una hora (Franco, 2026-11-18), si se puede estimar.
  const suya = estimacion.siguiente === vivo.id ? estimacion.llegadas.get(vivo.id) : undefined;
  return suya ? { tipo: 'en_reparto', antes, ventana: { desde: suya.desde, hasta: suya.hasta } } : { tipo: 'en_reparto', antes };
}
