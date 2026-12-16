/**
 * La página del link de seguimiento (D163). El código viene después de "#", así que no viaja en la dirección: se manda en
 * el cuerpo de la consulta. Se actualiza sola cada minuto mientras está a la vista.
 */

const CADA_MS = 60_000;

const dia = new Intl.DateTimeFormat('es-CL', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const hora = new Intl.DateTimeFormat('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Santiago' });
const fechaLarga = (fecha) => dia.format(new Date(`${fecha}T12:00:00Z`)).replace(',', '');
const reloj = (segundos) => hora.format(new Date(segundos * 1000));

/** Qué decir para cada estado. `paso`: 0 confirmado, 1 en reparto, 2 en camino, 3 entregado; null sin pasos. */
export function vistaDelPedido(pedido) {
  switch (pedido?.tipo) {
    case 'por_confirmar':
      return {
        titulo: 'Estamos revisando tu pedido',
        detalle: `Es para el ${fechaLarga(pedido.fecha)}. Te confirmamos por WhatsApp.`,
        paso: null,
      };
    case 'agendado':
      return { titulo: 'Tu pedido está confirmado', detalle: `Llega el ${fechaLarga(pedido.fecha)}.`, paso: 0 };
    case 'en_reparto':
      if (pedido.antes === null)
        return { titulo: 'Tu pedido va en el reparto de hoy', detalle: 'Si algo cambia, te avisamos por WhatsApp.', paso: 1 };
      if (pedido.antes > 0)
        return {
          titulo: pedido.antes === 1 ? 'Queda 1 entrega antes de la tuya' : `Quedan ${pedido.antes} entregas antes de la tuya`,
          detalle: 'Tu pedido va en el reparto de hoy.',
          paso: 1,
        };
      return {
        titulo: 'Eres la próxima entrega',
        detalle: pedido.ventana
          ? `Llegaría entre las ${reloj(pedido.ventana.desde)} y las ${reloj(pedido.ventana.hasta)}, aprox. Deja tus bidones vacíos a mano.`
          : 'Deja tus bidones vacíos a mano.',
        // Sin una hora estimada no se sabe si el repartidor ya salió hacia allá: no se afirma.
        paso: pedido.ventana ? 2 : 1,
      };
    case 'no_se_pudo':
      return { titulo: 'Hoy no pudimos entregarte', detalle: 'Te escribimos por WhatsApp para coordinar un nuevo día.', paso: null };
    case 'entregado':
      return {
        titulo: 'Tu pedido ya se entregó',
        detalle: 'Si no lo recibiste, escríbenos por WhatsApp y lo revisamos de inmediato.',
        paso: 3,
      };
    default:
      return {
        titulo: 'Este enlace ya no está disponible',
        detalle: 'Sirve hasta el día de la entrega. Para saber de tu pedido, escríbenos por WhatsApp.',
        paso: null,
      };
  }
}

function mostrar({ titulo, detalle, paso }) {
  // Solo se escribe lo que cambió: un lector de pantalla no repite lo mismo cada minuto.
  for (const [id, texto] of Object.entries({ titulo, detalle })) {
    const lugar = document.getElementById(id);
    if (lugar.textContent !== texto) lugar.textContent = texto;
  }
  const pasos = document.getElementById('pasos');
  pasos.hidden = paso === null;
  [...pasos.children].forEach((li, i) => {
    li.className = paso === null || i > paso ? '' : i === paso ? 'actual' : 'hecho';
    if (i === paso) li.setAttribute('aria-current', 'step');
    else li.removeAttribute('aria-current');
  });
}

/** true si hay que seguir preguntando: un pedido entregado o un enlace vencido ya no cambia. */
async function actualizar() {
  const pie = document.getElementById('actualizado');
  try {
    const respuesta = await fetch('/api/seguir', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token: location.hash.slice(1) }),
    });
    if (!respuesta.ok && respuesta.status !== 404) throw new Error(String(respuesta.status));
    const { pedido } = respuesta.ok ? await respuesta.json() : { pedido: null };
    mostrar(vistaDelPedido(pedido));
    const sigue = pedido !== null && pedido.tipo !== 'entregado';
    pie.textContent = sigue ? `Actualizado a las ${reloj(Date.now() / 1000)}. Se actualiza solo.` : '';
    return sigue;
  } catch {
    if (document.getElementById('pasos').hidden) mostrar({ titulo: 'No pudimos cargar tu pedido', detalle: '', paso: null });
    pie.textContent = 'Sin conexión: lo intentamos de nuevo en un minuto.';
    return true;
  }
}

function iniciar() {
  let sigue = true;
  let pidiendo = false;
  const pedir = async () => {
    if (!sigue || pidiendo || document.hidden) return;
    pidiendo = true;
    sigue = await actualizar();
    pidiendo = false;
  };
  void pedir();
  setInterval(() => void pedir(), CADA_MS);
  document.addEventListener('visibilitychange', () => void pedir());
  addEventListener('hashchange', () => {
    sigue = true;
    void pedir();
  });
}

if (typeof document !== 'undefined') iniciar();
