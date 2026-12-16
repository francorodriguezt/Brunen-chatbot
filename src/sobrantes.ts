/**
 * Bidones llenos que sobran del turno (D160). Lo pidió el dueño (2026-10-29): "saca 60, sobran 5, al día siguiente saca
 * 55". Una persona anota en el panel cuántos quedaron en el furgón al terminar, por tamaño, y el panel dice cuántos sacar
 * para el próximo reparto. También compara lo anotado con lo que debería quedar según las entregas marcadas: si no
 * cuadra, falta marcar una entrega o falta un bidón.
 *
 * PENDIENTE (docs/PENDIENTES.md): que el dueño confirme que los sobrantes siempre quedan en el furgón y si la carga lleva
 * un margen "por si acaso". Mientras nadie anote nada, la carga se muestra como siempre.
 */

import type { BaseDatos } from './almacen';
import type { TipoBidon } from './precios';

export type Bidones = Record<TipoBidon, number>;
const TAMANOS = ['20L', '12L', '10L'] as const satisfies readonly TipoBidon[];
export const MAX_SOBRANTES = 500; // el mismo tope de la tabla

export interface SobrantesDeUnDia {
  fecha: string;
  bidones: Bidones;
  anotadoPor: string;
  anotadoEn: number;
}

const porTamano = (valor: (tipo: TipoBidon) => number): Bidones =>
  Object.fromEntries(TAMANOS.map((tipo) => [tipo, valor(tipo)])) as Bidones;

/** Cuántos sacar de la planta: los que hacen falta menos los que ya están en el furgón. */
export const cuantosSacar = (carga: Bidones, quedaron: Bidones): Bidones => porTamano((t) => Math.max(0, carga[t] - quedaron[t]));

/**
 * Cuántos deberían quedar al terminar: el furgón salió con lo del día (o con lo que ya tenía, si era más) y se le resta
 * lo entregado.
 */
export const deberianQuedar = (carga: Bidones, habia: Bidones | null, entregados: Bidones): Bidones =>
  porTamano((t) => Math.max(0, Math.max(carga[t], habia?.[t] ?? 0) - entregados[t]));

/** Lo que llegó del formulario: enteros de 0 a 500; un tamaño vacío es cero. null si algo no calza. */
export function aBidones(entrada: unknown): Bidones | null {
  if (typeof entrada !== 'object' || entrada === null) return null;
  const datos = entrada as Record<string, unknown>;
  const bidones = porTamano((t) => Number(datos[t] ?? 0));
  return TAMANOS.every((t) => Number.isInteger(bidones[t]) && bidones[t] >= 0 && bidones[t] <= MAX_SOBRANTES) ? bidones : null;
}

export class RepositorioSobrantes {
  constructor(private readonly db: BaseDatos) {}

  private async primera(sql: string, ...valores: unknown[]): Promise<Record<string, unknown> | null> {
    const r = await this.db
      .prepare(sql)
      .bind(...valores)
      .run();
    return ((r.results ?? [])[0] as Record<string, unknown> | undefined) ?? null;
  }

  async deDia(fecha: string): Promise<SobrantesDeUnDia | null> {
    const f = await this.primera('SELECT * FROM sobrantes WHERE fecha = ?1', fecha);
    if (!f) return null;
    return {
      fecha,
      bidones: { '20L': Number(f.de_20l), '12L': Number(f.de_12l), '10L': Number(f.de_10l) },
      anotadoPor: String(f.anotado_por),
      anotadoEn: Number(f.anotado_en),
    };
  }

  /** El último día antes de `fecha` que tuvo reparto, y lo que se anotó ese día (`bidones` null si nadie lo anotó). */
  async anteriorA(fecha: string): Promise<{ fecha: string; bidones: Bidones | null } | null> {
    // Con el índice por día (migración 0023): recorre hacia atrás y se detiene en la primera.
    const f = await this.primera(
      `SELECT COALESCE(fecha_confirmada, fecha_entrega) AS dia FROM pedidos
       WHERE COALESCE(fecha_confirmada, fecha_entrega) < ?1 AND +estado IN ('Entregado', 'En_Ruta', 'Confirmado')
       ORDER BY COALESCE(fecha_confirmada, fecha_entrega) DESC LIMIT 1`,
      fecha,
    );
    if (!f) return null;
    const dia = String(f.dia);
    return { fecha: dia, bidones: (await this.deDia(dia))?.bidones ?? null };
  }

  async guardar(fecha: string, bidones: Bidones, quien: string, ahoraSegundos: number): Promise<void> {
    await this.db
      .prepare(
        `INSERT INTO sobrantes (fecha, de_20l, de_12l, de_10l, anotado_por, anotado_en) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
         ON CONFLICT (fecha) DO UPDATE SET de_20l = ?2, de_12l = ?3, de_10l = ?4, anotado_por = ?5, anotado_en = ?6`,
      )
      .bind(fecha, bidones['20L'], bidones['12L'], bidones['10L'], quien.slice(0, 120), ahoraSegundos)
      .run();
  }
}
