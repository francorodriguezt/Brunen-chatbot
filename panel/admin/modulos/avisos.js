/** Avisos. Parte de la pantalla de administración (D139). */

import { $, AVISOS, AVISOS_URGENTES, boton, estado, h } from '/admin/modulos/comun.js';
import { cuando, enlaceWhatsApp } from '/admin/modulos/formatos.js';
import { recargarVistaActual, refrescar } from '/admin/modulos/hoy.js';
import { accionesDeRespuesta } from '/admin/modulos/mensajes.js';
import { ErrorApi, api, avisar, fallarPorSesion } from '/admin/modulos/servidor.js';
import { activarVista, limpiarBusqueda, pintarFiltros } from '/admin/modulos/vistas.js';

// ---- Avisos ----

export function tarjetaDeAviso(aviso) {
  const [texto, color] = AVISOS[aviso.tipo] ?? [aviso.tipo, ''];
  const respuestas = accionesDeRespuesta(aviso);
  return h(
    'article',
    { clase: `tarjeta${AVISOS_URGENTES.has(aviso.tipo) ? ' urgente' : ''}`, id: `aviso-${aviso.id}` },
    h(
      'div',
      { clase: 'tarjeta-cabecera' },
      h('span', { clase: `insignia ${color}` }, texto),
      h('span', { clase: 'hora' }, cuando(aviso.creadoEn)),
    ),
    aviso.nombre || aviso.telefono
      ? h(
          'div',
          { clase: 'cliente' },
          aviso.nombre ? h('strong', {}, aviso.nombre) : null,
          aviso.telefono ? enlaceWhatsApp(aviso.telefono) : null,
        )
      : null,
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
      ? h(
          'div',
          { clase: 'acciones' },
          respuestas,
          boton('Marcar resuelto', respuestas.length > 0 ? 'boton' : 'boton boton-principal', (evento) =>
            resolverAviso(aviso, evento.currentTarget),
          ),
        )
      : h(
          'p',
          { clase: 'suave' },
          ['Resuelto', aviso.resueltoPor ? `por ${aviso.resueltoPor}` : '', cuando(aviso.resueltoEn)].filter(Boolean).join(' · '),
        ),
    aviso.estado === 'abierto'
      ? null
      : h(
          'div',
          { clase: 'acciones' },
          boton('Reabrir', 'boton', (evento) => void reabrirAviso(aviso, evento.currentTarget)),
        ),
  );
}

/**
 * La foto del comprobante (D132). Se pide solo al tocar el botón, con la sesión de administrador, y se muestra desde
 * la memoria del navegador. Las fotos ya abiertas se recuerdan por aviso para que no desaparezcan cuando la lista se
 * vuelve a pintar con novedades; nada se guarda en el teléfono.
 */
export const fotosAbiertas = new Map(); // id del aviso → { url, mime }

export function bloqueDeComprobante(aviso) {
  if (!aviso.comprobanteHasta || aviso.comprobanteHasta * 1000 <= Date.now()) return null;
  const caja = h('div', { clase: 'comprobante' });
  const pintar = ({ url, mime }) => {
    if (mime === 'application/pdf') {
      caja.replaceChildren(h('a', { href: url, download: `comprobante-${aviso.id}.pdf`, clase: 'boton boton-chico' }, 'Descargar el PDF'));
    } else {
      caja.replaceChildren(h('img', { src: url, alt: 'Comprobante que mandó el cliente', clase: 'foto-comprobante', loading: 'lazy' }));
    }
  };
  const abierta = fotosAbiertas.get(aviso.id);
  if (abierta) pintar(abierta);
  else {
    const hasta = new Date(aviso.comprobanteHasta * 1000).toLocaleDateString('es-CL', {
      day: 'numeric',
      month: 'long',
      timeZone: 'America/Santiago',
    });
    caja.replaceChildren(
      boton('Ver comprobante', 'boton boton-chico', async (evento) => {
        const elBoton = evento.currentTarget;
        elBoton.disabled = true;
        try {
          const foto = await pedirComprobante(aviso.id);
          fotosAbiertas.set(aviso.id, foto);
          pintar(foto);
        } catch (falla) {
          elBoton.disabled = false;
          avisar(falla.message, true);
        }
      }),
      h('small', { clase: 'suave' }, ` Se borra sola el ${hasta}.`),
    );
  }
  return caja;
}

export async function pedirComprobante(id) {
  let respuesta;
  try {
    respuesta = await fetch(`/admin/api/avisos/${encodeURIComponent(id)}/comprobante`, {
      headers: { 'x-panel': '1' },
      cache: 'no-store',
      redirect: 'manual',
    });
  } catch {
    throw new ErrorApi('Sin conexión con el panel. Revisa tu internet.', 0);
  }
  if (respuesta.type === 'opaqueredirect' || respuesta.status === 401) fallarPorSesion();
  if (!respuesta.ok) {
    let datos = null;
    try {
      datos = await respuesta.json();
    } catch {
      /* no era JSON */
    }
    throw new ErrorApi(datos?.error ?? 'No se pudo abrir la foto.', respuesta.status);
  }
  const mime = (respuesta.headers.get('content-type') ?? '').split(';')[0];
  return { url: URL.createObjectURL(await respuesta.blob()), mime };
}

export function pintarAvisos(avisos) {
  const lista = $('lista-avisos');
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
