/** Avisar al cliente (D99) y cambiar el estado de un pedido. Parte de la pantalla de administración (D139). */

import { enlaceParaAvisar, textoDeCancelacion } from '/admin/avisar-cliente.js';
import { $, MENSAJE_DE_CAMBIO } from '/admin/modulos/comun.js';
import { fechaLarga, pesos, telefonoLegible } from '/admin/modulos/formatos.js';
import { refrescar } from '/admin/modulos/hoy.js';
import { bidonesEnCorto, bloquearTarjeta, versionDe } from '/admin/modulos/por-confirmar.js';
import { api, avisar } from '/admin/modulos/servidor.js';

// ---- Avisar al cliente (D99): el panel abre su chat con el texto listo y lo envía una persona ----

/** Lo que el cliente reconoce de su pedido, en palabras. */
export function datosParaAvisar(pedido) {
  return {
    nombre: pedido.nombre,
    bidones: pedido.lineas?.length ? bidonesEnCorto(pedido) : '',
    fecha: fechaLarga(pedido.fechaConfirmada ?? pedido.fechaEntrega),
    total: pedido.total === null ? '' : pesos.format(pedido.total),
  };
}

/** El botón "Avisar al cliente" para un aviso o una tarjeta, o null si no hay teléfono o no hay nada que avisar. */
export function accionDeAvisar(telefono, texto) {
  const enlace = enlaceParaAvisar(telefono, texto);
  if (!enlace) return null;
  return { texto: 'Avisar al cliente', alHacerClic: () => window.open(enlace, '_blank', 'noopener,noreferrer') };
}

/** Cambia solo el día de la entrega (D165). */
export async function pasarAlDia(pedido, fecha) {
  bloquearTarjeta(pedido.id, true);
  try {
    await api(`/api/pedidos/${encodeURIComponent(pedido.id)}/editar`, { fechaConfirmada: fecha, ...versionDe(pedido) });
    avisar(`Pasó al ${fechaLarga(fecha)}. Avísale al cliente si cambió el día.`);
  } catch (falla) {
    bloquearTarjeta(pedido.id, false);
    avisar(falla.message, true);
  }
  await refrescar();
}

/** Devuelve true si el servidor aceptó el cambio. */
export async function cambiarEstado(pedido, nuevo, motivo = '') {
  bloquearTarjeta(pedido.id, true); // para que un segundo toque no mande el mismo cambio dos veces
  try {
    // `actualizadoEn` es la versión del pedido que se estaba viendo: si otra persona lo cambió, el servidor rechaza el cambio.
    await api(`/api/pedidos/${encodeURIComponent(pedido.id)}/estado`, { estado: nuevo, ...(motivo && { motivo }), ...versionDe(pedido) });
    avisar(MENSAJE_DE_CAMBIO[nuevo] ?? 'Listo.');
  } catch (falla) {
    bloquearTarjeta(pedido.id, false); // si la lista no cambia, la tarjeta no se vuelve a dibujar y los botones quedarían apagados
    avisar(falla.message, true);
    await refrescar();
    return false;
  }
  await refrescar();
  return true;
}

export async function cancelarPedido(pedido) {
  const respuesta = await pedirConfirmacion({
    titulo: '¿Cancelar este pedido?',
    texto: `${pedido.id} · ${pedido.nombre || telefonoLegible(pedido.telefono)}. Si fue un error, después lo puedes reabrir.`,
    etiqueta: 'Cancelar pedido',
    clase: 'boton-peligro',
    conMotivo: true,
  });
  if (!respuesta || !(await cambiarEstado(pedido, 'Cancelado', respuesta.motivo))) return;
  // El bot no le escribe: se ofrece abrir su chat con el texto listo. El botón también queda en la tarjeta cancelada.
  const accion = accionDeAvisar(pedido.telefono, textoDeCancelacion(datosParaAvisar(pedido)));
  if (accion) avisar(MENSAJE_DE_CAMBIO.Cancelado ?? 'Pedido cancelado.', false, accion);
}

export async function entregarPedido(pedido) {
  const respuesta = await pedirConfirmacion({
    titulo: '¿Marcar como entregado?',
    texto: `${pedido.id} · ${pedido.nombre || telefonoLegible(pedido.telefono)}. Un pedido entregado ya no se puede cambiar.`,
    etiqueta: 'Sí, entregado',
    clase: 'boton-principal',
    conMotivo: false,
  });
  if (respuesta) await cambiarEstado(pedido, 'Entregado');
}

/** Pregunta antes de una acción que no se puede deshacer. Devuelve `{ motivo }` si la persona acepta, o null. */
export function pedirConfirmacion({ titulo, texto, etiqueta, clase, conMotivo }) {
  const dialogo = $('dialogo-accion');
  const formulario = $('formulario-accion');
  $('titulo-accion').textContent = titulo;
  $('texto-accion').textContent = texto;
  $('confirmar-accion').textContent = etiqueta;
  $('confirmar-accion').className = `boton ${clase}`;
  $('campo-motivo').hidden = !conMotivo;
  formulario.elements.motivo.value = '';

  return new Promise((resolver) => {
    const terminar = (resultado) => {
      formulario.removeEventListener('submit', alEnviar);
      $('volver-accion').removeEventListener('click', alVolver);
      dialogo.removeEventListener('close', alVolver);
      if (dialogo.open) dialogo.close();
      resolver(resultado);
    };
    const alEnviar = (evento) => {
      evento.preventDefault();
      terminar({ motivo: formulario.elements.motivo.value.trim() });
    };
    const alVolver = () => terminar(null); // el botón "Volver" o la tecla Esc
    formulario.addEventListener('submit', alEnviar);
    $('volver-accion').addEventListener('click', alVolver);
    dialogo.addEventListener('close', alVolver);
    dialogo.showModal();
  });
}
