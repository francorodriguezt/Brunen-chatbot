/** Bidones entregados (D65). Parte de la pantalla de administración (D139). */

import { $, TAMANOS_DE_MAYOR_A_MENOR, h } from '/admin/modulos/comun.js';
import { enlaceWhatsApp, fechaLarga } from '/admin/modulos/formatos.js';

// ---- Bidones entregados (D65) ----

export const formatoDiaDeBarra = new Intl.DateTimeFormat('es-CL', { timeZone: 'UTC', weekday: 'short', day: 'numeric' });

export function detalleDeBidones(b) {
  const partes = TAMANOS_DE_MAYOR_A_MENOR.filter(([tipo]) => b[tipo] > 0).map(([tipo, nombre]) => `${b[tipo]} de ${nombre}`);
  return partes.length > 1 ? ` (${partes.join(', ')})` : '';
}

export function pintarEstadisticas(e) {
  const cifra = (titulo, b) => h('li', {}, h('b', {}, String(b.total)), ` ${titulo}${detalleDeBidones(b)}`);
  const maximo = Math.max(1, ...e.dias.map((d) => d.bidones.total));
  const barras = h(
    'ol',
    { clase: 'grafico', 'aria-label': 'Bidones entregados en los últimos 14 días' },
    ...e.dias.map((d) => {
      const barra = h('span', { clase: 'grafico-barra' });
      barra.style.width = `${Math.round((d.bidones.total / maximo) * 100)}%`; // por CSSOM: la política de contenido no deja estilos en línea
      return h(
        'li',
        {},
        h('span', { clase: 'grafico-dia' }, formatoDiaDeBarra.format(new Date(`${d.fecha}T12:00:00Z`)).replace('.', '')),
        h('span', { clase: 'grafico-fondo' }, barra),
        h('span', { clase: 'grafico-numero' }, String(d.bidones.total)),
      );
    }),
  );
  const vacios =
    e.vacios.length === 0
      ? h('p', { clase: 'suave' }, 'No hay vacíos pendientes: en cada entrega el repartidor retiró los que tocaban.')
      : h(
          'ul',
          { clase: 'lista-vacios' },
          ...e.vacios
            .slice(0, 30)
            .map((v) =>
              h(
                'li',
                {},
                h('b', {}, `${v.faltan} ${v.faltan === 1 ? 'vacío' : 'vacíos'}`),
                ` · ${v.nombre || 'Sin nombre'} · `,
                enlaceWhatsApp(v.telefono),
                ` · última vez el ${fechaLarga(v.ultimoDia)}`,
              ),
            ),
        );
  // Mensajes de WhatsApp del bot este mes contra los 1.000 gratis de Meta (D113): rojo desde el aviso de 800.
  const m = e.mensajes;
  const mensajes = m
    ? h(
        'p',
        { clase: m.enviados >= m.aviso ? 'falta' : 'suave' },
        h('b', {}, `${m.enviados} de ${m.gratis}`),
        ` mensajes de WhatsApp enviados por el bot este mes${m.enviados >= m.gratis ? ': ya se cobran' : m.enviados >= m.aviso ? ': cerca del tope gratis' : ' (gratis hasta los ' + m.gratis + ')'}. Lo que escribe una persona desde la app no cuenta.`,
      )
    : null;
  $('contenido-estadisticas').replaceChildren(
    ...(mensajes ? [mensajes] : []),
    h(
      'ul',
      { clase: 'cifras' },
      cifra(`el ${fechaLarga(e.hasta)}`, e.dia),
      cifra('esta semana', e.semana),
      cifra('este mes', e.mes),
      cifra('el mes pasado', e.mesAnterior),
    ),
    h('h3', { clase: 'titulo-carga' }, 'Últimos 14 días'),
    barras,
    h('h3', { clase: 'titulo-carga' }, 'Vacíos por retirar'),
    h(
      'p',
      { clase: 'suave' },
      'Clientes a los que, al entregar, el repartidor les retiró menos vacíos de los que había (desde el mes pasado).',
    ),
    vacios,
  );
}
