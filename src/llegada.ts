/**
 * "¿Cuándo llega?" (D78): el dueño necesita poder responderle a un cliente cuándo llega su pedido (conocimiento §16).
 * Si el cliente tiene un pedido vivo, el bot le dice en qué está: agendado para tal día, por confirmar, en el reparto de
 * hoy (y, si la ruta está publicada, cuántas entregas quedan antes de la suya) o ya entregado. Nunca promete una hora.
 * Sin pedido vivo, sigue la respuesta de siempre (los horarios de despacho).
 */

import type { BaseDatos } from './almacen';
import { RepositorioEntregas } from './entregas';
import { armarReparto } from './reparto';
import { RepositorioD1, type EstadoDePedido } from './repositorio';
import { estimarElDia } from './seguimiento';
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
}

/** El pedido más próximo de ese teléfono, de hoy en adelante (o el entregado hoy, si no queda otro). null si no tiene. */
export async function pedidoPorSeguir(db: BaseDatos, telefono: string, hoy: string): Promise<PedidoPorSeguir | null> {
  const r = await db
    .prepare(
      `SELECT id, estado, COALESCE(fecha_confirmada, fecha_entrega) AS fecha FROM pedidos
       WHERE telefono = ?1 AND COALESCE(fecha_confirmada, fecha_entrega) >= ?2 AND estado != 'Cancelado'
       ORDER BY COALESCE(fecha_confirmada, fecha_entrega), creado_en LIMIT 10`,
    )
    .bind(telefono, hoy)
    .run();
  const filas = (r.results ?? []) as unknown as PedidoPorSeguir[];
  return filas.find((f) => VIVOS.has(f.estado)) ?? filas.find((f) => f.estado === 'Entregado' && f.fecha === hoy) ?? null;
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
  if (antes > 0) return { tipo: 'en_reparto', antes };
  // Es la siguiente: va en camino a su dirección. Solo entonces se da una hora (Franco, 2026-11-18), si se puede estimar.
  const estimacion = await estimarElDia(db, hoy, ahoraSegundos);
  const suya = estimacion.siguiente === vivo.id ? estimacion.llegadas.get(vivo.id) : undefined;
  return suya ? { tipo: 'en_reparto', antes, ventana: { desde: suya.desde, hasta: suya.hasta } } : { tipo: 'en_reparto', antes };
}
