/**
 * Copia de las hojas de la planilla en Workers KV (D206).
 *
 * Con poco tráfico casi cada mensaje cae en un proceso nuevo, sin nada en memoria: firmaba un permiso de Google y leía cuatro
 * hojas antes de contestar. Eso gastaba más CPU que entender el mensaje. Ahora la tarea programada las lee cada 5 minutos, de
 * una vez, y el mensaje hace una sola lectura.
 *
 * El espacio es solo del bot: el panel no lo tiene enlazado, así que nadie más puede leer ni cambiar los datos de transferencia.
 * Si la copia falta, está vieja o no se puede leer, el bot lee la planilla como siempre.
 */

import { ClienteSheets, type CuentaServicio } from './google';

/** Lo mínimo de Workers KV que se usa aquí. */
export interface EspacioDeHojas {
  get(clave: string, opciones: { type: 'json'; cacheTtl: number }): Promise<unknown>;
  put(clave: string, valor: string): Promise<void>;
}

/** Los rangos que lee el bot. Quien lee una hoja usa el suyo de aquí: si no calzara con la copia, volvería a Google. */
export const RANGOS = {
  CONFIGURACION: 'CONFIGURACION!A2:C',
  CLIENTES: 'CLIENTES!A1:Z',
  PRECIOS: 'PRECIOS!A1:D',
  FERIADOS: 'FERIADOS!A2:B',
} as const;

interface Copia {
  /** Segundos Unix de cuando se leyó la planilla. */
  en: number;
  hojas: Record<string, string[][]>;
}

/** Cuatro vueltas perdidas de la tarea programada: más vieja que esto, se lee la planilla. */
const VIGENCIA_SEGUNDOS = 20 * 60;
/** Sin cambios se vuelve a escribir cada tanto, solo para que no envejezca: KV gratis da 1.000 escrituras al día. */
const RENOVAR_SEGUNDOS = 9 * 60;
/** Lo que Cloudflare puede recordar una lectura de KV cerca del cliente: es su mínimo. */
const CACHE_DE_KV_SEGUNDOS = 60;
/** Las cuatro hojas de un mismo mensaje salen de una sola lectura. */
const EN_MEMORIA_SEGUNDOS = 30;

const claveDe = (planillaId: string): string => `hojas:${planillaId}`;

let enMemoria: { clave: string; hasta: number; copia: Copia | null } | null = null;
/** Lectura en curso de cada mensaje: nunca se espera la de otro, porque si a ese lo cortan no terminaría jamás. */
const enCurso = new WeakMap<object, Promise<Copia | null>>();

/** Solo para pruebas. */
export function olvidarCopia(): void {
  enMemoria = null;
}

async function leer(espacio: EspacioDeHojas, clave: string): Promise<Copia | null> {
  try {
    const copia = (await espacio.get(clave, { type: 'json', cacheTtl: CACHE_DE_KV_SEGUNDOS })) as Copia | null;
    return copia && typeof copia.en === 'number' && copia.hojas ? copia : null;
  } catch (falla) {
    console.error('No se pudo leer la copia de las hojas; se lee la planilla:', falla instanceof Error ? falla.message : falla);
    return null;
  }
}

/** Las filas de un rango, o null si no hay una copia al día. Nunca lanza errores. */
export async function filasDeLaCopia(
  env: { HOJAS?: EspacioDeHojas },
  planillaId: string,
  rango: string,
  ahoraSegundos: number,
): Promise<string[][] | null> {
  if (!env.HOJAS) return null;
  const clave = claveDe(planillaId);
  let copia: Copia | null;
  if (enMemoria?.clave === clave && enMemoria.hasta > ahoraSegundos) copia = enMemoria.copia;
  else {
    let lectura = enCurso.get(env);
    if (!lectura) enCurso.set(env, (lectura = leer(env.HOJAS, clave)));
    copia = await lectura;
    enCurso.delete(env);
    enMemoria = { clave, hasta: ahoraSegundos + EN_MEMORIA_SEGUNDOS, copia };
  }
  if (!copia || copia.en < ahoraSegundos - VIGENCIA_SEGUNDOS) return null;
  return copia.hojas[rango] ?? null;
}

/** Lee las cuatro hojas de una vez y las deja en KV. La llama la tarea programada; si algo falla, queda la copia anterior. */
export async function copiarHojas(
  env: { HOJAS?: EspacioDeHojas; GOOGLE_SERVICE_ACCOUNT_JSON?: string; GOOGLE_SHEET_ID?: string },
  ahoraSegundos: number,
): Promise<void> {
  if (!env.HOJAS || !env.GOOGLE_SERVICE_ACCOUNT_JSON || !env.GOOGLE_SHEET_ID) return;
  try {
    const cuenta = JSON.parse(env.GOOGLE_SERVICE_ACCOUNT_JSON) as CuentaServicio;
    const rangos = Object.values(RANGOS);
    const leidas = await new ClienteSheets(cuenta, env.GOOGLE_SHEET_ID).leerRangos(rangos, ahoraSegundos);
    const hojas = Object.fromEntries(rangos.map((rango, i) => [rango, leidas[i] ?? []]));
    const clave = claveDe(env.GOOGLE_SHEET_ID);
    const anterior = await leer(env.HOJAS, clave);
    if (anterior && anterior.en > ahoraSegundos - RENOVAR_SEGUNDOS && JSON.stringify(anterior.hojas) === JSON.stringify(hojas)) return;
    await env.HOJAS.put(clave, JSON.stringify({ en: ahoraSegundos, hojas } satisfies Copia));
  } catch (falla) {
    // Una clave de Google mal escrita: el error de JSON.parse repite un trozo de ella, así que no se cita.
    console.error(
      'No se pudieron copiar las hojas:',
      falla instanceof Error && !(falla instanceof SyntaxError) ? falla.message : 'datos no válidos',
    );
  }
}
