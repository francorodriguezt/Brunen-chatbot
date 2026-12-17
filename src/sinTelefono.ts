/**
 * Clientes con nombre de usuario de WhatsApp (D169): escriben sin que se vea su teléfono. Meta manda un identificador del
 * usuario (BSUID) y deja fuera el número, salvo que haya hablado con este mismo número en los últimos 30 días. Antes de
 * esto el bot descartaba esos mensajes sin avisarle a nadie.
 *
 * Brunen necesita el teléfono: con él reconoce al cliente y el repartidor lo llama. Por eso:
 *  1. Si ya se sabe de quién es ese usuario, el mensaje sigue como cualquier otro.
 *  2. Si no, se le manda una vez un botón de WhatsApp para compartir su número, se guarda lo que escribió y queda un aviso
 *     para el equipo.
 *  3. Cuando lo comparte, lo que había escrito se atiende como si recién hubiera llegado, y el aviso se cierra.
 *
 * Solo vale el número que comparte el botón, porque lo confirma WhatsApp. Uno escrito a mano podría ser de otra persona, y
 * el bot le mostraría la dirección de ella ("Entrega en: …").
 *
 * Fuente: https://developers.facebook.com/documentation/business-messaging/whatsapp/business-scoped-user-ids (2026-12-16).
 */

import type { Alerta } from './alertas';
import type { BaseDatos } from './almacen';
import { pedirTelefonoAlCliente, responderAlCliente, type EntornoAtencion } from './atencion';
import { fechaHoraLocal } from './despacho';
import { avisarPorPush } from './push';
import { conversacionTomada } from './relevo';
import { RepositorioD1 } from './repositorio';
import * as textos from './textos';
import type { MensajeEntrante } from './whatsapp';

/** Lo que escribió se guarda lo mismo que cualquier conversación a medias: 12 horas (tabla `conversaciones`). */
const VIGENCIA_SEGUNDOS = 12 * 3600;
const MAXIMO_DE_TEXTOS = 8;
const MAXIMO_POR_TEXTO = 500;
/** No piden respuesta de nadie. */
const SIN_RESPUESTA: ReadonlySet<string> = new Set(['reaction', 'sticker', 'system']);
const PARECE_TELEFONO = /(?:\+?\s*56[\s.-]*)?9(?:[\s.-]*\d){8}(?!\d)/;

interface EsperaDeTelefono {
  textos: string[];
  /** Ya se le dijo que un número escrito a mano no sirve. */
  avisado?: boolean;
}

const mensajeDeError = (e: unknown) => (e instanceof Error ? e.message : e);

/** El teléfono de ese usuario, si WhatsApp ya lo confirmó. Sin la migración 0031, no se sabe. */
export async function telefonoDeUsuario(db: BaseDatos, usuario: string): Promise<string | null> {
  try {
    const r = await db.prepare('SELECT telefono FROM usuarios_whatsapp WHERE usuario = ?1').bind(usuario).run();
    const telefono = (r.results?.[0] as { telefono?: unknown } | undefined)?.telefono;
    return typeof telefono === 'string' ? telefono : null;
  } catch (error) {
    console.error('No se pudo buscar el teléfono de un usuario de WhatsApp:', mensajeDeError(error));
    return null;
  }
}

/** Guarda de quién es ese usuario. Si ya estaba igual, no escribe nada. */
export async function recordarUsuario(db: BaseDatos, usuario: string, telefono: string, ahoraSegundos: number): Promise<void> {
  try {
    await db
      .prepare(
        `INSERT INTO usuarios_whatsapp (usuario, telefono, visto_en) VALUES (?1, ?2, ?3)
         ON CONFLICT (usuario) DO UPDATE SET telefono = excluded.telefono, visto_en = excluded.visto_en WHERE telefono != excluded.telefono`,
      )
      .bind(usuario, telefono, ahoraSegundos)
      .run();
  } catch (error) {
    console.error('No se pudo guardar el usuario de WhatsApp:', mensajeDeError(error));
  }
}

async function leerEspera(db: BaseDatos, usuario: string, ahoraSegundos: number): Promise<EsperaDeTelefono | null> {
  const r = await db
    .prepare('SELECT estado FROM conversaciones WHERE telefono = ?1 AND actualizado_en > ?2')
    .bind(usuario, ahoraSegundos - VIGENCIA_SEGUNDOS)
    .run();
  const estado = (r.results?.[0] as { estado?: unknown } | undefined)?.estado;
  if (typeof estado !== 'string') return null;
  try {
    const e = JSON.parse(estado) as { textos?: unknown; avisado?: unknown };
    return {
      textos: Array.isArray(e.textos) ? e.textos.filter((t): t is string => typeof t === 'string') : [],
      ...(e.avisado === true && { avisado: true }),
    };
  } catch {
    return null;
  }
}

async function guardarEspera(db: BaseDatos, usuario: string, espera: EsperaDeTelefono, ahoraSegundos: number): Promise<void> {
  await db
    .prepare(
      'INSERT INTO conversaciones (telefono, estado, actualizado_en) VALUES (?1, ?2, ?3) ON CONFLICT(telefono) DO UPDATE SET estado = ?2, actualizado_en = ?3',
    )
    .bind(usuario, JSON.stringify({ espera: 'telefono', ...espera }), ahoraSegundos)
    .run();
}

/**
 * Pone el teléfono en un mensaje que llegó sin él. Devuelve el mensaje listo para atenderse, o null si todavía no se sabe
 * de quién es.
 */
export async function conSuTelefono(mensaje: MensajeEntrante, db: BaseDatos, ahora: Date): Promise<MensajeEntrante | null> {
  const usuario = mensaje.usuario;
  if (!usuario) return null;
  const ahoraSegundos = Math.floor(ahora.getTime() / 1000);
  const compartido = mensaje.contacto?.propio ? mensaje.contacto.telefono : null;
  if (!compartido) {
    const telefono = await telefonoDeUsuario(db, usuario);
    return telefono ? { ...mensaje, de: telefono } : null;
  }
  const espera = await leerEspera(db, usuario, ahoraSegundos);
  await recordarUsuario(db, usuario, compartido, ahoraSegundos);
  await db.prepare('DELETE FROM conversaciones WHERE telefono = ?1').bind(usuario).run();
  await db
    .prepare(
      "UPDATE avisos SET estado = 'resuelto', resuelto_por = 'bot', resuelto_en = ?2 WHERE estado = 'abierto' AND origen >= ?1 AND origen < ?1 || '~'",
    )
    .bind(`sin-telefono:${usuario}:`, ahoraSegundos)
    .run();
  // Compartir el número no es un mensaje para atender: lo que vale es lo que había escrito. Sin nada, se le saluda.
  return {
    id: mensaje.id,
    de: compartido,
    usuario,
    ...(mensaje.arroba && { arroba: mensaje.arroba }),
    timestamp: mensaje.timestamp,
    tipo: 'text',
    texto: espera?.textos.join('\n') || 'hola',
  };
}

/** Todavía no se sabe de quién es: se guarda lo que escribió, se avisa al equipo y se le pide el número una sola vez. */
export async function pedirTelefono(mensaje: MensajeEntrante, env: EntornoAtencion & { DB: BaseDatos }, ahora: Date): Promise<void> {
  const usuario = mensaje.usuario;
  if (!usuario || SIN_RESPUESTA.has(mensaje.tipo)) return;
  const db = env.DB;
  const ahoraSegundos = Math.floor(ahora.getTime() / 1000);
  if (await conversacionTomada(db, usuario, ahoraSegundos)) return;

  const previa = await leerEspera(db, usuario, ahoraSegundos);
  const escrito = (mensaje.tipo === 'text' ? (mensaje.texto ?? '') : (mensaje.pie ?? '')).slice(0, MAXIMO_POR_TEXTO);
  const escribioSuNumero = PARECE_TELEFONO.test(escrito);
  const textosDeEl = [...(previa?.textos ?? []), escrito].filter(Boolean).slice(-MAXIMO_DE_TEXTOS);
  const avisado = previa?.avisado === true || (previa !== null && escribioSuNumero);
  await guardarEspera(db, usuario, { textos: textosDeEl, ...(avisado && { avisado }) }, ahoraSegundos);

  const origen = `sin-telefono:${usuario}:${fechaHoraLocal(ahora).fecha}`;
  const texto = textosDeEl.join('\n');
  const alerta: Alerta = {
    tipo: 'escalamiento',
    telefono: '',
    resumen: `${mensaje.arroba ? `@${mensaje.arroba}` : 'Un cliente'} escribió con su teléfono oculto. ${
      env.observando
        ? 'Pídeselo en el chat.'
        : 'El bot le pidió que lo comparta; si no lo hace, búscalo en WhatsApp por su nombre de usuario.'
    }`,
    motivos: [],
    texto,
  };
  if (await new RepositorioD1(db).guardarAviso(alerta, origen, ahoraSegundos)) await avisarPorPush(env, alerta, ahoraSegundos);
  else await db.prepare("UPDATE avisos SET texto = ?2 WHERE origen = ?1 AND estado = 'abierto'").bind(origen, texto).run();

  if (!previa) return pedirTelefonoAlCliente(env, usuario, ahora);
  if (escribioSuNumero && !previa.avisado) return responderAlCliente(env, usuario, textos.telefonoEscritoAMano(), ahora);
}
