/**
 * Vigilancia cruzada (D158). El vigía del bot avisa de lo que falla *dentro* del bot, pero si el bot se detiene entero
 * nadie avisa: la revisión de GitHub corre una o dos veces al día, no cada media hora. Así que:
 *  - el bot anota su "latido" en cada vuelta de su tarea programada (cada 5 minutos), y
 *  - el Worker de la administración, que es otro programa, lo mira cada 10 minutos y además le pide `/salud`.
 * Los dos comparten la base D1: si es la base la que no responde, ninguno puede dejar un aviso (eso lo ve GitHub).
 */

import type { Alerta } from './alertas';
import type { BaseDatos } from './almacen';
import { avisarPorPush, type EntornoPush } from './push';
import { RepositorioD1 } from './repositorio';

/** Cuatro vueltas perdidas: un despliegue o una vuelta cortada no alcanzan para avisar. */
const LATIDO_VIEJO_SEGUNDOS = 20 * 60;
const CLAVE = 'bot';

/** lista = contesta solo a los números permitidos; copiloto = además lee a los demás sin contestarles; todos = abierto. */
export type ModoDelBot = 'lista' | 'copiloto' | 'todos';

export interface Latido {
  /** Segundos Unix de la última vuelta. */
  en: number;
  modo: ModoDelBot;
  /** Cuántos números de prueba hay (nunca cuáles). null con el bot abierto a todos. */
  numeros: number | null;
  /** BOT_ACTIVO. */
  encendido: boolean;
}

/** Nunca lanza: es un registro de ayuda. */
export async function anotarLatido(db: BaseDatos, estado: Omit<Latido, 'en'>, ahora: Date): Promise<void> {
  try {
    await db
      .prepare(
        'INSERT INTO estado_sistema (clave, valor, actualizado_en) VALUES (?1, ?2, ?3) ON CONFLICT (clave) DO UPDATE SET valor = excluded.valor, actualizado_en = excluded.actualizado_en',
      )
      .bind(CLAVE, JSON.stringify(estado), Math.floor(ahora.getTime() / 1000))
      .run();
  } catch (falla) {
    console.error('No se pudo anotar el latido del bot:', falla instanceof Error ? falla.message : falla);
  }
}

/** null si todavía no hay ninguno (recién publicado) o si la tabla no existe. */
export async function leerLatido(db: BaseDatos): Promise<Latido | null> {
  try {
    const { results } = await db.prepare('SELECT valor, actualizado_en FROM estado_sistema WHERE clave = ?1').bind(CLAVE).run();
    const fila = (results ?? [])[0] as { valor?: unknown; actualizado_en?: unknown } | undefined;
    if (!fila) return null;
    const v = JSON.parse(String(fila.valor)) as Partial<Latido>;
    return {
      en: Number(fila.actualizado_en),
      modo: v.modo === 'todos' || v.modo === 'copiloto' ? v.modo : 'lista',
      numeros: typeof v.numeros === 'number' ? v.numeros : null,
      encendido: v.encendido !== false,
    };
  } catch (falla) {
    console.error('No se pudo leer el latido del bot:', falla instanceof Error ? falla.message : falla);
    return null;
  }
}

export interface EntornoVigilancia extends EntornoPush {
  DB?: BaseDatos;
  /** Enlace directo al Worker del bot (service binding): no pasa por internet ni gasta otra solicitud. */
  BOT?: { fetch(request: Request): Promise<Response> };
}

async function respondeSalud(bot: NonNullable<EntornoVigilancia['BOT']>): Promise<boolean> {
  for (let intento = 0; intento < 2; intento++) {
    try {
      if ((await bot.fetch(new Request('https://bot/salud'))).ok) return true;
    } catch {
      // Se intenta una vez más: un solo tropiezo no es una caída.
    }
  }
  return false;
}

/** Un aviso abierto mientras dure la falla (con su notificación al teléfono); se cierra solo cuando el bot vuelve. */
export async function vigilarAlBot(env: EntornoVigilancia, ahora: Date): Promise<'bien' | 'detenido'> {
  if (!env.DB) return 'bien';
  const db = env.DB;
  const ahoraSegundos = Math.floor(ahora.getTime() / 1000);
  const latido = await leerLatido(db);
  const callado = latido ? ahoraSegundos - latido.en : 0;
  const problema =
    callado > LATIDO_VIEJO_SEGUNDOS
      ? `no da señales desde hace ${callado < 7200 ? `${Math.round(callado / 60)} minutos` : `${Math.round(callado / 3600)} horas`}`
      : env.BOT && !(await respondeSalud(env.BOT))
        ? 'no responde'
        : null;

  const abiertos = await db.prepare("SELECT id FROM avisos WHERE origen LIKE 'bot-detenido:%' AND estado = 'abierto' LIMIT 1").bind().run();
  const hayAbierto = (abiertos.results ?? []).length > 0;
  if (!problema) {
    if (hayAbierto) {
      await db
        .prepare(
          "UPDATE avisos SET estado = 'resuelto', resuelto_por = 'sistema', resuelto_en = ?1 WHERE origen LIKE 'bot-detenido:%' AND estado = 'abierto'",
        )
        .bind(ahoraSegundos)
        .run();
    }
    return 'bien';
  }
  if (!hayAbierto) {
    const alerta: Alerta = {
      tipo: 'error',
      telefono: '',
      resumen: `El bot ${problema}: los clientes pueden estar escribiendo sin respuesta. Contesten desde WhatsApp y avisen a Franco.`,
      motivos: [],
    };
    await new RepositorioD1(db).guardarAviso(alerta, `bot-detenido:${ahoraSegundos}`, ahoraSegundos);
    await avisarPorPush(env, alerta, ahoraSegundos);
  }
  return 'detenido';
}
