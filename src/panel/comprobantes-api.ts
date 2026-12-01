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
import type { RepositorioD1 } from '../repositorio';
import { error } from './api';

export interface ContextoComprobantes {
  repositorio: RepositorioD1;
  kv?: EspacioKV;
  ahoraSegundos: number;
}

const EXTENSION: Readonly<Record<string, string>> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

/** Devuelve null si la ruta no es la de una foto. */
export async function manejarComprobantes(request: Request, url: URL, ctx: ContextoComprobantes): Promise<Response | null> {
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
    return new Response(archivo.datos, {
      headers: {
        'content-type': archivo.mime,
        'content-disposition': `${archivo.mime === 'application/pdf' ? 'attachment' : 'inline'}; filename="${nombre}"`,
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
        'content-security-policy': "default-src 'none'; img-src 'self'; sandbox",
      },
    });
  } catch (falla) {
    console.error('No se pudo leer la foto del comprobante:', falla instanceof Error ? falla.message : falla);
    return error(500, 'No se pudo abrir la foto. Intenta de nuevo.');
  }
}
