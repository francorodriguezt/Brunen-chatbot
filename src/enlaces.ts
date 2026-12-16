/**
 * Link de seguimiento (D163). Cuando un cliente pregunta "¿cuándo llega?" el día del reparto, la respuesta lleva un enlace
 * donde ve cuántas entregas quedan antes de la suya, sin volver a escribir (cada respuesta del bot gasta un mensaje).
 *
 * El enlace es secreto porque su código no se puede adivinar (128 bits al azar), y por si se reenvía, la página no muestra
 * nombre, dirección, teléfono, precio ni dónde está el repartidor. Vale hasta el final del día de la entrega.
 *
 * El código va después de "#": el navegador no manda esa parte al servidor, así que no queda en ningún registro.
 */

import type { BaseDatos } from './almacen';
import { estadoDeUnPedido, pedidoPorSeguir, type EstadoDeMiPedido, type PedidoPorSeguir } from './llegada';

const DIAS_DE_ENLACE = 30;
const ES_TOKEN = /^[A-Za-z0-9_-]{22}$/;

function tokenNuevo(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

/** El enlace del pedido de hoy de ese teléfono (siempre el mismo). undefined si algo falla: la respuesta sale sin él. */
export async function enlaceDeSeguimiento(
  db: BaseDatos,
  pagina: string,
  telefono: string,
  hoy: string,
  ahoraSegundos: number,
): Promise<string | undefined> {
  if (!/^https:\/\/[^\s#]+$/.test(pagina)) return undefined;
  try {
    const pedido = await pedidoPorSeguir(db, telefono, hoy);
    if (!pedido) return undefined;
    await db
      .prepare('DELETE FROM enlaces_seguimiento WHERE creado_en < ?1')
      .bind(ahoraSegundos - DIAS_DE_ENLACE * 86_400)
      .run();
    await db
      .prepare('INSERT INTO enlaces_seguimiento (token, pedido_id, creado_en) VALUES (?1, ?2, ?3) ON CONFLICT (pedido_id) DO NOTHING')
      .bind(tokenNuevo(), pedido.id, ahoraSegundos)
      .run();
    const { results } = await db.prepare('SELECT token FROM enlaces_seguimiento WHERE pedido_id = ?1').bind(pedido.id).run();
    const token = (results?.[0] as { token?: unknown } | undefined)?.token;
    return typeof token === 'string' ? `${pagina}#${token}` : undefined;
  } catch (falla) {
    console.error('No se pudo crear el enlace de seguimiento:', falla instanceof Error ? falla.message : falla);
    return undefined;
  }
}

/** En qué va el pedido de ese enlace. null si el código no existe, el pedido se canceló o su día ya pasó. */
export async function seguirPorEnlace(db: BaseDatos, token: unknown, hoy: string, ahoraSegundos: number): Promise<EstadoDeMiPedido | null> {
  if (typeof token !== 'string' || !ES_TOKEN.test(token)) return null;
  const { results } = await db
    .prepare(
      `SELECT p.id, p.estado, COALESCE(p.fecha_confirmada, p.fecha_entrega) AS fecha
       FROM enlaces_seguimiento e JOIN pedidos p ON p.id = e.pedido_id WHERE e.token = ?1`,
    )
    .bind(token)
    .run();
  const pedido = results?.[0] as PedidoPorSeguir | undefined;
  if (!pedido || pedido.estado === 'Cancelado' || pedido.fecha < hoy) return null;
  return estadoDeUnPedido(db, pedido, hoy, ahoraSegundos);
}
