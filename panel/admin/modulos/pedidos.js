/** Pedidos: líneas, estado de pago, historial y acciones. Parte de la pantalla de administración (D139). */

import { textoDeCancelacion } from '/admin/avisar-cliente.js';
import { hayReparto, siguienteDiaAbierto } from '/admin/aviso-de-fecha.js';
import { accionDeAvisar, cambiarEstado, cancelarPedido, datosParaAvisar, entregarPedido, pasarAlDia } from '/admin/modulos/avisar.js';
import { abrirPagos } from '/admin/modulos/cobros.js';
import { ETIQUETAS, NOMBRE_BIDON, boton, estado, h, historiales, historialesAbiertos } from '/admin/modulos/comun.js';
import { abrirEditor } from '/admin/modulos/editor.js';
import { cuando, fechaLarga, hoyEnSantiago, humanizarEstados, pesos, quienHizo } from '/admin/modulos/formatos.js';

import { botonDeEscribir } from '/admin/modulos/mensajes.js';
import { confirmarPedidos } from '/admin/modulos/por-confirmar.js';
import { api, avisar } from '/admin/modulos/servidor.js';

// ---- Pedidos ----

export function listaDeLineas(pedido) {
  const lineas = pedido.lineas.map((linea) =>
    h(
      'li',
      {},
      h(
        'span',
        {},
        `${linea.cantidad} × ${NOMBRE_BIDON[linea.tipo] ?? linea.tipo}`,
        linea.precioUnitario === null ? null : h('span', { clase: 'suave' }, ` · ${pesos.format(linea.precioUnitario)} c/u`),
      ),
      linea.subtotal === null ? h('span', { clase: 'falta' }, 'sin precio') : h('span', {}, pesos.format(linea.subtotal)),
    ),
  );
  return h(
    'div',
    {},
    h('ul', { clase: 'lineas' }, lineas.length > 0 ? lineas : h('li', {}, h('span', { clase: 'falta' }, 'Sin productos'))),
    h(
      'div',
      { clase: 'total' },
      h('span', {}, 'Total'),
      pedido.total === null ? h('span', { clase: 'falta' }, 'falta precio') : h('span', {}, pesos.format(pedido.total)),
    ),
  );
}

/** "Abonado $2.000 de $9.900" mientras falte; si no, el estado a secas. */
export function textoDelEstadoDePago(pedido) {
  const etiqueta = ETIQUETAS.estadoPago[pedido.estadoPago] ?? pedido.estadoPago;
  if (pedido.estadoPago === 'abonado' && pedido.total !== null)
    return `${etiqueta} ${pesos.format(pedido.montoPagado)} de ${pesos.format(pedido.total)}`;
  return etiqueta;
}

/** "transferencia · pagado": cómo paga y en qué va. */
export const textoDelPago = (pedido) =>
  [ETIQUETAS.formaPago[pedido.formaPago] ?? pedido.formaPago, textoDelEstadoDePago(pedido)].filter(Boolean).join(' · ');

export function datosDelPedido(pedido) {
  const dato = (nombre, valor, falta = false) =>
    h('span', {}, h('b', {}, `${nombre}: `), falta ? h('span', { clase: 'falta' }, valor) : valor);
  return h(
    'div',
    { clase: 'datos' },
    dato('Entrega', `${fechaLarga(pedido.fechaConfirmada ?? pedido.fechaEntrega)}${pedido.fechaConfirmada ? '' : ' (propuesta)'}`),
    dato('Comuna', pedido.comuna || 'falta', !pedido.comuna),
    dato('Dirección', pedido.direccion || 'falta', !pedido.direccion),
    pedido.tipoCliente ? dato('Tipo', ETIQUETAS.tipoCliente[pedido.tipoCliente] ?? pedido.tipoCliente) : null,
    // Que no esté pagado es lo normal (muchos pagan al recibir): no va en ámbar como lo que falta de verdad.
    dato('Pago', textoDelPago(pedido)),
    pedido.documento ? dato(ETIQUETAS.documento[pedido.documento], pedido.numeroDocumento || 'sin número', !pedido.numeroDocumento) : null,
    pedido.envasesARetirar > 0 ? dato('Vacíos extra por retirar', pedido.envasesARetirar) : null,
    pedido.notasRepartidor ? dato('Notas', pedido.notasRepartidor) : null,
    pedido.confirmadoPor
      ? dato('Confirmó', pedido.confirmadoPor === 'bot' ? 'el bot, solo (revísalo si algo no calza)' : pedido.confirmadoPor)
      : null,
  );
}

export function historialDe(pedido) {
  const lista = h('ul', { clase: 'historial-lista' });
  const pintar = (eventos) =>
    lista.replaceChildren(
      ...eventos.map((e) =>
        h('li', {}, `${cuando(e.en)} · ${quienHizo(e.quien)} · ${humanizarEstados(e.accion)}${e.detalle ? ` (${e.detalle})` : ''}`),
      ),
    );
  if (historiales.has(pedido.id)) pintar(historiales.get(pedido.id));

  const detalles = h('details', { clase: 'historial', open: historialesAbiertos.has(pedido.id) }, h('summary', {}, 'Historial'), lista);
  detalles.addEventListener('toggle', async () => {
    if (!detalles.open) {
      historialesAbiertos.delete(pedido.id);
      return;
    }
    historialesAbiertos.add(pedido.id);
    try {
      const { historial } = await api(`/api/pedidos/${encodeURIComponent(pedido.id)}`);
      historiales.set(pedido.id, historial);
      pintar(historial);
    } catch (falla) {
      avisar(falla.message, true);
    }
  });
  return detalles;
}

export function accionesDe(pedido) {
  const acciones = accionesPorEstado(pedido);
  // Los pagos se anotan en cualquier pedido vivo con precio: un abono puede llegar antes o después de la entrega (D107).
  if (pedido.estado !== 'Cancelado' && pedido.total !== null) acciones.push(boton('Pagos', 'boton', () => void abrirPagos(pedido.id)));
  if (pedido.estado !== 'Cancelado') acciones.push(botonDeEscribir(pedido)); // cancelado ya tiene su propio "Avisar al cliente"
  return acciones.filter(Boolean);
}

/** Un pedido confirmado de un día que ya pasó (D165): pasarlo a hoy o al próximo día de reparto, o cerrarlo. */
function accionesDeAtrasado(pedido, hoy) {
  const cerrados = estado.opciones.diasSinReparto ?? {};
  const siguiente = siguienteDiaAbierto(hoy, cerrados);
  const hoySeReparte = hayReparto(hoy, cerrados);
  return [
    hoySeReparte ? boton('Pasar a hoy', 'boton boton-principal', () => pasarAlDia(pedido, hoy)) : null,
    boton(`Pasar al ${fechaLarga(siguiente)}`, hoySeReparte ? 'boton' : 'boton boton-principal', () => pasarAlDia(pedido, siguiente)),
    boton('Se entregó', 'boton', () => entregarPedido(pedido)),
    boton('Cambiar', 'boton', () => abrirEditor(pedido)),
    boton('Cancelar pedido', 'boton boton-peligro', () => cancelarPedido(pedido)),
  ].filter(Boolean);
}

export function accionesPorEstado(pedido) {
  const hoy = hoyEnSantiago();
  if (['Confirmado', 'En_Ruta'].includes(pedido.estado) && (pedido.fechaConfirmada ?? pedido.fechaEntrega) < hoy)
    return accionesDeAtrasado(pedido, hoy);
  const cambiar = boton('Cambiar', 'boton', () => abrirEditor(pedido));
  const cancelar = boton('Cancelar pedido', 'boton boton-peligro', () => cancelarPedido(pedido));
  const pasarA = (nuevo, texto, clase = 'boton') => boton(texto, clase, () => cambiarEstado(pedido, nuevo));

  switch (pedido.estado) {
    case 'Pendiente_Confirmacion':
    case 'Fuera_de_zona':
      // Sin precio no se puede confirmar (lo impide también el servidor): primero se completa.
      return pedido.total === null
        ? [boton('Completar precio', 'boton boton-principal', () => abrirEditor(pedido)), cancelar]
        : [
            boton(
              pedido.estado === 'Fuera_de_zona' ? 'Confirmar igual' : 'Confirmar',
              'boton boton-principal',
              () => void confirmarPedidos([pedido]),
            ),
            cambiar,
            cancelar,
          ];
    case 'Confirmado':
      return [
        pasarA('En_Ruta', 'En ruta', 'boton boton-principal'),
        boton('Entregado', 'boton', () => entregarPedido(pedido)),
        cambiar,
        // Lo que confirmó el bot solo (D126) se puede devolver a "por confirmar" para revisarlo (D145): el servidor ya lo permite.
        ...(pedido.confirmadoPor === 'bot' ? [pasarA('Pendiente_Confirmacion', 'Volver a por confirmar')] : []),
        cancelar,
      ];
    case 'En_Ruta':
      return [boton('Entregado', 'boton boton-principal', () => entregarPedido(pedido)), cambiar, cancelar];
    case 'Cancelado': {
      const avisarCancelacion = accionDeAvisar(pedido.telefono, textoDeCancelacion(datosParaAvisar(pedido)));
      return [
        pasarA('Pendiente_Confirmacion', 'Reabrir'),
        avisarCancelacion && boton(avisarCancelacion.texto, 'boton', avisarCancelacion.alHacerClic),
      ].filter(Boolean);
    }
    default:
      return [];
  }
}
