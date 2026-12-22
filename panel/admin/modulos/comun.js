/** Constantes, el estado compartido de la pantalla y cómo se arman los elementos. Parte de la pantalla de administración (D139). */

// Cada consulta es una solicitud al Worker (el plan gratis permite 100.000 al día): con la pestaña a la vista se consulta
// seguido para enterarse rápido de un pedido, y con la pestaña oculta o la ventana tapada, más espaciado.
export const INTERVALO_MS = 8000;
export const INTERVALO_OCULTO_MS = 20_000;
export const REFRESCO_FORZADO_MS = 60_000;
/** La lista de Clientes es la que más lee de la base y casi no cambia: se recarga sola cada 10 minutos (D167). */
export const REFRESCO_DE_CLIENTES_MS = 10 * 60_000;

/**
 * Si la pantalla se vuelve a pedir sola. Escondida (otra pestaña, el teléfono bloqueado), nunca: el plan gratis tiene un
 * tope diario de filas leídas y una ventana olvidada lo gastaba sin que nadie la mirara (D167). Al volver a verla se
 * recarga. `hace`: milisegundos desde la última carga.
 */
export function debeRecargar({ vista, oculta, volvio, cambio, hace }) {
  // En Bot no se recarga sola (D157): borraría la nota a medio escribir y movería la lista mientras se revisa.
  if (oculta || vista === 'bot') return false;
  if (vista === 'clientes') return volvio || hace > REFRESCO_DE_CLIENTES_MS;
  return volvio || cambio || hace > REFRESCO_FORZADO_MS;
}
export const ZONA = 'America/Santiago';
export const MAX_LINEAS = 5; // el mismo tope que impone el servidor

export const PESTANAS = ['hoy', 'pedidos', 'clientes', 'reparto', 'cobros', 'avisos'];
// Equipo se abre desde la barra de arriba y Bot desde su fila en Hoy: se usan poco y así caben las pestañas en el celular.
export const VISTAS = [...PESTANAS, 'equipo', 'bot'];

/** La pestaña que pide una dirección del panel ("/admin/#pedidos"), o null si no pide ninguna (D152). */
export const vistaDeLaDireccion = (direccion) => {
  const ancla = String(direccion).split('#')[1] ?? '';
  return PESTANAS.includes(ancla) ? ancla : null;
};
export const DESHACER_MS = 10_000; // lo que dura el aviso con "Deshacer"
export const ESPERA_AL_BUSCAR_MS = 350; // se busca cuando la persona deja de escribir, no en cada letra

export const GRUPOS = [
  ['por_confirmar', 'Por confirmar'],
  ['confirmados', 'Confirmados'],
  ['atrasados', 'De días anteriores'],
  ['cerrados', 'Cerrados'],
  ['todos', 'Todos'],
];

export const VACIO_DE_PEDIDOS = {
  por_confirmar: 'No hay pedidos por confirmar. Cuando llegue uno, suena un aviso.',
  confirmados: 'No hay pedidos confirmados.',
  atrasados: 'No quedó ningún pedido sin entregar de días anteriores.',
  cerrados: 'Todavía no hay pedidos entregados ni cancelados.',
  todos: 'Todavía no hay pedidos.',
};

export const ESTADOS = {
  Pendiente_Confirmacion: { texto: 'Por confirmar', color: 'ambar' },
  Fuera_de_zona: { texto: 'Fuera de zona', color: 'rojo' },
  Confirmado: { texto: 'Confirmado', color: 'azul' },
  En_Ruta: { texto: 'En ruta', color: 'azul' },
  Entregado: { texto: 'Entregado', color: 'verde' },
  Cancelado: { texto: 'Cancelado', color: '' },
};

export const AVISOS = {
  reclamo: ['Reclamo', 'rojo'],
  incidencia: ['Problema en el reparto', 'rojo'],
  error: ['Falla del sistema', 'rojo'],
  factura: ['Factura', 'ambar'],
  proveedor: ['Proveedor', 'ambar'],
  pago: ['Comprobante o pago', 'verde'],
  envases: ['Envases', ''],
  no_entendido: ['Mensaje no entendido', 'ambar'],
  escalamiento: ['Para una persona', 'ambar'],
};
export const AVISOS_URGENTES = new Set(['reclamo', 'incidencia', 'error']);

export const TIPOS_BIDON = [
  ['10L', '10 L'],
  ['12L', '12 L'],
  ['20L', '20 L'],
];
export const TAMANOS_DE_MAYOR_A_MENOR = [...TIPOS_BIDON].reverse(); // para el reparto: primero los de 20 L
export const NOMBRE_BIDON = Object.fromEntries(TIPOS_BIDON.map(([valor, texto]) => [valor, `Bidón ${texto}`]));

// Cómo se muestra cada valor de pago, documento y tipo de cliente (D52). Las listas vienen del servidor.
export const ETIQUETAS = {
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
export const CAMPOS_DE_PAGO = ['formaPago', 'estadoPago', 'documento', 'tipoCliente'];
// Lo que una persona puede elegir a mano en el editor. "Abonado" y "Por verificar" los fijan los pagos (D107).
export const ESTADOS_DE_PAGO_A_MANO = ['pendiente', 'pagado'];
export const FORMAS_DE_UN_PAGO = [
  ['efectivo', 'Efectivo'],
  ['transferencia', 'Transferencia'],
  ['redcompra', 'Redcompra'],
  ['webpay', 'Webpay'],
  ['otro', 'Otro'],
];

export const MENSAJE_DE_CAMBIO = {
  Confirmado: 'Pedido confirmado.',
  En_Ruta: 'Pedido en ruta.',
  Entregado: 'Pedido entregado.',
  Cancelado: 'Pedido cancelado.',
  Pendiente_Confirmacion: 'Pedido reabierto.',
};

export const estado = {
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
  /** Hubo una novedad que la pantalla todavía no muestra (por ejemplo, mientras estaba escondida). */
  porRecargar: false,
  sondeando: false,
  sinConexion: false,
  sesionVencida: false,
  fallosSeguidos: 0,
};
export const historiales = new Map(); // id de pedido -> historial ya cargado
export const historialesAbiertos = new Set(); // los que la persona dejó desplegados

export const $ = (id) => document.getElementById(id);

/** En el teléfono los botones de un grupo se deslizan: deja a la vista el que está marcado, sin mover la página. */
export function dejarMarcadoALaVista(grupo) {
  const marcado = grupo.querySelector('[aria-pressed="true"]');
  if (!marcado) return;
  const [g, m] = [grupo.getBoundingClientRect(), marcado.getBoundingClientRect()];
  grupo.scrollLeft += m.left - g.left - (g.width - m.width) / 2;
}

/** Crea un elemento. `clase` es el class; las claves "onclick", "onchange"... son eventos; false/null se ignoran. */
export function h(etiqueta, atributos = {}, ...hijos) {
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

export const boton = (texto, clase, alHacerClic) => h('button', { type: 'button', clase, onclick: alHacerClic }, texto);
