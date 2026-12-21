/**
 * Junta los mensajes seguidos de un mismo cliente para responder una sola vez (D16): quien escribe
 * "2 bidones" y, tres segundos después, "de 20", manda dos mensajes de WhatsApp pero hace un solo pedido.
 * Responder a cada uno gastaría el cupo de mensajes gratis y confundiría al cliente.
 *
 * Funciona sin estado en el Worker, con la tabla `mensajes_pendientes` de D1: cada mensaje se anota, espera
 * unos segundos y, si no llegó otro del mismo número, procesa todos los pendientes juntos. Si llegó otro,
 * se retira y deja que ese (el último) los procese. Esperar no gasta CPU, y `waitUntil` admite hasta 30 s.
 *
 * Importante para quien lo conecte: si el aviso de Meta trae varios mensajes de un número, se anotan todos
 * primero y se espera una sola vez, no una vez por mensaje.
 *
 * El texto del mensaje queda en D1 solo esos segundos: se borra apenas se procesa, y lo que quede huérfano
 * se limpia con `limpiarPendientes`.
 */

import type { BaseDatos } from './almacen';

/** Cuánto se espera a que llegue otro mensaje. PENDIENTE: ajustar con mensajes reales. */
export const ESPERA_POR_DEFECTO_MS = 7000;
const VIGENCIA_PENDIENTES_SEGUNDOS = 3600;
/**
 * Un mensaje anotado hace más que esto ya no es "seguido" del que llega ahora: quedó huérfano porque su proceso se
 * interrumpió. No se mezcla con lo nuevo (el cliente recibiría una respuesta a algo que escribió hace rato); el vigía ya
 * avisa de ese mensaje a una persona.
 */
const VENTANA_DE_GRUPO_SEGUNDOS = 120;

export interface MensajeAgrupable {
  wamid: string;
  telefono: string;
  texto: string;
}

export interface OpcionesAgrupar {
  esperaMs?: number;
  /** Para pruebas: reemplaza la espera real. */
  esperar?: (ms: number) => Promise<void>;
  ahoraSegundos?: number;
}

const dormir = (ms: number) => new Promise<void>((resolver) => setTimeout(resolver, ms));

function primeraFila(resultado: { results?: unknown[] }): Record<string, unknown> | undefined {
  return resultado.results?.[0] as Record<string, unknown> | undefined;
}

/** Espera que llegue otro mensaje del mismo cliente. Separada para que un aviso de Meta con varios mensajes espere una sola vez. */
export const esperarGrupo = dormir;

/**
 * Paso 1: anota el mensaje y devuelve su número de orden (o null si otro proceso ya se lo llevó junto con los de
 * su grupo). Puede lanzar errores de D1: quien lo llama decide qué hacer.
 */
export async function anotarMensaje(
  db: BaseDatos,
  mensaje: MensajeAgrupable,
  ahoraSegundos: number = Math.floor(Date.now() / 1000),
): Promise<number | null> {
  // Anotar y saber el número en un solo viaje a la base (D203): cada consulta gasta algo más de 1 ms de los 10 que da el plan
  // gratis. Si el mensaje ya estaba anotado, el UPDATE no cambia nada y devuelve el número que tenía.
  const propio = primeraFila(
    await db
      .prepare(
        `INSERT INTO mensajes_pendientes (wamid, telefono, texto, recibido_en) VALUES (?1, ?2, ?3, ?4)
         ON CONFLICT(wamid) DO UPDATE SET wamid = excluded.wamid RETURNING id`,
      )
      .bind(mensaje.wamid, mensaje.telefono, mensaje.texto, ahoraSegundos)
      .run(),
  )?.id;
  return typeof propio === 'number' ? propio : null;
}

/**
 * Paso 2, después de esperar: si este mensaje sigue siendo el último de su número, se lleva todo el grupo (en el
 * orden en que llegó); si llegó uno más nuevo, o ya lo procesó otro, devuelve null. Los huérfanos se borran sin juntarlos.
 */
export async function reclamarGrupo(
  db: BaseDatos,
  mensaje: MensajeAgrupable,
  propio: number,
  ahoraSegundos: number = Math.floor(Date.now() / 1000),
): Promise<string[] | null> {
  // Llevarse el grupo es una sola sentencia (D203): o este proceso se lo lleva todo, o nada. Si llegó uno más nuevo, la
  // condición no se cumple y no borra: que lo haga el último.
  const filas = (
    await db
      .prepare(
        `DELETE FROM mensajes_pendientes
         WHERE telefono = ?1 AND id <= ?2 AND NOT EXISTS (SELECT 1 FROM mensajes_pendientes n WHERE n.telefono = ?1 AND n.id > ?2)
         RETURNING id, texto, recibido_en`,
      )
      .bind(mensaje.telefono, propio)
      .run()
  ).results as Array<{ id: number; texto: string; recibido_en: number }> | undefined;
  if (!filas) return [mensaje.texto]; // la base no devolvió filas: se atiende este solo
  const delGrupo = filas.filter((fila) => fila.recibido_en >= ahoraSegundos - VENTANA_DE_GRUPO_SEGUNDOS).sort((a, b) => a.id - b.id); // RETURNING no promete un orden
  return delGrupo.length > 0 ? delGrupo.map((fila) => fila.texto) : null; // sin filas: otro proceso ya las procesó
}

/**
 * Devuelve los textos del grupo, en orden, si a este mensaje le toca procesarlos; o null si le toca a otro
 * mensaje más nuevo. Si D1 falla devuelve solo el texto de este mensaje: es mejor responder por separado
 * que no responder.
 */
export async function agruparMensaje(db: BaseDatos, mensaje: MensajeAgrupable, opciones: OpcionesAgrupar = {}): Promise<string[] | null> {
  try {
    const propio = await anotarMensaje(db, mensaje, opciones.ahoraSegundos);
    if (propio === null) return null;
    await (opciones.esperar ?? dormir)(opciones.esperaMs ?? ESPERA_POR_DEFECTO_MS);
    return await reclamarGrupo(db, mensaje, propio, opciones.ahoraSegundos);
  } catch (error) {
    console.error('No se pudieron agrupar los mensajes; se atiende este solo:', error instanceof Error ? error.message : error);
    return [mensaje.texto];
  }
}

/** Borra los mensajes que quedaron sin procesar (por ejemplo, porque el Worker falló a mitad de camino). */
export async function limpiarPendientes(db: BaseDatos, ahoraSegundos: number = Math.floor(Date.now() / 1000)): Promise<void> {
  try {
    await db
      .prepare('DELETE FROM mensajes_pendientes WHERE recibido_en < ?1')
      .bind(ahoraSegundos - VIGENCIA_PENDIENTES_SEGUNDOS)
      .run();
  } catch (error) {
    console.error('No se pudieron limpiar los mensajes pendientes:', error instanceof Error ? error.message : error);
  }
}
