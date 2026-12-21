/**
 * La foto del comprobante de un aviso (D132). Solo administración: `index.ts` la atiende después de comprobar Access y
 * la sesión de un administrador. `url` ya viene sin el prefijo `/admin`.
 *
 *  GET /api/avisos/:id/comprobante   la foto (o el PDF) tal como la mandó el cliente
 *
 * La pantalla la pide con `x-panel: 1` y la muestra desde la memoria del navegador: así no sirve como imagen incrustada
 * desde otro sitio. La respuesta no se guarda en el caché, va con su tipo exacto (nunca HTML) y con una política de
 * contenido que no deja correr nada si alguien la abre directo.
 */

import { leerComprobante, type EspacioKV } from '../comprobantes';
import { DIAS_DE_LA_FOTO, leerFotoDeEntrega } from '../fotosEntrega';
import type { RepositorioD1 } from '../repositorio';
import { error } from './api';

export interface ContextoComprobantes {
  repositorio: RepositorioD1;
  kv?: EspacioKV;
  /** Las fotos que deja el repartidor al entregar (D199). */
  fotos?: EspacioKV;
  ahoraSegundos: number;
}

const EXTENSION: Readonly<Record<string, string>> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

/** Una foto o un PDF tal como se guardó. El navegador no lo guarda ni puede correr nada que traiga adentro. */
const comoArchivo = (datos: ArrayBuffer, mime: string, nombre: string): Response =>
  new Response(datos, {
    headers: {
      'content-type': mime,
      'content-disposition': `${mime === 'application/pdf' ? 'attachment' : 'inline'}; filename="${nombre}"`,
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; img-src 'self'; sandbox",
    },
  });

/** GET /api/pedidos/:id/foto: la foto que dejó el repartidor (D199). */
async function fotoDeEntrega(request: Request, idPedido: string, ctx: ContextoComprobantes): Promise<Response> {
  if (request.method !== 'GET') return error(405, 'Método no permitido.');
  if (request.headers.get('x-panel') !== '1') return error(400, 'Solicitud no válida.');
  if (!ctx.fotos) return error(503, 'Las fotos de las entregas todavía no están configuradas en el servidor.');
  try {
    const datos = await leerFotoDeEntrega(ctx.fotos, idPedido);
    return datos
      ? comoArchivo(datos, 'image/jpeg', `entrega-${idPedido}.jpg`)
      : error(404, `La foto ya no está: se borra sola a los ${DIAS_DE_LA_FOTO} días.`);
  } catch (falla) {
    console.error('No se pudo leer la foto de la entrega:', falla instanceof Error ? falla.message : falla);
    return error(500, 'No se pudo abrir la foto. Intenta de nuevo.');
  }
}

/** Devuelve null si la ruta no es la de una foto. */
export async function manejarComprobantes(request: Request, url: URL, ctx: ContextoComprobantes): Promise<Response | null> {
  const deEntrega = /^\/api\/pedidos\/([PHF]\d{6}-[0-9A-Z]{5})\/foto$/.exec(url.pathname);
  if (deEntrega?.[1]) return fotoDeEntrega(request, deEntrega[1], ctx);
  const ruta = /^\/api\/avisos\/(\d{1,12})\/comprobante$/.exec(url.pathname);
  if (!ruta) return null;
  if (request.method !== 'GET') return error(405, 'Método no permitido.');
  if (request.headers.get('x-panel') !== '1') return error(400, 'Solicitud no válida.');
  if (!ctx.kv) return error(503, 'Las fotos de los comprobantes todavía no están configuradas en el servidor.');
  try {
    const origen = await ctx.repositorio.origenDelComprobante(Number(ruta[1]), ctx.ahoraSegundos);
    const archivo = origen ? await leerComprobante(ctx.kv, origen) : null;
    if (!archivo) return error(404, 'La foto ya no está: se borra sola al cumplir su plazo. Búscala en el chat del cliente.');
    const nombre = `comprobante-${ruta[1]}.${EXTENSION[archivo.mime] ?? 'bin'}`;
    return comoArchivo(archivo.datos, archivo.mime, nombre);
  } catch (falla) {
    console.error('No se pudo leer la foto del comprobante:', falla instanceof Error ? falla.message : falla);
    return error(500, 'No se pudo abrir la foto. Intenta de nuevo.');
  }
}
