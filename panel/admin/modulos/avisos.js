/** Avisos. Parte de la pantalla de administración (D139). */

import { $, AVISOS, AVISOS_URGENTES, boton, estado, h } from '/admin/modulos/comun.js';
import { cuando, enlaceWhatsApp } from '/admin/modulos/formatos.js';
import { bloqueDeComprobante } from '/admin/modulos/fotos.js';
import { recargarVistaActual, refrescar } from '/admin/modulos/hoy.js';
import { accionesDeRespuesta } from '/admin/modulos/mensajes.js';
import { api, avisar } from '/admin/modulos/servidor.js';
import { activarVista, limpiarBusqueda, pintarFiltros } from '/admin/modulos/vistas.js';

// ---- Avisos ----

export function tarjetaDeAviso(aviso) {
  const [texto, color] = AVISOS[aviso.tipo] ?? [aviso.tipo, ''];
  const respuestas = accionesDeRespuesta(aviso);
  return h(
    'article',
    { clase: `tarjeta aviso${AVISOS_URGENTES.has(aviso.tipo) ? ' urgente' : ''}`, id: `aviso-${aviso.id}` },
    h(
      'div',
      { clase: 'aviso-quien' },
      h('span', { clase: `insignia ${color}` }, texto),
      aviso.nombre ? h('strong', {}, aviso.nombre) : null,
      aviso.telefono ? enlaceWhatsApp(aviso.telefono) : null,
      h('span', { clase: 'hora' }, cuando(aviso.creadoEn)),
    ),
    h(
      'div',
      { clase: 'aviso-que' },
      h('p', { clase: 'resumen' }, aviso.resumen),
      aviso.motivos.length > 0
        ? h(
            'ul',
            { clase: 'motivos' },
            aviso.motivos.map((m) => h('li', {}, m)),
          )
        : null,
      aviso.texto
        ? h(
            'blockquote',
            { clase: 'cita' },
            h('small', {}, aviso.tipo === 'incidencia' ? 'El repartidor escribió' : 'El cliente escribió'),
            h('div', {}, aviso.texto),
          )
        : null,
      aviso.idPedido
        ? h(
            'p',
            { clase: 'suave' },
            'Pedido ',
            h('span', { clase: 'id' }, aviso.idPedido),
            ' ',
            boton('Ver pedido', 'boton boton-chico', () => verPedido(aviso.idPedido)),
          )
        : null,
      bloqueDeComprobante(aviso),
      aviso.estado === 'abierto'
        ? null
        : h(
            'p',
            { clase: 'suave' },
            ['Resuelto', aviso.resueltoPor ? `por ${aviso.resueltoPor}` : '', cuando(aviso.resueltoEn)].filter(Boolean).join(' · '),
          ),
    ),
    h(
      'div',
      { clase: 'acciones' },
      ...(aviso.estado === 'abierto'
        ? [
            ...respuestas,
            boton('Marcar resuelto', respuestas.length > 0 ? 'boton' : 'boton boton-principal', (evento) =>
              resolverAviso(aviso, evento.currentTarget),
            ),
          ]
        : [boton('Reabrir', 'boton', (evento) => void reabrirAviso(aviso, evento.currentTarget))]),
    ),
  );
}

/** Bajo el título: cuántos hay y si alguno es urgente. */
function fraseDeAvisos(avisos) {
  if (estado.estadoDeAvisos !== 'abierto') return 'Los que ya se atendieron. Uno resuelto por error se puede reabrir.';
  if (avisos.length === 0) return 'Nada esperando a una persona.';
  const urgentes = avisos.filter((a) => AVISOS_URGENTES.has(a.tipo)).length;
  const abiertos = `${avisos.length} ${avisos.length === 1 ? 'abierto' : 'abiertos'}`;
  return urgentes > 0
    ? `${abiertos}, ${urgentes} ${urgentes === 1 ? 'urgente' : 'urgentes'} con borde rojo.`
    : `${abiertos}, ninguno urgente.`;
}

export function pintarAvisos(avisos) {
  const lista = $('lista-avisos');
  $('frase-avisos').textContent = fraseDeAvisos(avisos);
  const vacio =
    estado.estadoDeAvisos === 'abierto'
      ? 'No hay avisos abiertos. Aquí aparecen reclamos, facturas, comprobantes y lo que el bot no entiende.'
      : 'Todavía no hay avisos resueltos.';
  if (avisos.length === 0) lista.replaceChildren(h('p', { clase: 'vacio' }, vacio));
  else lista.replaceChildren(...avisos.map(tarjetaDeAviso));
}

/**
 * Si ningún teléfono del equipo recibe los avisos urgentes, la pestaña Avisos lo dice (D131): sin eso parecería que un
 * reclamo "ya le llegó a alguien". Se pregunta una vez por carga de la página (y otra al activar o desactivar los avisos),
 * no en cada sondeo. Si la consulta falla, no se muestra nada: es una ayuda, no un error.
 */
let equipoConAvisos = null;

/** Que la pestaña Avisos vuelva a preguntar cuántas personas reciben avisos en el teléfono. */
export function olvidarEquipoConAvisos() {
  equipoConAvisos = null;
}
export async function pintarNotaDeUrgentes() {
  try {
    if (equipoConAvisos === null) equipoConAvisos = (await api('/api/push')).equipoConAvisos ?? null;
  } catch {
    return;
  }
  $('nota-urgentes').hidden = equipoConAvisos !== 0;
}

export async function cargarAvisos() {
  const turno = ++estado.turnoDeCarga;
  void pintarNotaDeUrgentes();
  const { avisos } = await api(`/api/avisos?estado=${estado.estadoDeAvisos}`);
  if (turno !== estado.turnoDeCarga) return;
  const firma = JSON.stringify([estado.estadoDeAvisos, avisos]);
  if (firma === estado.firmas.avisos) return;
  estado.firmas.avisos = firma;
  pintarAvisos(avisos);
}

export async function resolverAviso(aviso, elementoBoton) {
  elementoBoton.disabled = true;
  try {
    await api(`/api/avisos/${aviso.id}/resolver`, {});
    avisar('Aviso resuelto.', false, { texto: 'Deshacer', alHacerClic: () => void reabrirAviso(aviso) });
  } catch (falla) {
    elementoBoton.disabled = false; // igual que con los pedidos: si nada cambia, el botón no se vuelve a dibujar
    avisar(falla.message, true);
  }
  await refrescar();
}

/** "Deshacer" o "Reabrir": el aviso vuelve a la bandeja de abiertos. */
export async function reabrirAviso(aviso, elementoBoton) {
  if (elementoBoton) elementoBoton.disabled = true;
  try {
    await api(`/api/avisos/${aviso.id}/reabrir`, {});
    avisar('Aviso reabierto: está en Abiertos.');
  } catch (falla) {
    if (elementoBoton) elementoBoton.disabled = false;
    avisar(falla.message, true);
  }
  await refrescar();
}

/** Desde un aviso se salta a su pedido: se muestran todos y se lo marca un momento. */
export async function verPedido(idDePedido) {
  estado.grupo = 'todos';
  estado.fecha = '';
  limpiarBusqueda();
  $('filtro-fecha').value = '';
  pintarFiltros();
  await activarVista('pedidos');
  const buscarTarjeta = () => document.querySelector(`[id="pedido-${idDePedido}"]`);
  let tarjeta = buscarTarjeta();
  if (!tarjeta) {
    // "Todos" muestra solo lo cambiado hace poco (D135): uno más antiguo se encuentra con el buscador, por su número.
    estado.buscar = idDePedido;
    $('buscar-pedidos').value = idDePedido;
    await recargarVistaActual();
    tarjeta = buscarTarjeta();
  }
  if (!tarjeta) return avisar('No encontré ese pedido.', true);
  tarjeta.scrollIntoView({ block: 'center', behavior: 'smooth' });
  tarjeta.classList.add('destacada');
  setTimeout(() => tarjeta.classList.remove('destacada'), 2500);
}
