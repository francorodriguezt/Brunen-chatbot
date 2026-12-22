/** Por confirmar: tarjetas cortas, elegir varios y deshacer (D70). Parte de la pantalla de administración (D139). */

import { mensajesPara } from '/admin/mensajes-listos.js';
import { accionDeAvisar, cancelarPedido, datosParaAvisar } from '/admin/modulos/avisar.js';
import { $, ESTADOS, ETIQUETAS, TIPOS_BIDON, VACIO_DE_PEDIDOS, boton, estado, h } from '/admin/modulos/comun.js';
import { abrirEditor } from '/admin/modulos/editor.js';
import {
  cuando,
  enlaceWhatsApp,
  fechaLarga,
  fraseDePedidos,
  pesos,
  telefonoLegible,
  seConfirmaJuntoAOtros,
} from '/admin/modulos/formatos.js';
import { refrescar } from '/admin/modulos/hoy.js';
import { botonDeEscribir } from '/admin/modulos/mensajes.js';
import { bloqueDeEntrega } from '/admin/modulos/fotos.js';
import { accionesDe, datosDelPedido, historialDe, listaDeLineas, textoDelPago } from '/admin/modulos/pedidos.js';
import { api, avisar } from '/admin/modulos/servidor.js';

// ---- Por confirmar: tarjetas cortas, elegir varios y deshacer (D70) ----

export const TEXTO_BIDON = Object.fromEntries(TIPOS_BIDON);
export const elegidos = new Set(); // los pedidos marcados para confirmar juntos
export let pedidosALaVista = [];

export const esPorConfirmar = (pedido) => pedido.estado === 'Pendiente_Confirmacion' || pedido.estado === 'Fuera_de_zona';
export const sePuedeConfirmar = (pedido) => esPorConfirmar(pedido) && pedido.total !== null; // sin precio, el servidor no deja
export const nombreDe = (pedido) => pedido.nombre || telefonoLegible(pedido.telefono);

/** "3 de 20 L + 2 de 12 L": como lo dicen en Brunen ("15 de 20lts"). */
export function bidonesEnCorto(pedido) {
  return pedido.lineas.map((linea) => `${linea.cantidad} de ${TEXTO_BIDON[linea.tipo] ?? linea.tipo}`).join(' + ') || 'Sin productos';
}

const AL_ELEGIR_TIPO = {
  hogar: 'Anotado: hogar. La próxima vez el bot le da precio y fecha.',
  minimarket: 'Anotado: minimarket. La próxima vez el bot le da el precio de mayorista.',
  empresa: 'Anotado: empresa. Sus pedidos siempre los revisa una persona.',
};

/**
 * Sin tipo, el bot trata al cliente como nuevo en cada pedido: no le da precio ni confirma solo (D159). Un toque aquí lo
 * deja en el pedido y en su ficha, sin abrir nada.
 */
function preguntaDeTipo(pedido) {
  if (pedido.tipoCliente || pedido.tipoDeFicha || !pedido.telefono) return null;
  const elegir = async (tipo) => {
    bloquearTarjeta(pedido.id, true);
    try {
      await api(`/api/pedidos/${encodeURIComponent(pedido.id)}/editar`, { tipoCliente: tipo, ...versionDe(pedido) });
      // Sin dirección la ficha todavía no le sirve al bot: no se promete lo que no va a pasar.
      avisar(pedido.direccion ? AL_ELEGIR_TIPO[tipo] : `Anotado: ${tipo}. Falta su dirección para que el bot lo reconozca.`);
    } catch (falla) {
      bloquearTarjeta(pedido.id, false);
      avisar(falla.message, true);
    }
    await refrescar();
  };
  return h(
    'div',
    { clase: 'elegir-tipo', role: 'group', 'aria-label': `Tipo de cliente de ${nombreDe(pedido)}` },
    h('span', {}, '¿Qué cliente es?'),
    ...Object.keys(AL_ELEGIR_TIPO).map((tipo) => boton(ETIQUETAS.tipoCliente[tipo], 'boton boton-chico', () => void elegir(tipo))),
  );
}

/**
 * Lo que hace falta para decidir, nada más: quién, qué, cuánto, para cuándo y lo que escribió. El resto (pago, historial,
 * cancelar) queda plegado en "Más datos". Así caben varios pedidos en la pantalla del celular.
 */
export function tarjetaPorConfirmar(pedido) {
  const confirmable = sePuedeConfirmar(pedido);
  const faltas = [!pedido.comuna && 'la comuna', !pedido.direccion && 'la dirección'].filter(Boolean);
  // "Falta el precio" ya se ve junto al total: no se repite en "Revisar".
  const observaciones = pedido.observaciones.split(' | ').filter((o) => o && !/^falta el precio/i.test(o));
  const casilla = seConfirmaJuntoAOtros(pedido)
    ? h(
        'label',
        { clase: 'elegir-pedido' },
        h('input', {
          type: 'checkbox',
          'aria-label': `Elegir el pedido de ${nombreDe(pedido)}`,
          checked: elegidos.has(pedido.id),
          onchange: (evento) => {
            if (evento.currentTarget.checked) elegidos.add(pedido.id);
            else elegidos.delete(pedido.id);
            pintarSeleccion();
          },
        }),
      )
    : null;
  // Sin dirección, lo primero es completarla: confirmado así, el repartidor no sabe adónde ir (D179).
  const sinDireccion = confirmable && !pedido.direccion;
  const acciones = !confirmable
    ? [boton('Completar precio', 'boton boton-principal', () => abrirEditor(pedido))]
    : [
        ...(sinDireccion ? [boton('Completar', 'boton boton-principal', () => abrirEditor(pedido))] : []),
        boton(
          sinDireccion || pedido.estado === 'Fuera_de_zona' ? 'Confirmar igual' : 'Confirmar',
          sinDireccion ? 'boton' : 'boton boton-principal',
          () => void confirmarPedidos([pedido]),
        ),
        ...(sinDireccion ? [] : [boton('Cambiar', 'boton', () => abrirEditor(pedido))]),
      ];

  return filaDePedido(pedido, {
    casilla,
    insignia: pedido.estado === 'Fuera_de_zona' ? h('span', { clase: 'insignia rojo' }, 'Fuera de zona') : null,
    lugar: [pedido.comuna, cuando(pedido.creadoEn)],
    pie: faltas.length > 0 ? h('p', { clase: 'compacta-falta' }, `Falta ${faltas.join(' y ')}.`) : null,
    observaciones,
    pregunta: preguntaDeTipo(pedido),
    acciones: [...acciones, botonDeEscribir(pedido)],
    otrasAcciones: [boton('Cancelar pedido', 'boton boton-peligro', () => cancelarPedido(pedido))],
  });
}

/** Lo que hay que mirar antes de confirmar va destacado; en uno ya confirmado queda como nota, sin pedir atención. */
function notasDelPedido(pedido, observaciones) {
  if (observaciones.length === 0) return null;
  if (!esPorConfirmar(pedido)) return h('p', { clase: 'compacta-nota ancho-entero' }, `Nota: ${observaciones.join(' ')}`);
  return h(
    'div',
    { clase: 'revision ancho-entero' },
    h('b', {}, 'Revisar'),
    h(
      'ul',
      {},
      observaciones.map((o) => h('li', {}, o)),
    ),
  );
}

/**
 * La fila de un pedido (D205), igual en todas las listas: quién y dónde, qué y cuánto, y lo que se puede hacer. En el
 * computador va en tres columnas; en el teléfono, una bajo la otra. El resto queda plegado en "Más datos".
 */
function filaDePedido(pedido, { casilla = null, insignia, lugar, pie, observaciones, pregunta = null, acciones, otrasAcciones }) {
  return h(
    'article',
    { clase: `tarjeta compacta${elegidos.has(pedido.id) ? ' elegida' : ''}`, id: `pedido-${pedido.id}` },
    h(
      'div',
      { clase: 'compacta-cabecera' },
      casilla,
      h(
        'div',
        { clase: 'compacta-titulo' },
        h('strong', { clase: pedido.nombre ? null : 'nuevo' }, pedido.nombre || 'Sin nombre'),
        h('span', { clase: 'suave' }, lugar.filter(Boolean).join(' · ')),
      ),
      insignia,
    ),
    h(
      'div',
      { clase: 'compacta-que' },
      h(
        'div',
        { clase: 'compacta-pedido' },
        h('b', {}, bidonesEnCorto(pedido)),
        pedido.total === null ? h('span', { clase: 'falta' }, 'falta el precio') : h('b', {}, pesos.format(pedido.total)),
      ),
      h(
        'p',
        { clase: 'compacta-entrega' },
        `Entrega: ${fechaLarga(pedido.fechaConfirmada ?? pedido.fechaEntrega)}${pedido.fechaConfirmada ? '' : ' (propuesta)'}`,
      ),
      pie,
    ),
    pedido.mensajeCliente
      ? h('blockquote', { clase: 'cita ancho-entero' }, h('small', {}, 'Escribió'), h('div', {}, pedido.mensajeCliente))
      : null,
    notasDelPedido(pedido, observaciones),
    pregunta,
    acciones.length > 0 ? h('div', { clase: 'acciones' }, ...acciones) : null,
    h(
      'details',
      { clase: 'mas-del-pedido ancho-entero' },
      h('summary', {}, 'Más datos'),
      h(
        'div',
        { clase: 'mas-del-pedido-contenido' },
        h('div', { clase: 'cliente' }, enlaceWhatsApp(pedido.telefono), h('span', { clase: 'id' }, pedido.id)),
        listaDeLineas(pedido),
        datosDelPedido(pedido),
        bloqueDeEntrega(pedido.id, pedido.fotoEntregaEn),
        otrasAcciones.length > 0 ? h('div', { clase: 'acciones' }, ...otrasAcciones) : null,
        historialDe(pedido),
      ),
    ),
  );
}

/** La barra de abajo aparece cuando hay dos o más pedidos que se pueden confirmar. */
export function pintarSeleccion() {
  const confirmables = pedidosALaVista.filter(seConfirmaJuntoAOtros);
  for (const id of [...elegidos]) if (!confirmables.some((pedido) => pedido.id === id)) elegidos.delete(id);
  const cantidad = elegidos.size;
  const barra = $('barra-seleccion');
  barra.hidden = estado.vista !== 'pedidos' || confirmables.length < 2;
  document.body.classList.toggle('con-seleccion', !barra.hidden);
  $('elegir-todos').checked = cantidad > 0 && cantidad === confirmables.length;
  $('elegir-todos').indeterminate = cantidad > 0 && cantidad < confirmables.length;
  $('texto-elegir-todos').textContent = `Elegir los ${confirmables.length}`;
  $('confirmar-elegidos').disabled = cantidad === 0;
  $('confirmar-elegidos').textContent = cantidad === 0 ? 'Confirmar' : cantidad === 1 ? 'Confirmar 1' : `Confirmar ${cantidad}`;
  for (const pedido of confirmables) {
    const tarjeta = document.querySelector(`[id="pedido-${pedido.id}"]`);
    if (!tarjeta) continue;
    tarjeta.classList.toggle('elegida', elegidos.has(pedido.id));
    const casilla = tarjeta.querySelector('.elegir-pedido input');
    if (casilla) casilla.checked = elegidos.has(pedido.id);
  }
}

export function elegirTodos(marcar) {
  elegidos.clear();
  if (marcar) for (const pedido of pedidosALaVista.filter(seConfirmaJuntoAOtros)) elegidos.add(pedido.id);
  pintarSeleccion();
}

/**
 * Confirma uno o varios, de a uno (cada uno con su versión: si alguien lo cambió, ese no se confirma). Después ofrece
 * "Deshacer" por unos segundos, por si se confirmó el que no era.
 */
export async function confirmarPedidos(pedidos) {
  const lista = pedidos.filter(sePuedeConfirmar);
  if (lista.length === 0) return;
  $('confirmar-elegidos').disabled = true;
  for (const pedido of lista) bloquearTarjeta(pedido.id, true);
  const hechos = [];
  let fallos = 0;
  let ultimoError = '';
  for (const pedido of lista) {
    try {
      const { pedido: confirmado } = await api(`/api/pedidos/${encodeURIComponent(pedido.id)}/estado`, {
        estado: 'Confirmado',
        ...versionDe(pedido),
      });
      hechos.push({ antes: pedido, despues: confirmado });
    } catch (falla) {
      fallos += 1;
      ultimoError = falla.message;
      bloquearTarjeta(pedido.id, false);
      if (falla.sesionVencida) break;
    }
  }
  for (const { antes } of hechos) elegidos.delete(antes.id);
  if (hechos.length === 0) {
    avisar(ultimoError || 'No se pudo confirmar.', true);
  } else {
    const texto = hechos.length === 1 ? `Confirmaste el pedido de ${nombreDe(hechos[0].antes)}.` : `Confirmaste ${hechos.length} pedidos.`;
    const problema = fallos > 0 ? ` ${fallos} no se ${fallos === 1 ? 'pudo' : 'pudieron'} confirmar: ${ultimoError}` : '';
    const [unico] = hechos;
    // El bot le dijo "te confirmamos por aquí" (D183): con uno solo, se ofrece abrir su chat con la confirmación escrita.
    const avisarle =
      hechos.length === 1
        ? accionDeAvisar(unico.despues.telefono, mensajesPara(datosParaAvisar(unico.despues), ['confirmar']).sugeridos[0]?.texto)
        : null;
    avisar(
      texto + problema,
      fallos > 0,
      [avisarle, { texto: 'Deshacer', alHacerClic: () => void deshacerConfirmacion(hechos) }].filter(Boolean),
    );
  }
  await refrescar();
  // Si nada cambió (todo falló), la lista no se vuelve a dibujar: la barra se repinta aquí para no quedar apagada.
  pintarSeleccion();
}

/** Vuelve cada pedido a "por confirmar", con la fecha que tenía antes. Si alguien ya lo tocó, ese no se deshace. */
export async function deshacerConfirmacion(hechos) {
  let fallos = 0;
  let ultimoError = '';
  for (const { antes, despues } of hechos) {
    try {
      await api(`/api/pedidos/${encodeURIComponent(despues.id)}/estado`, {
        estado: antes.estado, // "por confirmar" o "fuera de zona", como estaba
        ...(antes.fechaConfirmada && { fechaConfirmada: antes.fechaConfirmada }),
        ...versionDe(despues),
      });
    } catch (falla) {
      fallos += 1;
      ultimoError = falla.message;
    }
  }
  if (fallos === 0)
    avisar(
      hechos.length === 1
        ? 'Listo: el pedido volvió a "por confirmar".'
        : `Listo: los ${hechos.length} pedidos volvieron a "por confirmar".`,
    );
  else avisar(`${fallos} no se ${fallos === 1 ? 'pudo' : 'pudieron'} deshacer: ${ultimoError}`, true);
  await refrescar();
}

export function tarjetaDePedido(pedido) {
  if (esPorConfirmar(pedido)) return tarjetaPorConfirmar(pedido);
  const insignia = ESTADOS[pedido.estado] ?? { texto: pedido.estado, color: '' };
  // Las tres primeras son las del momento (entregar, pasar a otro día); lo que casi no se usa queda en "Más datos".
  const acciones = accionesDe(pedido);
  return filaDePedido(pedido, {
    insignia: h('span', { clase: `insignia ${insignia.color}` }, insignia.texto),
    lugar: [pedido.direccion, pedido.comuna],
    pie: h('p', { clase: 'compacta-entrega' }, `Pago: ${textoDelPago(pedido)}`),
    observaciones: pedido.observaciones.split(' | ').filter(Boolean),
    acciones: acciones.slice(0, 3),
    otrasAcciones: acciones.slice(3),
  });
}

export function pintarPedidos(pedidos, diasRecientes) {
  const lista = $('lista-pedidos');
  pedidosALaVista = pedidos;
  $('frase-pedidos').textContent = fraseDePedidos({
    cantidad: pedidos.length,
    grupo: estado.grupo,
    fecha: estado.fecha,
    buscar: estado.buscar,
    dias: diasRecientes ?? null,
  });
  // D135: "Cerrados" y "Todos" sin un día elegido muestran solo lo cambiado en los últimos días; se dice para que nadie
  // crea que lo más viejo se perdió.
  const nota = diasRecientes
    ? h(
        'p',
        { clase: 'vacio' },
        `Se muestran los pedidos cambiados en los últimos ${diasRecientes} días. Para uno más antiguo, elige su día de entrega o búscalo.`,
      )
    : null;
  if (pedidos.length === 0) {
    const vacio = estado.buscar
      ? 'No encontré pedidos con ese texto.'
      : estado.fecha
        ? 'No hay pedidos para ese día.'
        : diasRecientes
          ? `No hay pedidos de este grupo cambiados en los últimos ${diasRecientes} días. Para uno más antiguo, elige su día de entrega o búscalo.`
          : VACIO_DE_PEDIDOS[estado.grupo];
    lista.replaceChildren(h('p', { clase: 'vacio' }, vacio));
  } else {
    lista.replaceChildren(...pedidos.map(tarjetaDePedido), ...(nota ? [nota] : []));
  }
  pintarSeleccion();
}

export async function cargarPedidos() {
  const turno = ++estado.turnoDeCarga;
  const consulta = new URLSearchParams({ grupo: estado.grupo });
  if (estado.fecha) consulta.set('fecha', estado.fecha);
  // Lo que se busca (un nombre, un teléfono) va en el cuerpo, no en la dirección: las direcciones quedan en los registros.
  const { pedidos, diasRecientes } = estado.buscar
    ? await api('/api/pedidos/buscar', { texto: estado.buscar })
    : await api(`/api/pedidos?${consulta}`);
  if (turno !== estado.turnoDeCarga) return; // llegó otra carga más nueva mientras esta esperaba
  // Si no cambió nada no se vuelve a dibujar: así no se pierde el foco ni lo que la persona dejó desplegado.
  const firma = JSON.stringify([estado.grupo, estado.fecha, estado.buscar, pedidos, diasRecientes]);
  if (firma === estado.firmas.pedidos) return;
  estado.firmas.pedidos = firma;
  pintarPedidos(pedidos, diasRecientes);
}

export function bloquearTarjeta(idDePedido, bloqueada) {
  for (const b of document.querySelectorAll(`[id="pedido-${idDePedido}"] .acciones button, [id="parada-${idDePedido}"] .acciones button`))
    b.disabled = bloqueada;
}

export const versionDe = (pedido) => (Number.isInteger(pedido.actualizadoEn) ? { actualizadoEn: pedido.actualizadoEn } : {});
