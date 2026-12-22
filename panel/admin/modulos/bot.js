/**
 * La pantalla "Bot" (D157): cómo está el bot y qué contestó (o habría contestado) en cada mensaje, para marcarlo bien o mal.
 * Con eso se decide, con números, cuándo abrirlo a todos los clientes. Parte de la pantalla de administración (D139).
 */

import { $, boton, estado, h } from '/admin/modulos/comun.js';
import { cuando, formatoHora, telefonoLegible } from '/admin/modulos/formatos.js';
import { olvidarBotDeHoy, plural } from '/admin/modulos/hoy.js';
import { api, avisar } from '/admin/modulos/servidor.js';

const LATIDO_VIEJO_MS = 20 * 60 * 1000; // el mismo umbral que usa el servidor para avisar (latido.ts)

export const VER = [
  ['sin_revisar', 'Sin revisar'],
  ['mal', 'Mal atendidos'],
  ['todos', 'Todos'],
];

const ENTENDIO = {
  pedido: 'un pedido',
  repetir_pedido: 'lo de siempre',
  pregunta: 'una pregunta',
  pago: 'un pago',
  reclamo: 'un reclamo',
  factura: 'una factura',
  proveedor: 'un proveedor',
  envases: 'algo de los envases',
  cambio: 'un cambio o una cancelación',
  saludo: 'un saludo',
  cancelar: 'una cancelación',
  datos_cliente: 'los datos del cliente',
  edificio: 'el edificio o el departamento',
};

/** "Entendió un pedido.", con la IA si la usó. Lo que no entendió se dice derecho. */
function queEntendio({ intencion, conIa }) {
  const frase = intencion === 'desconocido' ? 'No lo entendió: lo dejó para una persona.' : `Entendió ${ENTENDIO[intencion] ?? intencion}.`;
  return conIa ? `${frase} Usó la IA.` : frase;
}

let ver = 'sin_revisar';
let mensajes = [];
let hayMas = false;
let resumen = null;
let latido = null;
let pausa = null;

/** Cómo está el bot, en una línea. Sirve para esta pantalla y para la fila de Hoy. `pausa`: la que se puso desde aquí (D206). */
export function frasesDelBot(latido, ahoraMs = Date.now(), pausa = null) {
  if (pausa)
    return {
      texto: 'El bot está en pausa',
      detalle: `No contesta ni anota pedidos desde ${cuando(pausa.en)} (${pausa.quien})`,
      tono: 'urgente',
    };
  if (!latido) return { texto: 'El bot todavía no da señales', detalle: 'Aparece unos minutos después de publicarlo', tono: 'tranquila' };
  if (ahoraMs - latido.en * 1000 > LATIDO_VIEJO_MS) {
    return {
      texto: `El bot no da señales desde ${cuando(latido.en)}`,
      detalle: 'Contesten desde WhatsApp y avisen a Franco',
      tono: 'urgente',
    };
  }
  if (!latido.encendido) return { texto: 'El bot está apagado', detalle: 'No contesta ni anota pedidos', tono: 'con-algo' };
  const modos = {
    todos: 'El bot contesta a todos los clientes',
    copiloto: 'El bot lee y anota, sin contestarles a los clientes',
    lista: `El bot contesta solo a ${plural(latido.numeros ?? 0, 'número de prueba', 'números de prueba')}`,
  };
  return { texto: modos[latido.modo] ?? modos.lista, detalle: null, tono: 'tranquila' };
}

/** "27 de 30 bien (90 %)", o null si nadie ha revisado nada. */
export function aciertoDelBot({ bien, mal }) {
  const revisados = bien + mal;
  return revisados === 0 ? null : `${bien} de ${revisados} bien (${Math.round((bien / revisados) * 100)} %)`;
}

/** Se detiene o se enciende al instante: el siguiente mensaje ya lo respeta. */
async function cambiarPausa(pausado) {
  try {
    ({ pausa } = await api('/api/bot/pausa', { pausado }));
  } catch (falla) {
    avisar(falla.message, true);
    return;
  }
  olvidarBotDeHoy();
  pintarEstado();
  avisar(pausado ? 'El bot quedó en pausa: contesten ustedes desde WhatsApp.' : 'El bot volvió a contestar.', false, {
    texto: 'Deshacer',
    alHacerClic: () => void cambiarPausa(!pausado),
  });
}

function pintarEstado() {
  const { texto, detalle, tono } = frasesDelBot(latido, Date.now(), pausa);
  $('estado-bot').className = `estado-bot ${tono}`;
  $('estado-bot').replaceChildren(
    h('strong', {}, `${texto}.`),
    ' ',
    detalle ? `${detalle}.` : latido ? `Última señal a las ${formatoHora.format(new Date(latido.en * 1000))}.` : '',
  );
  const elBoton = $('pausar-bot');
  elBoton.textContent = pausa ? 'Volver a encender el bot' : 'Pausar el bot';
  elBoton.classList.toggle('boton-principal', Boolean(pausa));
  elBoton.hidden = false;
}

/** Devuelve si quedó guardado. */
async function calificar(mensaje, veredicto, nota = '') {
  const antes = mensaje.veredicto;
  try {
    await api(`/api/bot/${mensaje.id}/calificar`, { veredicto, nota });
  } catch (falla) {
    avisar(falla.message, true);
    return false;
  }
  if (resumen) {
    if (antes) resumen[antes] -= 1;
    if (veredicto) resumen[veredicto] += 1;
  }
  mensaje.veredicto = veredicto;
  mensaje.nota = nota;
  pintar();
  return true;
}

function notaDeLoMalo(mensaje) {
  const campo = h('input', {
    type: 'text',
    maxlength: '300',
    value: mensaje.nota,
    placeholder: 'Por ejemplo: eran de 12 litros',
    id: `nota-bot-${mensaje.id}`,
  });
  return h(
    'form',
    {
      clase: 'nota-bot',
      onsubmit: (evento) => {
        evento.preventDefault();
        void calificar(mensaje, 'mal', campo.value.trim()).then((guardado) => guardado && avisar('Anotado.'));
      },
    },
    h('label', { for: `nota-bot-${mensaje.id}` }, '¿Qué debió pasar? (opcional)'),
    h('div', { clase: 'nota-bot-campo' }, campo, h('button', { type: 'submit', clase: 'boton boton-chico' }, 'Guardar')),
  );
}

function tarjetaDeMensaje(mensaje) {
  const respuesta =
    mensaje.respuesta === null
      ? h('p', { clase: 'suave' }, mensaje.enviada ? 'El bot no respondió este mensaje.' : 'El bot no le habría respondido.')
      : h(
          'blockquote',
          { clase: `cita respuesta-bot${mensaje.enviada ? '' : ' sin-enviar'}` },
          h('small', {}, mensaje.enviada ? 'El bot respondió' : 'El bot habría respondido (no se envió)'),
          h('div', {}, mensaje.respuesta),
        );
  return h(
    'article',
    { clase: 'tarjeta', id: `mensaje-bot-${mensaje.id}` },
    h(
      'div',
      { clase: 'tarjeta-cabecera' },
      h('strong', {}, mensaje.nombre || telefonoLegible(mensaje.telefono)),
      h('span', { clase: 'hora' }, cuando(mensaje.creadoEn)),
    ),
    h('blockquote', { clase: 'cita' }, h('small', {}, 'El cliente escribió'), h('div', {}, mensaje.texto)),
    respuesta,
    h('p', { clase: 'suave' }, queEntendio(mensaje), mensaje.idPedido ? h('span', { clase: 'id' }, ` ${mensaje.idPedido}`) : null),
    h(
      'div',
      { clase: 'acciones', role: 'group', 'aria-label': '¿Lo atendió bien?' },
      ...[
        ['bien', 'Bien'],
        ['mal', 'Mal'],
      ].map(([valor, texto]) =>
        h(
          'button',
          {
            type: 'button',
            clase: `boton veredicto-${valor}`,
            'aria-pressed': String(mensaje.veredicto === valor),
            // Tocar el que ya está marcado lo deshace.
            onclick: () =>
              void calificar(mensaje, mensaje.veredicto === valor ? '' : valor, mensaje.veredicto === valor ? '' : mensaje.nota),
          },
          texto,
        ),
      ),
    ),
    mensaje.veredicto === 'mal' ? notaDeLoMalo(mensaje) : null,
  );
}

const VACIOS = {
  sin_revisar: 'Nada por revisar. Aquí aparece cada mensaje que el bot lee, con lo que contestó.',
  mal: 'Ningún mensaje marcado como mal atendido.',
  todos: 'Todavía no hay mensajes.',
};

function pintar() {
  const lista = $('lista-bot');
  for (const b of $('filtros-bot').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.ver === ver));
  const acierto = resumen ? aciertoDelBot(resumen) : null;
  $('resumen-bot').textContent = resumen
    ? `En 30 días: ${plural(resumen.mensajes, 'mensaje', 'mensajes')}, ${plural(resumen.pedidos, 'pedido', 'pedidos')}. ${acierto ? `Revisados: ${acierto}.` : 'Nadie ha revisado ninguno todavía.'}`
    : '';
  $('copiar-malos').hidden = !resumen || resumen.mal === 0;
  if (mensajes.length === 0) lista.replaceChildren(h('p', { clase: 'vacio' }, VACIOS[ver]));
  else {
    lista.replaceChildren(
      ...mensajes.map(tarjetaDeMensaje),
      ...(hayMas ? [boton('Ver más antiguos', 'boton', (evento) => void cargarMas(evento.currentTarget))] : []),
    );
  }
}

async function cargarMas(elBoton) {
  elBoton.disabled = true;
  try {
    const pagina = await api(`/api/bot?ver=${ver}&antesDe=${mensajes.at(-1).id}`);
    mensajes = [...mensajes, ...pagina.mensajes];
    hayMas = pagina.hayMas;
    pintar();
  } catch (falla) {
    elBoton.disabled = false;
    avisar(falla.message, true);
  }
}

/** Los marcados mal, sin teléfonos, para pegarlos en el chat con quien arregla el bot (o guardarlos). */
async function copiarMalos() {
  try {
    const { texto, cuantos } = await api('/api/bot/malos');
    await navigator.clipboard.writeText(texto);
    avisar(`${plural(cuantos, 'mensaje copiado', 'mensajes copiados')}, sin teléfonos. Revisa que no lleven nombres ni direcciones.`);
  } catch (falla) {
    avisar(falla?.codigo === undefined ? 'El navegador no dejó copiar.' : falla.message, true);
  }
}

export async function cargarBot() {
  if ($('filtros-bot').childElementCount === 0) {
    $('filtros-bot').append(
      ...VER.map(([clave, texto]) =>
        h(
          'button',
          {
            type: 'button',
            'data-ver': clave,
            'aria-pressed': 'false',
            onclick: () => {
              ver = clave;
              void cargarBot().catch((falla) => avisar(falla.message, true));
            },
          },
          texto,
        ),
      ),
    );
    $('copiar-malos').addEventListener('click', () => void copiarMalos());
    $('pausar-bot').addEventListener('click', () => void cambiarPausa(!pausa));
  }
  const turno = ++estado.turnoDeCarga;
  const datos = await api(`/api/bot?ver=${ver}`);
  if (turno !== estado.turnoDeCarga) return;
  ({ mensajes, hayMas, resumen, latido, pausa = null } = datos);
  pintarEstado();
  pintar();
}
