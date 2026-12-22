/**
 * Cuánto se demora ir de un punto a otro por las calles (D204), sin preguntarle a nadie: la tabla se calculó una vez en el
 * computador con las calles de OpenStreetMap (`scripts/calles/`) y vive en la base. Respeta los sentidos, y sabe que cruzar
 * el Mapocho o una autopista no es llegar y pasar. No ve el tráfico del momento.
 *
 * Si la tabla no está, o un punto queda fuera de ella, se estima en línea recta como antes: nunca deja sin ruta.
 */

import type { BaseDatos } from './almacen';
import { celdaDe, celdasAlrededor, leerRitmo, leerRodeo } from './calles-tabla';
import { distanciaKm, enLineaRecta, type Medidor, type Punto } from './ruta';

/** Hasta cuántas celdas se busca una con calles alrededor de un punto (un pin en medio de un parque o de un cerro). */
const RADIO_DE_BUSQUEDA = 3;
/** Más cerca que esto, la tabla no distingue: se usa la línea recta. Entre los dos, se mezcla de a poco. */
const KM_SIN_TABLA = 0.3;
const KM_CON_TABLA = 1.2;

/** `celdas`: todas las de la tabla, en orden. `filas`: las que se leyeron, por celda de salida. */
export function crearMedidor(
  celdas: readonly number[],
  filas: ReadonlyMap<number, string>,
  posicion: ReadonlyMap<number, number> = posicionesDe(celdas),
): Medidor {
  // La ruta mide cada par de paradas: la celda de cada una se busca una sola vez.
  const celdaDelPunto = new Map<Punto, number | null>();
  const celda = (p: Punto): number | null => {
    let c = celdaDelPunto.get(p);
    if (c === undefined) celdaDelPunto.set(p, (c = celdaConCalles(p, posicion)));
    return c;
  };
  return (a, b) => {
    const recta = distanciaKm(a, b, 1);
    const directo = enLineaRecta(a, b);
    if (recta <= KM_SIN_TABLA) return directo;
    const desde = celda(a);
    const hasta = celda(b);
    const fila = desde === null ? undefined : filas.get(desde);
    if (!fila || hasta === null || desde === hasta) return directo;
    const i = (posicion.get(hasta) as number) * 2;
    const peso = Math.min(1, (recta - KM_SIN_TABLA) / (KM_CON_TABLA - KM_SIN_TABLA));
    return {
      km: directo.km + (recta * leerRodeo(fila, i + 1) - directo.km) * peso,
      minutos: directo.minutos + (recta * leerRitmo(fila, i) - directo.minutos) * peso,
    };
  };
}

const posicionesDe = (celdas: readonly number[]): Map<number, number> => new Map(celdas.map((c, i) => [c, i]));

function celdaConCalles(p: Punto, posicion: ReadonlyMap<number, number>): number | null {
  const propia = celdaDe(p);
  for (let radio = 0; radio <= RADIO_DE_BUSQUEDA; radio++)
    for (const celda of celdasAlrededor(propia, radio)) if (posicion.has(celda)) return celda;
  return null;
}

/**
 * Lo leído queda en la memoria del proceso: son datos públicos, iguales para todos, que cambian una o dos veces al año.
 * Las filas (unos 4 KB cada una) se guardan hasta un tope, para no llenar la memoria.
 */
const MAXIMO_DE_FILAS = 400;
/** D1 acepta 100 valores por consulta. */
const FILAS_POR_CONSULTA = 90;
const VIGENCIA_MS = 60 * 60 * 1000;
let zonas: { celdas: number[]; posicion: Map<number, number>; hasta: number } | null = null;
let filasLeidas = new Map<number, string>();

/** Para las pruebas: que cada una lea su propia base. */
export function olvidarCalles(): void {
  zonas = null;
  filasLeidas = new Map();
}

async function leerZonas(db: BaseDatos, ahoraMs: number): Promise<NonNullable<typeof zonas>> {
  if (zonas && ahoraMs < zonas.hasta) return zonas;
  const fila = (await db.prepare('SELECT celdas FROM zonas_de_calle WHERE id = ?1').bind(1).run()).results?.[0] as
    { celdas: string } | undefined;
  const celdas = fila?.celdas ? fila.celdas.split(',').map(Number) : [];
  filasLeidas = new Map(); // si la tabla se recalculó, las filas viejas ya no calzan con las zonas nuevas
  zonas = { celdas, posicion: posicionesDe(celdas), hasta: ahoraMs + VIGENCIA_MS };
  return zonas;
}

/** El medidor para ir entre estos puntos. Nunca lanza: ante cualquier falla, en línea recta. */
export async function leerMedidor(db: BaseDatos, puntos: readonly Punto[], ahoraMs: number = Date.now()): Promise<Medidor> {
  try {
    const { celdas, posicion } = await leerZonas(db, ahoraMs);
    if (celdas.length === 0) return enLineaRecta;
    const pedidas = new Set(puntos.map((p) => celdaConCalles(p, posicion)).filter((c): c is number => c !== null));
    const faltan = [...pedidas].filter((c) => !filasLeidas.has(c));
    if (faltan.length > 0) {
      if (filasLeidas.size + faltan.length > MAXIMO_DE_FILAS) filasLeidas = new Map();
      const donde = [...pedidas].filter((c) => !filasLeidas.has(c));
      for (let i = 0; i < donde.length; i += FILAS_POR_CONSULTA) {
        const tanda = donde.slice(i, i + FILAS_POR_CONSULTA);
        const leidas = (
          await db
            .prepare(`SELECT celda, hacia FROM tiempos_de_calle WHERE celda IN (${tanda.map((_, n) => `?${n + 1}`).join(', ')})`)
            .bind(...tanda)
            .run()
        ).results as Array<{ celda: number; hacia: string }> | undefined;
        // Una fila de otro largo es de otra tabla (se estaba cargando una nueva): no se usa.
        for (const { celda, hacia } of leidas ?? []) if (hacia.length === celdas.length * 2) filasLeidas.set(celda, hacia);
      }
    }
    return crearMedidor(celdas, filasLeidas, posicion);
  } catch (falla) {
    console.warn('Sin tiempos de calle; se estima en línea recta:', falla instanceof Error ? falla.message : falla);
    return enLineaRecta;
  }
}
