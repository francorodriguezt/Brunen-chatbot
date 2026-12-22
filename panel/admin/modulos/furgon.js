/** El furgón: cuántos llenos quedaron y cuántos sacar (D160). Parte de la pantalla de administración (D139). */

import { $, TAMANOS_DE_MAYOR_A_MENOR, boton, h } from '/admin/modulos/comun.js';
import { cuando, fechaLarga, hoyEnSantiago } from '/admin/modulos/formatos.js';
import { recargarVistaActual } from '/admin/modulos/hoy.js';
import { api, avisar } from '/admin/modulos/servidor.js';

/** "55 de 20 L y 2 de 12 L"; "ninguno" si son todos cero. */
export function bidonesEnTexto(bidones) {
  const partes = TAMANOS_DE_MAYOR_A_MENOR.filter(([tipo]) => bidones[tipo] > 0).map(
    ([tipo, nombre]) => `${bidones[tipo]} de ${nombre.replace(' ', '\u00a0')}`,
  );
  if (partes.length === 0) return 'ninguno';
  return partes.length === 1 ? partes[0] : `${partes.slice(0, -1).join(', ')} y ${partes.at(-1)}`;
}

const total = (bidones) => Object.values(bidones).reduce((suma, n) => suma + n, 0);

let anotando = null; // { fecha } mientras el diálogo está abierto

/** Abre el diálogo con lo ya anotado o, si no hay nada, con lo que debería quedar según las entregas. */
function anotarSobrantes(fecha, valores) {
  const formulario = $('formulario-sobrantes');
  anotando = { fecha };
  $('titulo-sobrantes').textContent = `Llenos que quedaron el ${fechaLarga(fecha)}`;
  for (const [tipo] of TAMANOS_DE_MAYOR_A_MENOR) formulario.elements[tipo].value = valores ? String(valores[tipo]) : '';
  $('error-sobrantes').hidden = true;
  $('dialogo-sobrantes').showModal();
  formulario.elements['20L'].select();
}

export async function guardarSobrantes(evento) {
  evento.preventDefault();
  if (!anotando) return;
  const { elements } = evento.currentTarget;
  const guardar = $('guardar-sobrantes');
  guardar.disabled = true;
  try {
    await api('/api/reparto/sobrantes', {
      fecha: anotando.fecha,
      bidones: Object.fromEntries(TAMANOS_DE_MAYOR_A_MENOR.map(([tipo]) => [tipo, elements[tipo].value.trim()])),
    });
    $('dialogo-sobrantes').close();
    avisar('Anotado. Se descuenta de la carga del próximo reparto.');
    await recargarVistaActual();
  } catch (falla) {
    $('error-sobrantes').textContent = falla.message;
    $('error-sobrantes').hidden = false;
  } finally {
    guardar.disabled = false;
  }
}

/** Las líneas del furgón para el día que se mira. null si no hay nada que decir (o falta la migración). */
export function bloqueDelFurgon(furgon, reparto, hoy = hoyEnSantiago()) {
  if (!furgon) return null;
  const { anterior, delDia, sacar, deberian } = furgon;
  const lineas = [];
  // Lo de la carga sirve para preparar el día: en uno que ya pasó no hay nada que sacar.
  if (anterior && reparto.fecha >= hoy) {
    if (sacar === null) {
      lineas.push(
        h(
          'li',
          {},
          `¿Cuántos llenos quedaron en el furgón el ${fechaLarga(anterior.fecha)}? `,
          boton('Anotar', 'boton boton-chico', () => anotarSobrantes(anterior.fecha, null)),
        ),
      );
    } else if (total(anterior.bidones) > 0) {
      lineas.push(
        h(
          'li',
          {},
          h('b', {}, `Sacar de la planta: ${bidonesEnTexto(sacar)}`),
          `. Del ${fechaLarga(anterior.fecha)} quedaron ${bidonesEnTexto(anterior.bidones)} en el furgón.`,
        ),
      );
    }
  }
  // El cierre se anota cuando hubo alguna entrega ese día.
  if (reparto.fecha <= hoy && (reparto.entregadas > 0 || delDia)) {
    const noCuadra = delDia && TAMANOS_DE_MAYOR_A_MENOR.some(([tipo]) => delDia.bidones[tipo] !== deberian[tipo]);
    lineas.push(
      h(
        'li',
        {},
        delDia
          ? `Quedaron en el furgón: ${bidonesEnTexto(delDia.bidones)} (${delDia.anotadoPor}, ${cuando(delDia.anotadoEn)}). `
          : '¿Cuántos llenos quedaron en el furgón al terminar? ',
        boton(delDia ? 'Corregir' : 'Anotar', 'boton boton-chico', () => anotarSobrantes(reparto.fecha, delDia?.bidones ?? deberian)),
        noCuadra
          ? h(
              'span',
              { clase: 'suave' },
              ` Por las entregas marcadas debían quedar: ${bidonesEnTexto(deberian)}, sin contar un margen extra.`,
            )
          : null,
      ),
    );
  }
  if (lineas.length === 0) return null;
  return h('section', { clase: 'cierre-dia' }, h('h3', {}, 'Furgón'), h('ul', {}, lineas));
}
