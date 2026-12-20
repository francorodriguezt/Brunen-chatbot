/**
 * Rutas del tablero y de las finanzas (D172). Solo para administradores: `index.ts` las atiende después de comprobar la
 * sesión. `url` ya viene sin el prefijo `/admin`.
 *
 *  GET /api/tablero?fecha=            las cifras del día (hoy, si no se pide otro) y los últimos 14 días
 *  GET /api/finanzas?periodo=         vendido, cobrado, verificado, por cobrar, caja y métricas del período (este mes por defecto)
 *  GET /api/finanzas.csv?periodo=     lo mismo, en un archivo para Excel
 *
 * Solo leen. El panel no las pide en cada sondeo: el tablero, cuando algo cambió; las finanzas, al abrir la pestaña.
 */

import type { BaseDatos } from '../almacen';
import { fechaHoraLocal } from '../despacho';
import { csvDeFinanzas, finanzasDe, periodoDe, tableroDelDia } from '../tablero';
import { error, json } from './api';

export interface ContextoTablero {
  db: BaseDatos;
  ahoraSegundos: number;
}

const esFecha = (v: unknown): v is string =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));

export async function manejarTablero(request: Request, url: URL, ctx: ContextoTablero): Promise<Response | null> {
  const ruta = url.pathname;
  if (request.method !== 'GET' || !['/api/tablero', '/api/finanzas', '/api/finanzas.csv'].includes(ruta)) return null;
  const hoy = fechaHoraLocal(new Date(ctx.ahoraSegundos * 1000)).fecha;

  if (ruta === '/api/tablero') {
    const fecha = url.searchParams.get('fecha') ?? hoy;
    if (!esFecha(fecha)) return error(400, 'Fecha no válida.');
    return json(await tableroDelDia(ctx.db, fecha));
  }

  const periodo = periodoDe(url.searchParams.get('periodo') ?? 'mes', hoy);
  if (!periodo) return error(400, 'Período no válido.');
  const finanzas = await finanzasDe(ctx.db, periodo);
  if (ruta === '/api/finanzas') return json(finanzas);
  return new Response(csvDeFinanzas(finanzas), {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="finanzas-${periodo.desde}-a-${periodo.hasta}.csv"`,
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    },
  });
}
