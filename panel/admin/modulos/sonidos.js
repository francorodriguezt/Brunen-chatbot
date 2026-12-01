/** Avisos sonoros y del navegador. Parte de la pantalla de administración (D139). */

import { activarPush, mostrarBotonDeAvisos } from '/admin/modulos/push.js';

// ---- Avisos sonoros y del navegador ----

export let audio = null;

/** Los navegadores solo dejan sonar después de un clic o una tecla de la persona: se prepara en la primera. */
export function prepararAudio() {
  try {
    audio ??= new (window.AudioContext ?? window.webkitAudioContext)();
    if (audio.state === 'suspended') void audio.resume();
  } catch {
    audio = null;
  }
}

export function pitar() {
  if (!audio || audio.state !== 'running') return;
  const inicio = audio.currentTime;
  for (const [frecuencia, desfase] of [
    [880, 0],
    [1175, 0.2],
  ]) {
    const oscilador = audio.createOscillator();
    const volumen = audio.createGain();
    oscilador.frequency.value = frecuencia;
    volumen.gain.setValueAtTime(0.0001, inicio + desfase);
    volumen.gain.exponentialRampToValueAtTime(0.25, inicio + desfase + 0.02);
    volumen.gain.exponentialRampToValueAtTime(0.0001, inicio + desfase + 0.18);
    oscilador.connect(volumen).connect(audio.destination);
    oscilador.start(inicio + desfase);
    oscilador.stop(inicio + desfase + 0.2);
  }
}

export function notificarDelNavegador(cuerpo, titulo = 'Brunen: hay novedades') {
  if (!('Notification' in window) || Notification.permission !== 'granted' || !document.hidden) return;
  try {
    const notificacion = new Notification(titulo, { body: cuerpo, tag: 'brunen-panel', renotify: true });
    notificacion.addEventListener('click', () => {
      window.focus();
      notificacion.close();
    });
  } catch {
    /* algunos navegadores de celular no dejan crear notificaciones así */
  }
}

export function avisarDeNovedades(antes, ahora) {
  if (ahora.porConfirmar <= antes.porConfirmar && ahora.ultimoAviso <= antes.ultimoAviso) return;
  pitar();
  notificarDelNavegador(`${ahora.porConfirmar} por confirmar · ${ahora.avisosAbiertos} avisos abiertos`);
}

export async function activarAvisosDelNavegador() {
  prepararAudio();
  try {
    await Notification.requestPermission();
  } catch {
    /* el navegador no lo permite */
  }
  mostrarBotonDeAvisos();
  // Con el permiso dado, el mismo botón deja también los avisos al teléfono (D115) si el servidor los tiene.
  if (Notification.permission === 'granted') await activarPush({ silencioso: true });
}
