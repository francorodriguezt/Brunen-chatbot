/** Mensajes listos para el cliente (D183). Parte de la pantalla de administración (D139). */

import { siguienteDiaAbierto } from '/admin/aviso-de-fecha.js';
import { enlaceParaAvisar } from '/admin/avisar-cliente.js';
import { MENSAJES_PARA_EL_REPARTO, mensajesPara, sugeridosDeAviso, sugeridosDePedido } from '/admin/mensajes-listos.js';
import { datosParaAvisar } from '/admin/modulos/avisar.js';
import { resolverAviso } from '/admin/modulos/avisos.js';
import { $, boton, estado, h } from '/admin/modulos/comun.js';
import { fechaLarga, hoyEnSantiago, pesos, soloDigitos } from '/admin/modulos/formatos.js';
import { copiar } from '/admin/modulos/reparto.js';
import { api, avisar } from '/admin/modulos/servidor.js';

/** Lo que los textos pueden necesitar además del pedido. */
const datosDelNegocio = () => ({
  siguiente: fechaLarga(siguienteDiaAbierto(hoyEnSantiago(), estado.opciones.diasSinReparto ?? {})),
  transferencia: estado.opciones.transferencia ?? '',
  cargaInicial: estado.opciones.cargaInicial ?? [],
  comunas: estado.opciones.comunas ?? [],
});

const datosDelPedidoParaEscribir = (pedido) => ({
  ...datosDelNegocio(),
  ...datosParaAvisar(pedido),
  // Con un abono, lo que se le cobra es lo que falta.
  total: pedido.total === null ? '' : pesos.format(Math.max(0, pedido.total - (pedido.montoPagado ?? 0))),
  direccion: [pedido.direccion, pedido.comuna].filter(Boolean).join(', '),
});

const sugeridosDe = (pedido) => sugeridosDePedido({ ...pedido, dia: pedido.fechaConfirmada ?? pedido.fechaEntrega }, hoyEnSantiago());

/** Un enlace y no un botón: el teléfono abre WhatsApp directo, sin que el navegador lo tome por una ventana emergente. */
const enlaceAlChat = (telefono, texto, clase, contenido, alTocar) =>
  h('a', { clase, href: enlaceParaAvisar(telefono, texto), target: '_blank', rel: 'noopener noreferrer', onclick: alTocar }, contenido);

function filaDeMensaje(mensaje, telefono, alAbrir, esSugerido) {
  const chat = enlaceParaAvisar(telefono, mensaje.texto);
  return h(
    'li',
    { clase: 'mensaje-listo' },
    h('strong', {}, mensaje.titulo),
    h('p', { clase: 'mensaje-listo-texto' }, mensaje.texto),
    h(
      'div',
      { clase: 'mensaje-listo-acciones' },
      chat
        ? enlaceAlChat(telefono, mensaje.texto, `boton boton-chico${esSugerido ? ' boton-principal' : ''}`, 'Abrir su chat', () => {
            $('dialogo-mensajes').close();
            alAbrir?.();
          })
        : null,
      boton('Copiar', 'boton boton-chico', () => void copiar(mensaje.texto, `Copiado: «${mensaje.titulo}». Pégalo en el chat.`)),
    ),
  );
}

/**
 * La lista de mensajes para un cliente. Sin teléfono sirve igual: se copian, o se escribe el número y se abre su chat.
 * `alAbrir` corre después de abrir el chat (por ejemplo, para ofrecer cerrar el aviso).
 */
function abrirMensajes({ telefono = '', nombre = '', datos, sugeridos = [], alAbrir = null }) {
  const campo = $('telefono-mensajes');
  const conCliente = soloDigitos(telefono).length >= 8;
  $('titulo-mensajes').textContent = conCliente ? `Escribirle a ${nombre || 'este cliente'}` : 'Mensajes para clientes';
  $('ayuda-mensajes').textContent = conCliente
    ? 'Se abre su chat con el texto escrito: revísalo y envíalo tú.'
    : 'Copia el mensaje y pégalo en el chat, o escribe el teléfono para abrirlo desde aquí.';
  $('campo-telefono-mensajes').hidden = conCliente;
  campo.value = '';
  const pintar = () => {
    // Un número chileno escrito sin el 56 ("9 1234 5678") también sirve.
    const digitos = soloDigitos(conCliente ? telefono : campo.value);
    const destino = /^9\d{8}$/.test(digitos) ? `56${digitos}` : digitos;
    const { sugeridos: primero, grupos } = mensajesPara(datos, sugeridos);
    const lista = (mensajes) =>
      h('ul', { clase: 'mensajes-listos' }, ...mensajes.map((m) => filaDeMensaje(m, destino, alAbrir, primero.includes(m))));
    $('lista-mensajes').replaceChildren(
      ...(primero.length > 0 ? [h('h3', {}, 'Para este caso'), lista(primero)] : []),
      ...grupos.flatMap((g) => [h('h3', {}, g.nombre), lista(g.mensajes)]),
    );
  };
  pintar();
  campo.oninput = pintar;
  $('dialogo-mensajes').showModal();
  $('lista-mensajes').scrollTop = 0;
}

/** Sin un cliente elegido: para copiar un texto a cualquier chat. */
export const abrirMensajesSueltos = () => abrirMensajes({ datos: { nombre: '', ...datosDelNegocio() } });

export const escribirPorPedido = (pedido) =>
  abrirMensajes({
    telefono: pedido.telefono,
    nombre: pedido.nombre,
    datos: datosDelPedidoParaEscribir(pedido),
    sugeridos: sugeridosDe(pedido),
  });

export const escribirAlCliente = ({ telefono, nombre }) => abrirMensajes({ telefono, nombre, datos: { nombre, ...datosDelNegocio() } });

/** El botón que abre la lista, o null si no hay a quién escribirle. */
export const botonDeEscribir = (pedido) => (pedido.telefono ? boton('Escribirle', 'boton', () => escribirPorPedido(pedido)) : null);

const ofrecerCerrar = (aviso) =>
  avisar('Se abrió su chat. ¿Ya quedó resuelto?', false, { texto: 'Marcar resuelto', alHacerClic: () => void resolverAviso(aviso, {}) });

/**
 * En un aviso: el mensaje más probable para esa incidencia, a un toque, y la lista completa por si es otro. Un aviso del sistema
 * no tiene a quién escribirle.
 */
export function accionesDeRespuesta(aviso) {
  if (aviso.tipo === 'incidencia')
    return [boton('Avisar a los que faltan', 'boton boton-principal', () => void avisarPorIncidencia(aviso))];
  if (!aviso.telefono || aviso.tipo === 'error') return [];
  const datos = { nombre: aviso.nombre ?? '', ...datosDelNegocio() };
  const ids = sugeridosDeAviso(aviso);
  const [primero] = mensajesPara(datos, ids).sugeridos;
  const verTodos = async () => {
    let conPedido = datos;
    if (aviso.idPedido) {
      try {
        conPedido = datosDelPedidoParaEscribir((await api(`/api/pedidos/${encodeURIComponent(aviso.idPedido)}`)).pedido);
      } catch {
        /* sin el pedido, los textos hablan de "tu pedido" */
      }
    }
    abrirMensajes({
      telefono: aviso.telefono,
      nombre: aviso.nombre,
      datos: conPedido,
      sugeridos: ids,
      alAbrir: () => ofrecerCerrar(aviso),
    });
  };
  return [
    primero ? enlaceAlChat(aviso.telefono, primero.texto, 'boton boton-principal', primero.titulo, () => ofrecerCerrar(aviso)) : null,
    boton(primero ? 'Otro mensaje' : 'Escribirle', 'boton', () => void verTodos()),
  ].filter(Boolean);
}

/** Desde el aviso del repartidor (D184): los clientes que faltan hoy, con el mensaje que calza con lo que pasó. */
async function avisarPorIncidencia(aviso) {
  try {
    const { reparto } = await api(`/api/reparto?fecha=${hoyEnSantiago()}`);
    if (!reparto.paradas.some((p) => ['Confirmado', 'En_Ruta'].includes(p.estado))) return avisar('Hoy no quedan entregas por avisar.');
    avisarALosQueFaltan(reparto.paradas, /atraso/.test(aviso.resumen) ? 'atraso' : 'no_llegamos');
  } catch (falla) {
    avisar(falla.message, true);
  }
}

/**
 * Avisarles lo mismo a todos los que faltan hoy (el furgón falló, vamos con atraso). WhatsApp no deja mandarlos de una vez: se
 * abre un chat por cliente y cada uno queda marcado al tocarlo, para no perder la cuenta.
 */
export function avisarALosQueFaltan(paradas, mensaje = MENSAJES_PARA_EL_REPARTO[0]) {
  const conTelefono = paradas.filter((p) => ['Confirmado', 'En_Ruta'].includes(p.estado) && soloDigitos(p.telefono).length >= 8);
  const avisados = new Set();
  let elegido = mensaje;
  const negocio = datosDelNegocio();
  const mensajeDe = (parada) => mensajesPara({ nombre: parada.nombre, ...negocio }, [elegido]).sugeridos[0];

  $('titulo-mensajes').textContent = `Avisar a los que faltan (${conTelefono.length})`;
  $('ayuda-mensajes').textContent = 'Elige qué pasó y toca a cada cliente: se abre su chat con el texto escrito.';
  $('campo-telefono-mensajes').hidden = true;
  const pintar = () => {
    const opciones = mensajesPara({ nombre: '', ...negocio }, MENSAJES_PARA_EL_REPARTO).sugeridos;
    $('lista-mensajes').replaceChildren(
      h(
        'div',
        { clase: 'filtros', role: 'group', 'aria-label': 'Qué pasó' },
        ...opciones.map((m) =>
          h(
            'button',
            {
              type: 'button',
              'aria-pressed': String(m.id === elegido),
              onclick: () => {
                elegido = m.id;
                pintar();
              },
            },
            m.titulo,
          ),
        ),
      ),
      h('blockquote', { clase: 'cita' }, mensajeDe({ nombre: '' })?.texto ?? ''),
      h(
        'ul',
        { clase: 'mensajes-listos' },
        ...conTelefono.map((parada) =>
          h(
            'li',
            { clase: `mensaje-listo a-quien${avisados.has(parada.idPedido) ? ' avisado' : ''}` },
            h('span', {}, h('b', {}, `${parada.orden}. ${parada.nombre || 'Sin nombre'}`), ` · ${parada.comuna || 'sin comuna'}`),
            enlaceAlChat(
              parada.telefono,
              mensajeDe(parada)?.texto ?? '',
              `boton boton-chico${avisados.has(parada.idPedido) ? '' : ' boton-principal'}`,
              avisados.has(parada.idPedido) ? 'Avisado, abrir de nuevo' : 'Abrir su chat',
              () => {
                avisados.add(parada.idPedido);
                setTimeout(pintar); // después de que el enlace abra: volver a dibujarlo antes lo cancelaría
              },
            ),
          ),
        ),
      ),
    );
  };
  pintar();
  $('dialogo-mensajes').showModal();
  $('lista-mensajes').scrollTop = 0;
}
