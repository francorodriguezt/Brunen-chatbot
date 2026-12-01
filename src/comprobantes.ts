/**
 * Fotos de los comprobantes en el panel (D132). Hasta ahora la foto o el PDF que manda el cliente solo se reenviaba a
 * Telegram, que no está configurado: en el panel quedaba "míralo en su chat". Ahora el bot la guarda en Workers KV y
 * el panel de administración la muestra.
 *
 * Por qué KV y no la base D1 ni R2:
 *  - KV viene en el plan gratis de Workers sin pedir tarjeta (R2 la pide) y cada archivo se borra solo al cumplir su
 *    plazo (`expirationTtl`): el borrado no depende de una tarea que podría fallar.
 *  - D1 guarda los pedidos y su copia nocturna; llenarla de fotos la acercaría a su límite y a la CPU del respaldo.
 *  - Límites gratis (https://developers.cloudflare.com/kv/platform/limits/, revisado el 2026-11-30): 1 GB guardado,
 *    1.000 escrituras y 100.000 lecturas al día, 25 MiB por valor. Con 15 a 20 comprobantes diarios de unos 200 KB y
 *    60 días, son unos 250 MB. Si un día se llena, la escritura falla, el aviso dice "míralo en su chat" y nada se cobra.
 *
 * Quién la ve: solo la administración (`/admin/api/…`, detrás de Cloudflare Access y con la sesión de un administrador).
 * El Worker público y el repartidor no tienen el enlace a KV. La clave es el wamid del mensaje (`origen` del aviso).
 */

/** Lo que usamos de un espacio de Workers KV; facilita las pruebas. */
export interface EspacioKV {
  put(clave: string, valor: ArrayBuffer, opciones: { expirationTtl: number; metadata: { mime: string } }): Promise<void>;
  getWithMetadata(clave: string, tipo: 'arrayBuffer'): Promise<{ value: ArrayBuffer | null; metadata: unknown }>;
  delete(clave: string): Promise<void>;
}

export interface EntornoComprobantes {
  /** Espacio de KV para las fotos. Sin él, todo sigue como antes (Telegram o "míralo en su chat"). */
  COMPROBANTES?: EspacioKV;
  /** Días que se guarda cada foto (por defecto 60; entre 1 y 365). */
  COMPROBANTES_DIAS?: string;
}

export const DIAS_POR_DEFECTO = 60;
const DIAS_MAXIMOS = 365;

/** Solo estos tipos se guardan y se sirven: una foto o un PDF. Cualquier otro archivo se mira en el chat. */
const TIPOS_PERMITIDOS: ReadonlySet<string> = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);

export function diasDeComprobantes(env: Pick<EntornoComprobantes, 'COMPROBANTES_DIAS'>): number {
  const dias = Number(env.COMPROBANTES_DIAS);
  return env.COMPROBANTES_DIAS !== undefined &&
    env.COMPROBANTES_DIAS.trim() !== '' &&
    Number.isInteger(dias) &&
    dias >= 1 &&
    dias <= DIAS_MAXIMOS
    ? dias
    : DIAS_POR_DEFECTO;
}

/** El tipo limpio ("image/jpeg; charset=…" → "image/jpeg") si se puede guardar; si no, null. */
export function tipoPermitido(mime: string): string | null {
  const limpio = mime.split(';')[0]?.trim().toLowerCase() ?? '';
  return TIPOS_PERMITIDOS.has(limpio) ? limpio : null;
}

export const claveDeComprobante = (origen: string): string => `comprobante:${origen}`;

/**
 * Guarda la foto o el PDF. Devuelve hasta cuándo queda (segundos Unix) o null si no se guardó: sin KV, tipo no
 * permitido, sin wamid o KV falló (lleno o caído). Nunca lanza: el cliente igual recibe su respuesta.
 */
export async function guardarComprobante(
  env: EntornoComprobantes,
  origen: string,
  archivo: { datos: ArrayBuffer; mime: string },
  ahoraSegundos: number,
): Promise<number | null> {
  const mime = tipoPermitido(archivo.mime);
  if (!env.COMPROBANTES || !mime || !origen || archivo.datos.byteLength === 0) return null;
  const segundos = diasDeComprobantes(env) * 86_400;
  try {
    await env.COMPROBANTES.put(claveDeComprobante(origen), archivo.datos, { expirationTtl: segundos, metadata: { mime } });
    return ahoraSegundos + segundos;
  } catch (error) {
    console.error('No se pudo guardar el comprobante en KV:', error instanceof Error ? error.message : error);
    return null;
  }
}

/** La foto o el PDF guardado, o null si ya se borró (cumplió su plazo) o nunca se guardó. */
export async function leerComprobante(kv: EspacioKV, origen: string): Promise<{ datos: ArrayBuffer; mime: string } | null> {
  const { value, metadata } = await kv.getWithMetadata(claveDeComprobante(origen), 'arrayBuffer');
  if (!value) return null;
  const mime = tipoPermitido(typeof metadata === 'object' && metadata !== null && 'mime' in metadata ? String(metadata.mime) : '');
  return mime ? { datos: value, mime } : null;
}

/** Borra los comprobantes de estos mensajes (al borrar los datos de un cliente). Devuelve cuántos no se pudieron borrar. */
export async function borrarComprobantes(kv: EspacioKV | undefined, origenes: readonly string[]): Promise<number> {
  if (!kv) return 0;
  let fallidos = 0;
  for (const origen of origenes) {
    try {
      await kv.delete(claveDeComprobante(origen));
    } catch {
      fallidos += 1;
    }
  }
  return fallidos;
}
