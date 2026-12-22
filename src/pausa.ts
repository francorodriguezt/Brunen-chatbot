/**
 * Pausar el bot desde el panel (D206): si contesta algo equivocado, la operadora lo detiene al instante desde el teléfono, sin
 * abrir la planilla. Hace lo mismo que `BOT_ACTIVO = NO`: mientras dura, el bot no contesta ni anota pedidos.
 */

import type { BaseDatos } from './almacen';

const CLAVE = 'pausa_bot';

export interface Pausa {
  /** Segundos Unix de cuando se pausó. */
  en: number;
  quien: string;
}

/** null = no está en pausa. */
export async function pausaDelBot(db: BaseDatos): Promise<Pausa | null> {
  const { results } = await db.prepare('SELECT valor, actualizado_en FROM estado_sistema WHERE clave = ?1').bind(CLAVE).run();
  const fila = results?.[0] as { valor?: unknown; actualizado_en?: unknown } | undefined;
  return fila ? { en: Number(fila.actualizado_en), quien: String(fila.valor ?? '') } : null;
}

/** Para el bot. Nunca lanza: si la base falla no se sabe, y es peor callar a un bot que nadie pausó. */
export async function estaEnPausa(db: BaseDatos): Promise<boolean> {
  try {
    return (await pausaDelBot(db)) !== null;
  } catch (falla) {
    console.error('No se pudo ver si el bot está en pausa:', falla instanceof Error ? falla.message : falla);
    return false;
  }
}

/** Pausarlo dos veces no cambia desde cuándo ni quién. */
export async function pausarBot(db: BaseDatos, quien: string, ahoraSegundos: number): Promise<void> {
  await db
    .prepare('INSERT INTO estado_sistema (clave, valor, actualizado_en) VALUES (?1, ?2, ?3) ON CONFLICT (clave) DO NOTHING')
    .bind(CLAVE, quien, ahoraSegundos)
    .run();
}

export async function reanudarBot(db: BaseDatos): Promise<void> {
  await db.prepare('DELETE FROM estado_sistema WHERE clave = ?1').bind(CLAVE).run();
}
