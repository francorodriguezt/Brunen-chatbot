/** Qué mostrar, y cuándo recargar: filtros, buscador y pestañas. Parte de la pantalla de administración (D139). */

import { $, ESPERA_AL_BUSCAR_MS, GRUPOS, VISTAS, estado, h, dejarMarcadoALaVista } from '/admin/modulos/comun.js';
import { recargarVistaActual } from '/admin/modulos/hoy.js';
import { pintarSeleccion } from '/admin/modulos/por-confirmar.js';

// ---- Qué mostrar, y cuándo recargar ----

export function pintarFiltros() {
  for (const b of $('filtros-pedidos').querySelectorAll('[data-grupo]'))
    b.setAttribute('aria-pressed', String(b.dataset.grupo === estado.grupo));
  for (const b of $('filtros-avisos').querySelectorAll('[data-estado]'))
    b.setAttribute('aria-pressed', String(b.dataset.estado === estado.estadoDeAvisos));
  $('quitar-fecha').hidden = estado.fecha === '';
  dejarMarcadoALaVista($('filtros-pedidos'));
}

export function construirFiltros() {
  $('filtros-pedidos').append(
    ...GRUPOS.map(([clave, texto]) =>
      h(
        'button',
        {
          type: 'button',
          'data-grupo': clave,
          'aria-pressed': 'false',
          onclick: () => {
            estado.grupo = clave;
            pintarFiltros();
            void recargarVistaActual();
          },
        },
        texto,
      ),
    ),
  );
  $('filtro-dia').append(
    h(
      'label',
      { clase: 'filtro-fecha' },
      'Entrega del día',
      h('input', {
        type: 'date',
        id: 'filtro-fecha',
        onchange: (evento) => {
          estado.fecha = evento.currentTarget.value;
          pintarFiltros();
          void recargarVistaActual();
        },
      }),
    ),
    h(
      'button',
      {
        type: 'button',
        id: 'quitar-fecha',
        clase: 'boton boton-chico',
        onclick: () => {
          estado.fecha = '';
          $('filtro-fecha').value = '';
          pintarFiltros();
          void recargarVistaActual();
        },
      },
      'Todos los días',
    ),
  );

  $('filtros-avisos').append(
    ...[
      ['abierto', 'Abiertos'],
      ['resuelto', 'Resueltos'],
    ].map(([clave, texto]) =>
      h(
        'button',
        {
          type: 'button',
          'data-estado': clave,
          'aria-pressed': 'false',
          onclick: () => {
            estado.estadoDeAvisos = clave;
            pintarFiltros();
            void recargarVistaActual();
          },
        },
        texto,
      ),
    ),
  );
  pintarFiltros();
}

export function limpiarBusqueda() {
  estado.buscar = '';
  $('buscar-pedidos').value = '';
}

export let esperaDelBuscador;
export function alEscribirEnElBuscador(evento) {
  const texto = evento.currentTarget.value.trim();
  clearTimeout(esperaDelBuscador);
  esperaDelBuscador = setTimeout(() => {
    // Con una sola letra no se busca: se vuelve a la lista normal.
    estado.buscar = texto.length >= 2 ? texto : '';
    void recargarVistaActual();
  }, ESPERA_AL_BUSCAR_MS);
}

export function activarVista(nombre) {
  estado.vista = nombre;
  for (const vista of VISTAS) {
    const activa = vista === nombre;
    const pestana = $(`pestana-${vista}`);
    if (pestana) {
      pestana.setAttribute('aria-selected', String(activa));
      pestana.tabIndex = activa ? 0 : -1;
    }
    $(`vista-${vista}`).hidden = !activa;
  }
  $('ir-equipo').setAttribute('aria-pressed', String(nombre === 'equipo'));
  pintarSeleccion(); // la barra de "Confirmar" es solo de Pedidos
  return recargarVistaActual();
}
