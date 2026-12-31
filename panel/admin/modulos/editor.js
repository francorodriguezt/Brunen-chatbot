/** Editar un pedido, anotar uno nuevo y su borrador (D73). Parte de la pantalla de administración (D139). */

import { textoDeCambio } from '/admin/avisar-cliente.js';
import { accionDeAvisar, datosParaAvisar } from '/admin/modulos/avisar.js';
import { $, CAMPOS_DE_PAGO, ESTADOS_DE_PAGO_A_MANO, ETIQUETAS, MAX_LINEAS, TIPOS_BIDON, boton, estado, h } from '/admin/modulos/comun.js';
import { hoyEnSantiago, loQueFaltaParaConfirmar, pesos, precioSugerido, soloDigitos, totalDe } from '/admin/modulos/formatos.js';
import { refrescar } from '/admin/modulos/hoy.js';
import { revisarFechaDelEditor } from '/admin/modulos/opciones.js';
import { nombreDe, versionDe } from '/admin/modulos/por-confirmar.js';
import { api, avisar } from '/admin/modulos/servidor.js';

let pedidoEnEdicion = null;
let anotandoNuevo = false; // el mismo formulario sirve para cambiar un pedido y para anotar uno nuevo
let condicionesDelCliente = null; // su tipo y su precio por bidón según su ficha (D215), del teléfono reconocido

/** Al cerrar el editor: ya no hay un pedido en edición ni uno nuevo a medias. */
export function olvidarEdicion() {
  pedidoEnEdicion = null;
  anotandoNuevo = false;
  condicionesDelCliente = null;
}

// ---- Editar un pedido ----

export function filaDeLinea(linea = { tipo: '20L', cantidad: 1, precioUnitario: null }) {
  const fila = h(
    'div',
    { clase: 'linea-editable' },
    h(
      'label',
      {},
      'Cantidad',
      h('input', {
        type: 'number',
        name: 'cantidad',
        min: 1,
        max: 999,
        step: 1,
        inputmode: 'numeric',
        value: linea.cantidad,
        required: true,
      }),
    ),
    h(
      'label',
      {},
      'Bidón',
      h(
        'select',
        { name: 'tipo' },
        TIPOS_BIDON.map(([valor, texto]) => h('option', { value: valor, selected: valor === linea.tipo }, texto)),
      ),
    ),
    h(
      'div',
      { clase: 'campo-precio' },
      h(
        'label',
        {},
        'Precio c/u ($)',
        h('input', {
          type: 'number',
          name: 'precio',
          min: 0,
          max: 1000000,
          step: 1,
          inputmode: 'numeric',
          value: linea.precioUnitario ?? '',
          placeholder: 'sin precio',
        }),
      ),
      // Se llena solo con un toque: la persona decide (D71).
      h('button', {
        type: 'button',
        clase: 'boton boton-chico sugerencia',
        hidden: true,
        onclick: (evento) => {
          fila.querySelector('[name=precio]').value = evento.currentTarget.dataset.precio;
          actualizarTotalDelEditor();
        },
      }),
    ),
    boton('Quitar', 'boton boton-chico', () => {
      fila.remove();
      actualizarTotalDelEditor();
    }),
  );
  return fila;
}

export function leerLineasDelEditor() {
  return [...$('editar-lineas').querySelectorAll('.linea-editable')].map((fila) => {
    const precio = fila.querySelector('[name=precio]').value.trim();
    return {
      tipo: fila.querySelector('[name=tipo]').value,
      cantidad: Number(fila.querySelector('[name=cantidad]').value),
      precioUnitario: precio === '' ? null : Number(precio),
    };
  });
}

export function actualizarTotalDelEditor() {
  const lineas = leerLineasDelEditor();
  const total = totalDe(lineas);
  $('editar-total').textContent = total === null ? 'Total: falta precio' : `Total: ${pesos.format(total)}`;
  $('agregar-linea').disabled = lineas.length >= MAX_LINEAS;
  sugerirPrecios(lineas);
  guardarBorrador(); // agregar o quitar una línea no dispara "input"
  // Antes se ignoraba en silencio: sin precio el pedido queda por confirmar aunque la casilla esté marcada.
  // Tampoco sale confirmado sin dirección: el repartidor recibiría una parada sin saber adónde ir.
  const falta = loQueFaltaParaConfirmar({ total, direccion: $('formulario-editar').elements.direccion.value });
  $('nota-confirmar').textContent = falta ? `(falta ${falta}: quedará por confirmar)` : '';
  $('nota-confirmar').className = falta ? 'falta' : 'suave';
}

/**
 * Precio sugerido en cada línea sin precio (D71, D215): el de la ficha del cliente reconocido (su precio especial o el
 * mayorista) o el de la lista por tramos, con la cantidad total de ese tamaño en el pedido (como cobra el bot: "2 de 20 y
 * 1 de 20" son 3 de 20). La regla está en `precioSugerido`. Si el dueño cambia la hoja PRECIOS, el vigía avisa que esta
 * lista quedó vieja.
 */
export function sugerirPrecios(lineas) {
  const tipoCliente = $('formulario-editar').elements.tipoCliente.value;
  const condiciones = anotandoNuevo ? condicionesDelCliente : null;
  const porTipo = new Map();
  for (const linea of lineas)
    if (Number.isInteger(linea.cantidad) && linea.cantidad > 0) porTipo.set(linea.tipo, (porTipo.get(linea.tipo) ?? 0) + linea.cantidad);
  const filas = [...$('editar-lineas').querySelectorAll('.linea-editable')];
  filas.forEach((fila, i) => {
    const sugerencia = fila.querySelector('.sugerencia');
    const linea = lineas[i];
    const sugerido =
      linea && linea.precioUnitario === null
        ? precioSugerido({
            tipo: linea.tipo,
            cantidad: porTipo.get(linea.tipo) ?? 0,
            tipoCliente,
            condiciones,
            tabla: estado.opciones.precios,
          })
        : null;
    sugerencia.hidden = sugerido === null;
    if (sugerido !== null) {
      sugerencia.dataset.precio = String(sugerido.precio);
      sugerencia.textContent = `${sugerido.etiqueta}: ${pesos.format(sugerido.precio)}`;
      sugerencia.setAttribute('aria-label', `Usar ${sugerido.explicacion}, ${pesos.format(sugerido.precio)} cada uno`);
    }
  });
}

/** Lo plegado se resume en una línea, para ver de un vistazo qué quedó elegido sin abrirlo. */
export function resumirMasDatos() {
  const campos = $('formulario-editar').elements;
  const envases = Number(campos.envases.value || 0);
  const partes = [
    ETIQUETAS.formaPago[campos.formaPago.value] ?? campos.formaPago.value,
    ETIQUETAS.estadoPago[campos.estadoPago.value],
    campos.documento.value ? ETIQUETAS.documento[campos.documento.value] : null,
    envases > 0 ? `${envases} ${envases === 1 ? 'vacío extra' : 'vacíos extra'}` : null,
    campos.notas.value.trim() ? 'con notas' : null,
  ].filter(Boolean);
  $('resumen-mas-datos').textContent = partes.length > 0 ? `· ${partes.join(' · ')}` : '';
  $('campo-numero').hidden = campos.documento.value === '';
  sugerirPrecios(leerLineasDelEditor()); // cambiar el tipo de cliente cambia si se sugiere
  guardarBorrador();
}

// ---- Borrador del pedido nuevo (D73): si la operadora sale a WhatsApp, cierra sin querer o el teléfono recarga la página ----
// Vive en sessionStorage: dura mientras la pestaña esté abierta y no queda guardado en el teléfono con datos de clientes.
export const CLAVE_BORRADOR = 'brunen-borrador-pedido';
export const VIGENCIA_BORRADOR_MS = 12 * 3600 * 1000;
export const CAMPOS_DEL_BORRADOR = [
  'telefono',
  'nombre',
  'fecha',
  'comuna',
  'direccion',
  'notas',
  'envases',
  'tipoCliente',
  'formaPago',
  'estadoPago',
  'documento',
  'numeroDocumento',
];

export function guardarBorrador() {
  if (!anotandoNuevo) return;
  const campos = $('formulario-editar').elements;
  const borrador = {
    en: Date.now(),
    texto: $('texto-pegado').value,
    campos: Object.fromEntries(CAMPOS_DEL_BORRADOR.map((nombre) => [nombre, campos[nombre].value])),
    confirmar: campos.confirmar.checked,
    lineas: leerLineasDelEditor(),
  };
  try {
    sessionStorage.setItem(CLAVE_BORRADOR, JSON.stringify(borrador));
  } catch {
    /* sin almacenamiento no hay borrador: el formulario funciona igual */
  }
}

export function borrarBorrador() {
  try {
    sessionStorage.removeItem(CLAVE_BORRADOR);
  } catch {
    /* nada que borrar */
  }
}

/** El borrador que vale la pena retomar: reciente y con algo escrito más allá de lo que trae un formulario vacío. */
export function leerBorrador() {
  let borrador;
  try {
    borrador = JSON.parse(sessionStorage.getItem(CLAVE_BORRADOR) ?? 'null');
  } catch {
    return null;
  }
  if (!borrador || typeof borrador !== 'object' || Date.now() - Number(borrador.en) > VIGENCIA_BORRADOR_MS) return null;
  const c = borrador.campos ?? {};
  const escribioAlgo = Boolean(String(borrador.texto ?? '').trim() || c.telefono || c.nombre || c.direccion || c.notas);
  return escribioAlgo ? borrador : null;
}

export function retomarBorrador(borrador) {
  const campos = $('formulario-editar').elements;
  $('texto-pegado').value = String(borrador.texto ?? '');
  for (const nombre of CAMPOS_DEL_BORRADOR)
    if (typeof borrador.campos?.[nombre] === 'string') campos[nombre].value = borrador.campos[nombre];
  campos.confirmar.checked = borrador.confirmar !== false;
  const lineas = Array.isArray(borrador.lineas) ? borrador.lineas.slice(0, MAX_LINEAS) : [];
  if (lineas.length > 0)
    $('editar-lineas').replaceChildren(
      ...lineas.map((l) => filaDeLinea({ tipo: l.tipo, cantidad: l.cantidad, precioUnitario: l.precioUnitario ?? null })),
    );
}

export function empezarDeNuevo() {
  borrarBorrador();
  abrirNuevoPedido({ sinBorrador: true });
}

export function mostrarErrorDelEditor(texto) {
  $('error-editar').textContent = texto;
  $('error-editar').hidden = texto === '';
}

/** Los campos que solo tiene un pedido nuevo (teléfono, nombre, "dejarlo confirmado") se esconden al cambiar uno que ya existe. */
export function prepararFormulario(esNuevo, titulo, textoDelBoton) {
  anotandoNuevo = esNuevo;
  condicionesDelCliente = null;
  for (const campo of document.querySelectorAll('#dialogo-editar .solo-nuevo')) campo.hidden = !esNuevo;
  $('cliente-reconocido').hidden = true;
  $('aviso-borrador').hidden = true;
  $('pista-fecha').hidden = true;
  $('titulo-editar').textContent = titulo;
  $('guardar-editar').textContent = textoDelBoton;
  mostrarErrorDelEditor('');
}

/** "Abonado" y "Por verificar" no se eligen a mano: si el pedido ya está así, el desplegable lo muestra sin ofrecerlo a los demás. */
export function ponerEstadoDePago(select, valor) {
  for (const extra of select.querySelectorAll('option[data-extra]')) extra.remove();
  if (!ESTADOS_DE_PAGO_A_MANO.includes(valor))
    select.append(h('option', { value: valor, 'data-extra': '1' }, ETIQUETAS.estadoPago[valor] ?? valor));
  select.value = valor;
}

export function abrirEditor(pedido) {
  pedidoEnEdicion = pedido;
  prepararFormulario(false, `Cambiar pedido ${pedido.id}`, 'Guardar');
  const formulario = $('formulario-editar');
  formulario.elements.fecha.value = pedido.fechaConfirmada ?? pedido.fechaEntrega;
  formulario.elements.comuna.value = pedido.comuna;
  formulario.elements.direccion.value = pedido.direccion;
  formulario.elements.notas.value = pedido.notasRepartidor;
  formulario.elements.envases.value = pedido.envasesARetirar;
  for (const campo of CAMPOS_DE_PAGO) formulario.elements[campo].value = pedido[campo];
  ponerEstadoDePago(formulario.elements.estadoPago, pedido.estadoPago);
  formulario.elements.numeroDocumento.value = pedido.numeroDocumento;
  $('editar-lineas').replaceChildren(...pedido.lineas.map(filaDeLinea));
  actualizarTotalDelEditor();
  // Al cambiar un pedido lo de pago se toca seguido (marcarlo pagado, la factura): queda abierto.
  $('mas-datos').open = true;
  resumirMasDatos();
  revisarFechaDelEditor();
  $('dialogo-editar').showModal();
}

/** Para los pedidos que no llegan por el bot: una llamada, un audio, una empresa con plan mensual. */
export function abrirNuevoPedido({ sinBorrador = false } = {}) {
  pedidoEnEdicion = null;
  prepararFormulario(true, 'Nuevo pedido', 'Anotar pedido');
  const formulario = $('formulario-editar');
  const borrador = sinBorrador ? null : leerBorrador();
  formulario.reset();
  // La fecha sugerida ya aplica el corte de las 9:00 y salta el domingo, los feriados y los días marcados sin reparto (D166).
  formulario.elements.fecha.value = estado.opciones.fechaSugerida || hoyEnSantiago();
  $('editar-lineas').replaceChildren(filaDeLinea());
  if (borrador) retomarBorrador(borrador);
  $('aviso-borrador').hidden = !borrador;
  actualizarTotalDelEditor();
  $('avisos-pegado').hidden = true;
  $('mas-datos').open = false; // en un pedido nuevo casi nunca se tocan: van plegados
  resumirMasDatos();
  revisarFechaDelEditor();
  if (!$('dialogo-editar').open) $('dialogo-editar').showModal();
  // El camino corto es pegar el mensaje del cliente; quien prefiera escribir, baja al teléfono.
  if (!borrador) $('texto-pegado').focus();
  // El borrador guarda lo escrito, no la ficha: se vuelve a reconocer al cliente para sugerir su precio (D215).
  else void reconocerCliente();
}

/**
 * Pedido rápido (D64): el mensaje pegado llena el formulario. Solo completa lo que encontró y nunca borra lo que la
 * persona ya escribió en el teléfono o el nombre. Los bidones sí se reemplazan: son lo que dice el mensaje.
 */
export async function llenarConMensaje() {
  const texto = $('texto-pegado').value.trim();
  const lista = $('avisos-pegado');
  if (!texto) {
    $('texto-pegado').focus();
    return;
  }
  let leido;
  try {
    leido = await api('/api/pedidos/interpretar', { texto });
  } catch (falla) {
    lista.replaceChildren(h('li', {}, falla.message));
    lista.hidden = false;
    return;
  }
  const formulario = $('formulario-editar');
  const campos = formulario.elements;
  if (leido.telefono && !campos.telefono.value.trim()) campos.telefono.value = leido.telefono.replace(/^56/, '');
  if (leido.nombre && !campos.nombre.value.trim()) campos.nombre.value = leido.nombre;
  if (leido.fecha) {
    campos.fecha.value = leido.fecha;
    revisarFechaDelEditor();
  }
  if (leido.formaPago) campos.formaPago.value = leido.formaPago;
  if (leido.lineas.length > 0) {
    // Sin litros se propone el de 20 L (19 de cada 20 pedidos), y el aviso pide revisarlo.
    $('editar-lineas').replaceChildren(
      ...leido.lineas.map((l) =>
        filaDeLinea({ tipo: l.tipo === 'no_especificado' ? '20L' : l.tipo, cantidad: l.cantidad ?? 1, precioUnitario: null }),
      ),
    );
    actualizarTotalDelEditor();
  }
  // Primero el cliente conocido (su dirección y su comuna); después la comuna que nombró, solo si no hay otra.
  if (leido.telefono) await reconocerCliente();
  const avisos = [...leido.avisos];
  const comunaConocida = campos.comuna.value.trim();
  const direccionConocida = campos.direccion.value.trim();
  if (leido.direccion && !direccionConocida) campos.direccion.value = leido.direccion;
  else if (leido.direccion && !direccionConocida.toLowerCase().includes(leido.direccion.toLowerCase()))
    avisos.push(`Escribió «${leido.direccion}», pero su última dirección es «${direccionConocida}»: confirma dónde se entrega.`);
  else if (!direccionConocida) avisos.push('No encontré la dirección: escríbela.');
  if (leido.comuna && !comunaConocida) campos.comuna.value = leido.comuna;
  else if (leido.comuna && comunaConocida.toLowerCase() !== leido.comuna.toLowerCase()) {
    avisos.push(`Nombró ${leido.comuna}, pero su última dirección es en ${comunaConocida}: confirma dónde se entrega.`);
  }
  actualizarTotalDelEditor(); // la dirección recién llenada cambia lo que falta para confirmar
  resumirMasDatos(); // la forma de pago y las notas se llenaron sin escribirlas
  if (avisos.length === 0) avisos.push('Listo: revisa los datos, completa el precio y guarda.');
  lista.replaceChildren(...avisos.map((aviso) => h('li', {}, aviso)));
  lista.hidden = false;
}

/** Si ese teléfono ya pidió antes, se completan su nombre y su dirección para no escribirlos de nuevo. Es solo una ayuda. */
export async function reconocerCliente() {
  if (!anotandoNuevo) return;
  const formulario = $('formulario-editar');
  const pista = $('cliente-reconocido');
  pista.hidden = true;
  const telefono = formulario.elements.telefono.value.trim();
  // Otro teléfono: la ficha del anterior deja de valer para los precios sugeridos.
  if (condicionesDelCliente) {
    condicionesDelCliente = null;
    sugerirPrecios(leerLineasDelEditor());
  }
  if (soloDigitos(telefono).length < 8) return;
  try {
    const { datos, vaciosPendientes, condiciones } = await api('/api/clientes/anterior', { telefono });
    if (!anotandoNuevo || formulario.elements.telefono.value.trim() !== telefono) return;
    condicionesDelCliente = condiciones ?? null;
    // Los vacíos que debe de antes se retiran en esta entrega (D108): se llenan solos y la persona puede cambiarlos.
    if (vaciosPendientes > 0 && Number(formulario.elements.envases.value || 0) === 0) formulario.elements.envases.value = vaciosPendientes;
    const completados = datos
      ? [
          ['nombre', datos.nombre],
          ['direccion', datos.direccion],
          ['comuna', datos.comuna],
          ['notas', datos.notasRepartidor],
        ].filter(([campo, valor]) => valor && formulario.elements[campo].value.trim() === '')
      : [];
    for (const [campo, valor] of completados) formulario.elements[campo].value = valor;
    // El tipo de cliente decide qué precio se sugiere (D71, D215): un minimarket no paga el de hogar. Manda el de su ficha
    // (D104) y, sin ficha, el de su último pedido.
    const tipo = condiciones?.tipoCliente || datos?.tipoCliente;
    if (tipo && formulario.elements.tipoCliente.value === '') formulario.elements.tipoCliente.value = tipo;
    actualizarTotalDelEditor();
    resumirMasDatos();
    if (!datos) return;
    pista.textContent =
      completados.length > 0
        ? `Ya pidió antes: completé sus datos con los del pedido ${datos.idPedido}. Revísalos.`
        : `Ya pidió antes (pedido ${datos.idPedido}).`;
    pista.hidden = false;
  } catch {
    /* sin la ayuda, la persona escribe los datos */
  }
}

/** Devuelve el problema en palabras, o '' si está bien. El servidor valida lo mismo: esto solo ahorra una ida y vuelta. */
export function problemaDeLaEdicion(fecha, lineas, envases) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return 'Elige la fecha de entrega.';
  if (!Number.isInteger(envases) || envases < 0 || envases > 999)
    return 'Los envases por retirar deben ser un número entero (0 si no hay).';
  if (lineas.length === 0) return 'El pedido necesita al menos un producto.';
  for (const linea of lineas) {
    if (!Number.isInteger(linea.cantidad) || linea.cantidad < 1 || linea.cantidad > 999)
      return 'La cantidad debe ser un número entero entre 1 y 999.';
    const precio = linea.precioUnitario;
    if (precio !== null && (!Number.isInteger(precio) || precio < 0 || precio > 1_000_000))
      return 'El precio debe ser un número entero de pesos.';
  }
  return '';
}

/** Solo se manda lo que cambió: así el historial dice qué se tocó de verdad. */
export function cambiosDeLaEdicion(pedido, formulario, lineas) {
  const cambios = {};
  const fecha = formulario.elements.fecha.value;
  if (fecha !== (pedido.fechaConfirmada ?? pedido.fechaEntrega)) cambios.fechaConfirmada = fecha;
  for (const [campo, clave] of [
    ['comuna', 'comuna'],
    ['direccion', 'direccion'],
    ['notas', 'notasRepartidor'],
  ]) {
    const valor = formulario.elements[campo].value.trim();
    if (valor !== pedido[clave]) cambios[clave] = valor;
  }
  const envases = Number(formulario.elements.envases.value || 0);
  if (envases !== pedido.envasesARetirar) cambios.envasesARetirar = envases;
  for (const campo of [...CAMPOS_DE_PAGO, 'numeroDocumento']) {
    const valor = formulario.elements[campo].value.trim();
    if (valor !== pedido[campo]) cambios[campo] = valor;
  }
  const originales = pedido.lineas.map(({ tipo, cantidad, precioUnitario }) => ({ tipo, cantidad, precioUnitario }));
  if (JSON.stringify(lineas) !== JSON.stringify(originales)) cambios.lineas = lineas;
  return cambios;
}

export async function guardarNuevoPedido(formulario, lineas) {
  const campo = (nombre) => formulario.elements[nombre].value.trim();
  const cuerpo = {
    telefono: campo('telefono'),
    nombre: campo('nombre'),
    comuna: campo('comuna'),
    direccion: campo('direccion'),
    fecha: formulario.elements.fecha.value,
    lineas,
    notasRepartidor: campo('notas'),
    envasesARetirar: Number(formulario.elements.envases.value || 0),
    // Sin dirección queda por confirmar; ahí la tarjeta dice qué falta y una persona decide.
    confirmar: formulario.elements.confirmar.checked && campo('direccion') !== '',
    ...Object.fromEntries([...CAMPOS_DE_PAGO, 'numeroDocumento'].map((nombre) => [nombre, campo(nombre)])),
  };
  $('guardar-editar').disabled = true;
  try {
    const { pedido } = await api('/api/pedidos', cuerpo);
    $('dialogo-editar').close();
    const falta = loQueFaltaParaConfirmar({ total: pedido.total, direccion: cuerpo.direccion });
    const motivo = !formulario.elements.confirmar.checked
      ? ''
      : falta
        ? ` porque falta ${falta}`
        : pedido.observaciones.includes('Ya tiene otro pedido') || pedido.observaciones.includes('pedidos para ese día')
          ? ': ese cliente ya tenía otro pedido ese día, revisa si es el mismo'
          : '';
    borrarBorrador();
    avisar(
      pedido.estado === 'Confirmado'
        ? `Pedido de ${nombreDe(pedido)} anotado y confirmado.`
        : `Pedido de ${nombreDe(pedido)} anotado: quedó por confirmar${motivo}.`,
    );
  } catch (falla) {
    mostrarErrorDelEditor(falla.message);
  } finally {
    $('guardar-editar').disabled = false;
  }
  await refrescar();
}

export async function guardarEdicion(evento) {
  evento.preventDefault();
  const formulario = $('formulario-editar');
  const lineas = leerLineasDelEditor();
  const problema = problemaDeLaEdicion(formulario.elements.fecha.value, lineas, Number(formulario.elements.envases.value || 0));
  if (problema) return mostrarErrorDelEditor(problema);
  if (anotandoNuevo) return guardarNuevoPedido(formulario, lineas);
  const pedido = pedidoEnEdicion;
  if (!pedido) return;
  const cambios = cambiosDeLaEdicion(pedido, formulario, lineas);
  if (Object.keys(cambios).length === 0) {
    $('dialogo-editar').close();
    return avisar('No cambiaste nada.');
  }

  $('guardar-editar').disabled = true;
  try {
    const { pedido: guardado } = await api(`/api/pedidos/${encodeURIComponent(pedido.id)}/editar`, { ...cambios, ...versionDe(pedido) });
    $('dialogo-editar').close();
    const yaSePuedeConfirmar =
      pedido.total === null &&
      guardado.total !== null &&
      (guardado.estado === 'Pendiente_Confirmacion' || guardado.estado === 'Fuera_de_zona');
    // Si cambió algo que el cliente nota (el día, los bidones o el total), se ofrece avisarle (D99).
    const antes = datosParaAvisar(pedido);
    const accion = accionDeAvisar(guardado.telefono, textoDeCambio({ nombre: guardado.nombre, antes, despues: datosParaAvisar(guardado) }));
    avisar(yaSePuedeConfirmar ? 'Guardado. Ya puedes confirmar el pedido.' : 'Cambios guardados.', false, accion);
  } catch (falla) {
    mostrarErrorDelEditor(falla.message);
    if (falla.codigo === 409) $('dialogo-editar').close(); // otra persona lo cambió: se recarga con lo último
  } finally {
    $('guardar-editar').disabled = false;
  }
  await refrescar();
}
