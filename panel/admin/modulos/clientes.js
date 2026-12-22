/** Clientes (D53): una ficha por cliente. Parte de la pantalla de administración (D139). */

import { enlaceParaAvisar, textoDeRecordatorio } from '/admin/avisar-cliente.js';
import { crearMapaDeClientes } from '/admin/mapa-clientes.js';
import { pedirConfirmacion } from '/admin/modulos/avisar.js';
import { $, AVISOS, ESPERA_AL_BUSCAR_MS, ESTADOS, ETIQUETAS, NOMBRE_BIDON, boton, h, dejarMarcadoALaVista } from '/admin/modulos/comun.js';
import { cuando, enlaceWhatsApp, fechaCorta, fechaLarga, hoyEnSantiago, pesos, soloDigitos } from '/admin/modulos/formatos.js';
import { recargarVistaActual } from '/admin/modulos/hoy.js';
import { escribirAlCliente } from '/admin/modulos/mensajes.js';
import { api, avisar } from '/admin/modulos/servidor.js';

// ---- Clientes (D53): una ficha por cliente, con sus teléfonos, direcciones y pedidos ----

export let clienteAbierto = null;
export let busquedaDeClientes = '';
export let esperaDeClientes;

export function direccionLegible(direccion) {
  if (!direccion) return 'sin dirección';
  return [direccion.direccion, direccion.comuna].filter(Boolean).join(', ');
}

/**
 * Un cliente en una fila (D205): quién es, su teléfono, dónde recibe y lo que haga falta en esa lista. Tocar la fila abre
 * su ficha; el teléfono abre su chat.
 */
function filaDeCliente({ cliente, etiqueta = null, lugar, dato, acciones = [] }) {
  return h(
    'article',
    { clase: `fila-cliente${acciones.length > 0 ? ' con-acciones' : ''}` },
    h(
      'div',
      { clase: 'cliente-quien' },
      h(
        'button',
        { type: 'button', clase: 'cliente-nombre', onclick: () => void abrirCliente(cliente.id) },
        cliente.nombre || 'Sin nombre',
      ),
      etiqueta,
    ),
    h('div', { clase: 'cliente-telefonos' }, ...(cliente.telefonos.length > 0 ? cliente.telefonos : ['']).map(enlaceWhatsApp)),
    h('span', { clase: 'cliente-lugar' }, lugar),
    h('span', { clase: 'cliente-dato' }, dato),
    acciones.length > 0 ? h('div', { clase: 'acciones' }, ...acciones) : null,
  );
}

const pedidosDe = (cliente) =>
  [
    `${cliente.pedidos} ${cliente.pedidos === 1 ? 'pedido' : 'pedidos'}`,
    cliente.ultimoPedido ? `último ${fechaCorta(cliente.ultimoPedido, hoyEnSantiago())}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

export const tarjetaDeCliente = (cliente) =>
  filaDeCliente({
    cliente,
    etiqueta: cliente.tipoCliente ? h('span', { clase: 'insignia azul' }, ETIQUETAS.tipoCliente[cliente.tipoCliente]) : null,
    lugar: direccionLegible(cliente.direccion),
    dato: pedidosDe(cliente),
  });

// ---- Las partes de Clientes (D205) ----

const PARTES = ['fichas', 'por-pedir', 'comunas', 'sin-pedidos'];
/** Muestra una parte. Las que leen toda la base (les toca pedir, sin pedir, el mapa) se piden al abrirlas, no antes. */
export function mostrarParteDeClientes(parte) {
  for (const p of PARTES) {
    $(`parte-${p}`).hidden = p !== parte;
    $(`ver-${p}`).setAttribute('aria-pressed', String(p === parte));
  }
  dejarMarcadoALaVista($(`ver-${parte}`).parentElement);
  if (parte === 'por-pedir') void cargarPorPedir();
  if (parte === 'sin-pedidos') void cargarSinPedidos();
  if (parte === 'comunas') void abrirMapaDeClientes();
}

let mapaDeClientes = null;
/** Clientes por comuna y en el mapa (D75): se arma la primera vez; tocar una comuna muestra sus fichas. */
function abrirMapaDeClientes() {
  mapaDeClientes ??= crearMapaDeClientes({
    contenedor: $('contenido-por-comuna'),
    api,
    h,
    alElegirComuna: (comuna) => {
      mostrarParteDeClientes('fichas');
      const buscador = $('buscar-clientes');
      buscador.value = comuna;
      buscador.dispatchEvent(new Event('input', { bubbles: true }));
    },
  });
  return mapaDeClientes.abrir();
}

export async function cargarClientes() {
  const { clientes, total } = busquedaDeClientes
    ? await api('/api/clientes/buscar', { texto: busquedaDeClientes })
    : await api('/api/clientes');
  const resumen = $('resumen-clientes');
  // La lista se corta en 50: sin decirlo, parecería que faltan clientes.
  resumen.hidden = !(total > clientes.length);
  resumen.textContent = busquedaDeClientes
    ? `Calzan ${total} fichas y se muestran ${clientes.length}. Escribe algo más preciso para ver las demás.`
    : `Se muestran ${clientes.length} de ${total} fichas: las que pidieron hace menos. Usa el buscador para las demás.`;
  const lista = $('lista-clientes');
  if (clientes.length === 0)
    lista.replaceChildren(
      h(
        'p',
        { clase: 'vacio' },
        busquedaDeClientes ? 'No encontré clientes con ese texto.' : 'Todavía no hay clientes. Aparecen solos con los pedidos.',
      ),
    );
  else lista.replaceChildren(...clientes.map(tarjetaDeCliente));
}

/**
 * "Escribirle" (D112): abre su chat en WhatsApp con un recordatorio listo. El bot no escribe solo (un mensaje más y, fuera de
 * las 24 horas, una plantilla pagada): la persona lo revisa y lo envía desde la app del negocio, sin costo.
 */
export function escribirleA(cliente) {
  const enlace = enlaceParaAvisar(cliente.telefonos[0], textoDeRecordatorio({ nombre: cliente.nombre }));
  return enlace ? boton('Escribirle', 'boton boton-principal', () => window.open(enlace, '_blank', 'noopener,noreferrer')) : null;
}

/** A quién le toca pedir (D58). Se carga al abrir esa parte: lee todos los pedidos, así que no va con cada recarga. */
export async function cargarPorPedir() {
  const lista = $('lista-por-pedir');
  lista.replaceChildren(h('p', { clase: 'suave' }, 'Revisando los pedidos…'));
  try {
    const { clientes, inactivos } = await api('/api/clientes/por-pedir');
    const nota =
      inactivos > 0
        ? h(
            'p',
            { clase: 'suave' },
            `Además, ${inactivos} ${inactivos === 1 ? 'cliente frecuente lleva' : 'clientes frecuentes llevan'} más de 4 meses sin pedir.`,
          )
        : null;
    if (clientes.length === 0) {
      lista.replaceChildren(...[h('p', { clase: 'vacio' }, 'Nadie está atrasado según su ritmo de pedidos.'), nota].filter(Boolean));
      return;
    }
    lista.replaceChildren(
      ...clientes.map((c) =>
        filaDeCliente({
          cliente: c,
          etiqueta: h('span', { clase: 'insignia ambar' }, `${c.diasSinPedir} días sin pedir`),
          lugar: `Suele pedir cada ${c.cadaDias} días`,
          dato: `Último: ${fechaCorta(c.ultimo, hoyEnSantiago())}`,
          acciones: [escribirleA(c)].filter(Boolean),
        }),
      ),
      ...(nota ? [nota] : []),
    );
  } catch (falla) {
    lista.replaceChildren(h('p', { clase: 'vacio' }, 'No se pudo revisar ahora. Intenta de nuevo en un rato.'));
  }
}

/**
 * Las fichas que llevan más de 2 años sin pedir (D190). Se carga al abrir esa parte. Solo muestra: borrar es "Borrar
 * sus datos" dentro de cada ficha, y lo decide una persona.
 */
export async function cargarSinPedidos() {
  const lista = $('lista-sin-pedidos');
  lista.replaceChildren(h('p', { clase: 'suave' }, 'Buscando…'));
  try {
    const { clientes, total } = await api('/api/clientes/sin-pedidos');
    if (clientes.length === 0) {
      lista.replaceChildren(h('p', { clase: 'vacio' }, 'Ninguna ficha lleva más de 2 años sin pedir.'));
      return;
    }
    const nota =
      total > clientes.length
        ? h('p', { clase: 'suave' }, `Son ${total}: se muestran las ${clientes.length} que llevan más tiempo sin pedir.`)
        : null;
    lista.replaceChildren(...[nota, ...clientes.map(tarjetaDeCliente)].filter(Boolean));
  } catch {
    lista.replaceChildren(h('p', { clase: 'vacio' }, 'No se pudo revisar ahora. Intenta de nuevo en un rato.'));
  }
}

export function alBuscarClientes(evento) {
  clearTimeout(esperaDeClientes);
  const texto = evento.currentTarget.value.trim();
  esperaDeClientes = setTimeout(() => {
    busquedaDeClientes = texto.length >= 2 ? texto : '';
    void recargarVistaActual();
  }, ESPERA_AL_BUSCAR_MS);
}

/** El historial de atención (D145): lo último que pasó con el cliente y no era un pedido normal. Solo el resumen de cada caso. */
function seccionDeAtencion(atencion) {
  const casos = atencion.map((aviso) => {
    const [texto, color] = AVISOS[aviso.tipo] ?? [aviso.tipo, ''];
    return h(
      'li',
      {},
      `${cuando(aviso.creadoEn)} · `,
      h('span', { clase: `insignia ${color}` }, texto),
      ` ${aviso.resumen} `,
      h('span', { clase: 'suave' }, aviso.estado === 'abierto' ? '· abierto' : '· resuelto'),
    );
  });
  return [
    h('h3', {}, `Atención reciente (${atencion.length})`),
    casos.length > 0
      ? h('ul', { clase: 'historial-lista' }, casos)
      : h('p', { clase: 'suave' }, 'Sin reclamos, facturas ni comprobantes recientes.'),
  ];
}

export function fichaDelCliente(cliente, pedidos, fijo, atencion = []) {
  const direcciones = cliente.direcciones.map((d, i) =>
    h(
      'li',
      {},
      direccionLegible(d),
      d.notasRepartidor ? ` · ${d.notasRepartidor}` : '',
      h('span', { clase: 'suave' }, ` · ${d.usos} ${d.usos === 1 ? 'pedido' : 'pedidos'}${i === 0 ? ' · la vigente' : ''}`),
    ),
  );
  const ultimos = pedidos.map((p) => {
    const insignia = ESTADOS[p.estado] ?? { texto: p.estado, color: '' };
    const bidones = p.lineas.map((l) => `${l.cantidad} × ${NOMBRE_BIDON[l.tipo] ?? l.tipo}`).join(', ');
    return h(
      'li',
      {},
      fechaLarga(p.fechaConfirmada ?? p.fechaEntrega),
      ' · ',
      bidones,
      p.total !== null ? ` · ${pesos.format(p.total)}` : '',
      ' ',
      h('span', { clase: `insignia ${insignia.color}` }, insignia.texto),
    );
  });
  const campoTelefono = h('input', {
    type: 'tel',
    inputmode: 'tel',
    placeholder: '9 1234 5678',
    'aria-label': 'Otro teléfono de este cliente',
    maxlength: 20,
    autocomplete: 'off',
  });
  const campoUnir = h('input', {
    type: 'tel',
    inputmode: 'tel',
    placeholder: 'Teléfono del otro cliente',
    'aria-label': 'Teléfono de la otra ficha, para unirla con esta',
    maxlength: 20,
    autocomplete: 'off',
  });
  return h(
    'div',
    { clase: 'ficha' },
    h('h3', {}, 'Teléfonos'),
    h('div', { clase: 'cliente' }, ...cliente.telefonos.map(enlaceWhatsApp)),
    cliente.telefonos.length > 0
      ? h(
          'div',
          { clase: 'fila-ficha' },
          boton('Escribirle', 'boton boton-chico', () => escribirAlCliente({ telefono: cliente.telefonos[0], nombre: cliente.nombre })),
        )
      : null,
    h(
      'div',
      { clase: 'fila-ficha' },
      campoTelefono,
      boton('Agregar teléfono', 'boton boton-chico', () => void agregarTelefono(cliente, campoTelefono.value)),
    ),
    h('h3', {}, 'Direcciones'),
    direcciones.length > 0 ? h('ul', { clase: 'historial-lista' }, direcciones) : h('p', { clase: 'suave' }, 'Sin direcciones todavía.'),
    h('h3', {}, `Pedidos (${cliente.pedidos})`),
    ultimos.length > 0 ? h('ul', { clase: 'historial-lista' }, ultimos) : h('p', { clase: 'suave' }, 'Sin pedidos.'),
    ...seccionDeAtencion(atencion),
    ...seccionDePedidoFijo(cliente, fijo),
    h('h3', {}, 'Unir con otro cliente'),
    h(
      'p',
      { clase: 'suave' },
      'Si este cliente aparece dos veces (por ejemplo, pidió desde otro teléfono), escribe un teléfono de la otra ficha: todo pasa a esta.',
    ),
    h(
      'div',
      { clase: 'fila-ficha' },
      campoUnir,
      boton('Unir', 'boton boton-chico', () => void unirClientes(cliente, campoUnir.value)),
    ),
    h('h3', {}, 'Si el cliente pide sus datos'),
    h(
      'p',
      { clase: 'suave' },
      'Descarga todo lo que guardamos de esta persona, para entregárselo. Antes de mandarlo, confirma que quien lo pide es el cliente.',
    ),
    h(
      'div',
      { clase: 'fila-ficha' },
      h('a', { clase: 'boton boton-chico', href: `/admin/api/clientes/${cliente.id}/datos.csv`, download: '' }, 'Descargar sus datos'),
    ),
    h('h3', {}, 'Borrar los datos de este cliente'),
    h(
      'p',
      { clase: 'suave' },
      'Solo si el cliente lo pide. Se borran su nombre, teléfonos, direcciones, notas, su pedido fijo y lo que escribió por WhatsApp. Sus pedidos quedan sin datos personales, para la contabilidad.',
    ),
    h(
      'div',
      { clase: 'fila-ficha' },
      boton('Borrar sus datos', 'boton boton-chico boton-peligro', () => void olvidarCliente(cliente)),
    ),
  );
}

/** Borrar los datos de un cliente que lo pide (D87). Después dice qué falta hacer a mano: lo arma el servidor. */
export async function olvidarCliente(cliente) {
  const confirmado = await pedirConfirmacion({
    titulo: 'Borrar los datos del cliente',
    texto: `Se borran el nombre, los teléfonos, las direcciones y las notas de ${cliente.nombre || 'este cliente'}, su pedido fijo y lo que escribió por WhatsApp. Sus pedidos quedan sin datos personales, para la contabilidad. No se puede deshacer.`,
    etiqueta: 'Borrar sus datos',
    clase: 'boton-peligro',
    conMotivo: false,
  });
  if (!confirmado) return;
  let resultado;
  try {
    resultado = await api(`/api/clientes/${cliente.id}/olvidar`, { confirmar: true });
  } catch (falla) {
    return errorDeCliente(falla.message);
  }
  $('dialogo-cliente').close();
  await recargarVistaActual();
  const hecho = `Listo: ${resultado.pedidos} ${resultado.pedidos === 1 ? 'pedido quedó' : 'pedidos quedaron'} sin datos personales.`;
  await pedirConfirmacion({
    titulo: 'Datos borrados',
    texto: [hecho, '', 'Falta hacer a mano:', ...resultado.aMano.map((tarea) => `• ${tarea}`), '', resultado.seBorraSolo].join('\n'),
    etiqueta: 'Entendido',
    clase: 'boton-principal',
    conMotivo: false,
  });
}

/**
 * Pedido fijo (D59): "10 de 20 L cada 7 días, el próximo el lunes". El sistema crea el pedido dos días antes de la
 * entrega, pendiente de confirmar y sin precio: lo confirma una persona.
 */
export function seccionDePedidoFijo(cliente, fijo) {
  const linea = fijo?.lineas?.[0];
  const tipo = h(
    'select',
    { 'aria-label': 'Tamaño' },
    ...['20L', '12L', '10L'].map((t) => h('option', { value: t, selected: (linea?.tipo ?? '20L') === t }, NOMBRE_BIDON[t] ?? t)),
  );
  const cantidad = h('input', {
    type: 'number',
    min: 1,
    max: 200,
    value: linea?.cantidad ?? 1,
    'aria-label': 'Cantidad de bidones',
    clase: 'campo-corto',
  });
  const cada = h('input', {
    type: 'number',
    min: 1,
    max: 60,
    value: fijo?.cadaDias ?? 7,
    'aria-label': 'Cada cuántos días',
    clase: 'campo-corto',
  });
  const proxima = h('input', { type: 'date', value: fijo?.proximaFecha ?? '', 'aria-label': 'Próxima entrega' });
  const activo = h('input', { type: 'checkbox', checked: fijo ? fijo.activo : true });
  const notas = h('input', {
    type: 'text',
    maxlength: 200,
    value: fijo?.notas ?? '',
    placeholder: 'Notas (opcional)',
    'aria-label': 'Notas del pedido fijo',
  });
  const guardar = () =>
    void guardarFijo(cliente, {
      tipo: tipo.value,
      cantidad: Number(cantidad.value),
      cadaDias: Number(cada.value),
      proximaFecha: proxima.value,
      activo: activo.checked,
      notas: notas.value,
    });
  let estado = 'Si siempre pide lo mismo cada cierta cantidad de días, el pedido se crea solo dos días antes, para que lo confirmes.';
  if (fijo) estado = fijo.activo ? `Activo: el próximo se entrega el ${fechaLarga(fijo.proximaFecha)}.` : 'En pausa: no se crean pedidos.';
  return [
    h('h3', {}, 'Pedido fijo'),
    h('p', { clase: 'suave' }, estado),
    h('div', { clase: 'fila-ficha' }, cantidad, tipo, h('span', {}, 'cada'), cada, h('span', {}, 'días')),
    h('div', { clase: 'fila-ficha' }, h('label', {}, 'Próxima entrega ', proxima), h('label', {}, activo, ' Activo')),
    h('div', { clase: 'fila-ficha' }, notas, boton('Guardar pedido fijo', 'boton boton-chico', guardar)),
  ];
}

export async function guardarFijo(cliente, datos) {
  if (!datos.proximaFecha) return errorDeCliente('Elige la fecha de la próxima entrega.');
  try {
    await api(`/api/clientes/${cliente.id}/fijo`, datos);
    avisar('Pedido fijo guardado.');
    await abrirCliente(cliente.id);
  } catch (falla) {
    errorDeCliente(falla.message);
  }
}

export async function abrirCliente(id) {
  try {
    const { cliente, pedidos, fijo, atencion } = await api(`/api/clientes/${id}`);
    clienteAbierto = cliente;
    const formulario = $('formulario-cliente');
    formulario.elements.nombre.value = cliente.nombre;
    formulario.elements.tipoCliente.value = cliente.tipoCliente;
    formulario.elements.notas.value = cliente.notas;
    formulario.elements.precioEspecial20L.value = cliente.precioEspecial20L ?? '';
    formulario.elements.vaciosPendientes.value = String(cliente.vaciosPendientes ?? 0);
    formulario.elements.bloqueado.checked = cliente.bloqueado === true;
    formulario.elements.credito.checked = cliente.credito === true;
    formulario.elements.recibeDesde.value = cliente.recibeDesde ?? '';
    formulario.elements.recibeHasta.value = cliente.recibeHasta ?? '';
    $('titulo-cliente').textContent = cliente.nombre || 'Cliente sin nombre';
    $('ficha-cliente').replaceChildren(fichaDelCliente(cliente, pedidos, fijo, atencion ?? []));
    $('error-cliente').hidden = true;
    if (!$('dialogo-cliente').open) $('dialogo-cliente').showModal();
  } catch (falla) {
    avisar(falla.message, true);
  }
}

export function errorDeCliente(texto) {
  $('error-cliente').textContent = texto;
  $('error-cliente').hidden = false;
}

export async function guardarCliente(evento) {
  evento.preventDefault();
  if (!clienteAbierto) return;
  const formulario = $('formulario-cliente');
  $('guardar-cliente').disabled = true;
  try {
    const precio = soloDigitos(formulario.elements.precioEspecial20L.value);
    await api(`/api/clientes/${clienteAbierto.id}/editar`, {
      nombre: formulario.elements.nombre.value,
      tipoCliente: formulario.elements.tipoCliente.value,
      notas: formulario.elements.notas.value,
      precioEspecial20L: precio === '' ? null : Number(precio),
      vaciosPendientes: formulario.elements.vaciosPendientes.value === '' ? 0 : Number(formulario.elements.vaciosPendientes.value),
      bloqueado: formulario.elements.bloqueado.checked,
      credito: formulario.elements.credito.checked,
      recibeDesde: formulario.elements.recibeDesde.value,
      recibeHasta: formulario.elements.recibeHasta.value,
    });
    $('dialogo-cliente').close();
    avisar('Cliente guardado.');
    await recargarVistaActual();
  } catch (falla) {
    errorDeCliente(falla.message);
  } finally {
    $('guardar-cliente').disabled = false;
  }
}

export async function agregarTelefono(cliente, telefono) {
  if (soloDigitos(telefono).length < 8) return errorDeCliente('Escribe el teléfono completo.');
  try {
    await api(`/api/clientes/${cliente.id}/telefonos`, { telefono });
    avisar('Teléfono agregado.');
    await abrirCliente(cliente.id);
  } catch (falla) {
    errorDeCliente(falla.message);
  }
}

export async function unirClientes(cliente, telefono) {
  if (soloDigitos(telefono).length < 8) return errorDeCliente('Escribe un teléfono de la otra ficha.');
  const respuesta = await pedirConfirmacion({
    titulo: 'Unir fichas',
    texto: `Los teléfonos, las direcciones y los pedidos de la otra ficha pasan a ${cliente.nombre || 'esta'}, y la otra se borra. No se puede deshacer.`,
    etiqueta: 'Unir',
    clase: 'boton-peligro',
    conMotivo: false,
  });
  if (!respuesta) return;
  try {
    await api(`/api/clientes/${cliente.id}/unir`, { telefono });
    avisar('Fichas unidas.');
    await abrirCliente(cliente.id);
    await recargarVistaActual();
  } catch (falla) {
    errorDeCliente(falla.message);
  }
}
