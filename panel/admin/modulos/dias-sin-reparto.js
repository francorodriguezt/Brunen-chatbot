/** Días sin reparto (D74). Parte de la pantalla de administración (D139). */

import { $, boton, estado, h } from '/admin/modulos/comun.js';
import { pintarEstadisticas } from '/admin/modulos/estadisticas.js';
import { fechaLarga, hoyEnSantiago } from '/admin/modulos/formatos.js';
import { recargarVistaActual } from '/admin/modulos/hoy.js';
import { cargarOpciones } from '/admin/modulos/opciones.js';
import { api, avisar } from '/admin/modulos/servidor.js';
import { activarVista, limpiarBusqueda, pintarFiltros } from '/admin/modulos/vistas.js';

let estadisticasDe = null; // el día de las que están a la vista

/** Al abrir "Bidones entregados" se piden de nuevo: pudo haber entregas desde la última vez. */
export function olvidarEstadisticas() {
  estadisticasDe = null;
}

// ---- Días sin reparto (D74) ----

let diasCargados = false;
/** Al entrar a Reparto con esa parte a la vista (la recuerda el dispositivo): la primera vez hay que pedirla. */
export async function cargarDiasSiFaltan() {
  if (!diasCargados && !$('parte-dias').hidden) await cargarDiasSinReparto();
}

export async function cargarDiasSinReparto() {
  const lista = $('lista-dias-sin-reparto');
  try {
    const { dias } = await api('/api/dias-sin-reparto');
    diasCargados = true;
    estado.opciones.diasSinReparto = Object.fromEntries([
      ...(estado.opciones.feriados ?? []).map((fecha) => [fecha, 'feriado']),
      ...dias.map((dia) => [dia.fecha, dia.motivo ?? '']),
    ]);
    $('cuenta-dias-sin-reparto').textContent = dias.length > 0 ? `· ${dias.length} ${dias.length === 1 ? 'marcado' : 'marcados'}` : '';
    lista.replaceChildren(
      ...(dias.length === 0
        ? [h('li', { clase: 'suave' }, 'No hay días marcados desde hoy.')]
        : dias.map((dia) =>
            h(
              'li',
              {},
              h('span', {}, h('b', {}, fechaLarga(dia.fecha)), dia.motivo ? ` · ${dia.motivo}` : ''),
              boton('Quitar', 'boton boton-chico', () => void quitarDiaSinReparto(dia)),
            ),
          )),
    );
  } catch (falla) {
    lista.replaceChildren(h('li', { clase: 'falta' }, falla.message));
  }
}

export async function marcarDiaSinReparto(evento) {
  evento.preventDefault();
  const formulario = evento.currentTarget;
  const fecha = formulario.elements.fecha.value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return avisar('Elige el día.', true);
  const botonMarcar = formulario.querySelector('button[type=submit]');
  botonMarcar.disabled = true;
  try {
    const { pedidos } = await api('/api/dias-sin-reparto', { fecha, motivo: formulario.elements.motivo.value });
    formulario.reset();
    const verlos = () => {
      estado.grupo = 'todos';
      estado.fecha = fecha;
      limpiarBusqueda();
      $('filtro-fecha').value = fecha;
      pintarFiltros();
      void activarVista('pedidos');
    };
    if (pedidos > 0)
      avisar(`Marcado. El ${fechaLarga(fecha)} ya tiene ${pedidos} ${pedidos === 1 ? 'pedido' : 'pedidos'}: cámbialos de día.`, false, {
        texto: 'Verlos',
        alHacerClic: verlos,
      });
    else avisar(`Listo: el ${fechaLarga(fecha)} no hay reparto. El bot ya no lo ofrece.`);
  } catch (falla) {
    avisar(falla.message, true);
  } finally {
    botonMarcar.disabled = false;
  }
  estado.firmas.reparto = '';
  await Promise.all([cargarDiasSinReparto(), recargarVistaActual(), cargarOpciones()]);
}

export async function quitarDiaSinReparto(dia) {
  try {
    await api('/api/dias-sin-reparto/quitar', { fecha: dia.fecha });
    avisar(`Listo: el ${fechaLarga(dia.fecha)} vuelve a tener reparto.`);
  } catch (falla) {
    avisar(falla.message, true);
  }
  estado.firmas.reparto = '';
  await Promise.all([cargarDiasSinReparto(), recargarVistaActual(), cargarOpciones()]);
}

export async function cargarEstadisticas() {
  const hasta = estado.fechaReparto || hoyEnSantiago();
  if ($('parte-dias').hidden || estadisticasDe === hasta) return;
  try {
    pintarEstadisticas(await api(`/api/estadisticas?hasta=${encodeURIComponent(hasta)}`));
    estadisticasDe = hasta;
  } catch (falla) {
    $('contenido-estadisticas').replaceChildren(h('p', { clase: 'falta' }, falla.message));
  }
}

/** Desde el reparto: los pedidos de ese día que todavía nadie confirmó. */
export async function verPorConfirmarDelDia(fecha) {
  estado.grupo = 'por_confirmar';
  estado.fecha = fecha;
  limpiarBusqueda();
  $('filtro-fecha').value = fecha;
  pintarFiltros();
  await activarVista('pedidos');
}
