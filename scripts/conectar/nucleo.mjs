/**
 * Los pasos para conectar el número de WhatsApp (D116), sin tocar la red por su cuenta: `fetch` se recibe de afuera para
 * poder probarlos con respuestas falsas. Salen de la documentación de Meta (revisada el 2026-11-29):
 *
 *   - Onboarding de clientes como Tech Provider: developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/onboarding-customers-as-a-tech-provider
 *   - Usuarios de la app WhatsApp Business (coexistencia): .../embedded-signup/onboarding-business-app-users
 *   - Números de una cuenta: .../reference/whatsapp-business-account/phone-number-management-api
 *
 * El orden importa: el token se guarda antes de suscribir y sincronizar. El código sirve una sola vez, así que un token
 * que no quedó guardado no se recupera; y las sincronizaciones se piden una sola vez.
 *
 * Nada de lo que pasa por aquí se imprime: ni el secreto de la app, ni el código, ni el token. Los mensajes de error
 * llevan solo el texto y el código que devuelve Meta, con cualquiera de esos valores tapado por si acaso.
 */

const VERSION = /^v\d{1,3}\.\d{1,2}$/;
const ID = /^\d{5,30}$/;
const BASE = 'https://graph.facebook.com';
const INTENTOS_DE_SINCRONIZACION = 3;

export class ErrorDeConexion extends Error {}

/** Cambia cada valor secreto que aparezca en un texto por "***". */
export function taparSecretos(texto, secretos) {
  let limpio = String(texto);
  for (const secreto of secretos) {
    if (secreto && String(secreto).length >= 4) limpio = limpio.split(String(secreto)).join('***');
  }
  return limpio;
}

/** El identificador del número es opcional: con coexistencia la página de Meta no lo entrega y se busca en la cuenta. */
export function validarEntradas({ version, appId, appSecret, code, waba, telefono }) {
  if (!VERSION.test(version ?? '')) throw new ErrorDeConexion(`Versión de la Graph API inválida: "${version}" (formato vNN.N).`);
  if (!ID.test(appId ?? '')) throw new ErrorDeConexion('Falta el identificador de la app (META_APP_ID) o no son solo dígitos.');
  if (!appSecret || appSecret.length < 8) throw new ErrorDeConexion('Falta el secreto de la app (META_APP_SECRET).');
  if (!code || code.length < 10 || /\s/.test(code)) throw new ErrorDeConexion('Falta el código de Meta (--code) o está incompleto.');
  if (!ID.test(waba ?? '')) throw new ErrorDeConexion('Falta la cuenta de WhatsApp (--waba) o no son solo dígitos.');
  if (telefono !== undefined && !ID.test(telefono))
    throw new ErrorDeConexion('El identificador del número (--telefono) no son solo dígitos.');
}

export async function llamar(fetchFn, url, opciones, secretos, paso) {
  let respuesta;
  try {
    respuesta = await fetchFn(url, opciones);
  } catch (falla) {
    throw new ErrorDeConexion(
      `${paso}: no se pudo llegar a Meta (${taparSecretos(falla instanceof Error ? falla.message : falla, secretos)}).`,
    );
  }
  let cuerpo = null;
  try {
    cuerpo = await respuesta.json();
  } catch {
    // Respuesta sin JSON: se informa solo el estado.
  }
  if (!respuesta.ok || cuerpo?.error) {
    const detalle = cuerpo?.error
      ? `${cuerpo.error.message ?? 'sin detalle'} (código ${cuerpo.error.code ?? '?'})`
      : `estado ${respuesta.status}`;
    throw new ErrorDeConexion(`${paso}: Meta respondió ${taparSecretos(detalle, secretos)}.`);
  }
  return cuerpo;
}

/** El único número de la cuenta. Con ninguno o con varios no se adivina. */
async function buscarNumero(fetchFn, url, autorizacion, secretos) {
  const lista = await llamar(fetchFn, url, { method: 'GET', headers: autorizacion }, secretos, 'Búsqueda del número');
  const ids = (lista?.data ?? []).map((n) => String(n?.id ?? '')).filter((id) => ID.test(id));
  if (ids.length === 1) return ids[0];
  throw new ErrorDeConexion(
    ids.length === 0
      ? 'La cuenta no muestra ningún número. Vuelve a conectar con Meta y agrega --telefono <identificador del número>.'
      : `La cuenta tiene ${ids.length} números (${ids.join(', ')}). Vuelve a conectar con Meta y agrega --telefono con el de Brunen.`,
  );
}

/**
 * Canjea el código, revisa que el número quede en la API y en la app, guarda el token, suscribe la app a la cuenta y pide
 * a Meta la sincronización de contactos y la de historial (las dos, dentro de las 24 horas). `guardar({ token, telefono })`
 * debe devolver true: si no, no se hace nada que no se pueda repetir. `avisar` recibe los textos de avance. El token no se
 * devuelve ni se muestra.
 */
export async function conectarNumero(
  entradas,
  { fetch: fetchFn, guardar, avisar = () => {}, esperar = (ms) => new Promise((listo) => setTimeout(listo, ms)) },
) {
  validarEntradas(entradas);
  const { version, appId, appSecret, code, waba } = entradas;
  const secretos = [appSecret, code];

  // 1. El código de un solo uso se cambia por el token del cliente. Va en el servidor, nunca en el navegador.
  avisar('1/6 Canjeando el código por el token…');
  const parametros = new URLSearchParams({ client_id: appId, client_secret: appSecret, code });
  const canje = await llamar(
    fetchFn,
    `${BASE}/${version}/oauth/access_token?${parametros}`,
    { method: 'GET' },
    secretos,
    'Canje del código',
  );
  const token = canje?.access_token;
  if (typeof token !== 'string' || token.length < 20) throw new ErrorDeConexion('Canje del código: Meta no devolvió un token.');
  secretos.push(token);
  const autorizacion = { authorization: `Bearer ${token}` };

  // 2. Qué número es, y que sirva para la API y para la app a la vez. Solo se lee.
  avisar('2/6 Revisando el número…');
  const telefono = entradas.telefono ?? (await buscarNumero(fetchFn, `${BASE}/${version}/${waba}/phone_numbers`, autorizacion, secretos));
  const numero = await llamar(
    fetchFn,
    `${BASE}/${version}/${telefono}?fields=is_on_biz_app,platform_type`,
    { method: 'GET', headers: autorizacion },
    secretos,
    'Revisión del número',
  );
  const advertencias = [];
  if (numero.is_on_biz_app === false) {
    throw new ErrorDeConexion(
      'El número no figura como conectado a la app WhatsApp Business (is_on_biz_app = false). No se guarda ni se sincroniza nada: revisa que elegiste conectar la app que ya usan, no un número nuevo.',
    );
  }
  if (numero.is_on_biz_app === undefined) advertencias.push('Meta no informó is_on_biz_app; se sigue igual.');
  if (numero.platform_type && numero.platform_type !== 'CLOUD_API')
    advertencias.push(`platform_type es ${numero.platform_type} y se esperaba CLOUD_API.`);

  // 3. Guardar antes de seguir.
  avisar('3/6 Guardando el token…');
  if ((await guardar({ token, telefono })) !== true) {
    throw new ErrorDeConexion(
      'No se pudo guardar el token. No se suscribió ni se sincronizó nada: arregla wrangler y vuelve a conectar con Meta.',
    );
  }

  // 4. La app recibe los avisos (webhooks) de esa cuenta. No se registra el número: ya está registrado (coexistencia).
  avisar('4/6 Suscribiendo la app a la cuenta de WhatsApp…');
  await llamar(
    fetchFn,
    `${BASE}/${version}/${waba}/subscribed_apps`,
    { method: 'POST', headers: autorizacion },
    secretos,
    'Suscripción de la app',
  );

  // 5 y 6. Sincronizaciones. Si no se piden, Meta desconecta el número a las 24 horas; una falla se reintenta.
  const sincronizaciones = {};
  for (const [indice, tipo] of [
    ['5/6', 'smb_app_state_sync'],
    ['6/6', 'history'],
  ]) {
    avisar(`${indice} Pidiendo la sincronización "${tipo}"…`);
    const pedido = {
      method: 'POST',
      headers: { ...autorizacion, 'content-type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', sync_type: tipo }),
    };
    for (let intento = 1; ; intento++) {
      try {
        const r = await llamar(fetchFn, `${BASE}/${version}/${telefono}/smb_app_data`, pedido, secretos, `Sincronización ${tipo}`);
        sincronizaciones[tipo] = typeof r?.request_id === 'string' ? r.request_id : null;
        break;
      } catch (falla) {
        if (intento === INTENTOS_DE_SINCRONIZACION) {
          throw new ErrorDeConexion(
            `${falla.message} El token ya quedó guardado, pero falta sincronizar y Meta da 24 horas: mira docs/TECH_PROVIDER.md.`,
          );
        }
        await esperar(2000);
      }
    }
  }

  return { telefono, plataforma: numero.platform_type ?? null, enLaApp: numero.is_on_biz_app ?? null, sincronizaciones, advertencias };
}
