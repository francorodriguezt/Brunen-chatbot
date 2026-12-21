/** Comunicación con el servidor, los mensajes al pie y la conexión. Parte de la pantalla de administración (D139). */

import { $, DESHACER_MS, boton, estado, h } from '/admin/modulos/comun.js';
import { notificarDelNavegador, pitar } from '/admin/modulos/sonidos.js';

// ---- Comunicación con el servidor ----

export const SESION_VENCIDA = 'Se cerró tu sesión: no verás pedidos nuevos hasta que vuelvas a entrar.';

export class ErrorApi extends Error {
  constructor(mensaje, codigo) {
    super(mensaje);
    this.codigo = codigo;
    /** Se arregla volviendo a entrar, no revisando el internet. */
    this.sesionVencida = codigo === 401;
  }
}

/** La sesión se avisa a toda la pantalla (no solo a quien hizo la llamada) y corta la llamada en curso. */
export function fallarPorSesion() {
  marcarConexion(false, SESION_VENCIDA, true);
  throw new ErrorApi(SESION_VENCIDA, 401);
}

/**
 * Sin `cuerpo` es un GET; con `cuerpo` es un POST de JSON. La cabecera X-Panel es parte de la defensa contra CSRF.
 * `X-Requested-With` hace que Cloudflare Access conteste 401 cuando venció la sesión; sin ella redirige al inicio de
 * sesión y la página no puede leer esa respuesta (https://developers.cloudflare.com/cloudflare-one/access-controls/access-settings/session-management/).
 */
export async function api(ruta, cuerpo) {
  const cabeceras = { 'x-requested-with': 'XMLHttpRequest' };
  let respuesta;
  try {
    // Todo lo de administración vive bajo /admin, que es lo que protege Cloudflare Access.
    respuesta = await fetch(
      `/admin${ruta}`,
      cuerpo === undefined
        ? { headers: { ...cabeceras, accept: 'application/json' }, cache: 'no-store', redirect: 'manual' }
        : {
            method: 'POST',
            headers: { ...cabeceras, 'content-type': 'application/json', 'x-panel': '1' },
            body: JSON.stringify(cuerpo),
            cache: 'no-store',
            redirect: 'manual',
          },
    );
  } catch {
    throw new ErrorApi('Sin conexión con el panel. Revisa tu internet.', 0);
  }
  // Con `redirect: 'manual'`, que Access mande al inicio de sesión llega como "opaqueredirect": también es la sesión vencida.
  if (respuesta.type === 'opaqueredirect' || respuesta.status === 401) fallarPorSesion();
  let datos = null;
  try {
    datos = await respuesta.json();
  } catch {
    /* la respuesta no era JSON */
  }
  if (!respuesta.ok) throw new ErrorApi(datos?.error ?? 'No se pudo completar. Intenta de nuevo.', respuesta.status);
  return datos ?? {};
}

export let temporizadorDelMensaje;
/** `accion` = { texto, alHacerClic }: un botón dentro del aviso, como "Deshacer". Con botón el aviso dura más. */
export function avisar(texto, esError = false, accion = null) {
  const mensaje = $('mensaje');
  const cerrar = () => {
    clearTimeout(temporizadorDelMensaje);
    mensaje.hidden = true;
  };
  mensaje.replaceChildren(h('span', {}, texto));
  // Una acción o varias ("Avisar al cliente" y "Deshacer").
  for (const una of [accion].flat().filter(Boolean)) {
    mensaje.append(
      boton(una.texto, 'boton boton-chico boton-en-mensaje', () => {
        cerrar();
        una.alHacerClic();
      }),
    );
  }
  mensaje.className = esError ? 'mensaje error' : 'mensaje';
  mensaje.hidden = false;
  clearTimeout(temporizadorDelMensaje);
  temporizadorDelMensaje = setTimeout(cerrar, accion ? DESHACER_MS : esError ? 7000 : 3500);
}

export const FALLOS_ANTES_DE_AVISAR = 3; // sondeos seguidos (~25 s a la vista) antes de molestar por un tropiezo de la red

export function actualizarTitulo() {
  const pendientes = estado.resumen ? estado.resumen.porConfirmar + estado.resumen.avisosAbiertos : 0;
  if (estado.sesionVencida) document.title = '⚠ Vuelve a entrar · Brunen · Panel';
  else if (estado.sinConexion) document.title = '⚠ Sin conexión · Brunen · Panel';
  else document.title = pendientes > 0 ? `(${pendientes}) Brunen · Panel` : 'Brunen · Panel';
  // El mismo número en el ícono del panel instalado (D152). Sin datos frescos se deja el último.
  if (estado.resumen && !estado.sesionVencida && !estado.sinConexion) void navigator.setAppBadge?.(pendientes).catch(() => {});
}

/**
 * Si la pantalla deja de enterarse de los pedidos y nadie la mira (otra pestaña, otro programa), el silencio parece
 * "no hay pedidos". Por eso la caída se ve en el título de la pestaña y, la primera vez, suena y notifica.
 */
export function marcarConexion(conectado, texto = '', sesionVencida = false) {
  const vencidaAntes = estado.sesionVencida;
  estado.sinConexion = !conectado;
  estado.sesionVencida = !conectado && sesionVencida;
  estado.fallosSeguidos = conectado ? 0 : estado.fallosSeguidos + 1;

  const aviso = $('conexion');
  aviso.hidden = conectado;
  aviso.replaceChildren(
    ...(conectado ? [] : sesionVencida ? [texto, ' ', boton('Volver a entrar', 'boton', () => location.reload())] : [texto]),
  );
  actualizarTitulo();

  if (conectado) return;
  if (sesionVencida ? !vencidaAntes : estado.fallosSeguidos === FALLOS_ANTES_DE_AVISAR) {
    pitar();
    notificarDelNavegador(
      sesionVencida
        ? 'Se cerró tu sesión: abre el panel para volver a entrar.'
        : 'El panel perdió la conexión: no verás pedidos nuevos hasta que vuelva.',
      'Brunen: el panel dejó de actualizarse',
    );
  }
}
