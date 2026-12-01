/**
 * Avisos a la operadora por Telegram (D7, Etapa 5): gratis, sin la ventana de 24 horas de WhatsApp y sin
 * gastar el cupo de mensajes. Aquí está el envío y el formato del aviso. Falta conectarlo: crear el bot (con
 * @BotFather) y cargar TELEGRAM_BOT_TOKEN y TELEGRAM_CHAT_ID como secretos. Sin ellos, `enviarAlerta` no hace nada y
 * devuelve false. Los botones Confirmar y Cambiar se quitaron (D133): solo los urgentes van a Telegram y los pedidos se
 * confirman en el panel.
 *
 * Privacidad: el aviso lleva el teléfono completo y lo que escribió el cliente, porque la operadora los necesita
 * para responderle; nunca la dirección. En los logs solo va el estado de la respuesta de Telegram.
 */

import type { Alerta, TipoAlerta } from './alertas';

export interface ConfigTelegram {
  token: string;
  /** Chat de la operadora o del grupo privado. */
  chatId: string;
}

export interface EntornoTelegram {
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_CHAT_ID?: string;
}

export function configTelegram(env: EntornoTelegram): ConfigTelegram | null {
  return env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID ? { token: env.TELEGRAM_BOT_TOKEN, chatId: env.TELEGRAM_CHAT_ID } : null;
}

const TIEMPO_MAXIMO_MS = 8000;
// Cada parte del aviso tiene su tope, y los topes suman bastante menos que los 4.096 caracteres de Telegram.
// Se recorta cada parte ANTES de darle formato: recortar el HTML ya armado podría cortar una etiqueta por la
// mitad y Telegram rechazaría el aviso entero.
const MAX_TEXTO_CLIENTE = 500;
const MAX_RESUMEN = 300;
const MAX_MOTIVO = 300;
const MAX_MOTIVOS = 10;
const MAX_NOMBRE = 80;

const recortar = (texto: string, maximo: number): string => (texto.length > maximo ? `${texto.slice(0, maximo)}…` : texto);

const ETIQUETAS: Readonly<Record<TipoAlerta, string>> = {
  pedido: '🟢 Pedido nuevo',
  pedido_revision: '🟡 Pedido para revisar',
  cliente_nuevo: '🆕 Cliente nuevo',
  fuera_de_zona: '📍 Fuera de zona',
  reclamo: '🔴 Reclamo',
  factura: '🧾 Factura',
  proveedor: '📦 Proveedor o cobranza',
  pago: '💳 Pago',
  envases: '♻️ Envases',
  no_entendido: '❓ No entendí el mensaje',
  escalamiento: '⚠️ Revisar',
  error: '🛠 Error del sistema',
};

/**
 * Telegram es solo para lo muy urgente (D32): reclamos y fallas del sistema. Todo lo demás se ve en el panel, con
 * sonido y notificación mientras está abierto.
 */
export const esUrgente = (alerta: Alerta): boolean => alerta.tipo === 'reclamo' || alerta.tipo === 'error';

/** Telegram con parse_mode HTML exige escapar estos tres caracteres en todo texto que no sea una etiqueta. */
export function escaparHtml(texto: string): string {
  return texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** "56987654321" -> "+56 9 8765 4321" (los números de otros países se muestran con su "+"). */
export function telefonoLegible(telefono: string): string {
  const m = /^56(\d)(\d{4})(\d{4})$/.exec(telefono);
  return m ? `+56 ${m[1]} ${m[2]} ${m[3]}` : `+${telefono}`;
}

export interface AvisoFormateado {
  /** HTML de Telegram. */
  texto: string;
}

export function formatearAlerta(alerta: Alerta): AvisoFormateado {
  const telefono = alerta.telefono.replace(/\D/g, '');
  // Un aviso del sistema (una falla) no viene de ningún cliente: no lleva nombre ni enlace.
  const contacto = telefono ? `<a href="https://wa.me/${telefono}">${escaparHtml(telefonoLegible(telefono))}</a>` : '';
  const quien = [alerta.nombre ? escaparHtml(recortar(alerta.nombre, MAX_NOMBRE)) : '', contacto].filter(Boolean).join(' · ');
  const lineas = [
    `<b>${ETIQUETAS[alerta.tipo]}</b>${alerta.idPedido ? ` · <code>${escaparHtml(alerta.idPedido)}</code>` : ''}`,
    ...(quien ? [quien] : []),
    escaparHtml(recortar(alerta.resumen, MAX_RESUMEN)),
    ...alerta.motivos.slice(0, MAX_MOTIVOS).map((motivo) => `⚠ ${escaparHtml(recortar(motivo, MAX_MOTIVO))}`),
  ];
  if (alerta.motivos.length > MAX_MOTIVOS) lineas.push(`… y ${alerta.motivos.length - MAX_MOTIVOS} motivo(s) más`);
  if (alerta.texto) lineas.push(`<i>“${escaparHtml(recortar(alerta.texto, MAX_TEXTO_CLIENTE))}”</i>`);
  return { texto: lineas.join('\n') };
}

async function llamarApi(config: ConfigTelegram, metodo: string, cuerpo: Record<string, unknown>): Promise<boolean> {
  try {
    const respuesta = await fetch(`https://api.telegram.org/bot${config.token}/${metodo}`, {
      method: 'POST',
      signal: AbortSignal.timeout(TIEMPO_MAXIMO_MS),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cuerpo),
    });
    // Solo el estado: la dirección de la llamada lleva el token y el cuerpo, datos del cliente.
    if (!respuesta.ok) console.error(`Telegram ${metodo} respondió ${respuesta.status}`);
    return respuesta.ok;
  } catch (error) {
    console.error(`Telegram ${metodo} falló:`, error instanceof Error ? error.name : 'error');
    return false;
  }
}

/** Envía el aviso. Nunca lanza errores: un aviso que no sale no debe romper la atención al cliente. */
export async function enviarAlerta(config: ConfigTelegram | null, alerta: Alerta): Promise<boolean> {
  if (!config) {
    // Sin Telegram lo urgente queda solo en los avisos del panel: al menos que se vea en los registros de Cloudflare.
    console.warn(`Telegram no está configurado: el aviso urgente (${alerta.tipo}) queda solo en el panel.`);
    return false;
  }
  const { texto } = formatearAlerta(alerta);
  return llamarApi(config, 'sendMessage', {
    chat_id: config.chatId,
    text: texto,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
  });
}

/**
 * Manda una foto o un archivo al grupo (D68): el comprobante de transferencia que envió un cliente, para que la operadora
 * o el dueño revisen que sea real. Nunca lanza errores. El pie va en HTML: quien lo arma escapa lo que venga del cliente.
 */
export async function enviarArchivo(
  config: ConfigTelegram | null,
  archivo: { datos: ArrayBuffer; mime: string; nombre: string },
  pie: string,
): Promise<boolean> {
  if (!config) return false;
  const esFoto = /^image\/(jpeg|png|webp)$/.test(archivo.mime);
  const formulario = new FormData();
  formulario.set('chat_id', config.chatId);
  formulario.set('caption', pie.slice(0, 1000));
  formulario.set('parse_mode', 'HTML');
  formulario.set(esFoto ? 'photo' : 'document', new Blob([archivo.datos], { type: archivo.mime }), archivo.nombre);
  try {
    const respuesta = await fetch(`https://api.telegram.org/bot${config.token}/${esFoto ? 'sendPhoto' : 'sendDocument'}`, {
      method: 'POST',
      signal: AbortSignal.timeout(TIEMPO_MAXIMO_MS * 2),
      body: formulario,
    });
    if (!respuesta.ok) console.error(`Telegram ${esFoto ? 'sendPhoto' : 'sendDocument'} respondió ${respuesta.status}`);
    return respuesta.ok;
  } catch (error) {
    console.error('Telegram no recibió el archivo:', error instanceof Error ? error.name : 'error');
    return false;
  }
}
