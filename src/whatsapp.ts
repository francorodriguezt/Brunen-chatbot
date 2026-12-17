/**
 * Utilidades para la WhatsApp Cloud API de Meta.
 * - extraerMensajes: normaliza el payload del webhook.
 * - extraerEcos: los mensajes que una persona envió desde la app, cuando el número es compartido (relevo.ts).
 * - enviarTexto: envía un mensaje de texto (cada envío cuenta para el cupo de 1.000 gratis al mes).
 */

import { normalizarTelefono } from './identidad';

export interface MensajeEntrante {
  id: string; // wamid, sirve para deduplicar
  /** Teléfono del cliente en formato internacional sin "+"; si lo tiene oculto (D169), su identificador de usuario. */
  de: string;
  /** Identificador del usuario en WhatsApp (BSUID): Meta lo manda siempre, tenga o no el teléfono a la vista. */
  usuario?: string;
  /** Su nombre de usuario, sin la arroba, si se puso uno. */
  arroba?: string;
  /** Un contacto que compartió. `propio`: es su número, confirmado por WhatsApp con el botón que se le mandó (D169). */
  contacto?: { telefono: string; propio: boolean };
  timestamp: number; // segundos Unix
  tipo: string; // text | image | audio | interactive | ...
  texto?: string;
  /** Foto, audio o archivo (D68): su identificador en Meta, para descargarlo. */
  medio?: { id: string; mime: string; nombre?: string };
  /** El texto que el cliente escribió junto a la foto o el archivo. */
  pie?: string;
  /** Ubicación que compartió el cliente (D77). */
  ubicacion?: { lat: number; lng: number };
}

type MedioDelPayload = { id?: string; mime_type?: string; caption?: string; filename?: string };
type ContactoDelPayload = { wa_id?: string; user_id?: string; profile?: { username?: string } };

/** El identificador de un usuario de WhatsApp: el país, un punto y hasta 128 letras y números ("CL.1349…"). */
export const esUsuario = (valor: string): boolean => /^[A-Z]{2}\.(?:ENT\.)?[0-9A-Za-z]{1,128}$/.test(valor);
const usuarioDe = (...valores: Array<string | undefined>): string | undefined => valores.find((v) => v !== undefined && esUsuario(v));

interface PayloadWebhook {
  object?: string;
  entry?: Array<{
    changes?: Array<{
      field?: string;
      value?: {
        contacts?: ContactoDelPayload[];
        messages?: Array<{
          id?: string;
          from?: string;
          from_user_id?: string;
          contacts?: Array<{ origin?: string; phones?: Array<{ phone?: string; wa_id?: string }> }>;
          timestamp?: string;
          type?: string;
          text?: { body?: string };
          image?: MedioDelPayload;
          audio?: MedioDelPayload;
          document?: MedioDelPayload;
          location?: { latitude?: number; longitude?: number };
        }>;
      };
    }>;
  }>;
}

/** Devuelve solo mensajes de clientes; ignora estados de entrega (statuses) y datos incompletos. */
export function extraerMensajes(payload: unknown): MensajeEntrante[] {
  const datos = payload as PayloadWebhook;
  if (!datos || datos.object !== 'whatsapp_business_account' || !Array.isArray(datos.entry)) {
    return [];
  }
  const mensajes: MensajeEntrante[] = [];
  for (const entrada of datos.entry) {
    for (const cambio of entrada?.changes ?? []) {
      // Con el número compartido llegan otros avisos (ecos, historial): solo "messages" trae mensajes de clientes.
      if (cambio?.field !== undefined && cambio?.field !== 'messages') continue;
      const lista = cambio?.value?.messages;
      const contactos = Array.isArray(cambio?.value?.contacts) ? cambio.value.contacts : [];
      for (const m of Array.isArray(lista) ? lista : []) {
        if (!m?.id || !m.type) continue;
        const suyo = contactos.find((c) => c?.user_id !== undefined && c.user_id === m.from_user_id) ?? contactos[0];
        const usuario = usuarioDe(m.from_user_id, suyo?.user_id);
        // Con el teléfono oculto (D169) viene solo el usuario: el mensaje no se puede perder.
        const de = m.from || usuario;
        if (!de) continue;
        const compartido = m.type === 'contacts' ? m.contacts?.[0] : undefined;
        const telefonoCompartido = normalizarTelefono(compartido?.phones?.[0]?.wa_id ?? compartido?.phones?.[0]?.phone ?? '');
        const medio = m.type === 'image' ? m.image : m.type === 'audio' ? m.audio : m.type === 'document' ? m.document : undefined;
        mensajes.push({
          id: m.id,
          de,
          ...(usuario && { usuario }),
          ...(suyo?.profile?.username && { arroba: suyo.profile.username.slice(0, 60) }),
          ...(telefonoCompartido && { contacto: { telefono: telefonoCompartido, propio: compartido?.origin === 'contact_request' } }),
          timestamp: Number(m.timestamp ?? 0),
          tipo: m.type,
          texto: m.type === 'text' ? m.text?.body : undefined,
          ...(medio?.id && {
            medio: { id: medio.id, mime: medio.mime_type ?? '', ...(medio.filename && { nombre: medio.filename.slice(0, 100) }) },
          }),
          ...(medio?.caption && { pie: medio.caption.slice(0, 500) }),
          ...(m.type === 'location' &&
            Number.isFinite(m.location?.latitude) &&
            Number.isFinite(m.location?.longitude) && {
              ubicacion: { lat: Number(m.location?.latitude), lng: Number(m.location?.longitude) },
            }),
        });
      }
    }
  }
  return mensajes;
}

/**
 * Un mensaje que una persona del negocio envió desde la app WhatsApp Business o desde un equipo vinculado. Meta lo
 * avisa (campo `smb_message_echoes`) cuando el número se comparte entre la app y la API. También llegan así las
 * ediciones y los borrados hechos desde la app. Los mensajes que envía el bot por la API no generan este aviso.
 * Fuente: https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/reference/smb_message_echoes
 */
export interface EcoDePersona {
  id: string; // wamid
  para: string; // teléfono del cliente, solo dígitos; si lo tiene oculto, su identificador de usuario (D169)
  timestamp: number; // segundos Unix
  tipo: string; // text | image | video | document | revoke | edit
}

interface PayloadEcos {
  object?: string;
  entry?: Array<{
    changes?: Array<{
      field?: string;
      value?: {
        contacts?: ContactoDelPayload[];
        message_echoes?: Array<{ id?: string; to?: string; to_user_id?: string; timestamp?: string; type?: string }>;
      };
    }>;
  }>;
}

/**
 * Devuelve los ecos con el teléfono del cliente. Meta omite el teléfono cuando el cliente lo tiene oculto: ese eco queda
 * con su identificador de usuario, para que el bot también calle con él (D169).
 */
export function extraerEcos(payload: unknown): EcoDePersona[] {
  const datos = payload as PayloadEcos | null;
  if (!datos || typeof datos !== 'object' || datos.object !== 'whatsapp_business_account' || !Array.isArray(datos.entry)) return [];
  const ecos: EcoDePersona[] = [];
  for (const entrada of datos.entry) {
    for (const cambio of entrada?.changes ?? []) {
      if (cambio?.field !== 'smb_message_echoes') continue;
      const deContactos = cambio.value?.contacts?.[0]?.wa_id;
      for (const m of cambio.value?.message_echoes ?? []) {
        const para =
          String(m?.to ?? deContactos ?? '').replace(/\D/g, '') || usuarioDe(m?.to_user_id, cambio.value?.contacts?.[0]?.user_id);
        if (!m?.id || !para) continue;
        ecos.push({ id: m.id, para, timestamp: Number(m.timestamp ?? 0), tipo: m.type ?? '' });
      }
    }
  }
  return ecos;
}

export interface ConfigWhatsApp {
  token: string;
  phoneNumberId: string;
  /** Versión de la Graph API, p. ej. "vNN.N". Verificar la vigente en la doc de Meta; no se fija en el código. */
  graphApiVersion: string;
}

export class ErrorWhatsApp extends Error {
  constructor(
    mensaje: string,
    readonly status?: number,
    /** Código de error que devuelve Meta en el cuerpo (190 = token vencido o inválido). */
    readonly codigoMeta?: number,
  ) {
    super(mensaje);
  }
}

/** Máximo de caracteres de un mensaje de texto de WhatsApp. */
export const LIMITE_TEXTO = 4096;
/** Si Meta no responde en este tiempo, el envío falla en vez de dejar colgado el procesamiento. */
const TIEMPO_MAXIMO_ENVIO_MS = 8000;

function recortar(texto: string): string {
  return texto.length > LIMITE_TEXTO ? texto.slice(0, LIMITE_TEXTO - 1) + '…' : texto;
}

/** Pausa antes del único reintento de un envío que falló del lado de Meta o de la red. */
const ESPERA_REINTENTO_MS = 1000;

/**
 * Envía el texto. Si Meta falla de su lado (5xx) o la conexión se corta antes de llegar, reintenta una sola vez (D57):
 * una falla momentánea no debe dejar al cliente sin respuesta. Un error del pedido (4xx, como el token vencido) o una
 * espera agotada no se reintentan: no servirían de nada o podrían duplicar un mensaje que Meta sí recibió.
 */
/** Lo que se baja de una foto, un audio o un archivo como máximo: un comprobante pesa menos de 1 MB. */
export const MAXIMO_MEDIO_BYTES = 5 * 1024 * 1024;

/**
 * Descarga una foto, un audio o un archivo que mandó un cliente (D68). Meta da primero un enlace temporal (vale unos
 * minutos) y después el archivo, ambos con el token. Devuelve null si no se pudo o si pesa más del tope: quien lo
 * necesite lo ve igual en el chat.
 */
export async function descargarMedio(
  config: ConfigWhatsApp,
  id: string,
  maximo: number = MAXIMO_MEDIO_BYTES,
): Promise<{ datos: ArrayBuffer; mime: string } | null> {
  try {
    const autorizacion = { Authorization: `Bearer ${config.token}` };
    const info = await fetch(`https://graph.facebook.com/${config.graphApiVersion}/${encodeURIComponent(id)}`, {
      signal: AbortSignal.timeout(TIEMPO_MAXIMO_ENVIO_MS),
      headers: autorizacion,
    });
    if (!info.ok) return null;
    const { url, mime_type: mime, file_size: tamano } = (await info.json()) as { url?: string; mime_type?: string; file_size?: number };
    if (!url || (typeof tamano === 'number' && tamano > maximo)) return null;
    const archivo = await fetch(url, { signal: AbortSignal.timeout(TIEMPO_MAXIMO_ENVIO_MS), headers: autorizacion });
    if (!archivo.ok) return null;
    const datos = await archivo.arrayBuffer();
    return datos.byteLength > maximo ? null : { datos, mime: mime ?? archivo.headers.get('content-type') ?? 'application/octet-stream' };
  } catch {
    return null;
  }
}

export async function enviarTexto(
  config: ConfigWhatsApp,
  para: string,
  cuerpo: string,
  opciones: { esperarMs?: number } = {},
): Promise<void> {
  await enviar(config, para, { type: 'text', text: { preview_url: false, body: recortar(cuerpo) } }, opciones);
}

/** Un mensaje con el botón de WhatsApp para que el cliente comparta su número (D169). El texto del botón lo pone Meta. */
export async function enviarBotonDeTelefono(
  config: ConfigWhatsApp,
  usuario: string,
  cuerpo: string,
  opciones: { esperarMs?: number } = {},
): Promise<void> {
  const interactive = { type: 'request_contact_info', body: { text: cuerpo.slice(0, 1024) }, action: { name: 'request_contact_info' } };
  await enviar(config, usuario, { type: 'interactive', interactive }, opciones);
}

async function enviar(
  config: ConfigWhatsApp,
  para: string,
  contenido: Record<string, unknown>,
  opciones: { esperarMs?: number },
): Promise<void> {
  try {
    await enviarUnaVez(config, para, contenido);
  } catch (error) {
    const reintentable = (error instanceof ErrorWhatsApp && (error.status ?? 0) >= 500) || error instanceof TypeError;
    if (!reintentable) throw error;
    await new Promise((resolver) => setTimeout(resolver, opciones.esperarMs ?? ESPERA_REINTENTO_MS));
    await enviarUnaVez(config, para, contenido);
  }
}

async function enviarUnaVez(config: ConfigWhatsApp, para: string, contenido: Record<string, unknown>): Promise<void> {
  // Exige mayor >= 1: así el valor de relleno "v00.0" de wrangler.toml falla aquí con un mensaje claro.
  if (!/^v[1-9]\d*\.\d+$/.test(config.graphApiVersion)) {
    throw new ErrorWhatsApp(
      `GRAPH_API_VERSION inválida: "${config.graphApiVersion}" (formato esperado vNN.N; copia la de API Setup en Meta)`,
    );
  }
  const url = `https://graph.facebook.com/${config.graphApiVersion}/${config.phoneNumberId}/messages`;
  const respuesta = await fetch(url, {
    method: 'POST',
    signal: AbortSignal.timeout(TIEMPO_MAXIMO_ENVIO_MS),
    headers: {
      Authorization: `Bearer ${config.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      ...(esUsuario(para) ? { recipient: para } : { to: para }),
      ...contenido,
    }),
  });
  if (!respuesta.ok) {
    // No se registra el token ni el cuerpo completo: solo el estado y el detalle de Meta.
    const detalle = await respuesta.text().catch(() => '');
    throw new ErrorWhatsApp(`Meta respondió ${respuesta.status}: ${detalle.slice(0, 300)}`, respuesta.status, codigoDeError(detalle));
  }
}

/**
 * Comprueba si el token sigue sirviendo, sin enviar ningún mensaje: pide el identificador del propio número.
 * 'token' = venció o no es válido; 'otro' = no se pudo saber (Meta no respondió o falló por otra razón).
 */
export async function revisarToken(config: ConfigWhatsApp): Promise<'ok' | 'token' | 'otro'> {
  try {
    const respuesta = await fetch(`https://graph.facebook.com/${config.graphApiVersion}/${config.phoneNumberId}?fields=id`, {
      signal: AbortSignal.timeout(TIEMPO_MAXIMO_ENVIO_MS),
      headers: { Authorization: `Bearer ${config.token}` },
    });
    if (respuesta.ok) return 'ok';
    const detalle = await respuesta.text().catch(() => '');
    return respuesta.status === 401 || codigoDeError(detalle) === 190 ? 'token' : 'otro';
  } catch {
    return 'otro';
  }
}

/** Para logs: nunca registrar teléfonos completos. "56912345678" -> "*******5678". */
export function enmascararTelefono(telefono: string): string {
  return telefono.length <= 4 ? '****' : '*'.repeat(telefono.length - 4) + telefono.slice(-4);
}

/**
 * Enmascara cualquier número de 8 o más dígitos dentro de un texto (por ejemplo, el cuerpo de un error de Meta que
 * repite el teléfono del cliente). Los códigos de error son más cortos y se dejan.
 */
export function ocultarNumerosLargos(texto: string): string {
  return texto.replace(/\d{8,}/g, (numero) => enmascararTelefono(numero));
}

function codigoDeError(detalle: string): number | undefined {
  try {
    const codigo = (JSON.parse(detalle) as { error?: { code?: unknown } }).error?.code;
    return typeof codigo === 'number' ? codigo : undefined;
  } catch {
    return undefined;
  }
}

/** El token de acceso venció o no es válido (los temporales duran 24 h). */
export function esErrorDeToken(error: unknown): boolean {
  return error instanceof ErrorWhatsApp && (error.status === 401 || error.codigoMeta === 190);
}

export interface EstadoMensaje {
  id: string; // wamid del mensaje que envió el bot
  para: string; // teléfono del cliente
  estado: string; // sent | delivered | read | failed
  codigoError?: number;
  tituloError?: string;
}

interface PayloadEstados {
  object?: string;
  entry?: Array<{
    changes?: Array<{
      value?: {
        statuses?: Array<{
          id?: string;
          status?: string;
          recipient_id?: string;
          errors?: Array<{ code?: number; title?: string }>;
        }>;
      };
    }>;
  }>;
}

/** Avisos de entrega de Meta sobre los mensajes que envió el bot (enviado, entregado, leído o fallido). */
export function extraerEstados(payload: unknown): EstadoMensaje[] {
  const datos = payload as PayloadEstados;
  if (!datos || datos.object !== 'whatsapp_business_account' || !Array.isArray(datos.entry)) return [];
  const estados: EstadoMensaje[] = [];
  for (const entrada of datos.entry) {
    for (const cambio of entrada.changes ?? []) {
      for (const s of cambio.value?.statuses ?? []) {
        if (!s.id || !s.status || !s.recipient_id) continue;
        const error = s.errors?.[0];
        estados.push({ id: s.id, para: s.recipient_id, estado: s.status, codigoError: error?.code, tituloError: error?.title });
      }
    }
  }
  return estados;
}

/**
 * Deja un teléfono en el formato de WhatsApp (solo dígitos, con código de país), para comparar el que
 * llega en un mensaje con el que alguien escribió en una hoja: "+56 9 8765 4321", "9 8765 4321" y
 * "56987654321" dan lo mismo. Devuelve null si no parece un teléfono.
 */
export { normalizarTelefono };
