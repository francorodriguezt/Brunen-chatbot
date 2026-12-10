/** Avisos en el teléfono (D115). Parte de la pantalla de administración (D139). */

import { olvidarEquipoConAvisos } from '/admin/modulos/avisos.js';
import { $ } from '/admin/modulos/comun.js';
import { api } from '/admin/modulos/servidor.js';

// ---- Avisos en el teléfono (D115) ----

export const SOPORTA_PUSH = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export let infoPush = null; // lo que dice el servidor: { disponible, clavePublica, dispositivos, equipoConAvisos }

export function bytesDeBase64Url(texto) {
  const limpio = texto.replace(/-/g, '+').replace(/_/g, '/');
  const binario = atob(limpio + '='.repeat((4 - (limpio.length % 4)) % 4));
  return Uint8Array.from(binario, (c) => c.charCodeAt(0));
}

export async function suscripcionDeEsteDispositivo() {
  if (!SOPORTA_PUSH) return null;
  try {
    const registro = await navigator.serviceWorker.getRegistration('/admin/');
    return registro ? await registro.pushManager.getSubscription() : null;
  } catch {
    return null;
  }
}

export async function pintarPush() {
  const texto = $('estado-push');
  const botones = { activar: $('activar-push'), probar: $('probar-push'), desactivar: $('desactivar-push') };
  const opcion = $('opcion-push-todos');
  for (const elemento of [...Object.values(botones), opcion]) elemento.hidden = true;
  if (!SOPORTA_PUSH) {
    texto.textContent = 'Este navegador no puede recibir notificaciones. En iPhone, abre el panel desde el ícono de la pantalla de inicio.';
    return;
  }
  try {
    infoPush = await api('/api/push');
  } catch (falla) {
    texto.textContent = falla.message;
    return;
  }
  if (!infoPush.disponible) {
    texto.textContent = 'Los avisos al teléfono todavía no están configurados en el servidor: avisa a Franco.';
    return;
  }
  if (Notification.permission === 'denied') {
    texto.textContent = 'Bloqueaste las notificaciones de este panel. Actívalas en los ajustes del teléfono o del navegador y vuelve aquí.';
    return;
  }
  let suscripcion = await suscripcionDeEsteDispositivo();
  if (suscripcion) {
    try {
      const { todos } = await api('/api/push/estado', { endpoint: suscripcion.endpoint });
      // Si el servidor ya no la tiene (se borró o es de otra cuenta), se ofrece activar de nuevo.
      if (todos === null) suscripcion = null;
      else $('push-todos').checked = todos;
    } catch {
      /* sin saber su elección se deja la casilla como está */
    }
  }
  opcion.hidden = false;
  if (suscripcion) {
    texto.textContent = `Activados en este dispositivo. Tu correo tiene ${infoPush.dispositivos} ${infoPush.dispositivos === 1 ? 'dispositivo' : 'dispositivos'} con avisos.`;
    botones.probar.hidden = false;
    botones.desactivar.hidden = false;
  } else {
    texto.textContent = 'Desactivados en este dispositivo.';
    botones.activar.hidden = false;
  }
}

export async function activarPush({ silencioso = false } = {}) {
  const texto = $('estado-push');
  try {
    infoPush ||= await api('/api/push');
    if (!SOPORTA_PUSH || !infoPush.disponible) return;
    if (Notification.permission !== 'granted' && (await Notification.requestPermission()) !== 'granted') {
      await pintarPush();
      return;
    }
    await navigator.serviceWorker.register('/admin/sw.js', { scope: '/admin/' });
    const registro = await navigator.serviceWorker.ready;
    const suscripcion =
      (await registro.pushManager.getSubscription()) ??
      (await registro.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytesDeBase64Url(infoPush.clavePublica) }));
    // Al activarlos a mano vale la casilla; al renovarse solos, el servidor conserva lo que se había elegido.
    await api('/api/push/suscribir', { ...suscripcion.toJSON(), ...(!silencioso && { todos: $('push-todos').checked }) });
    infoPush = null;
    olvidarEquipoConAvisos(); // que la pestaña Avisos vuelva a preguntar
    await pintarPush();
  } catch (falla) {
    if (!silencioso) texto.textContent = falla.message || 'No se pudieron activar los avisos en este dispositivo.';
  }
}

export async function elegirAvisos() {
  // Mientras se ofrece "Activar", la casilla es solo la elección para cuando se active: no registra nada (D154).
  if (!$('activar-push').hidden) return;
  const suscripcion = await suscripcionDeEsteDispositivo();
  if (!suscripcion) return; // se usa al activar
  const casilla = $('push-todos');
  try {
    await api('/api/push/suscribir', { ...suscripcion.toJSON(), todos: casilla.checked });
    $('estado-push').textContent = casilla.checked
      ? 'Listo: este dispositivo recibe todos los avisos.'
      : 'Listo: este dispositivo solo recibe los reclamos y las fallas.';
  } catch (falla) {
    casilla.checked = !casilla.checked;
    $('estado-push').textContent = falla.message;
  }
}

export async function desactivarPush() {
  try {
    const suscripcion = await suscripcionDeEsteDispositivo();
    if (suscripcion) {
      await api('/api/push/baja', { endpoint: suscripcion.endpoint });
      await suscripcion.unsubscribe();
    }
  } catch (falla) {
    $('estado-push').textContent = falla.message || 'No se pudieron desactivar.';
    return;
  }
  infoPush = null;
  olvidarEquipoConAvisos();
  await pintarPush();
}

export async function probarPush() {
  const texto = $('estado-push');
  try {
    const { enviados } = await api('/api/push/prueba', {});
    texto.textContent =
      enviados > 0
        ? 'Listo: te mandamos un aviso de prueba. Si no lo ves en unos segundos, revisa los ajustes de notificaciones del teléfono.'
        : 'No se pudo enviar el aviso de prueba. Prueba desactivar y activar de nuevo.';
  } catch (falla) {
    texto.textContent = falla.message;
  }
}

export function mostrarBotonDeAvisos() {
  $('activar-avisos').hidden = !('Notification' in window) || Notification.permission !== 'default';
}
