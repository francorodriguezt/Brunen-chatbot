/**
 * Pantalla del panel: bandeja de pedidos y avisos, pedidos anotados a mano y reparto del día. JavaScript sin dependencias ni compilación: se sirve tal
 * cual desde `panel/`. Todo lo que viene de la API (nombres, direcciones, lo que escribió el cliente) se muestra con
 * `textContent`, nunca como HTML, y la política de seguridad de `_headers` no deja correr scripts ni estilos en línea.
 */

import { darFormatoAlRut, mostrarIngreso, pedir, registrarAplicacion } from '/ingreso.js';
import { crearRutaDelDia } from '/admin/mapa.js';
import { crearMapaDeClientes } from '/admin/mapa-clientes.js';
import { avisoDeFecha } from '/admin/aviso-de-fecha.js';
import { enlaceParaAvisar, textoDeCambio, textoDeCancelacion, textoDeRecordatorio } from '/admin/avisar-cliente.js';

// Cada consulta es una solicitud al Worker (el plan gratis permite 100.000 al día): con la pestaña a la vista se consulta
// seguido para enterarse rápido de un pedido, y con la pestaña oculta o la ventana tapada, más espaciado.
const INTERVALO_MS = 8000;
const INTERVALO_OCULTO_MS = 20_000;
const REFRESCO_FORZADO_MS = 60_000;
const ZONA = 'America/Santiago';
const MAX_LINEAS = 5; // el mismo tope que impone el servidor

const PESTANAS = ['hoy', 'pedidos', 'clientes', 'reparto', 'cobros', 'avisos'];
const VISTAS = [...PESTANAS, 'equipo']; // Equipo se abre desde la barra de arriba: se usa poco y así caben las pestañas en el celular
const DESHACER_MS = 10_000; // lo que dura el aviso con "Deshacer"
const ESPERA_AL_BUSCAR_MS = 350; // se busca cuando la persona deja de escribir, no en cada letra

const GRUPOS = [
  ['por_confirmar', 'Por confirmar'],
  ['confirmados', 'Confirmados'],
  ['cerrados', 'Cerrados'],
  ['todos', 'Todos'],
];

const VACIO_DE_PEDIDOS = {
  por_confirmar: 'No hay pedidos por confirmar. Cuando llegue uno, suena un aviso.',
  confirmados: 'No hay pedidos confirmados.',
  cerrados: 'Todavía no hay pedidos entregados ni cancelados.',
  todos: 'Todavía no hay pedidos.',
};

const ESTADOS = {
  Pendiente_Confirmacion: { texto: 'Por confirmar', color: 'ambar' },
  Fuera_de_zona: { texto: 'Fuera de zona', color: 'rojo' },
  Confirmado: { texto: 'Confirmado', color: 'azul' },
  En_Ruta: { texto: 'En ruta', color: 'azul' },
  Entregado: { texto: 'Entregado', color: 'verde' },
  Cancelado: { texto: 'Cancelado', color: '' },
};

const AVISOS = {
  reclamo: ['Reclamo', 'rojo'],
  error: ['Falla del sistema', 'rojo'],
  factura: ['Factura', 'ambar'],
  proveedor: ['Proveedor', 'ambar'],
  pago: ['Comprobante o pago', 'verde'],
  envases: ['Envases', ''],
  no_entendido: ['Mensaje no entendido', 'ambar'],
  escalamiento: ['Para una persona', 'ambar'],
};
const AVISOS_URGENTES = new Set(['reclamo', 'error']);

const TIPOS_BIDON = [
  ['10L', '10 L'],
  ['12L', '12 L'],
  ['20L', '20 L'],
];
const TAMANOS_DE_MAYOR_A_MENOR = [...TIPOS_BIDON].reverse(); // para el reparto: primero los de 20 L
const NOMBRE_BIDON = Object.fromEntries(TIPOS_BIDON.map(([valor, texto]) => [valor, `Bidón ${texto}`]));

// Cómo se muestra cada valor de pago, documento y tipo de cliente (D52). Las listas vienen del servidor.
const ETIQUETAS = {
  formaPago: {
    '': 'Sin definir',
    transferencia: 'Transferencia',
    efectivo: 'Efectivo',
    redcompra: 'Redcompra',
    webpay: 'Webpay',
    plan: 'Plan mensual',
    otro: 'Otro',
  },
  estadoPago: { pendiente: 'Pendiente', abonado: 'Abonado', informado: 'Por verificar', pagado: 'Pagado' },
  documento: { '': 'Ninguno', boleta: 'Boleta', factura: 'Factura' },
  tipoCliente: { '': 'Sin definir', hogar: 'Hogar', minimarket: 'Minimarket', empresa: 'Empresa' },
};
const CAMPOS_DE_PAGO = ['formaPago', 'estadoPago', 'documento', 'tipoCliente'];
// Lo que una persona puede elegir a mano en el editor. "Abonado" y "Por verificar" los fijan los pagos (D107).
const ESTADOS_DE_PAGO_A_MANO = ['pendiente', 'pagado'];
const FORMAS_DE_UN_PAGO = [
  ['efectivo', 'Efectivo'],
  ['transferencia', 'Transferencia'],
  ['redcompra', 'Redcompra'],
  ['webpay', 'Webpay'],
  ['otro', 'Otro'],
];

const MENSAJE_DE_CAMBIO = {
  Confirmado: 'Pedido confirmado.',
  En_Ruta: 'Pedido en ruta.',
  Entregado: 'Pedido entregado.',
  Cancelado: 'Pedido cancelado.',
  Pendiente_Confirmacion: 'Pedido reabierto.',
};

const estado = {
  vista: 'hoy',
  grupo: 'por_confirmar',
  fecha: '',
  buscar: '',
  fechaReparto: '',
  fechaCobros: '',
  estadoDeAvisos: 'abierto',
  resumen: null,
  opciones: { comunas: [], fechaSugerida: '' },
  firmas: { pedidos: '', avisos: '', reparto: '', hoy: '' },
  turnoDeCarga: 0,
  ultimaCarga: 0,
  sondeando: false,
  sinConexion: false,
  sesionVencida: false,
  fallosSeguidos: 0,
};
const historiales = new Map(); // id de pedido -> historial ya cargado
const historialesAbiertos = new Set(); // los que la persona dejó desplegados
let pedidoEnEdicion = null;
let anotandoNuevo = false; // el mismo formulario sirve para cambiar un pedido y para anotar uno nuevo

const $ = (id) => document.getElementById(id);

/** Crea un elemento. `clase` es el class; las claves "onclick", "onchange"... son eventos; false/null se ignoran. */
function h(etiqueta, atributos = {}, ...hijos) {
  const elemento = document.createElement(etiqueta);
  for (const [clave, valor] of Object.entries(atributos)) {
    if (valor === null || valor === undefined || valor === false) continue;
    if (clave === 'clase') elemento.className = valor;
    else if (clave.startsWith('on') && typeof valor === 'function') elemento.addEventListener(clave.slice(2), valor);
    else elemento.setAttribute(clave, valor === true ? '' : String(valor));
  }
  for (const hijo of hijos.flat()) {
    if (hijo === null || hijo === undefined || hijo === false) continue;
    elemento.append(hijo instanceof Node ? hijo : document.createTextNode(String(hijo)));
  }
  return elemento;
}

const boton = (texto, clase, alHacerClic) => h('button', { type: 'button', clase, onclick: alHacerClic }, texto);

// ---- Formatos ----

const pesos = new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 });
const formatoHora = new Intl.DateTimeFormat('es-CL', { timeZone: ZONA, hour: '2-digit', minute: '2-digit', hour12: false });
const formatoDiaCorto = new Intl.DateTimeFormat('es-CL', { timeZone: ZONA, day: 'numeric', month: 'short' });
const formatoDiaClave = new Intl.DateTimeFormat('en-CA', { timeZone: ZONA }); // YYYY-MM-DD
const formatoFechaLarga = new Intl.DateTimeFormat('es-CL', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' });

/** "2026-10-29" -> "jueves 29 de octubre". Se arma a mediodía UTC para que la zona horaria no corra el día. */
function fechaLarga(iso) {
  const [anio, mes, dia] = String(iso).split('-').map(Number);
  if (!anio || !mes || !dia) return String(iso);
  return formatoFechaLarga.format(new Date(Date.UTC(anio, mes - 1, dia, 12))).replace(',', '');
}

/** Segundos Unix -> "hoy 14:32", "ayer 09:10" o "27 oct 16:05", en hora de Santiago. */
function cuando(segundos) {
  if (!segundos) return '';
  const fecha = new Date(segundos * 1000);
  const hora = formatoHora.format(fecha);
  const dia = formatoDiaClave.format(fecha);
  if (dia === formatoDiaClave.format(new Date())) return `hoy ${hora}`;
  if (dia === formatoDiaClave.format(new Date(Date.now() - 86_400_000))) return `ayer ${hora}`;
  return `${formatoDiaCorto.format(fecha).replace('.', '')} ${hora}`;
}

const hoyEnSantiago = () => formatoDiaClave.format(new Date());

/** "2026-10-31" + 1 -> "2026-11-01". */
function sumarDias(iso, dias) {
  const [anio, mes, dia] = String(iso).split('-').map(Number);
  return new Date(Date.UTC(anio, mes - 1, dia + dias)).toISOString().slice(0, 10);
}

const soloDigitos = (telefono) => String(telefono ?? '').replace(/\D/g, '');

function telefonoLegible(telefono) {
  const digitos = soloDigitos(telefono);
  const movil = /^56(9)(\d{4})(\d{4})$/.exec(digitos);
  return movil ? `+56 ${movil[1]} ${movil[2]} ${movil[3]}` : digitos ? `+${digitos}` : '';
}

function enlaceWhatsApp(telefono) {
  const digitos = soloDigitos(telefono);
  if (!digitos) return h('span', { clase: 'suave' }, 'sin teléfono');
  return h('a', { href: `https://wa.me/${digitos}`, target: '_blank', rel: 'noopener noreferrer' }, telefonoLegible(digitos));
}

const humanizarEstados = (texto) =>
  String(texto).replace(new RegExp(Object.keys(ESTADOS).join('|'), 'g'), (nombre) => ESTADOS[nombre].texto);

function totalDe(lineas) {
  if (lineas.length === 0) return null;
  let suma = 0;
  for (const linea of lineas) {
    if (!Number.isFinite(linea.precioUnitario) || !Number.isFinite(linea.cantidad)) return null;
    suma += linea.precioUnitario * linea.cantidad;
  }
  return suma;
}

// ---- Comunicación con el servidor ----

const SESION_VENCIDA = 'Se cerró tu sesión: no verás pedidos nuevos hasta que vuelvas a entrar.';

class ErrorApi extends Error {
  constructor(mensaje, codigo) {
    super(mensaje);
    this.codigo = codigo;
    /** Se arregla volviendo a entrar, no revisando el internet. */
    this.sesionVencida = codigo === 401;
  }
}

/** La sesión se avisa a toda la pantalla (no solo a quien hizo la llamada) y corta la llamada en curso. */
function fallarPorSesion() {
  marcarConexion(false, SESION_VENCIDA, true);
  throw new ErrorApi(SESION_VENCIDA, 401);
}

/**
 * Sin `cuerpo` es un GET; con `cuerpo` es un POST de JSON. La cabecera X-Panel es parte de la defensa contra CSRF.
 * `X-Requested-With` hace que Cloudflare Access conteste 401 cuando venció la sesión; sin ella redirige al inicio de
 * sesión y la página no puede leer esa respuesta (https://developers.cloudflare.com/cloudflare-one/access-controls/access-settings/session-management/).
 */
async function api(ruta, cuerpo) {
  const cabeceras = { 'x-requested-with': 'XMLHttpRequest' };
  let respuesta;
  try {
    // Todo lo de administración vive bajo /admin, que es lo que protege Cloudflare Access.
    respuesta = await fetch(
      `/admin${ruta}`,
      cuerpo === undefined
        ? { headers: { ...cabeceras, accept: 'application/json' }, cache: 'no-store', redirect: 'manual' }
        : {
            method: 'POST',
            headers: { ...cabeceras, 'content-type': 'application/json', 'x-panel': '1' },
            body: JSON.stringify(cuerpo),
            cache: 'no-store',
            redirect: 'manual',
          },
    );
  } catch {
    throw new ErrorApi('Sin conexión con el panel. Revisa tu internet.', 0);
  }
  // Con `redirect: 'manual'`, que Access mande al inicio de sesión llega como "opaqueredirect": también es la sesión vencida.
  if (respuesta.type === 'opaqueredirect' || respuesta.status === 401) fallarPorSesion();
  let datos = null;
  try {
    datos = await respuesta.json();
  } catch {
    /* la respuesta no era JSON */
  }
  if (!respuesta.ok) throw new ErrorApi(datos?.error ?? 'No se pudo completar. Intenta de nuevo.', respuesta.status);
  return datos ?? {};
}

let temporizadorDelMensaje;
/** `accion` = { texto, alHacerClic }: un botón dentro del aviso, como "Deshacer". Con botón el aviso dura más. */
function avisar(texto, esError = false, accion = null) {
  const mensaje = $('mensaje');
  const cerrar = () => {
    clearTimeout(temporizadorDelMensaje);
    mensaje.hidden = true;
  };
  mensaje.replaceChildren(h('span', {}, texto));
  if (accion) {
    mensaje.append(
      boton(accion.texto, 'boton boton-chico boton-en-mensaje', () => {
        cerrar();
        accion.alHacerClic();
      }),
    );
  }
  mensaje.className = esError ? 'mensaje error' : 'mensaje';
  mensaje.hidden = false;
  clearTimeout(temporizadorDelMensaje);
  temporizadorDelMensaje = setTimeout(cerrar, accion ? DESHACER_MS : esError ? 7000 : 3500);
}

const FALLOS_ANTES_DE_AVISAR = 3; // sondeos seguidos (~25 s a la vista) antes de molestar por un tropiezo de la red

function actualizarTitulo() {
  const pendientes = estado.resumen ? estado.resumen.porConfirmar + estado.resumen.avisosAbiertos : 0;
  if (estado.sesionVencida) document.title = '⚠ Vuelve a entrar · Brunen · Panel';
  else if (estado.sinConexion) document.title = '⚠ Sin conexión · Brunen · Panel';
  else document.title = pendientes > 0 ? `(${pendientes}) Brunen · Panel` : 'Brunen · Panel';
}

/**
 * Si la pantalla deja de enterarse de los pedidos y nadie la mira (otra pestaña, otro programa), el silencio parece
 * "no hay pedidos". Por eso la caída se ve en el título de la pestaña y, la primera vez, suena y notifica.
 */
function marcarConexion(conectado, texto = '', sesionVencida = false) {
  const vencidaAntes = estado.sesionVencida;
  estado.sinConexion = !conectado;
  estado.sesionVencida = !conectado && sesionVencida;
  estado.fallosSeguidos = conectado ? 0 : estado.fallosSeguidos + 1;

  const aviso = $('conexion');
  aviso.hidden = conectado;
  aviso.replaceChildren(
    ...(conectado ? [] : sesionVencida ? [texto, ' ', boton('Volver a entrar', 'boton', () => location.reload())] : [texto]),
  );
  actualizarTitulo();

  if (conectado) return;
  if (sesionVencida ? !vencidaAntes : estado.fallosSeguidos === FALLOS_ANTES_DE_AVISAR) {
    pitar();
    notificarDelNavegador(
      sesionVencida
        ? 'Se cerró tu sesión: abre el panel para volver a entrar.'
        : 'El panel perdió la conexión: no verás pedidos nuevos hasta que vuelva.',
      'Brunen: el panel dejó de actualizarse',
    );
  }
}

// ---- Pedidos ----

function listaDeLineas(pedido) {
  const lineas = pedido.lineas.map((linea) =>
    h(
      'li',
      {},
      h(
        'span',
        {},
        `${linea.cantidad} × ${NOMBRE_BIDON[linea.tipo] ?? linea.tipo}`,
        linea.precioUnitario === null ? null : h('span', { clase: 'suave' }, ` · ${pesos.format(linea.precioUnitario)} c/u`),
      ),
      linea.subtotal === null ? h('span', { clase: 'falta' }, 'sin precio') : h('span', {}, pesos.format(linea.subtotal)),
    ),
  );
  return h(
    'div',
    {},
    h('ul', { clase: 'lineas' }, lineas.length > 0 ? lineas : h('li', {}, h('span', { clase: 'falta' }, 'Sin productos'))),
    h(
      'div',
      { clase: 'total' },
      h('span', {}, 'Total'),
      pedido.total === null ? h('span', { clase: 'falta' }, 'falta precio') : h('span', {}, pesos.format(pedido.total)),
    ),
  );
}

/** "Abonado $2.000 de $9.900" mientras falte; si no, el estado a secas. */
function textoDelEstadoDePago(pedido) {
  const etiqueta = ETIQUETAS.estadoPago[pedido.estadoPago] ?? pedido.estadoPago;
  if (pedido.estadoPago === 'abonado' && pedido.total !== null)
    return `${etiqueta} ${pesos.format(pedido.montoPagado)} de ${pesos.format(pedido.total)}`;
  return etiqueta;
}

function datosDelPedido(pedido) {
  const dato = (nombre, valor, falta = false) =>
    h('span', {}, h('b', {}, `${nombre}: `), falta ? h('span', { clase: 'falta' }, valor) : valor);
  return h(
    'div',
    { clase: 'datos' },
    dato('Entrega', `${fechaLarga(pedido.fechaConfirmada ?? pedido.fechaEntrega)}${pedido.fechaConfirmada ? '' : ' (propuesta)'}`),
    dato('Comuna', pedido.comuna || 'falta', !pedido.comuna),
    dato('Dirección', pedido.direccion || 'falta', !pedido.direccion),
    pedido.tipoCliente ? dato('Tipo', ETIQUETAS.tipoCliente[pedido.tipoCliente] ?? pedido.tipoCliente) : null,
    // Que no esté pagado es lo normal (muchos pagan al recibir): no va en ámbar como lo que falta de verdad.
    dato('Pago', [ETIQUETAS.formaPago[pedido.formaPago] ?? pedido.formaPago, textoDelEstadoDePago(pedido)].join(' · ')),
    pedido.documento ? dato(ETIQUETAS.documento[pedido.documento], pedido.numeroDocumento || 'sin número', !pedido.numeroDocumento) : null,
    pedido.envasesARetirar > 0 ? dato('Vacíos extra por retirar', pedido.envasesARetirar) : null,
    pedido.notasRepartidor ? dato('Notas', pedido.notasRepartidor) : null,
    pedido.confirmadoPor ? dato('Confirmó', pedido.confirmadoPor) : null,
  );
}

function historialDe(pedido) {
  const lista = h('ul', { clase: 'historial-lista' });
  const pintar = (eventos) =>
    lista.replaceChildren(
      ...eventos.map((e) =>
        h('li', {}, `${cuando(e.en)} · ${e.quien} · ${humanizarEstados(e.accion)}${e.detalle ? ` (${e.detalle})` : ''}`),
      ),
    );
  if (historiales.has(pedido.id)) pintar(historiales.get(pedido.id));

  const detalles = h('details', { clase: 'historial', open: historialesAbiertos.has(pedido.id) }, h('summary', {}, 'Historial'), lista);
  detalles.addEventListener('toggle', async () => {
    if (!detalles.open) {
      historialesAbiertos.delete(pedido.id);
      return;
    }
    historialesAbiertos.add(pedido.id);
    try {
      const { historial } = await api(`/api/pedidos/${encodeURIComponent(pedido.id)}`);
      historiales.set(pedido.id, historial);
      pintar(historial);
    } catch (falla) {
      avisar(falla.message, true);
    }
  });
  return detalles;
}

function accionesDe(pedido) {
  const acciones = accionesPorEstado(pedido);
  // Los pagos se anotan en cualquier pedido vivo con precio: un abono puede llegar antes o después de la entrega (D107).
  if (pedido.estado !== 'Cancelado' && pedido.total !== null) acciones.push(boton('Pagos', 'boton', () => void abrirPagos(pedido.id)));
  return acciones;
}

function accionesPorEstado(pedido) {
  const cambiar = boton('Cambiar', 'boton', () => abrirEditor(pedido));
  const cancelar = boton('Cancelar pedido', 'boton boton-peligro', () => cancelarPedido(pedido));
  const pasarA = (nuevo, texto, clase = 'boton') => boton(texto, clase, () => cambiarEstado(pedido, nuevo));

  switch (pedido.estado) {
    case 'Pendiente_Confirmacion':
    case 'Fuera_de_zona':
      // Sin precio no se puede confirmar (lo impide también el servidor): primero se completa.
      return pedido.total === null
        ? [boton('Completar precio', 'boton boton-principal', () => abrirEditor(pedido)), cancelar]
        : [
            boton(
              pedido.estado === 'Fuera_de_zona' ? 'Confirmar igual' : 'Confirmar',
              'boton boton-principal',
              () => void confirmarPedidos([pedido]),
            ),
            cambiar,
            cancelar,
          ];
    case 'Confirmado':
      return [
        pasarA('En_Ruta', 'En ruta', 'boton boton-principal'),
        boton('Entregado', 'boton', () => entregarPedido(pedido)),
        cambiar,
        cancelar,
      ];
    case 'En_Ruta':
      return [boton('Entregado', 'boton boton-principal', () => entregarPedido(pedido)), cambiar, cancelar];
    case 'Cancelado': {
      const avisarCancelacion = accionDeAvisar(pedido.telefono, textoDeCancelacion(datosParaAvisar(pedido)));
      return [
        pasarA('Pendiente_Confirmacion', 'Reabrir'),
        avisarCancelacion && boton(avisarCancelacion.texto, 'boton', avisarCancelacion.alHacerClic),
      ].filter(Boolean);
    }
    default:
      return [];
  }
}

// ---- Por confirmar: tarjetas cortas, elegir varios y deshacer (D70) ----

const TEXTO_BIDON = Object.fromEntries(TIPOS_BIDON);
const elegidos = new Set(); // los pedidos marcados para confirmar juntos
let pedidosALaVista = [];

const esPorConfirmar = (pedido) => pedido.estado === 'Pendiente_Confirmacion' || pedido.estado === 'Fuera_de_zona';
const sePuedeConfirmar = (pedido) => esPorConfirmar(pedido) && pedido.total !== null; // sin precio, el servidor no deja
const nombreDe = (pedido) => pedido.nombre || telefonoLegible(pedido.telefono);

/** "3 de 20 L + 2 de 12 L": como lo dicen en Brunen ("15 de 20lts"). */
function bidonesEnCorto(pedido) {
  return pedido.lineas.map((linea) => `${linea.cantidad} de ${TEXTO_BIDON[linea.tipo] ?? linea.tipo}`).join(' + ') || 'Sin productos';
}

/**
 * Lo que hace falta para decidir, nada más: quién, qué, cuánto, para cuándo y lo que escribió. El resto (pago, historial,
 * cancelar) queda plegado en "Más datos". Así caben varios pedidos en la pantalla del celular.
 */
function tarjetaPorConfirmar(pedido) {
  const confirmable = sePuedeConfirmar(pedido);
  const faltas = [!pedido.comuna && 'la comuna', !pedido.direccion && 'la dirección'].filter(Boolean);
  // "Falta el precio" ya se ve junto al total: no se repite en "Revisar".
  const observaciones = pedido.observaciones.split(' | ').filter((o) => o && !/^falta el precio/i.test(o));
  const casilla = confirmable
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
  const acciones = confirmable
    ? [
        boton(
          pedido.estado === 'Fuera_de_zona' ? 'Confirmar igual' : 'Confirmar',
          'boton boton-principal',
          () => void confirmarPedidos([pedido]),
        ),
        boton('Cambiar', 'boton', () => abrirEditor(pedido)),
      ]
    : [boton('Completar precio', 'boton boton-principal', () => abrirEditor(pedido))];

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
        h('span', { clase: 'suave' }, [pedido.comuna, cuando(pedido.creadoEn)].filter(Boolean).join(' · ')),
      ),
      pedido.estado === 'Fuera_de_zona' ? h('span', { clase: 'insignia rojo' }, 'Fuera de zona') : null,
    ),
    h(
      'div',
      { clase: 'compacta-pedido' },
      h('span', {}, bidonesEnCorto(pedido)),
      pedido.total === null ? h('span', { clase: 'falta' }, 'falta el precio') : h('b', {}, pesos.format(pedido.total)),
    ),
    h(
      'p',
      { clase: 'compacta-entrega' },
      `Entrega: ${fechaLarga(pedido.fechaConfirmada ?? pedido.fechaEntrega)}${pedido.fechaConfirmada ? '' : ' (propuesta)'}`,
    ),
    faltas.length > 0 ? h('p', { clase: 'compacta-falta' }, `Falta ${faltas.join(' y ')}.`) : null,
    pedido.mensajeCliente ? h('blockquote', { clase: 'cita' }, h('small', {}, 'Escribió'), h('div', {}, pedido.mensajeCliente)) : null,
    observaciones.length > 0
      ? h(
          'div',
          { clase: 'revision' },
          h('b', {}, 'Revisar'),
          h(
            'ul',
            {},
            observaciones.map((o) => h('li', {}, o)),
          ),
        )
      : null,
    h('div', { clase: 'acciones' }, acciones),
    h(
      'details',
      { clase: 'mas-del-pedido' },
      h('summary', {}, 'Más datos'),
      h(
        'div',
        { clase: 'mas-del-pedido-contenido' },
        h('div', { clase: 'cliente' }, enlaceWhatsApp(pedido.telefono), h('span', { clase: 'id' }, pedido.id)),
        listaDeLineas(pedido),
        datosDelPedido(pedido),
        h(
          'div',
          { clase: 'acciones' },
          boton('Cancelar pedido', 'boton boton-peligro', () => cancelarPedido(pedido)),
        ),
        historialDe(pedido),
      ),
    ),
  );
}

/** La barra de abajo aparece cuando hay dos o más pedidos que se pueden confirmar. */
function pintarSeleccion() {
  const confirmables = pedidosALaVista.filter(sePuedeConfirmar);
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

function elegirTodos(marcar) {
  elegidos.clear();
  if (marcar) for (const pedido of pedidosALaVista.filter(sePuedeConfirmar)) elegidos.add(pedido.id);
  pintarSeleccion();
}

/**
 * Confirma uno o varios, de a uno (cada uno con su versión: si alguien lo cambió, ese no se confirma). Después ofrece
 * "Deshacer" por unos segundos, por si se confirmó el que no era.
 */
async function confirmarPedidos(pedidos) {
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
    avisar(texto + problema, fallos > 0, { texto: 'Deshacer', alHacerClic: () => void deshacerConfirmacion(hechos) });
  }
  await refrescar();
  // Si nada cambió (todo falló), la lista no se vuelve a dibujar: la barra se repinta aquí para no quedar apagada.
  pintarSeleccion();
}

/** Vuelve cada pedido a "por confirmar", con la fecha que tenía antes. Si alguien ya lo tocó, ese no se deshace. */
async function deshacerConfirmacion(hechos) {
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

function tarjetaDePedido(pedido) {
  if (esPorConfirmar(pedido)) return tarjetaPorConfirmar(pedido);
  const insignia = ESTADOS[pedido.estado] ?? { texto: pedido.estado, color: '' };
  const observaciones = pedido.observaciones.split(' | ').filter(Boolean);
  const acciones = accionesDe(pedido);
  return h(
    'article',
    { clase: 'tarjeta', id: `pedido-${pedido.id}` },
    h(
      'div',
      { clase: 'tarjeta-cabecera' },
      h('span', { clase: 'id' }, pedido.id),
      h('span', { clase: `insignia ${insignia.color}` }, insignia.texto),
      h('span', { clase: 'hora' }, cuando(pedido.creadoEn)),
    ),
    h(
      'div',
      { clase: 'cliente' },
      pedido.nombre ? h('strong', {}, pedido.nombre) : h('strong', { clase: 'nuevo' }, 'Sin nombre'),
      enlaceWhatsApp(pedido.telefono),
    ),
    pedido.mensajeCliente
      ? h('blockquote', { clase: 'cita' }, h('small', {}, 'El cliente escribió'), h('div', {}, pedido.mensajeCliente))
      : null,
    listaDeLineas(pedido),
    datosDelPedido(pedido),
    observaciones.length > 0
      ? h(
          'div',
          { clase: 'revision' },
          h('b', {}, 'Observaciones'),
          h(
            'ul',
            {},
            observaciones.map((o) => h('li', {}, o)),
          ),
        )
      : null,
    acciones.length > 0 ? h('div', { clase: 'acciones' }, acciones) : null,
    historialDe(pedido),
  );
}

function pintarPedidos(pedidos, diasRecientes) {
  const lista = $('lista-pedidos');
  pedidosALaVista = pedidos;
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

async function cargarPedidos() {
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

function bloquearTarjeta(idDePedido, bloqueada) {
  for (const b of document.querySelectorAll(`[id="pedido-${idDePedido}"] .acciones button, [id="parada-${idDePedido}"] .acciones button`))
    b.disabled = bloqueada;
}

const versionDe = (pedido) => (Number.isInteger(pedido.actualizadoEn) ? { actualizadoEn: pedido.actualizadoEn } : {});

// ---- Avisar al cliente (D99): el panel abre su chat con el texto listo y lo envía una persona ----

/** Lo que el cliente reconoce de su pedido, en palabras. */
function datosParaAvisar(pedido) {
  return {
    nombre: pedido.nombre,
    bidones: pedido.lineas?.length ? bidonesEnCorto(pedido) : '',
    fecha: fechaLarga(pedido.fechaConfirmada ?? pedido.fechaEntrega),
    total: pedido.total === null ? '' : pesos.format(pedido.total),
  };
}

/** El botón "Avisar al cliente" para un aviso o una tarjeta, o null si no hay teléfono o no hay nada que avisar. */
function accionDeAvisar(telefono, texto) {
  const enlace = enlaceParaAvisar(telefono, texto);
  if (!enlace) return null;
  return { texto: 'Avisar al cliente', alHacerClic: () => window.open(enlace, '_blank', 'noopener,noreferrer') };
}

/** Devuelve true si el servidor aceptó el cambio. */
async function cambiarEstado(pedido, nuevo, motivo = '') {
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

async function cancelarPedido(pedido) {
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

async function entregarPedido(pedido) {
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
function pedirConfirmacion({ titulo, texto, etiqueta, clase, conMotivo }) {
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

// ---- Editar un pedido ----

function filaDeLinea(linea = { tipo: '20L', cantidad: 1, precioUnitario: null }) {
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

function leerLineasDelEditor() {
  return [...$('editar-lineas').querySelectorAll('.linea-editable')].map((fila) => {
    const precio = fila.querySelector('[name=precio]').value.trim();
    return {
      tipo: fila.querySelector('[name=tipo]').value,
      cantidad: Number(fila.querySelector('[name=cantidad]').value),
      precioUnitario: precio === '' ? null : Number(precio),
    };
  });
}

function actualizarTotalDelEditor() {
  const lineas = leerLineasDelEditor();
  const total = totalDe(lineas);
  $('editar-total').textContent = total === null ? 'Total: falta precio' : `Total: ${pesos.format(total)}`;
  $('agregar-linea').disabled = lineas.length >= MAX_LINEAS;
  sugerirPrecios(lineas);
  guardarBorrador(); // agregar o quitar una línea no dispara "input"
  // Antes se ignoraba en silencio: sin precio el pedido queda por confirmar aunque la casilla esté marcada.
  $('nota-confirmar').textContent = total === null ? '(falta el precio: quedará por confirmar)' : '';
  $('nota-confirmar').className = total === null ? 'falta' : 'suave';
}

/**
 * Precio sugerido (D71): el de la lista por tramos, con la cantidad total de ese tamaño en el pedido (como cobra el bot:
 * "2 de 20 y 1 de 20" son 3 de 20). Solo para hogar o sin definir: un minimarket, una empresa o un cliente con precio
 * especial se cobran distinto y se escriben a mano. Si el dueño cambia la hoja PRECIOS, el vigía avisa que esta lista
 * quedó vieja.
 */
function precioDeLista(tipo, cantidad) {
  const tramo = (estado.opciones.precios ?? []).find(
    (t) => t.tipo === tipo && cantidad >= t.desde && (t.hasta === null || cantidad <= t.hasta),
  );
  return tramo ? tramo.precio : null;
}

function sugerirPrecios(lineas) {
  const tipoCliente = $('formulario-editar').elements.tipoCliente.value;
  const seSugiere = tipoCliente === '' || tipoCliente === 'hogar';
  const porTipo = new Map();
  for (const linea of lineas)
    if (Number.isInteger(linea.cantidad) && linea.cantidad > 0) porTipo.set(linea.tipo, (porTipo.get(linea.tipo) ?? 0) + linea.cantidad);
  const filas = [...$('editar-lineas').querySelectorAll('.linea-editable')];
  filas.forEach((fila, i) => {
    const sugerencia = fila.querySelector('.sugerencia');
    const linea = lineas[i];
    const precio = seSugiere && linea && linea.precioUnitario === null ? precioDeLista(linea.tipo, porTipo.get(linea.tipo) ?? 0) : null;
    sugerencia.hidden = precio === null;
    if (precio !== null) {
      sugerencia.dataset.precio = String(precio);
      sugerencia.textContent = `Lista: ${pesos.format(precio)}`;
      sugerencia.setAttribute('aria-label', `Usar el precio de lista, ${pesos.format(precio)} cada uno`);
    }
  });
}

/** Lo plegado se resume en una línea, para ver de un vistazo qué quedó elegido sin abrirlo. */
function resumirMasDatos() {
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
const CLAVE_BORRADOR = 'brunen-borrador-pedido';
const VIGENCIA_BORRADOR_MS = 12 * 3600 * 1000;
const CAMPOS_DEL_BORRADOR = [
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

function guardarBorrador() {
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

function borrarBorrador() {
  try {
    sessionStorage.removeItem(CLAVE_BORRADOR);
  } catch {
    /* nada que borrar */
  }
}

/** El borrador que vale la pena retomar: reciente y con algo escrito más allá de lo que trae un formulario vacío. */
function leerBorrador() {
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

function retomarBorrador(borrador) {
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

function empezarDeNuevo() {
  borrarBorrador();
  abrirNuevoPedido({ sinBorrador: true });
}

function mostrarErrorDelEditor(texto) {
  $('error-editar').textContent = texto;
  $('error-editar').hidden = texto === '';
}

/** Los campos que solo tiene un pedido nuevo (teléfono, nombre, "dejarlo confirmado") se esconden al cambiar uno que ya existe. */
function prepararFormulario(esNuevo, titulo, textoDelBoton) {
  anotandoNuevo = esNuevo;
  for (const campo of document.querySelectorAll('#dialogo-editar .solo-nuevo')) campo.hidden = !esNuevo;
  $('cliente-reconocido').hidden = true;
  $('aviso-borrador').hidden = true;
  $('pista-fecha').hidden = true;
  $('titulo-editar').textContent = titulo;
  $('guardar-editar').textContent = textoDelBoton;
  mostrarErrorDelEditor('');
}

/** "Abonado" y "Por verificar" no se eligen a mano: si el pedido ya está así, el desplegable lo muestra sin ofrecerlo a los demás. */
function ponerEstadoDePago(select, valor) {
  for (const extra of select.querySelectorAll('option[data-extra]')) extra.remove();
  if (!ESTADOS_DE_PAGO_A_MANO.includes(valor))
    select.append(h('option', { value: valor, 'data-extra': '1' }, ETIQUETAS.estadoPago[valor] ?? valor));
  select.value = valor;
}

function abrirEditor(pedido) {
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
function abrirNuevoPedido({ sinBorrador = false } = {}) {
  pedidoEnEdicion = null;
  prepararFormulario(true, 'Nuevo pedido', 'Anotar pedido');
  const formulario = $('formulario-editar');
  const borrador = sinBorrador ? null : leerBorrador();
  formulario.reset();
  // La fecha sugerida ya aplica el corte de las 9:00 y salta el domingo; los feriados los revisa la persona.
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
}

/**
 * Pedido rápido (D64): el mensaje pegado llena el formulario. Solo completa lo que encontró y nunca borra lo que la
 * persona ya escribió en el teléfono o el nombre. Los bidones sí se reemplazan: son lo que dice el mensaje.
 */
async function llenarConMensaje() {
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
  if (leido.comuna && !comunaConocida) campos.comuna.value = leido.comuna;
  else if (leido.comuna && comunaConocida.toLowerCase() !== leido.comuna.toLowerCase()) {
    avisos.push(`Nombró ${leido.comuna}, pero su última dirección es en ${comunaConocida}: confirma dónde se entrega.`);
  }
  resumirMasDatos(); // la forma de pago y las notas se llenaron sin escribirlas
  if (avisos.length === 0) avisos.push('Listo: revisa los datos, completa el precio y guarda.');
  lista.replaceChildren(...avisos.map((aviso) => h('li', {}, aviso)));
  lista.hidden = false;
}

/** Si ese teléfono ya pidió antes, se completan su nombre y su dirección para no escribirlos de nuevo. Es solo una ayuda. */
async function reconocerCliente() {
  if (!anotandoNuevo) return;
  const formulario = $('formulario-editar');
  const pista = $('cliente-reconocido');
  pista.hidden = true;
  const telefono = formulario.elements.telefono.value.trim();
  if (soloDigitos(telefono).length < 8) return;
  try {
    const { datos, vaciosPendientes } = await api('/api/clientes/anterior', { telefono });
    if (!anotandoNuevo || formulario.elements.telefono.value.trim() !== telefono) return;
    // Los vacíos que debe de antes se retiran en esta entrega (D108): se llenan solos y la persona puede cambiarlos.
    if (vaciosPendientes > 0 && Number(formulario.elements.envases.value || 0) === 0) formulario.elements.envases.value = vaciosPendientes;
    if (!datos) return;
    const completados = [
      ['nombre', datos.nombre],
      ['direccion', datos.direccion],
      ['comuna', datos.comuna],
      ['notas', datos.notasRepartidor],
    ].filter(([campo, valor]) => valor && formulario.elements[campo].value.trim() === '');
    for (const [campo, valor] of completados) formulario.elements[campo].value = valor;
    // El tipo de cliente decide si se sugiere el precio de lista (D71): un minimarket no paga el de hogar.
    if (datos.tipoCliente && formulario.elements.tipoCliente.value === '') formulario.elements.tipoCliente.value = datos.tipoCliente;
    resumirMasDatos();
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
function problemaDeLaEdicion(fecha, lineas, envases) {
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
function cambiosDeLaEdicion(pedido, formulario, lineas) {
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

async function guardarNuevoPedido(formulario, lineas) {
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
    confirmar: formulario.elements.confirmar.checked,
    ...Object.fromEntries([...CAMPOS_DE_PAGO, 'numeroDocumento'].map((nombre) => [nombre, campo(nombre)])),
  };
  $('guardar-editar').disabled = true;
  try {
    const { pedido } = await api('/api/pedidos', cuerpo);
    $('dialogo-editar').close();
    const motivo = !cuerpo.confirmar
      ? ''
      : pedido.total === null
        ? ' porque falta el precio'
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

async function guardarEdicion(evento) {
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

// ---- Reparto del día ----

/** Copia al portapapeles; si el navegador no deja, muestra el texto ya seleccionado para copiarlo a mano. */
async function copiar(texto, mensaje) {
  try {
    await navigator.clipboard.writeText(texto);
    avisar(mensaje);
  } catch {
    $('texto-copiar').value = texto;
    $('dialogo-copiar').showModal();
    $('texto-copiar').select();
  }
}

/** Lo que anotó el repartidor en esa parada (fase D, D61). */
function lineasDeEntrega(entrega, motivos, parada) {
  if (!entrega) return [];
  const lineas = [];
  if (entrega.noEntregado && parada.estado !== 'Entregado') {
    lineas.push(
      h(
        'span',
        { clase: 'falta' },
        `No se pudo: ${motivos?.[entrega.noEntregado.motivo] ?? entrega.noEntregado.motivo} (${formatoHora.format(new Date(entrega.noEntregado.en * 1000))})`,
      ),
    );
  }
  if (entrega.entregadoEn)
    lineas.push(h('span', { clase: 'suave' }, `Entregó a las ${formatoHora.format(new Date(entrega.entregadoEn * 1000))}`));
  if (entrega.vaciosRetirados !== null)
    lineas.push(h('span', {}, h('b', {}, 'Retiró: '), `${entrega.vaciosRetirados} ${entrega.vaciosRetirados === 1 ? 'vacío' : 'vacíos'}`));
  if (entrega.cobrado !== null) lineas.push(h('span', {}, h('b', {}, 'Cobró: '), pesos.format(entrega.cobrado)));
  return lineas;
}

/** "12:05–12:25": la ventana de llegada estimada (D80), en hora de Santiago. */
const ventanaEnTexto = (v) => `${formatoHora.format(new Date(v.desde * 1000))}–${formatoHora.format(new Date(v.hasta * 1000))}`;

function tarjetaDeParada(parada, entrega, motivos, mensaje, seguimiento = null) {
  const siguiente = seguimiento?.siguiente === parada.idPedido;
  const llegada = seguimiento?.horas?.[parada.idPedido] ?? null;
  const insignia = siguiente ? { texto: 'Siguiente', color: 'azul' } : (ESTADOS[parada.estado] ?? { texto: parada.estado, color: '' });
  const pedido = { id: parada.idPedido, nombre: parada.nombre, telefono: parada.telefono, actualizadoEn: parada.actualizadoEn };
  // Lo que más hace aquí la administración es mandarle la parada al repartidor; "Entregado" lo marca él desde su app,
  // y queda aquí solo para cuando avisa por teléfono. "En ruta" sigue en la tarjeta del pedido.
  const pendiente = parada.estado === 'Confirmado' || parada.estado === 'En_Ruta';
  const acciones = pendiente ? [boton('Entregado', 'boton boton-chico', () => entregarPedido(pedido))] : [];
  const bidones = TAMANOS_DE_MAYOR_A_MENOR.filter(([tipo]) => parada.bidones[tipo] > 0)
    .map(([tipo, texto]) => `${parada.bidones[tipo]} × ${texto}`)
    .join(', ');
  const dato = (nombre, valor) => h('span', {}, h('b', {}, `${nombre}: `), valor);
  return h(
    'article',
    { clase: `tarjeta parada${parada.estado === 'Entregado' ? ' hecha' : ''}`, id: `parada-${parada.idPedido}` },
    h(
      'div',
      { clase: 'tarjeta-cabecera' },
      h('span', { clase: 'orden' }, String(parada.orden)),
      h('strong', { clase: 'direccion' }, [parada.direccion, parada.comuna].filter(Boolean).join(', ') || 'Sin dirección'),
      h('span', { clase: `insignia ${insignia.color}` }, insignia.texto),
    ),
    h('div', { clase: 'cliente' }, parada.nombre ? h('span', {}, parada.nombre) : null, enlaceWhatsApp(parada.telefono)),
    h(
      'div',
      { clase: 'datos' },
      // Para responderle al cliente que pregunta: una ventana aproximada, nunca una promesa (D80).
      llegada ? dato('Llegaría', `${ventanaEnTexto(llegada)} aprox.`) : null,
      dato('Deja', bidones || 'sin bidones'),
      dato('Cobra', parada.total === null ? h('span', { clase: 'falta' }, 'sin precio') : pesos.format(parada.total)),
      parada.envasesARetirar > 0 ? dato('Vacíos extra', `${parada.envasesARetirar} además del cambio`) : null,
      parada.notas ? dato('Notas', parada.notas) : null,
      ...lineasDeEntrega(entrega, motivos, parada),
    ),
    h(
      'div',
      { clase: 'acciones' },
      // Mientras el repartidor no use su aplicación, se le manda un mensaje por parada, en el orden de la ruta (D64).
      mensaje && pendiente
        ? boton('Copiar mensaje', 'boton boton-chico boton-principal', () =>
            copiar(mensaje, `Mensaje de la parada ${parada.orden} copiado: pégalo en el chat del repartidor.`),
          )
        : null,
      acciones,
      boton('Ver pedido', 'boton boton-chico', () => verPedido(parada.idPedido)),
    ),
  );
}

/**
 * Cierre del día (D64): lo que el repartidor debería traer y lo que marcó. Se muestra desde que hay una entrega o un
 * "No se pudo"; antes, solo lo esperado. Lo que no cuadra va destacado para preguntarle.
 */
function cierreDelDia(caja) {
  if (!caja || caja.paradas === 0) return null;
  const empezo = caja.entregadas + caja.noSePudo > 0;
  const fila = (texto, destacar = false) => h('li', { clase: destacar ? 'falta' : '' }, texto);
  const { efectivo, vacios } = caja;
  const filas = [
    empezo
      ? fila(`${caja.entregadas} de ${caja.paradas} entregadas${caja.pendientes > 0 ? `, ${caja.pendientes} por entregar` : ''}`)
      : null,
    caja.noSePudo > 0
      ? fila(`${caja.noSePudo} no se ${caja.noSePudo === 1 ? 'pudo' : 'pudieron'} entregar: hay que reagendar`, true)
      : null,
    efectivo.esperado > 0 || efectivo.cobrado > 0
      ? fila(
          empezo
            ? `Efectivo: cobró ${pesos.format(efectivo.cobrado)} de ${pesos.format(efectivo.esperado)}`
            : `Efectivo por cobrar: ${pesos.format(efectivo.esperado)}`,
        )
      : null,
    efectivo.entregadosSinCobrar > 0
      ? fila(
          `${efectivo.entregadosSinCobrar} ${efectivo.entregadosSinCobrar === 1 ? 'entrega' : 'entregas'} en efectivo sin marcar como cobrada: pregúntale`,
          true,
        )
      : null,
    efectivo.sinPrecio > 0
      ? fila(
          `${efectivo.sinPrecio} ${efectivo.sinPrecio === 1 ? 'pedido' : 'pedidos'} en efectivo sin precio: complétalo para saber cuánto cobrar`,
          true,
        )
      : null,
    // A mitad del día se compara con lo ya entregado; el total del día va aparte (D72).
    vacios.esperados > 0 || vacios.retirados > 0
      ? fila(
          empezo
            ? caja.pendientes > 0
              ? `Vacíos retirados en lo ya entregado: ${vacios.retirados} de ${vacios.esperadosEntregadas ?? vacios.esperados}. En todo el día se esperan ${vacios.esperados}.`
              : `Vacíos retirados: ${vacios.retirados} de ${vacios.esperadosEntregadas ?? vacios.esperados}`
            : `Vacíos por retirar: ${vacios.esperados}`,
        )
      : null,
    vacios.paradasConFaltante > 0
      ? fila(
          `En ${vacios.paradasConFaltante} ${vacios.paradasConFaltante === 1 ? 'parada' : 'paradas'} retiró menos vacíos de los que había`,
          true,
        )
      : null,
  ].filter(Boolean);
  if (filas.length === 0) return null;
  return h('div', { clase: 'cierre-dia' }, h('h3', {}, empezo ? 'Cierre del día' : 'Para el cierre del día'), h('ul', {}, ...filas));
}

/** "Hace 3 min", "hace 1 h 10 min". */
function haceCuanto(segundos) {
  const minutos = Math.max(0, Math.round(segundos / 60));
  if (minutos < 1) return 'recién';
  if (minutos < 60) return `hace ${minutos} min`;
  return `hace ${Math.floor(minutos / 60)} h${minutos % 60 ? ` ${minutos % 60} min` : ''}`;
}

/** La última señal del repartidor (D80): en vivo si es reciente y su jornada sigue abierta. */
function lineaDelRepartidor(seguimiento) {
  const r = seguimiento?.repartidor;
  if (!r) return null;
  const hace = haceCuanto(Date.now() / 1000 - r.en);
  return h(
    'p',
    { clase: `senal-repartidor${r.enVivo ? ' en-vivo' : ''}` },
    h('b', {}, r.nombre || 'Repartidor'),
    r.enVivo ? ` · en vivo, ${hace}` : ` · última señal ${hace}`,
  );
}

/**
 * La versión de la ruta publicada (D94): a qué hora se publicó y, hoy, si la app del repartidor ya la tiene. Un cambio que
 * no confirmó va destacado: puede estar siguiendo el orden anterior.
 */
function lineaDePublicacion(publicacion, fecha) {
  if (!publicacion) return null;
  const hora = (s) => formatoHora.format(new Date(s * 1000));
  const cuando = `${publicacion.version > 1 ? 'Cambiada' : 'Publicada'} a las ${hora(publicacion.publicadaEn)}`;
  if (fecha !== hoyEnSantiago()) return h('p', { clase: 'suave' }, `${cuando}.`);
  if (publicacion.vistaVersion === null) return h('p', { clase: 'suave' }, `${cuando}. El repartidor todavía no abre la ruta en su app.`);
  if (publicacion.vistaVersion < publicacion.version) {
    return h('p', { clase: 'falta' }, `${cuando}: el repartidor todavía no confirma el cambio en su app. Avísale por WhatsApp.`);
  }
  return h('p', { clase: 'suave' }, `${cuando}. El repartidor la tiene desde las ${hora(publicacion.vistaEn)}.`);
}

/**
 * D102: lo que cambió desde que se publicó la ruta sin volver a publicarla. La app del repartidor ya lo avisa (lo nuevo
 * va al final); aquí se recuerda que volver a publicar pone las paradas nuevas en el orden más corto.
 */
function lineaDeCambiosSinPublicar(cambios) {
  if (!cambios) return null;
  const partes = [];
  const n = (lista) => lista.length;
  if (n(cambios.agregadas) > 0)
    partes.push(n(cambios.agregadas) === 1 ? 'se agregó 1 parada' : `se agregaron ${n(cambios.agregadas)} paradas`);
  if (n(cambios.quitadas) > 0) partes.push(n(cambios.quitadas) === 1 ? 'se quitó 1' : `se quitaron ${n(cambios.quitadas)}`);
  if (partes.length === 0) return null;
  const nuevas =
    n(cambios.agregadas) > 0 ? ' Las nuevas van al final: vuelve a publicar en «Ruta eficiente y mapa» para ponerlas en orden.' : '';
  return h(
    'p',
    { clase: 'revision' },
    `Desde que publicaste la ruta, ${partes.join(' y ')}. El repartidor lo ve como aviso en su app.${nuevas}`,
  );
}

function pintarReparto({
  reparto,
  texto,
  tsv,
  entregas = {},
  motivos = {},
  caja = null,
  mensajes = {},
  sinReparto = null,
  seguimiento = null,
  publicacion = null,
  cambiosSinPublicar = null,
}) {
  const resumen = $('resumen-reparto');
  const lista = $('lista-reparto');
  // Un día marcado sin reparto (D74): el bot ya no lo ofrece, pero lo que se anotó antes hay que moverlo.
  const cerrado =
    sinReparto !== null
      ? h(
          'p',
          { clase: 'aviso-sin-reparto' },
          h('b', {}, 'Día sin reparto'),
          sinReparto ? ` (${sinReparto})` : '',
          reparto.paradas.length + reparto.sinConfirmar > 0
            ? '. Estos pedidos hay que cambiarlos a otro día.'
            : '. El bot no lo ofrece a los clientes.',
        )
      : null;
  const titulo = h('div', {}, h('h2', { clase: 'titulo-reparto' }, `Reparto del ${fechaLarga(reparto.fecha)}`), cerrado);
  const sinConfirmar =
    reparto.sinConfirmar > 0
      ? h(
          'p',
          { clase: 'revision' },
          reparto.sinConfirmar === 1
            ? 'Hay 1 pedido de este día sin confirmar: todavía no está en la lista. '
            : `Hay ${reparto.sinConfirmar} pedidos de este día sin confirmar: todavía no están en la lista. `,
          boton('Verlos', 'boton boton-chico', () => verPorConfirmarDelDia(reparto.fecha)),
        )
      : null;
  resumen.hidden = false;

  if (reparto.paradas.length === 0) {
    resumen.replaceChildren(titulo, sinConfirmar ?? '');
    lista.replaceChildren(h('p', { clase: 'vacio' }, 'No hay entregas confirmadas para este día.'));
    return;
  }
  const cifra = (numero, palabra) => h('li', {}, h('b', {}, String(numero)), ` ${palabra}`);
  resumen.replaceChildren(
    titulo,
    h(
      'ul',
      { clase: 'cifras' },
      cifra(reparto.paradas.length, reparto.paradas.length === 1 ? 'parada' : 'paradas'),
      ...TAMANOS_DE_MAYOR_A_MENOR.filter(([tipo]) => reparto.carga[tipo] > 0).map(([tipo, nombre]) =>
        cifra(reparto.carga[tipo], `de ${nombre}`),
      ),
      reparto.envasesARetirar > 0
        ? cifra(reparto.envasesARetirar, reparto.envasesARetirar === 1 ? 'vacío extra por retirar' : 'vacíos extra por retirar')
        : null,
      reparto.entregadas > 0 ? cifra(reparto.entregadas, reparto.entregadas === 1 ? 'entregada' : 'entregadas') : null,
      reparto.cargas.length > 1 ? cifra(reparto.cargas.length, 'viajes del furgón') : null,
    ),
    // La lista y el mapa arman los viajes igual; solo cambia el orden: sin ruta publicada, la lista va por comuna.
    reparto.paradas.length > 1
      ? h(
          'p',
          { clase: 'suave nota-ruta' },
          reparto.publicada
            ? 'En el orden de la ruta publicada: el mismo que ve el repartidor.'
            : 'Ordenada por comuna. En «Ruta eficiente y mapa» puedes calcular el orden más corto y publicarlo para el repartidor.',
        )
      : null,
    (reparto.publicada ? lineaDePublicacion(publicacion, reparto.fecha) : null) ?? '',
    lineaDeCambiosSinPublicar(cambiosSinPublicar) ?? '',
    sinConfirmar ?? '',
    lineaDelRepartidor(seguimiento) ?? '',
    cierreDelDia(caja) ?? '',
    h(
      'div',
      { clase: 'acciones' },
      boton('Copiar lista', 'boton boton-principal', () => copiar(texto, 'Lista copiada: pégala en WhatsApp.')),
      boton('Copiar para Excel', 'boton', () => copiar(tsv, 'Copiado: pégalo en Excel o en la app de rutas.')),
      h(
        'a',
        {
          clase: 'boton',
          href: `/admin/api/reparto.csv?fecha=${encodeURIComponent(reparto.fecha)}`,
          download: `reparto-${reparto.fecha}.csv`,
        },
        'Descargar archivo',
      ),
    ),
  );
  // Con más de un viaje (el furgón lleva 65 bidones de 20 L, D60, D111), un título antes de la primera parada de cada carga.
  const conCargas = reparto.cargas.length > 1;
  lista.replaceChildren(
    ...reparto.paradas.flatMap((parada) => {
      const carga = conCargas ? reparto.cargas.find((c) => c.desde === parada.orden) : undefined;
      const titulo = carga
        ? h(
            'h3',
            { clase: `titulo-carga${carga.excedeFurgon ? ' excede' : ''}` },
            `Viaje ${carga.numero}: ${textoDeCarga(carga)}${carga.excedeFurgon ? ' (no cabe en un viaje: divídelo)' : ''}`,
          )
        : null;
      const tarjeta = tarjetaDeParada(parada, entregas[parada.idPedido], motivos, mensajes[parada.idPedido], seguimiento);
      return titulo ? [titulo, tarjeta] : [tarjeta];
    }),
  );
}

function pintarDiaDelReparto() {
  const hoy = hoyEnSantiago();
  $('reparto-hoy').setAttribute('aria-pressed', String(estado.fechaReparto === hoy));
  $('reparto-manana').setAttribute('aria-pressed', String(estado.fechaReparto === sumarDias(hoy, 1)));
  $('fecha-reparto').value = estado.fechaReparto;
}

function elegirDiaDelReparto(fecha) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return;
  estado.fechaReparto = fecha;
  pintarDiaDelReparto();
  void recargarVistaActual();
}

async function cargarReparto() {
  estado.fechaReparto ||= hoyEnSantiago();
  pintarDiaDelReparto();
  const turno = ++estado.turnoDeCarga;
  const datos = await api(`/api/reparto?fecha=${encodeURIComponent(estado.fechaReparto)}`);
  if (turno !== estado.turnoDeCarga) return;
  const firma = JSON.stringify(datos);
  if (firma === estado.firmas.reparto) return;
  estado.firmas.reparto = firma;
  pintarReparto(datos);
  rutaDelDia().actualizar(estado.fechaReparto, $('ruta-del-dia').open);
  void cargarEstadisticas(); // solo si está abierta y cambió el día
}

let rutaDelDiaCreada = null;
/** La sección del mapa (D63), creada la primera vez que se usa. */
function rutaDelDia() {
  rutaDelDiaCreada ??= crearRutaDelDia({
    contenedor: $('contenido-ruta'),
    api,
    h,
    boton,
    avisar,
    // El orden publicado cambia la lista del reparto: se pide de nuevo sin esperar la próxima consulta.
    alPublicar: () => {
      estado.firmas.reparto = '';
      void cargarReparto();
    },
  });
  return rutaDelDiaCreada;
}

// ---- Bidones entregados (D65) ----

const formatoDiaDeBarra = new Intl.DateTimeFormat('es-CL', { timeZone: 'UTC', weekday: 'short', day: 'numeric' });
let estadisticasDe = null; // el día de las que están a la vista

function detalleDeBidones(b) {
  const partes = TAMANOS_DE_MAYOR_A_MENOR.filter(([tipo]) => b[tipo] > 0).map(([tipo, nombre]) => `${b[tipo]} de ${nombre}`);
  return partes.length > 1 ? ` (${partes.join(', ')})` : '';
}

function pintarEstadisticas(e) {
  const cifra = (titulo, b) => h('li', {}, h('b', {}, String(b.total)), ` ${titulo}${detalleDeBidones(b)}`);
  const maximo = Math.max(1, ...e.dias.map((d) => d.bidones.total));
  const barras = h(
    'ol',
    { clase: 'grafico', 'aria-label': 'Bidones entregados en los últimos 14 días' },
    ...e.dias.map((d) => {
      const barra = h('span', { clase: 'grafico-barra' });
      barra.style.width = `${Math.round((d.bidones.total / maximo) * 100)}%`; // por CSSOM: la política de contenido no deja estilos en línea
      return h(
        'li',
        {},
        h('span', { clase: 'grafico-dia' }, formatoDiaDeBarra.format(new Date(`${d.fecha}T12:00:00Z`)).replace('.', '')),
        h('span', { clase: 'grafico-fondo' }, barra),
        h('span', { clase: 'grafico-numero' }, String(d.bidones.total)),
      );
    }),
  );
  const vacios =
    e.vacios.length === 0
      ? h('p', { clase: 'suave' }, 'No hay vacíos pendientes: en cada entrega el repartidor retiró los que tocaban.')
      : h(
          'ul',
          { clase: 'lista-vacios' },
          ...e.vacios
            .slice(0, 30)
            .map((v) =>
              h(
                'li',
                {},
                h('b', {}, `${v.faltan} ${v.faltan === 1 ? 'vacío' : 'vacíos'}`),
                ` · ${v.nombre || 'Sin nombre'} · `,
                enlaceWhatsApp(v.telefono),
                ` · última vez el ${fechaLarga(v.ultimoDia)}`,
              ),
            ),
        );
  // Mensajes de WhatsApp del bot este mes contra los 1.000 gratis de Meta (D113): rojo desde el aviso de 800.
  const m = e.mensajes;
  const mensajes = m
    ? h(
        'p',
        { clase: m.enviados >= m.aviso ? 'falta' : 'suave' },
        h('b', {}, `${m.enviados} de ${m.gratis}`),
        ` mensajes de WhatsApp enviados por el bot este mes${m.enviados >= m.gratis ? ': ya se cobran' : m.enviados >= m.aviso ? ': cerca del tope gratis' : ' (gratis hasta los ' + m.gratis + ')'}. Lo que escribe una persona desde la app no cuenta.`,
      )
    : null;
  $('contenido-estadisticas').replaceChildren(
    ...(mensajes ? [mensajes] : []),
    h(
      'ul',
      { clase: 'cifras' },
      cifra(`el ${fechaLarga(e.hasta)}`, e.dia),
      cifra('esta semana', e.semana),
      cifra('este mes', e.mes),
      cifra('el mes pasado', e.mesAnterior),
    ),
    h('h3', { clase: 'titulo-carga' }, 'Últimos 14 días'),
    barras,
    h('h3', { clase: 'titulo-carga' }, 'Vacíos por retirar'),
    h(
      'p',
      { clase: 'suave' },
      'Clientes a los que, al entregar, el repartidor les retiró menos vacíos de los que había (desde el mes pasado).',
    ),
    vacios,
  );
}

// ---- Días sin reparto (D74) ----

async function cargarDiasSinReparto() {
  const lista = $('lista-dias-sin-reparto');
  try {
    const { dias } = await api('/api/dias-sin-reparto');
    estado.opciones.diasSinReparto = Object.fromEntries(dias.map((dia) => [dia.fecha, dia.motivo ?? '']));
    $('cuenta-dias-sin-reparto').textContent = dias.length > 0 ? `· ${dias.length} ${dias.length === 1 ? 'marcado' : 'marcados'}` : '';
    lista.replaceChildren(
      ...(dias.length === 0
        ? [h('li', { clase: 'suave' }, 'No hay días marcados desde hoy.')]
        : dias.map((dia) =>
            h(
              'li',
              {},
              h('span', {}, h('b', {}, fechaLarga(dia.fecha)), dia.motivo ? ` · ${dia.motivo}` : ''),
              boton('Quitar', 'boton boton-chico', () => void quitarDiaSinReparto(dia)),
            ),
          )),
    );
  } catch (falla) {
    lista.replaceChildren(h('li', { clase: 'falta' }, falla.message));
  }
}

async function marcarDiaSinReparto(evento) {
  evento.preventDefault();
  const formulario = evento.currentTarget;
  const fecha = formulario.elements.fecha.value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return avisar('Elige el día.', true);
  const botonMarcar = formulario.querySelector('button[type=submit]');
  botonMarcar.disabled = true;
  try {
    const { pedidos } = await api('/api/dias-sin-reparto', { fecha, motivo: formulario.elements.motivo.value });
    formulario.reset();
    const verlos = () => {
      estado.grupo = 'todos';
      estado.fecha = fecha;
      limpiarBusqueda();
      $('filtro-fecha').value = fecha;
      pintarFiltros();
      void activarVista('pedidos');
    };
    if (pedidos > 0)
      avisar(`Marcado. El ${fechaLarga(fecha)} ya tiene ${pedidos} ${pedidos === 1 ? 'pedido' : 'pedidos'}: cámbialos de día.`, false, {
        texto: 'Verlos',
        alHacerClic: verlos,
      });
    else avisar(`Listo: el ${fechaLarga(fecha)} no hay reparto. El bot ya no lo ofrece.`);
  } catch (falla) {
    avisar(falla.message, true);
  } finally {
    botonMarcar.disabled = false;
  }
  estado.firmas.reparto = '';
  await Promise.all([cargarDiasSinReparto(), recargarVistaActual(), cargarOpciones()]);
}

async function quitarDiaSinReparto(dia) {
  try {
    await api('/api/dias-sin-reparto/quitar', { fecha: dia.fecha });
    avisar(`Listo: el ${fechaLarga(dia.fecha)} vuelve a tener reparto.`);
  } catch (falla) {
    avisar(falla.message, true);
  }
  estado.firmas.reparto = '';
  await Promise.all([cargarDiasSinReparto(), recargarVistaActual(), cargarOpciones()]);
}

async function cargarEstadisticas() {
  const hasta = estado.fechaReparto || hoyEnSantiago();
  if (!$('bidones-entregados').open || estadisticasDe === hasta) return;
  try {
    pintarEstadisticas(await api(`/api/estadisticas?hasta=${encodeURIComponent(hasta)}`));
    estadisticasDe = hasta;
  } catch (falla) {
    $('contenido-estadisticas').replaceChildren(h('p', { clase: 'falta' }, falla.message));
  }
}

/** Desde el reparto: los pedidos de ese día que todavía nadie confirmó. */
async function verPorConfirmarDelDia(fecha) {
  estado.grupo = 'por_confirmar';
  estado.fecha = fecha;
  limpiarBusqueda();
  $('filtro-fecha').value = fecha;
  pintarFiltros();
  await activarVista('pedidos');
}

// ---- Avisos ----

function tarjetaDeAviso(aviso) {
  const [texto, color] = AVISOS[aviso.tipo] ?? [aviso.tipo, ''];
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
    aviso.texto ? h('blockquote', { clase: 'cita' }, h('small', {}, 'El cliente escribió'), h('div', {}, aviso.texto)) : null,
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
          boton('Marcar resuelto', 'boton boton-principal', (evento) => resolverAviso(aviso, evento.currentTarget)),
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
const fotosAbiertas = new Map(); // id del aviso → { url, mime }

function bloqueDeComprobante(aviso) {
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

async function pedirComprobante(id) {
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

function pintarAvisos(avisos) {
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
async function pintarNotaDeUrgentes() {
  try {
    if (equipoConAvisos === null) equipoConAvisos = (await api('/api/push')).equipoConAvisos ?? null;
  } catch {
    return;
  }
  $('nota-urgentes').hidden = equipoConAvisos !== 0;
}

async function cargarAvisos() {
  const turno = ++estado.turnoDeCarga;
  void pintarNotaDeUrgentes();
  const { avisos } = await api(`/api/avisos?estado=${estado.estadoDeAvisos}`);
  if (turno !== estado.turnoDeCarga) return;
  const firma = JSON.stringify([estado.estadoDeAvisos, avisos]);
  if (firma === estado.firmas.avisos) return;
  estado.firmas.avisos = firma;
  pintarAvisos(avisos);
}

async function resolverAviso(aviso, elementoBoton) {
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
async function reabrirAviso(aviso, elementoBoton) {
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
async function verPedido(idDePedido) {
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

// ---- Qué mostrar, y cuándo recargar ----

function pintarFiltros() {
  for (const b of $('filtros-pedidos').querySelectorAll('[data-grupo]'))
    b.setAttribute('aria-pressed', String(b.dataset.grupo === estado.grupo));
  for (const b of $('filtros-avisos').querySelectorAll('[data-estado]'))
    b.setAttribute('aria-pressed', String(b.dataset.estado === estado.estadoDeAvisos));
  $('quitar-fecha').hidden = estado.fecha === '';
}

function construirFiltros() {
  $('filtros-pedidos').append(
    ...GRUPOS.map(([clave, texto]) =>
      h(
        'button',
        {
          type: 'button',
          'data-grupo': clave,
          'aria-pressed': 'false',
          onclick: () => {
            estado.grupo = clave;
            pintarFiltros();
            void recargarVistaActual();
          },
        },
        texto,
      ),
    ),
    h(
      'label',
      { clase: 'filtro-fecha' },
      'Entrega del día',
      h('input', {
        type: 'date',
        id: 'filtro-fecha',
        onchange: (evento) => {
          estado.fecha = evento.currentTarget.value;
          pintarFiltros();
          void recargarVistaActual();
        },
      }),
    ),
    h(
      'button',
      {
        type: 'button',
        id: 'quitar-fecha',
        clase: 'boton boton-chico',
        onclick: () => {
          estado.fecha = '';
          $('filtro-fecha').value = '';
          pintarFiltros();
          void recargarVistaActual();
        },
      },
      'Todos los días',
    ),
  );

  $('filtros-avisos').append(
    ...[
      ['abierto', 'Abiertos'],
      ['resuelto', 'Resueltos'],
    ].map(([clave, texto]) =>
      h(
        'button',
        {
          type: 'button',
          'data-estado': clave,
          'aria-pressed': 'false',
          onclick: () => {
            estado.estadoDeAvisos = clave;
            pintarFiltros();
            void recargarVistaActual();
          },
        },
        texto,
      ),
    ),
  );
  pintarFiltros();
}

function limpiarBusqueda() {
  estado.buscar = '';
  $('buscar-pedidos').value = '';
}

let esperaDelBuscador;
function alEscribirEnElBuscador(evento) {
  const texto = evento.currentTarget.value.trim();
  clearTimeout(esperaDelBuscador);
  esperaDelBuscador = setTimeout(() => {
    // Con una sola letra no se busca: se vuelve a la lista normal.
    estado.buscar = texto.length >= 2 ? texto : '';
    void recargarVistaActual();
  }, ESPERA_AL_BUSCAR_MS);
}

function activarVista(nombre) {
  estado.vista = nombre;
  for (const vista of VISTAS) {
    const activa = vista === nombre;
    const pestana = $(`pestana-${vista}`);
    if (pestana) {
      pestana.setAttribute('aria-selected', String(activa));
      pestana.tabIndex = activa ? 0 : -1;
    }
    $(`vista-${vista}`).hidden = !activa;
  }
  $('ir-equipo').setAttribute('aria-pressed', String(nombre === 'equipo'));
  pintarSeleccion(); // la barra de "Confirmar" es solo de Pedidos
  return recargarVistaActual();
}

// ---- Hoy: lo que hay que hacer ahora, en una pantalla (D70) ----

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
/** "60 bidones de 20 L" o, con otros tamaños encima, "60 de 20 L y 8 de 12 y 10 L": solo los de 20 L cuentan para el furgón (D111). */
function textoDeCarga(carga) {
  const otros = carga.totalBidones - carga.de20L;
  if (otros <= 0) return `${carga.de20L} ${carga.de20L === 1 ? 'bidón' : 'bidones'} de 20 L`;
  return carga.de20L > 0 ? `${carga.de20L} de 20 L y ${otros} de 12 y 10 L` : `${otros} de 12 y 10 L`;
}

const bidonesDe = (reparto) => Object.values(reparto?.carga ?? {}).reduce((suma, n) => suma + (Number(n) || 0), 0);

/** El próximo día de reparto después de hoy: el domingo no se reparte. */
function proximoDiaDeReparto(hoy) {
  const manana = sumarDias(hoy, 1);
  return new Date(`${manana}T12:00:00Z`).getUTCDay() === 0 ? sumarDias(hoy, 2) : manana;
}

/**
 * "Les toca pedir" recorre todos los pedidos (D58): en Hoy se pide como mucho cada 30 minutos, no en cada sondeo. Un
 * cliente que se atrasa no cambia de un minuto a otro, y así no se gastan las lecturas gratis de la base.
 */
const PORPEDIR_VIGENCIA_MS = 30 * 60 * 1000;
let porPedirGuardado = { en: 0, valor: null };
async function porPedirDeHoy() {
  if (porPedirGuardado.valor && Date.now() - porPedirGuardado.en < PORPEDIR_VIGENCIA_MS) return porPedirGuardado.valor;
  const valor = await api('/api/clientes/por-pedir');
  porPedirGuardado = { en: Date.now(), valor };
  return valor;
}

async function cargarHoy() {
  const hoy = hoyEnSantiago();
  const siguiente = proximoDiaDeReparto(hoy);
  const turno = ++estado.turnoDeCarga;
  const resultados = await Promise.allSettled([
    api(`/api/reparto?fecha=${hoy}`),
    api(`/api/reparto?fecha=${siguiente}`),
    api('/api/avisos?estado=abierto'),
    porPedirDeHoy(),
  ]);
  if (turno !== estado.turnoDeCarga) return;
  if (resultados.every((r) => r.status === 'rejected')) throw resultados[0].reason; // sin conexión: lo avisa quien llamó
  const [repartoHoy, repartoSiguiente, avisos, porPedir] = resultados.map((r) => (r.status === 'fulfilled' ? r.value : null));
  const datos = {
    hoy,
    siguiente,
    resumen: estado.resumen,
    repartoHoy,
    repartoSiguiente: repartoSiguiente?.reparto ?? null,
    cerradoSiguiente: repartoSiguiente?.sinReparto ?? null,
    avisos: avisos?.avisos ?? null,
    porPedir: porPedir?.clientes?.length ?? null,
  };
  const firma = JSON.stringify(datos);
  if (firma === estado.firmas.hoy) return;
  estado.firmas.hoy = firma;
  pintarHoy(datos);
}

function filaDeHoy({ texto, detalle, tono = '', alTocar }) {
  return h(
    'li',
    {},
    h(
      'button',
      { type: 'button', clase: `fila-hoy ${tono}`, onclick: alTocar },
      h('span', { clase: 'fila-hoy-texto' }, texto),
      detalle ? h('span', { clase: 'fila-hoy-detalle' }, detalle) : null,
    ),
  );
}

/**
 * Mientras quedan entregas hoy: dónde se vio al repartidor y lo que viene (especificación móvil, D92). Se muestra la hora
 * de la última ubicación, no "hace N min": la pantalla no se vuelve a dibujar si nada cambió y ese texto quedaría viejo.
 * Las próximas entregas, solo con la ruta publicada: sin ella no se sabe el orden.
 */
function filasDelRepartidor(repartoHoy, irAParada) {
  const reparto = repartoHoy?.reparto;
  const seguimiento = repartoHoy?.seguimiento ?? null;
  const entregas = repartoHoy?.entregas ?? {};
  if (!reparto) return [];
  const pendientes = reparto.paradas.filter((p) => p.estado !== 'Entregado' && !entregas[p.idPedido]?.noEntregado);
  if (pendientes.length === 0) return [];
  const filas = [];
  const r = seguimiento?.repartidor ?? null;
  if (r) {
    const hora = formatoHora.format(new Date(r.en * 1000));
    filas.push(
      filaDeHoy({
        texto: r.enVivo ? `${r.nombre || 'Repartidor'} · en vivo` : `${r.nombre || 'Repartidor'} · última ubicación a las ${hora}`,
        detalle: r.enVivo ? `Última ubicación: ${hora}` : 'Se actualiza mientras tiene la app abierta en la ruta',
        tono: r.enVivo ? 'en-vivo' : 'tranquila',
        alTocar: () => irAParada(seguimiento.siguiente),
      }),
    );
  } else if (seguimiento) {
    filas.push(
      filaDeHoy({
        texto: 'Sin ubicación del repartidor hoy',
        detalle: 'Aparece cuando inicia la ruta en su app',
        tono: 'tranquila',
        alTocar: () => irAParada(null),
      }),
    );
  }
  const publicacion = repartoHoy?.publicacion ?? null;
  if (reparto.publicada && publicacion && publicacion.vistaVersion !== null && publicacion.vistaVersion < publicacion.version) {
    filas.push(
      filaDeHoy({
        texto: `El repartidor no ha visto el cambio de ruta de las ${formatoHora.format(new Date(publicacion.publicadaEn * 1000))}`,
        detalle: 'Avísale por WhatsApp para que revise su app',
        tono: 'con-algo',
        alTocar: () => irAParada(null),
      }),
    );
  }
  if (reparto.publicada) {
    const quien = (p) => `${p.nombre || p.direccion || 'Sin nombre'}${p.comuna ? ` (${p.comuna})` : ''}`;
    const [primera, ...resto] = pendientes;
    const ventana = seguimiento?.horas?.[primera.idPedido];
    const despues = resto.slice(0, 2).map(quien);
    const masAun = resto.length - despues.length;
    filas.push(
      filaDeHoy({
        texto: `${resto.length === 0 ? 'Última entrega' : 'Siguiente'}: ${quien(primera)}${ventana ? ` · ${ventanaEnTexto(ventana)} aprox.` : ''}`,
        detalle: despues.length > 0 ? `Después: ${despues.join(', ')}${masAun > 0 ? ` y ${plural(masAun, 'más', 'más')}` : ''}` : null,
        alTocar: () => irAParada(primera.idPedido),
      }),
    );
  }
  return filas;
}

function pintarHoy({ hoy, siguiente, resumen, repartoHoy, repartoSiguiente, cerradoSiguiente = null, avisos, porPedir }) {
  const cerradoHoy = repartoHoy?.sinReparto ?? null;
  $('titulo-hoy').textContent = fechaLarga(hoy);
  const porConfirmar = resumen?.porConfirmar ?? 0;
  const urgentes = avisos ? avisos.filter((a) => AVISOS_URGENTES.has(a.tipo)).length : 0;
  const abiertos = avisos ? avisos.length : (resumen?.avisosAbiertos ?? 0);
  const reparto = repartoHoy?.reparto ?? null;
  const caja = repartoHoy?.caja ?? null;
  const paradas = reparto?.paradas.length ?? 0;

  // La respuesta a "¿cómo va el día?" en una frase.
  const frase = [
    paradas > 0 ? `${reparto.entregadas} de ${plural(paradas, 'entrega', 'entregas')}` : null,
    caja && caja.efectivo.esperado > 0
      ? `${pesos.format(caja.efectivo.cobrado)} de ${pesos.format(caja.efectivo.esperado)} en efectivo`
      : null,
    porConfirmar > 0 ? `${porConfirmar} por confirmar` : null,
    urgentes > 0 ? plural(urgentes, 'aviso urgente', 'avisos urgentes') : null,
  ].filter(Boolean);
  $('frase-hoy').textContent = frase.length > 0 ? `${frase.join(' · ')}.` : 'Sin entregas para hoy y nada pendiente.';

  const irAPedidos = () => {
    estado.grupo = 'por_confirmar';
    estado.fecha = '';
    limpiarBusqueda();
    $('filtro-fecha').value = '';
    pintarFiltros();
    void activarVista('pedidos');
  };
  const irAlReparto = async (fecha, idParada = null) => {
    estado.fechaReparto = fecha;
    await activarVista('reparto');
    if (idParada) document.getElementById(`parada-${idParada}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const problemasDelReparto = caja
    ? [
        caja.noSePudo > 0 ? `${caja.noSePudo} no se ${caja.noSePudo === 1 ? 'pudo' : 'pudieron'} entregar` : null,
        caja.efectivo.entregadosSinCobrar > 0
          ? `${plural(caja.efectivo.entregadosSinCobrar, 'efectivo', 'efectivos')} sin marcar cobrado`
          : null,
      ].filter(Boolean)
    : [];
  const filas = [
    filaDeHoy({
      texto: porConfirmar > 0 ? `${plural(porConfirmar, 'pedido', 'pedidos')} por confirmar` : 'Nada por confirmar',
      detalle: porConfirmar > 0 ? 'Puedes elegir varios y confirmarlos juntos' : 'Cuando llegue uno, suena un aviso',
      tono: porConfirmar > 0 ? 'con-algo' : 'tranquila',
      alTocar: irAPedidos,
    }),
    filaDeHoy({
      texto: abiertos > 0 ? `${plural(abiertos, 'aviso abierto', 'avisos abiertos')}` : 'Sin avisos abiertos',
      detalle:
        urgentes > 0
          ? `${plural(urgentes, 'es urgente', 'son urgentes')}: reclamo o falla`
          : abiertos > 0
            ? 'Comprobantes, facturas y mensajes para una persona'
            : null,
      tono: urgentes > 0 ? 'urgente' : abiertos > 0 ? 'con-algo' : 'tranquila',
      alTocar: () => {
        estado.estadoDeAvisos = 'abierto';
        pintarFiltros();
        void activarVista('avisos');
      },
    }),
    filaDeHoy({
      texto:
        cerradoHoy !== null
          ? `Hoy no hay reparto${cerradoHoy ? ` (${cerradoHoy})` : ''}`
          : paradas > 0
            ? `Reparto de hoy: ${reparto.entregadas} de ${plural(paradas, 'entrega', 'entregas')}`
            : 'Hoy no hay entregas confirmadas',
      detalle:
        cerradoHoy !== null && paradas + (reparto?.sinConfirmar ?? 0) > 0
          ? `Tiene ${plural(paradas + reparto.sinConfirmar, 'pedido', 'pedidos')}: cámbialos de día`
          : problemasDelReparto.length > 0
            ? `${problemasDelReparto.join(' · ')}`
            : paradas > 0
              ? plural(bidonesDe(reparto), 'bidón', 'bidones')
              : reparto?.sinConfirmar > 0
                ? `${plural(reparto.sinConfirmar, 'pedido de hoy está', 'pedidos de hoy están')} sin confirmar`
                : null,
      tono:
        cerradoHoy !== null
          ? paradas + (reparto?.sinConfirmar ?? 0) > 0
            ? 'urgente'
            : 'tranquila'
          : problemasDelReparto.length > 0
            ? 'urgente'
            : paradas > 0
              ? 'con-algo'
              : 'tranquila',
      alTocar: () => irAlReparto(hoy),
    }),
    ...(cerradoHoy === null ? filasDelRepartidor(repartoHoy, (idParada) => irAlReparto(hoy, idParada)) : []),
    repartoSiguiente
      ? (() => {
          const pedidosSiguiente = repartoSiguiente.paradas.length + repartoSiguiente.sinConfirmar;
          if (cerradoSiguiente !== null) {
            return filaDeHoy({
              texto: `El ${fechaLarga(siguiente)} no hay reparto${cerradoSiguiente ? ` (${cerradoSiguiente})` : ''}`,
              detalle:
                pedidosSiguiente > 0
                  ? `Tiene ${plural(pedidosSiguiente, 'pedido', 'pedidos')}: cámbialos de día`
                  : 'El bot no lo ofrece a los clientes',
              tono: pedidosSiguiente > 0 ? 'urgente' : 'tranquila',
              alTocar: () => irAlReparto(siguiente),
            });
          }
          return filaDeHoy({
            texto:
              repartoSiguiente.paradas.length > 0
                ? `${plural(repartoSiguiente.paradas.length, 'entrega', 'entregas')} para el ${fechaLarga(siguiente)}`
                : `Nada confirmado para el ${fechaLarga(siguiente)}`,
            detalle:
              [
                repartoSiguiente.paradas.length > 0 ? plural(bidonesDe(repartoSiguiente), 'bidón', 'bidones') : null,
                repartoSiguiente.sinConfirmar > 0 ? `${repartoSiguiente.sinConfirmar} sin confirmar` : null,
              ]
                .filter(Boolean)
                .join(' · ') || null,
            tono: pedidosSiguiente > 0 ? 'con-algo' : 'tranquila',
            alTocar: () => irAlReparto(siguiente),
          });
        })()
      : null,
    porPedir !== null
      ? filaDeHoy({
          texto: porPedir > 0 ? `${plural(porPedir, 'cliente le toca', 'clientes les toca')} pedir` : 'Ningún cliente atrasado',
          detalle: porPedir > 0 ? 'Escríbeles antes de que se queden sin agua' : null,
          tono: porPedir > 0 ? 'con-algo' : 'tranquila',
          alTocar: () => {
            const desplegable = $('por-pedir');
            const yaAbierto = desplegable.open;
            desplegable.open = true;
            void activarVista('clientes');
            if (yaAbierto) void cargarPorPedir();
          },
        })
      : null,
  ].filter(Boolean);
  $('lista-hoy').replaceChildren(...filas);
}

async function recargarVistaActual() {
  try {
    await {
      hoy: cargarHoy,
      pedidos: cargarPedidos,
      clientes: cargarClientes,
      reparto: cargarReparto,
      cobros: cargarCobros,
      avisos: cargarAvisos,
      equipo: cargarEquipo,
    }[estado.vista]();
    estado.ultimaCarga = Date.now();
    // Que se vea de cuándo son los datos: si el teléfono estuvo sin señal, la hora queda atrás (Prompt Maestro, D88).
    $('actualizado').replaceChildren(
      h('span', { clase: 'actualizado-palabra' }, 'Actualizado '),
      formatoHora.format(new Date(estado.ultimaCarga)),
    );
    $('actualizado').hidden = false;
  } catch (falla) {
    avisar(falla.message, true);
  }
}

/** Después de una acción propia: se recarga la lista y se actualizan los contadores sin sonar por lo que uno mismo hizo. */
async function refrescar() {
  await Promise.all([recargarVistaActual(), sondear({ silencioso: true })]);
}

function pintarContadores({ porConfirmar, avisosAbiertos }) {
  for (const [id, cantidad] of [
    ['cuenta-pedidos', porConfirmar],
    ['cuenta-avisos', avisosAbiertos],
  ]) {
    $(id).hidden = cantidad === 0;
    $(id).textContent = String(cantidad);
  }
  actualizarTitulo();
}

/** Pregunta lo mínimo al servidor y recién recarga la lista si algo cambió (o si pasó un minuto, por si acaso). */
async function sondear({ silencioso = false } = {}) {
  if (!silencioso) {
    if (estado.sondeando) return; // ya hay una consulta en camino
    estado.sondeando = true;
  }
  try {
    const { resumen } = await api('/api/estado');
    const volvio = estado.sinConexion;
    marcarConexion(true);
    const anterior = estado.resumen;
    estado.resumen = resumen;
    pintarContadores(resumen);
    if (silencioso) return;
    if (anterior) avisarDeNovedades(anterior, resumen);
    const cambio = !anterior || Object.keys(resumen).some((clave) => resumen[clave] !== anterior[clave]);
    if (volvio || cambio || Date.now() - estado.ultimaCarga > REFRESCO_FORZADO_MS) await recargarVistaActual();
  } catch (falla) {
    // La sesión vencida ya quedó marcada dentro de `api`.
    if (!falla.sesionVencida) marcarConexion(false, falla.message);
  } finally {
    if (!silencioso) estado.sondeando = false;
  }
}

function programarSondeo() {
  setTimeout(
    async () => {
      await sondear(); // no lanza: los fallos quedan en el aviso de conexión
      programarSondeo();
    },
    document.hidden ? INTERVALO_OCULTO_MS : INTERVALO_MS,
  );
}

// ---- Clientes (D53): una ficha por cliente, con sus teléfonos, direcciones y pedidos ----

let clienteAbierto = null;
let busquedaDeClientes = '';
let esperaDeClientes;

function direccionLegible(direccion) {
  if (!direccion) return 'sin dirección';
  return [direccion.direccion, direccion.comuna].filter(Boolean).join(', ');
}

function tarjetaDeCliente(cliente) {
  const tipo = ETIQUETAS.tipoCliente[cliente.tipoCliente];
  return h(
    'article',
    { clase: 'tarjeta persona' },
    h(
      'div',
      { clase: 'tarjeta-cabecera' },
      h('span', { clase: 'persona-nombre' }, cliente.nombre || 'Sin nombre'),
      cliente.tipoCliente ? h('span', { clase: 'insignia azul' }, tipo) : null,
    ),
    h('div', { clase: 'cliente' }, ...cliente.telefonos.map(enlaceWhatsApp)),
    h(
      'div',
      { clase: 'datos' },
      h('span', {}, h('b', {}, 'Dirección: '), direccionLegible(cliente.direccion)),
      h('span', {}, h('b', {}, 'Pedidos: '), cliente.pedidos),
      cliente.ultimoPedido ? h('span', {}, h('b', {}, 'Último: '), fechaLarga(cliente.ultimoPedido)) : null,
    ),
    h(
      'div',
      { clase: 'acciones' },
      boton('Ver ficha', 'boton', () => void abrirCliente(cliente.id)),
    ),
  );
}

async function cargarClientes() {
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
function escribirleA(cliente) {
  const enlace = enlaceParaAvisar(cliente.telefonos[0], textoDeRecordatorio({ nombre: cliente.nombre }));
  return enlace ? boton('Escribirle', 'boton boton-principal', () => window.open(enlace, '_blank', 'noopener,noreferrer')) : null;
}

/** A quién le toca pedir (D58). Se carga al abrir el desplegable: lee todos los pedidos, así que no va con cada recarga. */
async function cargarPorPedir() {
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
        h(
          'article',
          { clase: 'tarjeta persona' },
          h(
            'div',
            { clase: 'tarjeta-cabecera' },
            h('span', { clase: 'persona-nombre' }, c.nombre || 'Sin nombre'),
            h('span', { clase: 'insignia ambar' }, `${c.diasSinPedir} días sin pedir`),
          ),
          h('div', { clase: 'cliente' }, ...c.telefonos.map(enlaceWhatsApp)),
          h(
            'div',
            { clase: 'datos' },
            h('span', {}, h('b', {}, 'Suele pedir: '), `cada ${c.cadaDias} días`),
            h('span', {}, h('b', {}, 'Último: '), fechaLarga(c.ultimo)),
          ),
          h(
            'div',
            { clase: 'acciones' },
            escribirleA(c),
            boton('Ver ficha', 'boton', () => void abrirCliente(c.id)),
          ),
        ),
      ),
      ...(nota ? [nota] : []),
    );
  } catch (falla) {
    lista.replaceChildren(h('p', { clase: 'vacio' }, 'No se pudo revisar ahora. Intenta de nuevo en un rato.'));
  }
}

function alBuscarClientes(evento) {
  clearTimeout(esperaDeClientes);
  const texto = evento.currentTarget.value.trim();
  esperaDeClientes = setTimeout(() => {
    busquedaDeClientes = texto.length >= 2 ? texto : '';
    void recargarVistaActual();
  }, ESPERA_AL_BUSCAR_MS);
}

function fichaDelCliente(cliente, pedidos, fijo) {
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
  const campoTelefono = h('input', { type: 'tel', inputmode: 'tel', placeholder: '9 1234 5678', maxlength: 20, autocomplete: 'off' });
  const campoUnir = h('input', {
    type: 'tel',
    inputmode: 'tel',
    placeholder: 'Teléfono del otro cliente',
    maxlength: 20,
    autocomplete: 'off',
  });
  return h(
    'div',
    { clase: 'ficha' },
    h('h3', {}, 'Teléfonos'),
    h('div', { clase: 'cliente' }, ...cliente.telefonos.map(enlaceWhatsApp)),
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
async function olvidarCliente(cliente) {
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
function seccionDePedidoFijo(cliente, fijo) {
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

async function guardarFijo(cliente, datos) {
  if (!datos.proximaFecha) return errorDeCliente('Elige la fecha de la próxima entrega.');
  try {
    await api(`/api/clientes/${cliente.id}/fijo`, datos);
    avisar('Pedido fijo guardado.');
    await abrirCliente(cliente.id);
  } catch (falla) {
    errorDeCliente(falla.message);
  }
}

async function abrirCliente(id) {
  try {
    const { cliente, pedidos, fijo } = await api(`/api/clientes/${id}`);
    clienteAbierto = cliente;
    const formulario = $('formulario-cliente');
    formulario.elements.nombre.value = cliente.nombre;
    formulario.elements.tipoCliente.value = cliente.tipoCliente;
    formulario.elements.notas.value = cliente.notas;
    formulario.elements.precioEspecial20L.value = cliente.precioEspecial20L ?? '';
    formulario.elements.vaciosPendientes.value = String(cliente.vaciosPendientes ?? 0);
    formulario.elements.bloqueado.checked = cliente.bloqueado === true;
    formulario.elements.credito.checked = cliente.credito === true;
    $('titulo-cliente').textContent = cliente.nombre || 'Cliente sin nombre';
    $('ficha-cliente').replaceChildren(fichaDelCliente(cliente, pedidos, fijo));
    $('error-cliente').hidden = true;
    if (!$('dialogo-cliente').open) $('dialogo-cliente').showModal();
  } catch (falla) {
    avisar(falla.message, true);
  }
}

function errorDeCliente(texto) {
  $('error-cliente').textContent = texto;
  $('error-cliente').hidden = false;
}

async function guardarCliente(evento) {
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

async function agregarTelefono(cliente, telefono) {
  if (soloDigitos(telefono).length < 8) return errorDeCliente('Escribe el teléfono completo.');
  try {
    await api(`/api/clientes/${cliente.id}/telefonos`, { telefono });
    avisar('Teléfono agregado.');
    await abrirCliente(cliente.id);
  } catch (falla) {
    errorDeCliente(falla.message);
  }
}

async function unirClientes(cliente, telefono) {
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

// ---- Equipo: quién puede entrar y con qué clave ----

const ROLES = { administrador: ['Administrador', 'azul'], repartidor: ['Repartidor', 'verde'] };
let personaDelDialogo = null; // null = repartidor nuevo; si no, la persona a la que se le cambia la clave

function tarjetaDePersona(persona) {
  const [rol, color] = ROLES[persona.rol] ?? [persona.rol, ''];
  const abiertos =
    persona.dispositivos === 0
      ? 'Ningún dispositivo con la sesión abierta'
      : `${persona.dispositivos} ${persona.dispositivos === 1 ? 'dispositivo' : 'dispositivos'} con la sesión abierta`;
  const situacion = !persona.activo
    ? 'Desactivado: no puede entrar.'
    : persona.bloqueadoHasta
      ? `Bloqueado hasta las ${formatoHora.format(new Date(persona.bloqueadoHasta * 1000))} por varios intentos con una clave equivocada. Cambiarle la clave quita el bloqueo.`
      : '';
  const acciones = [];
  if (persona.soyYo) {
    acciones.push(boton('Cambiar mi clave', 'boton', () => abrirDialogoDeUsuario(persona)));
    if (persona.dispositivos > 1) acciones.push(boton('Cerrar mis otros dispositivos', 'boton', () => void cerrarSesiones(persona)));
  } else if (persona.rol === 'repartidor') {
    acciones.push(boton('Cambiar clave', 'boton', () => abrirDialogoDeUsuario(persona)));
    if (persona.dispositivos > 0) acciones.push(boton('Cerrar sus sesiones', 'boton', () => void cerrarSesiones(persona)));
    acciones.push(
      persona.activo
        ? boton('Desactivar', 'boton boton-peligro', () => void cambiarEstadoDePersona(persona, false))
        : boton('Activar', 'boton boton-principal', () => void cambiarEstadoDePersona(persona, true)),
    );
  }
  return h(
    'article',
    { clase: 'tarjeta persona' },
    h(
      'div',
      { clase: 'tarjeta-cabecera' },
      h('span', { clase: 'persona-nombre' }, persona.nombre, persona.soyYo ? ' (tú)' : ''),
      h('span', { clase: `insignia ${color}` }, rol),
    ),
    h(
      'div',
      { clase: 'datos' },
      h('span', {}, h('b', {}, 'RUT '), persona.rut),
      h('span', {}, abiertos),
      persona.ultimoUso ? h('span', {}, `Último uso: ${cuando(persona.ultimoUso)}`) : null,
    ),
    situacion ? h('p', { clase: 'revision' }, situacion) : null,
    acciones.length > 0
      ? h('div', { clase: 'acciones' }, acciones)
      : h('p', { clase: 'suave' }, 'Su clave y sus dispositivos los administra esa persona.'),
  );
}

async function cargarEquipo() {
  const { usuarios } = await api('/api/usuarios');
  $('lista-equipo').replaceChildren(...usuarios.map(tarjetaDePersona));
  void mostrarEstadoDelRespaldo();
  void pintarPush();
}

// ---- Cobros (D107) ----

const NOMBRE_DE_FORMA = Object.fromEntries(FORMAS_DE_UN_PAGO);
const textoDeEstadoDeUnPago = { informado: 'Por verificar', verificado: 'Verificado', rechazado: 'Rechazado' };

async function cargarCobros() {
  estado.fechaCobros ||= hoyEnSantiago();
  $('fecha-cobros').value = estado.fechaCobros;
  const { porVerificar, rendicion, saldos } = await api(`/api/cobros?fecha=${encodeURIComponent(estado.fechaCobros)}`);
  pintarPorVerificar(porVerificar);
  pintarRendicion(rendicion);
  pintarSaldos(saldos);
}

async function decidirPago(pago, decision) {
  try {
    await api(`/api/pagos/${pago.id}/${decision}`, {});
    avisar(decision === 'verificar' ? 'Pago verificado.' : 'Pago rechazado: ya no cuenta.');
    await recargarVistaActual();
  } catch (falla) {
    avisar(falla.message, true);
  }
}

function pintarPorVerificar(pagos) {
  if (pagos.length === 0) {
    $('lista-por-verificar').replaceChildren(h('p', { clase: 'suave' }, 'No hay pagos por verificar.'));
    return;
  }
  $('lista-por-verificar').replaceChildren(
    ...pagos.map((pago) =>
      h(
        'article',
        { clase: 'tarjeta compacta' },
        h(
          'div',
          { clase: 'tarjeta-cabecera' },
          h('b', {}, pago.nombre || telefonoLegible(pago.telefono)),
          h('b', {}, pesos.format(pago.monto)),
        ),
        h(
          'p',
          { clase: 'suave' },
          `${NOMBRE_DE_FORMA[pago.forma] ?? pago.forma} · pedido ${pago.pedidoId}${pago.totalPedido === null ? '' : ` de ${pesos.format(pago.totalPedido)}`} · lo anotó ${pago.informadoPor} ${cuando(pago.informadoEn)}${pago.nota ? ` · ${pago.nota}` : ''}`,
        ),
        h(
          'div',
          { clase: 'acciones' },
          boton('Llegó', 'boton boton-principal', () => void decidirPago(pago, 'verificar')),
          boton('No llegó', 'boton boton-peligro', () => void decidirPago(pago, 'rechazar')),
        ),
      ),
    ),
  );
}

function pintarRendicion(r) {
  const g = r.guardada;
  const resumen = h(
    'p',
    {},
    `Efectivo cobrado por el repartidor: `,
    h('b', {}, pesos.format(r.efectivoCobrado)),
    ` en ${plural(r.cobros, 'cobro', 'cobros')}`,
    r.porVerificar > 0 ? ` (${r.porVerificar} sin verificar)` : '',
    '.',
  );
  const formulario = h(
    'form',
    { clase: 'campos', novalidate: true, onsubmit: (evento) => void guardarRendicion(evento, r) },
    h(
      'label',
      {},
      'Bencina ($)',
      h('input', { type: 'number', name: 'bencina', min: 0, max: 2000000, step: 1, inputmode: 'numeric', value: g ? g.bencina : 0 }),
    ),
    h(
      'label',
      {},
      'Entregó ($)',
      h('input', {
        type: 'number',
        name: 'entregado',
        min: 0,
        max: 20000000,
        step: 1,
        inputmode: 'numeric',
        required: true,
        value: g ? g.entregado : r.efectivoCobrado,
      }),
    ),
    h(
      'label',
      { clase: 'ancho' },
      'Nota (opcional)',
      h('input', { type: 'text', name: 'nota', maxlength: 300, autocomplete: 'off', value: g ? g.nota : '' }),
    ),
    h('p', { clase: 'error-formulario ancho', role: 'alert', hidden: true, id: 'error-rendicion' }),
    h(
      'div',
      { clase: 'acciones ancho' },
      h('button', { type: 'submit', clase: 'boton boton-principal' }, g ? 'Guardar de nuevo' : 'Rendir y verificar el efectivo'),
    ),
  );
  const estadoDeLaRendicion = !g
    ? h('p', { clase: 'suave' }, 'Todavía no se rinde este día.')
    : h(
        'p',
        { clase: g.diferencia === 0 ? 'suave' : 'falta' },
        g.diferencia === 0
          ? `Rendido por ${g.registradoPor} ${cuando(g.registradoEn)}: cuadra.`
          : g.diferencia > 0
            ? `Rendido por ${g.registradoPor} ${cuando(g.registradoEn)}: faltan ${pesos.format(g.diferencia)}.`
            : `Rendido por ${g.registradoPor} ${cuando(g.registradoEn)}: sobran ${pesos.format(-g.diferencia)}.`,
      );
  $('rendicion-dia').replaceChildren(resumen, estadoDeLaRendicion, formulario);
}

async function guardarRendicion(evento, r) {
  evento.preventDefault();
  const campos = evento.currentTarget.elements;
  const error = $('error-rendicion');
  error.hidden = true;
  if (campos.entregado.value === '') {
    error.textContent = 'Escribe cuánto efectivo entregó.';
    error.hidden = false;
    return;
  }
  try {
    const { rendicion } = await api('/api/cobros/rendicion', {
      fecha: r.fecha,
      bencina: campos.bencina.value === '' ? 0 : Number(campos.bencina.value),
      entregado: Number(campos.entregado.value),
      nota: campos.nota.value,
    });
    const d = rendicion.guardada?.diferencia ?? 0;
    avisar(
      d === 0
        ? 'Rendición guardada: cuadra.'
        : d > 0
          ? `Rendición guardada: faltan ${pesos.format(d)}.`
          : `Rendición guardada: sobran ${pesos.format(-d)}.`,
    );
    await recargarVistaActual();
  } catch (falla) {
    error.textContent = falla.message;
    error.hidden = false;
  }
}

function pintarSaldos(saldos) {
  if (saldos.length === 0) {
    $('lista-saldos').replaceChildren(h('p', { clase: 'suave' }, 'Nadie debe nada.'));
    return;
  }
  const total = saldos.reduce((suma, s) => suma + s.saldo, 0);
  $('lista-saldos').replaceChildren(
    h('p', {}, 'Total por cobrar: ', h('b', {}, pesos.format(total))),
    ...saldos.map((s) =>
      h(
        'article',
        { clase: 'tarjeta compacta' },
        h('div', { clase: 'tarjeta-cabecera' }, h('b', {}, s.nombre || telefonoLegible(s.telefono)), h('b', {}, pesos.format(s.saldo))),
        h(
          'p',
          { clase: s.credito ? 'suave' : 'falta' },
          `${plural(s.pedidos, 'pedido', 'pedidos')} · debe desde el ${fechaLarga(s.desde)}${s.credito ? ' · a crédito' : ''}`,
        ),
        s.clienteId === null
          ? null
          : h(
              'div',
              { clase: 'acciones' },
              boton('Ver cliente', 'boton boton-chico', () => void abrirCliente(s.clienteId)),
            ),
      ),
    ),
  );
}

// Los pagos de un pedido: lo que hay, y anotar otro (un abono, una transferencia).
let pedidoDePagos = null;

async function abrirPagos(id) {
  try {
    pedidoDePagos = id;
    const formulario = $('formulario-pago');
    formulario.reset();
    $('error-pago').hidden = true;
    $('titulo-pagos').textContent = `Pagos del pedido ${id}`;
    await pintarPagos(id);
    if (!$('dialogo-pagos').open) $('dialogo-pagos').showModal();
  } catch (falla) {
    avisar(falla.message, true);
  }
}

async function pintarPagos(id) {
  const datos = await api(`/api/pedidos/${encodeURIComponent(id)}/pagos`);
  $('resumen-pagos').replaceChildren(
    h(
      'p',
      {},
      datos.total === null
        ? 'Sin precio todavía. '
        : `Total ${pesos.format(datos.total)} · pagado ${pesos.format(datos.pagado)} · verificado ${pesos.format(datos.verificado)}`,
      datos.total !== null && datos.saldo > 0 ? h('b', {}, ` · falta ${pesos.format(datos.saldo)}`) : null,
      ' · ',
      h('b', {}, ETIQUETAS.estadoPago[datos.estado] ?? datos.estado),
    ),
  );
  $('lista-pagos').replaceChildren(
    ...(datos.pagos.length === 0
      ? [h('li', { clase: 'suave' }, 'Todavía no hay pagos anotados.')]
      : datos.pagos.map((p) => {
          const lineas = [
            `${pesos.format(p.monto)} · ${NOMBRE_DE_FORMA[p.forma] ?? p.forma} · ${textoDeEstadoDeUnPago[p.estado] ?? p.estado}`,
            `${p.origen === 'repartidor' ? 'Repartidor' : p.informadoPor} ${cuando(p.informadoEn)}${p.nota ? ` · ${p.nota}` : ''}`,
          ];
          return h(
            'li',
            { clase: p.estado === 'rechazado' ? 'suave' : '' },
            h('span', {}, lineas.join(' — ')),
            p.estado === 'informado'
              ? h(
                  'span',
                  { clase: 'acciones' },
                  boton('Llegó', 'boton boton-chico', () => void decidirPagoDesdePedido(p, 'verificar')),
                  boton('No llegó', 'boton boton-chico boton-peligro', () => void decidirPagoDesdePedido(p, 'rechazar')),
                )
              : null,
          );
        })),
  );
}

async function decidirPagoDesdePedido(pago, decision) {
  try {
    await api(`/api/pagos/${pago.id}/${decision}`, {});
    await pintarPagos(pedidoDePagos);
    await refrescar();
  } catch (falla) {
    avisar(falla.message, true);
  }
}

async function anotarPago(evento) {
  evento.preventDefault();
  if (!pedidoDePagos) return;
  const campos = $('formulario-pago').elements;
  const monto = Number(campos.monto.value);
  const error = $('error-pago');
  if (!Number.isInteger(monto) || monto <= 0) {
    error.textContent = 'Escribe el monto en pesos (un número entero).';
    error.hidden = false;
    return;
  }
  error.hidden = true;
  $('guardar-pago').disabled = true;
  try {
    await api(`/api/pedidos/${encodeURIComponent(pedidoDePagos)}/pagos`, {
      monto,
      forma: campos.forma.value,
      verificado: campos.verificado.checked,
      nota: campos.nota.value,
    });
    avisar('Pago anotado.');
    campos.monto.value = '';
    campos.nota.value = '';
    campos.verificado.checked = false;
    await pintarPagos(pedidoDePagos);
    await refrescar();
  } catch (falla) {
    error.textContent = falla.message;
    error.hidden = false;
  } finally {
    $('guardar-pago').disabled = false;
  }
}

// ---- Respaldo (D66) ----

const NOMBRES_DE_RESPALDO = {
  RESPALDO_PEDIDOS: 'Pedidos',
  RESPALDO_CLIENTES: 'Fichas de clientes',
  RESPALDO_PAGOS: 'Pagos',
  RESPALDO_RENDICIONES: 'Rendiciones',
  RESPALDO_PEDIDOS_FIJOS: 'Pedidos fijos',
  RESPALDO_DIAS_SIN_REPARTO: 'Días sin reparto',
};

async function mostrarEstadoDelRespaldo() {
  const lista = $('estado-respaldo');
  try {
    const { hojas } = await api('/api/respaldo/estado');
    if (hojas.length === 0) {
      lista.replaceChildren(h('li', { clase: 'suave' }, 'Todavía no se ha hecho la primera copia.'));
      return;
    }
    lista.replaceChildren(
      ...hojas.map((hoja) => {
        const nombre = NOMBRES_DE_RESPALDO[hoja.hoja] ?? hoja.hoja;
        const ultima = hoja.ultimoOk ? `última copia ${cuando(hoja.ultimoOk)}` : 'sin copias todavía';
        return h(
          'li',
          { clase: hoja.ultimoError ? 'falta' : '' },
          `${nombre}: ${ultima}${hoja.ultimoError ? `. Último error: ${hoja.ultimoError}` : ''}`,
        );
      }),
    );
  } catch (falla) {
    lista.replaceChildren(h('li', { clase: 'falta' }, falla.message));
  }
}

/** Una celda para Excel: entre comillas si hace falta, y como texto si empieza como una fórmula. */
function celdaDeExcel(valor) {
  if (typeof valor === 'number') return String(valor);
  let texto = String(valor ?? '');
  if (/^[=+\-@]/.test(texto)) texto = `'${texto}`;
  return /[";\r\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

/** Baja todos los pedidos por páginas y arma el archivo en este equipo: ninguna solicitud se hace pesada para el servidor. */
async function descargarRespaldo() {
  const boton = $('descargar-respaldo');
  boton.disabled = true;
  const lineas = [];
  let despues = '';
  let total = 0;
  try {
    for (let pagina = 0; pagina < 200; pagina++) {
      const datos = await api(`/api/respaldo?despues=${encodeURIComponent(despues)}`);
      if (pagina === 0) lineas.push(datos.encabezado.map(celdaDeExcel).join(';'));
      for (const fila of datos.filas) lineas.push(fila.map(celdaDeExcel).join(';'));
      total += datos.filas.length;
      boton.textContent = `Descargando… ${total.toLocaleString('es-CL')} pedidos`;
      if (!datos.siguiente) break;
      despues = datos.siguiente;
    }
    // El BOM y el punto y coma: así Excel en español abre el archivo con tildes y en columnas.
    const archivo = new Blob([`\ufeff${lineas.join('\r\n')}\r\n`], { type: 'text/csv;charset=utf-8' });
    const enlace = h('a', { href: URL.createObjectURL(archivo), download: `respaldo-pedidos-${hoyEnSantiago()}.csv` });
    document.body.append(enlace);
    enlace.click();
    enlace.remove();
    setTimeout(() => URL.revokeObjectURL(enlace.href), 10_000);
    avisar(`Listo: ${total.toLocaleString('es-CL')} pedidos descargados. Guarda el archivo en un lugar seguro: tiene datos de clientes.`);
  } catch (falla) {
    avisar(falla.message, true);
  } finally {
    boton.disabled = false;
    boton.textContent = 'Descargar todos los pedidos (Excel)';
  }
}

function abrirDialogoDeUsuario(persona = null) {
  personaDelDialogo = persona;
  const formulario = $('formulario-usuario');
  formulario.reset();
  for (const campo of formulario.querySelectorAll('.solo-alta')) campo.hidden = persona !== null;
  $('titulo-usuario').textContent =
    persona === null ? 'Nuevo repartidor' : persona.soyYo ? 'Cambiar mi clave' : `Cambiar la clave de ${persona.nombre}`;
  $('texto-usuario').textContent =
    persona === null
      ? 'Dile su clave en persona. Podrá entrar de inmediato desde la entrada "Repartidor".'
      : persona.soyYo
        ? 'Al guardar se cierra tu sesión en todos tus dispositivos y vuelves a entrar con la clave nueva.'
        : 'Al guardar se cierra su sesión en todos sus dispositivos y se quita el bloqueo, si lo tenía.';
  $('error-usuario').hidden = true;
  $('dialogo-usuario').showModal();
}

async function guardarUsuario(evento) {
  evento.preventDefault();
  const formulario = $('formulario-usuario');
  const fallar = (texto) => {
    $('error-usuario').textContent = texto;
    $('error-usuario').hidden = false;
  };
  const clave = formulario.elements.clave.value.trim();
  if (!/^\d{4}$/.test(clave)) return fallar('La clave tiene que ser de 4 dígitos.');
  $('guardar-usuario').disabled = true;
  try {
    if (personaDelDialogo === null) {
      await api('/api/usuarios', { nombre: formulario.elements.nombre.value, rut: formulario.elements.rut.value, clave });
      avisar('Repartidor creado.');
    } else {
      const { salir } = await api(`/api/usuarios/${personaDelDialogo.id}/clave`, { clave });
      if (salir) return location.reload(); // era la clave propia: hay que volver a entrar
      avisar('Clave cambiada.');
    }
    $('dialogo-usuario').close();
    await cargarEquipo();
  } catch (falla) {
    fallar(falla.message);
  } finally {
    $('guardar-usuario').disabled = false;
  }
}

async function cerrarSesiones(persona) {
  const respuesta = await pedirConfirmacion({
    titulo: persona.soyYo ? 'Cerrar mis otros dispositivos' : `Cerrar las sesiones de ${persona.nombre}`,
    texto: persona.soyYo
      ? 'Los demás dispositivos donde entraste tendrán que volver a pedir tu RUT y tu clave. Este queda abierto.'
      : 'Tendrá que volver a entrar con su RUT y su clave en todos sus dispositivos.',
    etiqueta: 'Cerrar sesiones',
    clase: 'boton-peligro',
    conMotivo: false,
  });
  if (!respuesta) return;
  try {
    await api(`/api/usuarios/${persona.id}/sesiones/cerrar`, {});
    avisar('Sesiones cerradas.');
    await cargarEquipo();
  } catch (falla) {
    avisar(falla.message, true);
  }
}

async function cambiarEstadoDePersona(persona, activo) {
  if (!activo) {
    const respuesta = await pedirConfirmacion({
      titulo: `Desactivar a ${persona.nombre}`,
      texto: 'No podrá entrar y se cierran sus sesiones. Se puede volver a activar cuando quieras.',
      etiqueta: 'Desactivar',
      clase: 'boton-peligro',
      conMotivo: false,
    });
    if (!respuesta) return;
  }
  try {
    await api(`/api/usuarios/${persona.id}/estado`, { activo });
    avisar(activo ? 'Usuario activado.' : 'Usuario desactivado.');
    await cargarEquipo();
  } catch (falla) {
    avisar(falla.message, true);
  }
}

async function salirDelPanel() {
  try {
    await api('/api/sesion/salir', {});
  } catch {
    /* si no hay conexión, igual se vuelve a la portada */
  }
  location.href = '/';
}

// ---- Avisos sonoros y del navegador ----

let audio = null;

/** Los navegadores solo dejan sonar después de un clic o una tecla de la persona: se prepara en la primera. */
function prepararAudio() {
  try {
    audio ??= new (window.AudioContext ?? window.webkitAudioContext)();
    if (audio.state === 'suspended') void audio.resume();
  } catch {
    audio = null;
  }
}

function pitar() {
  if (!audio || audio.state !== 'running') return;
  const inicio = audio.currentTime;
  for (const [frecuencia, desfase] of [
    [880, 0],
    [1175, 0.2],
  ]) {
    const oscilador = audio.createOscillator();
    const volumen = audio.createGain();
    oscilador.frequency.value = frecuencia;
    volumen.gain.setValueAtTime(0.0001, inicio + desfase);
    volumen.gain.exponentialRampToValueAtTime(0.25, inicio + desfase + 0.02);
    volumen.gain.exponentialRampToValueAtTime(0.0001, inicio + desfase + 0.18);
    oscilador.connect(volumen).connect(audio.destination);
    oscilador.start(inicio + desfase);
    oscilador.stop(inicio + desfase + 0.2);
  }
}

function notificarDelNavegador(cuerpo, titulo = 'Brunen: hay novedades') {
  if (!('Notification' in window) || Notification.permission !== 'granted' || !document.hidden) return;
  try {
    const notificacion = new Notification(titulo, { body: cuerpo, tag: 'brunen-panel', renotify: true });
    notificacion.addEventListener('click', () => {
      window.focus();
      notificacion.close();
    });
  } catch {
    /* algunos navegadores de celular no dejan crear notificaciones así */
  }
}

function avisarDeNovedades(antes, ahora) {
  if (ahora.porConfirmar <= antes.porConfirmar && ahora.ultimoAviso <= antes.ultimoAviso) return;
  pitar();
  notificarDelNavegador(`${ahora.porConfirmar} por confirmar · ${ahora.avisosAbiertos} avisos abiertos`);
}

async function activarAvisosDelNavegador() {
  prepararAudio();
  try {
    await Notification.requestPermission();
  } catch {
    /* el navegador no lo permite */
  }
  mostrarBotonDeAvisos();
  // Con el permiso dado, el mismo botón deja también los avisos al teléfono (D115) si el servidor los tiene.
  if (Notification.permission === 'granted') await activarPush({ silencioso: true });
}

// ---- Avisos en el teléfono (D115) ----

const SOPORTA_PUSH = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
let infoPush = null; // lo que dice el servidor: { disponible, clavePublica, dispositivos, equipoConAvisos }

function bytesDeBase64Url(texto) {
  const limpio = texto.replace(/-/g, '+').replace(/_/g, '/');
  const binario = atob(limpio + '='.repeat((4 - (limpio.length % 4)) % 4));
  return Uint8Array.from(binario, (c) => c.charCodeAt(0));
}

async function suscripcionDeEsteDispositivo() {
  if (!SOPORTA_PUSH) return null;
  try {
    const registro = await navigator.serviceWorker.getRegistration('/admin/');
    return registro ? await registro.pushManager.getSubscription() : null;
  } catch {
    return null;
  }
}

async function pintarPush() {
  const texto = $('estado-push');
  const botones = { activar: $('activar-push'), probar: $('probar-push'), desactivar: $('desactivar-push') };
  for (const boton of Object.values(botones)) boton.hidden = true;
  if (!SOPORTA_PUSH) {
    texto.textContent = 'Este navegador no puede recibir notificaciones. En iPhone, abre el panel desde el ícono de la pantalla de inicio.';
    return;
  }
  try {
    infoPush = await api('/api/push');
  } catch (falla) {
    texto.textContent = falla.message;
    return;
  }
  if (!infoPush.disponible) {
    texto.textContent = 'Los avisos al teléfono todavía no están configurados en el servidor: avisa a Franco.';
    return;
  }
  if (Notification.permission === 'denied') {
    texto.textContent = 'Bloqueaste las notificaciones de este panel. Actívalas en los ajustes del teléfono o del navegador y vuelve aquí.';
    return;
  }
  const suscripcion = await suscripcionDeEsteDispositivo();
  if (suscripcion) {
    texto.textContent = `Activados en este dispositivo. Tu correo tiene ${infoPush.dispositivos} ${infoPush.dispositivos === 1 ? 'dispositivo' : 'dispositivos'} con avisos.`;
    botones.probar.hidden = false;
    botones.desactivar.hidden = false;
  } else {
    texto.textContent = 'Desactivados en este dispositivo.';
    botones.activar.hidden = false;
  }
}

async function activarPush({ silencioso = false } = {}) {
  const texto = $('estado-push');
  try {
    infoPush ||= await api('/api/push');
    if (!SOPORTA_PUSH || !infoPush.disponible) return;
    if (Notification.permission !== 'granted' && (await Notification.requestPermission()) !== 'granted') {
      await pintarPush();
      return;
    }
    await navigator.serviceWorker.register('/admin/sw.js', { scope: '/admin/' });
    const registro = await navigator.serviceWorker.ready;
    const suscripcion =
      (await registro.pushManager.getSubscription()) ??
      (await registro.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytesDeBase64Url(infoPush.clavePublica) }));
    await api('/api/push/suscribir', suscripcion.toJSON());
    infoPush = null;
    equipoConAvisos = null; // que la pestaña Avisos vuelva a preguntar
    await pintarPush();
  } catch (falla) {
    if (!silencioso) texto.textContent = falla.message || 'No se pudieron activar los avisos en este dispositivo.';
  }
}

async function desactivarPush() {
  try {
    const suscripcion = await suscripcionDeEsteDispositivo();
    if (suscripcion) {
      await api('/api/push/baja', { endpoint: suscripcion.endpoint });
      await suscripcion.unsubscribe();
    }
  } catch (falla) {
    $('estado-push').textContent = falla.message || 'No se pudieron desactivar.';
    return;
  }
  infoPush = null;
  equipoConAvisos = null;
  await pintarPush();
}

async function probarPush() {
  const texto = $('estado-push');
  try {
    const { enviados } = await api('/api/push/prueba', {});
    texto.textContent =
      enviados > 0
        ? 'Listo: te mandamos un aviso de prueba. Si no lo ves en unos segundos, revisa los ajustes de notificaciones del teléfono.'
        : 'No se pudo enviar el aviso de prueba. Prueba desactivar y activar de nuevo.';
  } catch (falla) {
    texto.textContent = falla.message;
  }
}

function mostrarBotonDeAvisos() {
  $('activar-avisos').hidden = !('Notification' in window) || Notification.permission !== 'default';
}

// ---- Arranque ----

/** Llena los desplegables de pago, documento y tipo de cliente. Los que admiten "sin definir" empiezan con esa opción. */
function llenarListasDePago(opciones = {}) {
  const tipos = ['', ...(opciones.tipoCliente ?? ['hogar', 'minimarket', 'empresa'])];
  $('formulario-cliente').elements.tipoCliente.replaceChildren(
    ...tipos.map((valor) => h('option', { value: valor }, ETIQUETAS.tipoCliente[valor] ?? valor)),
  );
  const formulario = $('formulario-editar');
  for (const campo of CAMPOS_DE_PAGO) {
    const valores = opciones[campo] ?? Object.keys(ETIQUETAS[campo]).filter(Boolean);
    const conVacio = campo === 'estadoPago' ? valores.filter((v) => ESTADOS_DE_PAGO_A_MANO.includes(v)) : ['', ...valores];
    formulario.elements[campo].replaceChildren(...conVacio.map((valor) => h('option', { value: valor }, ETIQUETAS[campo][valor] ?? valor)));
  }
}

/** Las comunas que se atienden (para escribirlas siempre igual) y la fecha de entrega sugerida para un pedido nuevo. */
/** Bajo la fecha del pedido: domingo, sábado corto, fecha pasada o día sin reparto (D101). No impide guardar. */
function revisarFechaDelEditor() {
  const pista = $('pista-fecha');
  const aviso = avisoDeFecha($('formulario-editar').elements.fecha.value, hoyEnSantiago(), estado.opciones.diasSinReparto ?? {});
  pista.textContent = aviso;
  pista.hidden = !aviso;
}

async function cargarOpciones() {
  try {
    const opciones = await api('/api/opciones');
    const { comunas, fechaSugerida } = opciones;
    estado.opciones = {
      comunas: comunas ?? [],
      fechaSugerida: fechaSugerida ?? '',
      precios: Array.isArray(opciones.precios) ? opciones.precios : [],
      diasSinReparto: opciones.diasSinReparto && typeof opciones.diasSinReparto === 'object' ? opciones.diasSinReparto : {},
    };
    llenarListasDePago(opciones);
    $('lista-comunas').replaceChildren(...estado.opciones.comunas.map((comuna) => h('option', { value: comuna })));
  } catch {
    /* sin opciones el formulario funciona igual: la comuna y la fecha se escriben a mano */
  }
}

function iniciar() {
  construirFiltros();
  llenarListasDePago(); // con las listas conocidas, por si las opciones del servidor tardan
  mostrarBotonDeAvisos();

  PESTANAS.forEach((vista, i) => {
    const pestana = $(`pestana-${vista}`);
    pestana.addEventListener('click', () => void activarVista(vista));
    pestana.addEventListener('keydown', (evento) => {
      if (evento.key !== 'ArrowLeft' && evento.key !== 'ArrowRight') return;
      evento.preventDefault();
      const otra = PESTANAS[(i + (evento.key === 'ArrowRight' ? 1 : PESTANAS.length - 1)) % PESTANAS.length];
      void activarVista(otra);
      $(`pestana-${otra}`).focus();
    });
  });

  $('ir-equipo').addEventListener('click', () => void activarVista('equipo'));
  $('nuevo-pedido-hoy').addEventListener('click', () => abrirNuevoPedido());
  $('empezar-de-nuevo').addEventListener('click', empezarDeNuevo);
  $('elegir-todos').addEventListener('change', (evento) => elegirTodos(evento.currentTarget.checked));
  $('confirmar-elegidos').addEventListener(
    'click',
    () => void confirmarPedidos(pedidosALaVista.filter((pedido) => elegidos.has(pedido.id))),
  );
  $('formulario-editar').addEventListener('input', resumirMasDatos);
  $('formulario-editar').addEventListener('change', resumirMasDatos);
  $('salir').addEventListener('click', () => void salirDelPanel());
  $('nuevo-repartidor').addEventListener('click', () => abrirDialogoDeUsuario());
  $('formulario-usuario').addEventListener('submit', (evento) => void guardarUsuario(evento));
  $('cancelar-usuario').addEventListener('click', () => $('dialogo-usuario').close());
  $('formulario-usuario').elements.rut.addEventListener('input', (evento) => {
    evento.currentTarget.value = darFormatoAlRut(evento.currentTarget.value);
  });
  $('formulario-usuario').elements.clave.addEventListener('input', (evento) => {
    evento.currentTarget.value = evento.currentTarget.value.replace(/\D/g, '').slice(0, 4);
  });

  $('buscar-clientes').addEventListener('input', alBuscarClientes);
  $('por-pedir').addEventListener('toggle', (evento) => {
    if (evento.currentTarget.open) void cargarPorPedir();
  });
  $('formulario-cliente').addEventListener('submit', (evento) => void guardarCliente(evento));
  $('formulario-pago').addEventListener('submit', (evento) => void anotarPago(evento));
  $('cerrar-pagos').addEventListener('click', () => $('dialogo-pagos').close());
  $('formulario-pago').elements.forma.replaceChildren(...FORMAS_DE_UN_PAGO.map(([valor, texto]) => h('option', { value: valor }, texto)));
  $('fecha-cobros').addEventListener('change', (evento) => {
    estado.fechaCobros = evento.currentTarget.value || hoyEnSantiago();
    void cargarCobros();
  });
  $('cerrar-cliente').addEventListener('click', () => $('dialogo-cliente').close());

  $('nuevo-pedido').addEventListener('click', () => abrirNuevoPedido());
  $('buscar-pedidos').addEventListener('input', alEscribirEnElBuscador);
  $('formulario-editar').elements.telefono.addEventListener('change', () => void reconocerCliente());
  $('llenar-con-mensaje').addEventListener('click', () => void llenarConMensaje());
  // Al pegar se llena solo: no hace falta tocar el botón.
  $('texto-pegado').addEventListener('paste', () => setTimeout(() => void llenarConMensaje(), 0));
  $('reparto-hoy').addEventListener('click', () => elegirDiaDelReparto(hoyEnSantiago()));
  $('reparto-manana').addEventListener('click', () => elegirDiaDelReparto(sumarDias(hoyEnSantiago(), 1)));
  $('fecha-reparto').addEventListener('change', (evento) => elegirDiaDelReparto(evento.currentTarget.value));
  // Clientes por comuna y en el mapa (D75): se arma la primera vez que se abre; tocar una comuna filtra la lista.
  let mapaDeClientes = null;
  $('clientes-por-comuna').addEventListener('toggle', (evento) => {
    if (!evento.currentTarget.open) return;
    mapaDeClientes ??= crearMapaDeClientes({
      contenedor: $('contenido-por-comuna'),
      api,
      h,
      alElegirComuna: (comuna) => {
        const buscador = $('buscar-clientes');
        buscador.value = comuna;
        buscador.dispatchEvent(new Event('input', { bubbles: true }));
        $('lista-clientes').scrollIntoView({ behavior: 'smooth', block: 'start' });
      },
    });
    void mapaDeClientes.abrir();
  });
  $('dias-sin-reparto').addEventListener('toggle', (evento) => {
    if (evento.currentTarget.open) void cargarDiasSinReparto();
  });
  $('formulario-dia-sin-reparto').addEventListener('submit', (evento) => void marcarDiaSinReparto(evento));
  $('formulario-dia-sin-reparto').elements.fecha.min = hoyEnSantiago();
  $('bidones-entregados').addEventListener('toggle', (evento) => {
    if (evento.currentTarget.open) {
      estadisticasDe = null; // al abrir se piden de nuevo: pudo haber entregas desde la última vez
      void cargarEstadisticas();
    }
  });
  $('descargar-respaldo').addEventListener('click', () => void descargarRespaldo());
  $('ruta-del-dia').addEventListener('toggle', (evento) => {
    if (evento.currentTarget.open) rutaDelDia().abrir(estado.fechaReparto || hoyEnSantiago());
  });
  void cargarOpciones();

  $('activar-avisos').addEventListener('click', () => void activarAvisosDelNavegador());
  $('activar-push').addEventListener('click', () => void activarPush());
  $('desactivar-push').addEventListener('click', () => void desactivarPush());
  $('probar-push').addEventListener('click', () => void probarPush());
  $('formulario-editar').addEventListener('submit', (evento) => void guardarEdicion(evento));
  $('cancelar-editar').addEventListener('click', () => $('dialogo-editar').close());
  $('formulario-editar').elements.fecha.addEventListener('change', revisarFechaDelEditor);
  $('agregar-linea').addEventListener('click', () => {
    $('editar-lineas').append(filaDeLinea());
    actualizarTotalDelEditor();
  });
  $('editar-lineas').addEventListener('input', actualizarTotalDelEditor);
  $('dialogo-editar').addEventListener('close', () => {
    pedidoEnEdicion = null;
    anotandoNuevo = false;
  });

  document.addEventListener('pointerdown', prepararAudio);
  document.addEventListener('keydown', prepararAudio);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void sondear();
  });

  $('lista-pedidos').replaceChildren(h('p', { clase: 'vacio' }, 'Cargando…'));
  void sondear();
  programarSondeo();
}

function fallarAlArrancar(texto) {
  $('ingreso').replaceChildren(
    h(
      'div',
      { clase: 'ingreso' },
      h('h1', { clase: 'ingreso-titulo' }, 'Brunen'),
      h('p', { clase: 'error-formulario' }, texto),
      boton('Reintentar', 'boton', () => location.reload()),
    ),
  );
  $('ingreso').hidden = false;
}

/** Recarga la página para que Cloudflare Access vuelva a pedir el código por correo, sin quedar en un ciclo si eso falla. */
function recargarUnaVez() {
  let ultima = 0;
  try {
    ultima = Number(sessionStorage.getItem('brunen-recarga') ?? 0);
    sessionStorage.setItem('brunen-recarga', String(Date.now()));
  } catch {
    /* sin almacenamiento: se recarga igual */
  }
  if (Date.now() - ultima < 15_000) return fallarAlArrancar('No se pudo comprobar tu acceso. Cierra esta ventana y vuelve a abrir Brunen.');
  location.reload();
}

/**
 * Antes de mostrar nada se comprueba quién es. Llegar hasta aquí ya significa haber pasado por Cloudflare Access; falta
 * el RUT y la clave (o, la primera vez, elegirlos).
 */
async function arrancar() {
  registrarAplicacion();
  let sesion;
  try {
    sesion = await pedir('/admin/api/sesion');
  } catch {
    return fallarAlArrancar('Sin conexión. Revisa tu internet e intenta de nuevo.');
  }
  if (sesion.redirigida || sesion.estado === 401) return recargarUnaVez();
  if (sesion.estado !== 200 || !sesion.datos)
    return fallarAlArrancar('El panel no está disponible en este momento. Intenta de nuevo en un rato.');

  const { usuario, primerIngreso, correo } = sesion.datos;
  if (usuario) {
    $('usuario').textContent = usuario.nombre;
    $('barra').hidden = false;
    $('aplicacion').hidden = false;
    return iniciar();
  }
  mostrarIngreso({
    contenedor: $('ingreso'),
    titulo: primerIngreso ? 'Crea tu clave' : 'Administrador',
    descripcion: primerIngreso
      ? `Es tu primer ingreso con ${correo}. Elige el RUT y la clave con los que vas a entrar.`
      : 'Entra con tu RUT y tu clave.',
    rutaEntrar: primerIngreso ? '/admin/api/sesion/primer-ingreso' : '/admin/api/sesion/entrar',
    primerIngreso,
    alEntrar: () => location.reload(),
  });
}

void arrancar();
