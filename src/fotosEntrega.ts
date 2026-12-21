/**
 * La foto que el repartidor deja al entregar (D199): opcional, para cuando el pedido queda en conserjería o no hay nadie.
 * Responde un "no me ha llegado" sin discutir.
 *
 * Va en su propio espacio de Workers KV (`FOTOS_ENTREGA`), aparte del de los comprobantes (D132): el Worker público, que
 * atiende al repartidor, puede escribir aquí y sigue sin poder ver un comprobante de pago. Se borra sola a los 30 días.
 * Cabe en el plan gratis (1.000 escrituras al día y 1 GB: https://developers.cloudflare.com/kv/platform/limits/): con 60
 * fotos diarias de unos 200 KB son 360 MB guardados.
 *
 * El teléfono la achica antes de mandarla y al hacerlo le quita la ubicación y los demás datos que trae la cámara.
 */

import type { EspacioKV } from './comprobantes';

export interface EntornoFotosDeEntrega {
  /** Espacio de KV para las fotos. Sin él, la app del repartidor no ofrece la foto. */
  FOTOS_ENTREGA?: EspacioKV;
}

export const DIAS_DE_LA_FOTO = 30;
/** El teléfono la manda de unos 200 KB; más que esto no salió de la app. */
export const MAXIMO_BYTES_FOTO = 700_000;
const TIPO = 'image/jpeg';

const clave = (idPedido: string): string => `entrega:${idPedido}`;

/** Empieza como un JPEG de verdad: no se guarda otra cosa aunque diga que lo es. */
export function esJpeg(datos: ArrayBuffer): boolean {
  const [a, b, c] = new Uint8Array(datos, 0, Math.min(3, datos.byteLength));
  return a === 0xff && b === 0xd8 && c === 0xff;
}

/** Hasta cuándo se puede ver (segundos Unix), o null si no hay o ya se borró. */
export function fotoVigenteHasta(fotoEn: number | null, ahoraSegundos: number): number | null {
  const hasta = fotoEn === null ? 0 : fotoEn + DIAS_DE_LA_FOTO * 86_400;
  return hasta > ahoraSegundos ? hasta : null;
}

/** Lanza si KV falló (lleno o caído): el teléfono la conserva y la vuelve a mandar. Otra foto del mismo pedido la reemplaza. */
export const guardarFotoDeEntrega = (kv: EspacioKV, idPedido: string, datos: ArrayBuffer): Promise<void> =>
  kv.put(clave(idPedido), datos, { expirationTtl: DIAS_DE_LA_FOTO * 86_400, metadata: { mime: TIPO } });

export const leerFotoDeEntrega = async (kv: EspacioKV, idPedido: string): Promise<ArrayBuffer | null> =>
  (await kv.getWithMetadata(clave(idPedido), 'arrayBuffer')).value;

/** Borra las fotos de estos pedidos (al borrar los datos de un cliente). Devuelve cuántas no se pudieron borrar. */
export async function borrarFotosDeEntrega(kv: EspacioKV | undefined, idPedidos: readonly string[]): Promise<number> {
  if (!kv) return 0;
  let fallidas = 0;
  for (const id of idPedidos) {
    try {
      await kv.delete(clave(id));
    } catch {
      fallidas += 1;
    }
  }
  return fallidas;
}
