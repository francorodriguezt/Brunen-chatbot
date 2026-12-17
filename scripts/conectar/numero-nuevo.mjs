/**
 * Registra en la API un número nuevo, solo para el bot (D170). Es el camino de un "desarrollador directo": no pide verificar
 * la empresa, ni revisión de la app, ni ser Tech Provider. El número no puede estar en uso en WhatsApp.
 *
 * Fuentes (revisadas el 2026-12-16):
 *   - Números: developers.facebook.com/documentation/business-messaging/whatsapp/business-phone-numbers/phone-numbers
 *   - Registro: .../business-phone-numbers/registration
 *   - Sin revisión para uso propio: .../solution-providers/app-review
 *
 * `fetch` se recibe de afuera para poder probarlo. El token y el PIN no se imprimen nunca.
 */

import { ErrorDeConexion, llamar } from './nucleo.mjs';

const BASE = 'https://graph.facebook.com';
const ID = /^\d{5,30}$/;
const CAMPOS = 'id,display_phone_number,verified_name,code_verification_status,platform_type,status';

function validar({ version, token, waba, pin, telefono }) {
  if (!/^v\d{1,3}\.\d{1,2}$/.test(version ?? '')) throw new ErrorDeConexion(`Versión de la Graph API inválida: "${version}".`);
  if (!token || token.length < 20) throw new ErrorDeConexion('Falta WHATSAPP_TOKEN en .dev.vars.');
  if (!ID.test(waba ?? '')) throw new ErrorDeConexion('Falta la cuenta de WhatsApp (--waba) o no son solo dígitos.');
  if (!/^\d{6}$/.test(pin ?? '')) throw new ErrorDeConexion('El PIN tiene que ser de 6 números.');
  if (telefono !== undefined && !ID.test(telefono)) throw new ErrorDeConexion('El identificador (--telefono) no son solo dígitos.');
}

/** El número que falta conectar. Con ninguno o con varios no se adivina. */
function elegir(numeros, telefono) {
  if (telefono) {
    const elegido = numeros.find((n) => n.id === telefono);
    if (!elegido) throw new ErrorDeConexion(`La cuenta no tiene el número ${telefono}.`);
    return elegido;
  }
  const faltan = numeros.filter((n) => !(n.platform_type === 'CLOUD_API' && n.status === 'CONNECTED'));
  if (faltan.length === 1) return faltan[0];
  throw new ErrorDeConexion(
    faltan.length === 0
      ? 'Todos los números de la cuenta ya están conectados. Agrega el nuevo en WhatsApp Manager ▸ Números de teléfono.'
      : `Hay ${faltan.length} números por conectar (${faltan.map((n) => `${n.display_phone_number}: ${n.id}`).join(', ')}). Elige uno con --telefono.`,
  );
}

/**
 * Registra el número, suscribe la app a la cuenta y comprueba que quede conectado. Recién entonces llama a
 * `guardar(identificador)`, que lo deja como el número del bot: si algo falla antes, el bot sigue con el de antes.
 */
export async function registrarNumero(entradas, { fetch: fetchFn, guardar, avisar = () => {} }) {
  validar(entradas);
  const { version, token, waba, pin, telefono } = entradas;
  const secretos = [token, pin];
  const headers = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
  const pedir = (ruta, paso, cuerpo) =>
    llamar(
      fetchFn,
      `${BASE}/${version}/${ruta}`,
      cuerpo === undefined ? { method: 'GET', headers } : { method: 'POST', headers, body: JSON.stringify(cuerpo) },
      secretos,
      paso,
    );

  avisar('1/5 Buscando el número…');
  const elegido = elegir((await pedir(`${waba}/phone_numbers?fields=${CAMPOS}`, 'Búsqueda del número'))?.data ?? [], telefono);
  if (elegido.code_verification_status !== 'VERIFIED')
    throw new ErrorDeConexion(
      `Al ${elegido.display_phone_number} le falta el código de verificación. Entra a WhatsApp Manager ▸ Números de teléfono, verifica el número con el SMS o la llamada, y vuelve a correr esto.`,
    );
  avisar(`2/5 Registrando el ${elegido.display_phone_number}…`);
  await pedir(`${elegido.id}/register`, 'Registro del número', { messaging_product: 'whatsapp', pin });
  avisar('3/5 Suscribiendo la app a la cuenta…');
  await pedir(`${waba}/subscribed_apps`, 'Suscripción de la app', {});
  avisar('4/5 Comprobando que quedó conectado…');
  const estado = await pedir(`${elegido.id}?fields=${CAMPOS}`, 'Revisión del número');
  if (estado?.status !== 'CONNECTED')
    throw new ErrorDeConexion(
      `El número quedó en estado ${estado?.status ?? 'desconocido'} y no en CONNECTED. El bot sigue con el número de antes. Espera unos minutos y míralo en WhatsApp Manager.`,
    );
  avisar('5/5 Dejándolo como el número del bot…');
  if ((await guardar(elegido.id)) !== true)
    throw new ErrorDeConexion(`El número ya está conectado, pero no se pudo cargar en el bot. Su identificador es ${elegido.id}.`);
  return { id: elegido.id, numero: elegido.display_phone_number, nombre: estado.verified_name ?? null, conectado: true };
}
