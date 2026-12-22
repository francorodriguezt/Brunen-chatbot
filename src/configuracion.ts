/**
 * Configuración que el dueño o la operadora cambian en la hoja CONFIGURACION (columnas Variable, Valor,
 * Descripción), sin tocar código ni Cloudflare:
 *
 *  - BOT_ACTIVO: SI o NO. Con NO el bot deja de responder (regla 11).
 *  - ESTADO_SERVICIO: normal o reducido. Con reducido el bot agrega MENSAJE_EXCEPCION a sus respuestas
 *    (regla 11: por ejemplo, cuando hay una falla operativa).
 *  - MENSAJE_EXCEPCION: el texto de ese aviso.
 *  - DATOS_TRANSFERENCIA: el texto con los datos para transferir (banco, tipo y número de cuenta, titular, RUT, correo).
 *    El bot lo entrega tal cual cuando el cliente pregunta cómo pagar (D109). Si está vacío, lo atiende una persona.
 *  - CONFIRMAR_SOLO: SI (por defecto) o NO. Con SI el bot confirma solo los pedidos de clientes conocidos en que el
 *    precio, la fecha y la dirección son seguros; todo lo dudoso sigue a una persona (D126).
 *  - TOPE_BIDONES_DIA: desde cuántos bidones de 20 L en un día el bot deja de confirmar solo (D185). Por defecto 130, dos viajes
 *    del furgón; con NO no hay tope. El pedido se anota igual y lo confirma una persona.
 *  - ALERTA_SIN_SENAL_MINUTOS y ALERTA_RUTA_NO_INICIADA: cuándo avisa el panel del reparto (D98, `alertasReparto.ts`).
 *    Por defecto 20 minutos y 10:30; con NO se apaga cada una.
 *
 * Se lee cada minuto (la caché está en `hojas.ts`). Si la hoja no se puede leer, se usa lo último que se
 * leyó; si nunca se leyó, `leerBotActivo` no decide (null) y manda la variable BOT_ACTIVO del Worker:
 * una caída de Google nunca apaga el bot.
 */

import { parsearRutaNoIniciada, parsearSinSenal, type UmbralesReparto } from './alertasReparto';
import type { BaseDatos } from './almacen';
import { RANGOS } from './copiaDeHojas';
import { leerHoja, type EntornoHojas } from './hojas';
import { normalizar } from './texto';

const DURACION_SEGUNDOS = 60;

export interface Servicio {
  /** ESTADO_SERVICIO = reducido. */
  reducido: boolean;
  mensajeExcepcion: string;
  /** TOPE_BIDONES_DIA (D185): null o ausente = sin tope. */
  topeDelDia?: number | null;
  /** DATOS_TRANSFERENCIA, tal cual está en la hoja; ausente si no hay (D109). */
  datosDeTransferencia?: string;
  /**
   * CONFIRMAR_SOLO (D126): con SI (por defecto) el bot confirma solo los pedidos en que todo es seguro; con NO los
   * confirma una persona. Ausente (hoja sin leer) cuenta como NO: sin datos no se confirma nada solo.
   */
  confirmarSolo?: boolean;
  /** El enlace al aviso de privacidad publicado (D171). No sale de la hoja: es `PAGINA_PRIVACIDAD` del Worker. */
  paginaDePrivacidad?: string;
}

/** Lo más largo que se acepta de DATOS_TRANSFERENCIA: es un mensaje de WhatsApp, no un documento. */
const MAXIMO_DATOS_TRANSFERENCIA = 500;

export interface Configuracion {
  /** true = SI, false = NO, null = la hoja no dice nada válido. */
  botActivo: boolean | null;
  servicio: Servicio;
  /** Umbrales de las alertas del reparto (D98). */
  reparto: UmbralesReparto;
}

/** Valor de una variable de la hoja (nombre sin importar mayúsculas, tildes ni guiones bajos). */
function valorDe(filas: ReadonlyArray<ReadonlyArray<string>>, variable: string): string | undefined {
  // normalizar convierte "_" en espacio: "BOT_ACTIVO" queda "bot activo".
  const buscada = normalizar(variable).replace(/\s+/g, '');
  return filas.find((fila) => normalizar(fila[0] ?? '').replace(/\s+/g, '') === buscada)?.[1];
}

/** true = encendido (SI), false = apagado (NO), null = la hoja no dice nada válido. */
export function parsearBotActivo(filas: ReadonlyArray<ReadonlyArray<string>>): boolean | null {
  for (const fila of filas) {
    if (normalizar(fila[0] ?? '').replace(/\s+/g, '') !== 'botactivo') continue;
    const valor = normalizar(fila[1] ?? '').replace(/\s+/g, '');
    if (valor === 'no') return false;
    if (valor === 'si') return true;
  }
  return null;
}

/** Los datos de pago que escribió la persona, sin espacios de más y sin pasarse del largo de un mensaje. */
function datosDeTransferencia(valor: string | undefined): { datosDeTransferencia?: string } {
  const texto = (valor ?? '')
    .replace(/\r/g, '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .join('\n')
    .slice(0, MAXIMO_DATOS_TRANSFERENCIA);
  return texto ? { datosDeTransferencia: texto } : {};
}

export const TOPE_POR_DEFECTO = 130;
/** null = sin tope. Un valor que no se entiende vale el de por defecto. */
function parsearTope(valor: string | undefined): number | null {
  const texto = normalizar(valor ?? '').trim();
  if (texto === 'no') return null;
  return /^\d{1,4}$/.test(texto) && Number(texto) > 0 ? Number(texto) : TOPE_POR_DEFECTO;
}

export function parsearConfiguracion(filas: ReadonlyArray<ReadonlyArray<string>>): Configuracion {
  return {
    botActivo: parsearBotActivo(filas),
    servicio: {
      reducido: normalizar(valorDe(filas, 'ESTADO_SERVICIO') ?? '') === 'reducido',
      mensajeExcepcion: (valorDe(filas, 'MENSAJE_EXCEPCION') ?? '').trim(),
      ...datosDeTransferencia(valorDe(filas, 'DATOS_TRANSFERENCIA')),
      confirmarSolo: normalizar(valorDe(filas, 'CONFIRMAR_SOLO') ?? '').replace(/\s+/g, '') !== 'no',
      topeDelDia: parsearTope(valorDe(filas, 'TOPE_BIDONES_DIA')),
    },
    reparto: {
      sinSenalMinutos: parsearSinSenal(valorDe(filas, 'ALERTA_SIN_SENAL_MINUTOS')),
      rutaNoIniciada: parsearRutaNoIniciada(valorDe(filas, 'ALERTA_RUTA_NO_INICIADA')),
    },
  };
}

/** undefined = no se pudo leer la hoja ni hay nada guardado. */
export function leerConfiguracion(env: EntornoHojas, ahoraSegundos?: number): Promise<Configuracion | undefined> {
  return leerHoja(
    env,
    { nombre: 'CONFIGURACION', rango: RANGOS.CONFIGURACION, parsear: parsearConfiguracion, duracionSegundos: DURACION_SEGUNDOS },
    ahoraSegundos,
  );
}

const CLAVE_TRANSFERENCIA = 'datos_transferencia';

/**
 * Deja en la base los datos de transferencia de la hoja, para los mensajes listos del panel (D183): el panel no tiene acceso a
 * Google. Escribe solo si cambiaron. Vacío también se copia: es mejor no ofrecer los datos que ofrecer una cuenta antigua.
 */
export async function copiarDatosDeTransferencia(db: BaseDatos, datos: string, ahoraSegundos: number): Promise<void> {
  await db
    .prepare(
      `INSERT INTO estado_sistema (clave, valor, actualizado_en) VALUES (?1, ?2, ?3)
       ON CONFLICT (clave) DO UPDATE SET valor = excluded.valor, actualizado_en = excluded.actualizado_en WHERE valor != excluded.valor`,
    )
    .bind(CLAVE_TRANSFERENCIA, datos, ahoraSegundos)
    .run();
}

/** La copia, o '' si no hay. Nunca lanza: sin ella el panel solo deja de ofrecer ese mensaje. */
export async function datosDeTransferenciaCopiados(db: BaseDatos | undefined): Promise<string> {
  if (!db) return '';
  try {
    const { results } = await db.prepare('SELECT valor FROM estado_sistema WHERE clave = ?1').bind(CLAVE_TRANSFERENCIA).run();
    const valor = (results?.[0] as { valor?: unknown } | undefined)?.valor;
    return typeof valor === 'string' ? valor : '';
  } catch (falla) {
    console.error('No se pudo leer la copia de los datos de transferencia:', falla instanceof Error ? falla.message : falla);
    return '';
  }
}

export async function leerBotActivo(env: EntornoHojas, ahoraSegundos?: number): Promise<boolean | null> {
  return (await leerConfiguracion(env, ahoraSegundos))?.botActivo ?? null;
}

/** Sin hoja legible se asume el servicio normal: no se agrega ningún aviso. */
export async function leerServicio(env: EntornoHojas, ahoraSegundos?: number): Promise<Servicio> {
  return (await leerConfiguracion(env, ahoraSegundos))?.servicio ?? { reducido: false, mensajeExcepcion: '', confirmarSolo: false };
}
