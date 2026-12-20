/** Cobros (D107). Parte de la pantalla de administración (D139). */

import { abrirCliente } from '/admin/modulos/clientes.js';
import { $, ETIQUETAS, FORMAS_DE_UN_PAGO, boton, estado, h } from '/admin/modulos/comun.js';
import { cargarFinanzas, mostrarParte, parteDeFinanzas } from '/admin/modulos/finanzas.js';
import { cuando, fechaLarga, hoyEnSantiago, pesos, telefonoLegible } from '/admin/modulos/formatos.js';
import { plural, recargarVistaActual, refrescar } from '/admin/modulos/hoy.js';
import { api, avisar } from '/admin/modulos/servidor.js';

// ---- Cobros (D107) ----

export const NOMBRE_DE_FORMA = Object.fromEntries(FORMAS_DE_UN_PAGO);
export const textoDeEstadoDeUnPago = { informado: 'Por verificar', verificado: 'Verificado', rechazado: 'Rechazado' };

/** La pestaña Finanzas (D172) tiene dos partes: el resumen del período y los cobros del día (lo de siempre, D107). */
export async function cargarCobros() {
  const parte = parteDeFinanzas();
  mostrarParte(parte);
  if (parte === 'resumen') return cargarFinanzas();
  return cargarCobrosDelDia();
}

export async function cargarCobrosDelDia() {
  estado.fechaCobros ||= hoyEnSantiago();
  $('fecha-cobros').value = estado.fechaCobros;
  const { porVerificar, rendicion, saldos } = await api(`/api/cobros?fecha=${encodeURIComponent(estado.fechaCobros)}`);
  $('cuenta-por-verificar').hidden = porVerificar.length === 0;
  $('cuenta-por-verificar').textContent = String(porVerificar.length);
  pintarPorVerificar(porVerificar);
  pintarRendicion(rendicion);
  pintarSaldos(saldos);
}

export async function decidirPago(pago, decision) {
  try {
    await api(`/api/pagos/${pago.id}/${decision}`, {});
    avisar(decision === 'verificar' ? 'Pago verificado.' : 'Pago rechazado: ya no cuenta.');
    await recargarVistaActual();
  } catch (falla) {
    avisar(falla.message, true);
  }
}

export function pintarPorVerificar(pagos) {
  if (pagos.length === 0) {
    $('lista-por-verificar').replaceChildren(h('p', { clase: 'suave' }, 'No hay pagos por verificar.'));
    return;
  }
  $('lista-por-verificar').replaceChildren(
    ...pagos.map((pago) =>
      h(
        'article',
        { clase: 'tarjeta compacta' },
        h(
          'div',
          { clase: 'tarjeta-cabecera' },
          h('b', {}, pago.nombre || telefonoLegible(pago.telefono)),
          h('b', {}, pesos.format(pago.monto)),
        ),
        h(
          'p',
          { clase: 'suave' },
          `${NOMBRE_DE_FORMA[pago.forma] ?? pago.forma} · pedido ${pago.pedidoId}${pago.totalPedido === null ? '' : ` de ${pesos.format(pago.totalPedido)}`} · lo anotó ${pago.informadoPor} ${cuando(pago.informadoEn)}${pago.nota ? ` · ${pago.nota}` : ''}`,
        ),
        h(
          'div',
          { clase: 'acciones' },
          boton('Llegó', 'boton boton-principal', () => void decidirPago(pago, 'verificar')),
          boton('No llegó', 'boton boton-peligro', () => void decidirPago(pago, 'rechazar')),
        ),
      ),
    ),
  );
}

export function pintarRendicion(r) {
  const g = r.guardada;
  const resumen = h(
    'p',
    {},
    `Efectivo cobrado por el repartidor: `,
    h('b', {}, pesos.format(r.efectivoCobrado)),
    ` en ${plural(r.cobros, 'cobro', 'cobros')}`,
    r.porVerificar > 0 ? ` (${r.porVerificar} sin verificar)` : '',
    '.',
  );
  const formulario = h(
    'form',
    { clase: 'campos', novalidate: true, onsubmit: (evento) => void guardarRendicion(evento, r) },
    h(
      'label',
      {},
      'Bencina ($)',
      h('input', { type: 'number', name: 'bencina', min: 0, max: 2000000, step: 1, inputmode: 'numeric', value: g ? g.bencina : 0 }),
    ),
    h(
      'label',
      {},
      'Entregó ($)',
      h('input', {
        type: 'number',
        name: 'entregado',
        min: 0,
        max: 20000000,
        step: 1,
        inputmode: 'numeric',
        required: true,
        value: g ? g.entregado : r.efectivoCobrado,
      }),
    ),
    h(
      'label',
      { clase: 'ancho' },
      'Nota (opcional)',
      h('input', { type: 'text', name: 'nota', maxlength: 300, autocomplete: 'off', value: g ? g.nota : '' }),
    ),
    h('p', { clase: 'error-formulario ancho', role: 'alert', hidden: true, id: 'error-rendicion' }),
    h(
      'div',
      { clase: 'acciones ancho' },
      h('button', { type: 'submit', clase: 'boton boton-principal' }, g ? 'Guardar de nuevo' : 'Rendir y verificar el efectivo'),
    ),
  );
  const estadoDeLaRendicion = !g
    ? h('p', { clase: 'suave' }, 'Todavía no se rinde este día.')
    : h(
        'p',
        { clase: g.diferencia === 0 ? 'suave' : 'falta' },
        g.diferencia === 0
          ? `Rendido por ${g.registradoPor} ${cuando(g.registradoEn)}: cuadra.`
          : g.diferencia > 0
            ? `Rendido por ${g.registradoPor} ${cuando(g.registradoEn)}: faltan ${pesos.format(g.diferencia)}.`
            : `Rendido por ${g.registradoPor} ${cuando(g.registradoEn)}: sobran ${pesos.format(-g.diferencia)}.`,
      );
  $('rendicion-dia').replaceChildren(resumen, estadoDeLaRendicion, formulario);
}

export async function guardarRendicion(evento, r) {
  evento.preventDefault();
  const campos = evento.currentTarget.elements;
  const error = $('error-rendicion');
  error.hidden = true;
  if (campos.entregado.value === '') {
    error.textContent = 'Escribe cuánto efectivo entregó.';
    error.hidden = false;
    return;
  }
  try {
    const { rendicion } = await api('/api/cobros/rendicion', {
      fecha: r.fecha,
      bencina: campos.bencina.value === '' ? 0 : Number(campos.bencina.value),
      entregado: Number(campos.entregado.value),
      nota: campos.nota.value,
    });
    const d = rendicion.guardada?.diferencia ?? 0;
    avisar(
      d === 0
        ? 'Rendición guardada: cuadra.'
        : d > 0
          ? `Rendición guardada: faltan ${pesos.format(d)}.`
          : `Rendición guardada: sobran ${pesos.format(-d)}.`,
    );
    await recargarVistaActual();
  } catch (falla) {
    error.textContent = falla.message;
    error.hidden = false;
  }
}

export function pintarSaldos(saldos) {
  if (saldos.length === 0) {
    $('lista-saldos').replaceChildren(h('p', { clase: 'suave' }, 'Nadie debe nada.'));
    return;
  }
  const total = saldos.reduce((suma, s) => suma + s.saldo, 0);
  $('lista-saldos').replaceChildren(
    h('p', {}, 'Total por cobrar: ', h('b', {}, pesos.format(total))),
    ...saldos.map((s) =>
      h(
        'article',
        { clase: 'tarjeta compacta' },
        h('div', { clase: 'tarjeta-cabecera' }, h('b', {}, s.nombre || telefonoLegible(s.telefono)), h('b', {}, pesos.format(s.saldo))),
        h(
          'p',
          { clase: s.credito ? 'suave' : 'falta' },
          `${plural(s.pedidos, 'pedido', 'pedidos')} · debe desde el ${fechaLarga(s.desde)}${s.credito ? ' · a crédito' : ''}`,
        ),
        s.clienteId === null
          ? null
          : h(
              'div',
              { clase: 'acciones' },
              boton('Ver cliente', 'boton boton-chico', () => void abrirCliente(s.clienteId)),
            ),
      ),
    ),
  );
}

// Los pagos de un pedido: lo que hay, y anotar otro (un abono, una transferencia).
export let pedidoDePagos = null;

export async function abrirPagos(id) {
  try {
    pedidoDePagos = id;
    const formulario = $('formulario-pago');
    formulario.reset();
    $('error-pago').hidden = true;
    $('titulo-pagos').textContent = `Pagos del pedido ${id}`;
    await pintarPagos(id);
    if (!$('dialogo-pagos').open) $('dialogo-pagos').showModal();
  } catch (falla) {
    avisar(falla.message, true);
  }
}

export async function pintarPagos(id) {
  const datos = await api(`/api/pedidos/${encodeURIComponent(id)}/pagos`);
  $('resumen-pagos').replaceChildren(
    h(
      'p',
      {},
      datos.total === null
        ? 'Sin precio todavía. '
        : `Total ${pesos.format(datos.total)} · pagado ${pesos.format(datos.pagado)} · verificado ${pesos.format(datos.verificado)}`,
      datos.total !== null && datos.saldo > 0 ? h('b', {}, ` · falta ${pesos.format(datos.saldo)}`) : null,
      ' · ',
      h('b', {}, ETIQUETAS.estadoPago[datos.estado] ?? datos.estado),
    ),
  );
  $('lista-pagos').replaceChildren(
    ...(datos.pagos.length === 0
      ? [h('li', { clase: 'suave' }, 'Todavía no hay pagos anotados.')]
      : datos.pagos.map((p) => {
          const lineas = [
            `${pesos.format(p.monto)} · ${NOMBRE_DE_FORMA[p.forma] ?? p.forma} · ${textoDeEstadoDeUnPago[p.estado] ?? p.estado}`,
            `${p.origen === 'repartidor' ? 'Repartidor' : p.informadoPor} ${cuando(p.informadoEn)}${p.nota ? ` · ${p.nota}` : ''}`,
          ];
          return h(
            'li',
            { clase: p.estado === 'rechazado' ? 'suave' : '' },
            h('span', {}, lineas.join(' — ')),
            p.estado === 'informado'
              ? h(
                  'span',
                  { clase: 'acciones' },
                  boton('Llegó', 'boton boton-chico', () => void decidirPagoDesdePedido(p, 'verificar')),
                  boton('No llegó', 'boton boton-chico boton-peligro', () => void decidirPagoDesdePedido(p, 'rechazar')),
                )
              : null,
          );
        })),
  );
}

export async function decidirPagoDesdePedido(pago, decision) {
  try {
    await api(`/api/pagos/${pago.id}/${decision}`, {});
    await pintarPagos(pedidoDePagos);
    await refrescar();
  } catch (falla) {
    avisar(falla.message, true);
  }
}

export async function anotarPago(evento) {
  evento.preventDefault();
  if (!pedidoDePagos) return;
  const campos = $('formulario-pago').elements;
  const monto = Number(campos.monto.value);
  const error = $('error-pago');
  if (!Number.isInteger(monto) || monto <= 0) {
    error.textContent = 'Escribe el monto en pesos (un número entero).';
    error.hidden = false;
    return;
  }
  error.hidden = true;
  $('guardar-pago').disabled = true;
  try {
    await api(`/api/pedidos/${encodeURIComponent(pedidoDePagos)}/pagos`, {
      monto,
      forma: campos.forma.value,
      verificado: campos.verificado.checked,
      nota: campos.nota.value,
    });
    avisar('Pago anotado.');
    campos.monto.value = '';
    campos.nota.value = '';
    campos.verificado.checked = false;
    await pintarPagos(pedidoDePagos);
    await refrescar();
  } catch (falla) {
    error.textContent = falla.message;
    error.hidden = false;
  } finally {
    $('guardar-pago').disabled = false;
  }
}
