/**
 * Fotos del panel: el comprobante de un aviso (D132) y la entrega de un pedido (D199). Parte de la pantalla de
 * administración (D139).
 *
 * Se piden solo al tocar el botón, con la sesión de administrador, y se muestran desde la memoria del navegador. Las ya
 * abiertas se recuerdan para que no desaparezcan cuando la lista se vuelve a pintar; nada se guarda en el teléfono.
 */

import { boton, h } from '/admin/modulos/comun.js';
import { ErrorApi, avisar, fallarPorSesion } from '/admin/modulos/servidor.js';

const abiertas = new Map(); // ruta de la foto → { url, mime }

async function pedirFoto(ruta) {
  let respuesta;
  try {
    respuesta = await fetch(`/admin${ruta}`, { headers: { 'x-panel': '1' }, cache: 'no-store', redirect: 'manual' });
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

/** `hasta`: segundos Unix en que se borra sola. Vencida o sin foto, no se muestra nada. */
function bloqueDeFoto({ ruta, hasta, texto, alt, archivo }) {
  if (!hasta || hasta * 1000 <= Date.now()) return null;
  const caja = h('div', { clase: 'comprobante' });
  const pintar = ({ url, mime }) =>
    caja.replaceChildren(
      mime === 'application/pdf'
        ? h('a', { href: url, download: `${archivo}.pdf`, clase: 'boton boton-chico' }, 'Descargar el PDF')
        : h('img', { src: url, alt, clase: 'foto-comprobante', loading: 'lazy' }),
    );
  const abierta = abiertas.get(ruta);
  if (abierta) {
    pintar(abierta);
    return caja;
  }
  const seBorra = new Date(hasta * 1000).toLocaleDateString('es-CL', { day: 'numeric', month: 'long', timeZone: 'America/Santiago' });
  caja.replaceChildren(
    boton(texto, 'boton boton-chico', async (evento) => {
      const elBoton = evento.currentTarget;
      elBoton.disabled = true;
      try {
        const foto = await pedirFoto(ruta);
        abiertas.set(ruta, foto);
        pintar(foto);
      } catch (falla) {
        elBoton.disabled = false;
        avisar(falla.message, true);
      }
    }),
    h('small', { clase: 'suave' }, ` Se borra sola el ${seBorra}.`),
  );
  return caja;
}

export const bloqueDeComprobante = (aviso) =>
  bloqueDeFoto({
    ruta: `/api/avisos/${encodeURIComponent(aviso.id)}/comprobante`,
    hasta: aviso.comprobanteHasta,
    texto: 'Ver comprobante',
    alt: 'Comprobante que mandó el cliente',
    archivo: `comprobante-${aviso.id}`,
  });

/** Los mismos 30 días que en `src/fotosEntrega.ts`; una prueba comprueba que no se separen. */
export const DIAS_DE_LA_FOTO = 30;
export const bloqueDeEntrega = (idPedido, fotoEn) =>
  bloqueDeFoto({
    // La hora va en la dirección para que una foto cambiada no muestre la anterior.
    ruta: `/api/pedidos/${encodeURIComponent(idPedido)}/foto?v=${fotoEn}`,
    hasta: fotoEn ? fotoEn + DIAS_DE_LA_FOTO * 86_400 : null,
    texto: 'Ver la foto de la entrega',
    alt: 'Foto que dejó el repartidor al entregar',
    archivo: `entrega-${idPedido}`,
  });
