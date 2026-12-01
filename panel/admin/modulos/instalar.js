/**
 * Instalar la administración en el celular (D141): un ícono en la pantalla de inicio que abre el panel solo, sin la barra
 * del navegador. En Android (Chrome) el panel ofrece un botón; en iPhone se agrega desde Compartir, y aquí se explica.
 */

import { $ } from '/admin/modulos/comun.js';

// Chrome avisa que se puede instalar una sola vez y temprano: se guarda el aviso para usarlo cuando se toque el botón.
let ofertaDeInstalar = null;
globalThis.window?.addEventListener('beforeinstallprompt', (evento) => {
  evento.preventDefault();
  ofertaDeInstalar = evento;
  pintarInstalacion();
});
globalThis.window?.addEventListener('appinstalled', () => {
  ofertaDeInstalar = null;
  pintarInstalacion();
});

/** Abierto desde el ícono (instalado), y no en una pestaña del navegador. */
export const abiertoComoAplicacion = () =>
  window.matchMedia?.('(display-mode: standalone)').matches === true || navigator.standalone === true;

// Un iPad nuevo se presenta como Mac: se reconoce porque tiene pantalla táctil.
export const esIPhone = (agente = navigator.userAgent, toques = navigator.maxTouchPoints) =>
  /iPhone|iPad|iPod/.test(agente) || (/Macintosh/.test(agente) && toques > 1);

/** El texto que corresponde a este teléfono o computador. */
export function textoDeInstalacion({ instalado, hayOferta, iphone }) {
  if (instalado) return 'Ya lo estás usando desde su ícono.';
  if (hayOferta) return 'Agrega el panel a la pantalla de inicio: se abre con un toque, sin la barra del navegador.';
  if (iphone) return 'En Safari: Compartir ▸ Agregar a pantalla de inicio ▸ Agregar. Luego ábrelo desde ese ícono.';
  return 'En Chrome: menú ⋮ ▸ Agregar a la pantalla principal (o Instalar aplicación). En el computador, el ícono de instalar en la barra de direcciones.';
}

export function pintarInstalacion() {
  const texto = $('estado-instalar');
  const botonInstalar = $('instalar-panel');
  if (!texto || !botonInstalar) return;
  const instalado = abiertoComoAplicacion();
  texto.textContent = textoDeInstalacion({ instalado, hayOferta: Boolean(ofertaDeInstalar), iphone: esIPhone() });
  botonInstalar.hidden = instalado || !ofertaDeInstalar;
}

export async function instalarPanel() {
  if (!ofertaDeInstalar) return;
  const oferta = ofertaDeInstalar;
  ofertaDeInstalar = null; // Chrome deja usarla una sola vez
  await oferta.prompt();
  await oferta.userChoice.catch(() => null);
  pintarInstalacion();
}
