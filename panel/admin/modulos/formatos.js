/** Formatos de fechas, horas, montos y teléfonos. Parte de la pantalla de administración (D139). */

import { ESTADOS, ZONA, h } from '/admin/modulos/comun.js';

// ---- Formatos ----

export const pesos = new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 });
export const formatoHora = new Intl.DateTimeFormat('es-CL', { timeZone: ZONA, hour: '2-digit', minute: '2-digit', hour12: false });
export const formatoDiaCorto = new Intl.DateTimeFormat('es-CL', { timeZone: ZONA, day: 'numeric', month: 'short' });
export const formatoDiaClave = new Intl.DateTimeFormat('en-CA', { timeZone: ZONA }); // YYYY-MM-DD
export const formatoFechaLarga = new Intl.DateTimeFormat('es-CL', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' });

/**
 * "$850 mil", "$1,2 M": para los ejes de los gráficos, donde no cabe el monto entero. Va a mano porque la forma corta del
 * navegador escribe "773,6 k", que en Chile no se usa (D195).
 */
export function pesosCortos(n) {
  const con = (valor, decimales) => valor.toLocaleString('es-CL', { maximumFractionDigits: decimales });
  if (Math.abs(n) < 1000) return pesos.format(n);
  if (Math.abs(n) < 999_500) return `$${con(n / 1000, Math.abs(n) < 10_000 ? 1 : 0)} mil`;
  return `$${con(n / 1_000_000, 1)} M`;
}

const GRUPOS_A_LA_VISTA = 5;
/** Los primeros de una lista larga y los que quedan plegados. Con uno solo de más no se pliega: el botón ocupa lo mismo. */
export const partirGrupos = (grupos) =>
  grupos.length <= GRUPOS_A_LA_VISTA + 1
    ? { primeros: grupos, resto: [] }
    : { primeros: grupos.slice(0, GRUPOS_A_LA_VISTA), resto: grupos.slice(GRUPOS_A_LA_VISTA) };

/** "2026-10-29" -> "jueves 29 de octubre". Se arma a mediodía UTC para que la zona horaria no corra el día. */
export function fechaLarga(iso) {
  const [anio, mes, dia] = String(iso).split('-').map(Number);
  if (!anio || !mes || !dia) return String(iso);
  return formatoFechaLarga.format(new Date(Date.UTC(anio, mes - 1, dia, 12))).replace(',', '');
}

const formatoFechaCorta = new Intl.DateTimeFormat('es-CL', { timeZone: 'UTC', day: 'numeric', month: 'short' });
/** "2026-10-29" -> "29 oct", y con el año si no es el de `hoy`: en una ficha antigua, "29 oct" a secas engaña. */
export function fechaCorta(iso, hoy) {
  const [anio, mes, dia] = String(iso).split('-').map(Number);
  if (!anio || !mes || !dia) return String(iso);
  const corta = formatoFechaCorta
    .format(new Date(Date.UTC(anio, mes - 1, dia, 12)))
    .replace('-', ' ')
    .replace('.', '');
  return String(hoy).startsWith(`${anio}-`) ? corta : `${corta} ${anio}`;
}

/** Lo máximo que trae la lista de pedidos de una vez (`listarPedidos`): si llega justo eso, puede haber más. */
export const TOPE_DE_PEDIDOS = 100;
/** Lo mismo al buscar (`buscarPedidos`). */
export const TOPE_AL_BUSCAR = 50;
const FRASES_DE_PEDIDOS = {
  por_confirmar: ['espera tu confirmación', 'esperan tu confirmación'],
  confirmados: ['confirmado, todavía sin entregar', 'confirmados, todavía sin entregar'],
  atrasados: ['quedó sin entregar de un día anterior', 'quedaron sin entregar de días anteriores'],
  cerrados: ['entregado o cancelado', 'entregados o cancelados'],
  todos: ['en total', 'en total'],
};
/** Bajo el título de Pedidos: cuántos se ven y de qué, y si la lista está cortada (antes no se decía). */
export function fraseDePedidos({ cantidad, grupo, fecha = '', buscar = '', dias = null }) {
  const cortada = cantidad >= (buscar ? TOPE_AL_BUSCAR : TOPE_DE_PEDIDOS);
  if (cantidad === 0) return 'Nada por mostrar aquí.';
  const cuantos = `${cantidad} ${cantidad === 1 ? 'pedido' : 'pedidos'}`;
  if (buscar) return cortada ? `Los ${cuantos} más recientes que calzan: escribe algo más preciso.` : `${cuantos} con ese texto.`;
  const [uno, varios] = FRASES_DE_PEDIDOS[grupo];
  const cuando = fecha ? ` para el ${fechaLarga(fecha)}` : dias ? `, de los últimos ${dias} días` : '';
  if (cortada) return `Los ${cuantos} más recientes ${varios}${cuando}: elige un día o busca para ver los demás.`;
  return `${cuantos} ${cantidad === 1 ? uno : varios}${cuando}.`;
}

/** Segundos Unix -> "hoy 14:32", "ayer 09:10" o "27 oct 16:05", en hora de Santiago. */
export function cuando(segundos) {
  if (!segundos) return '';
  const fecha = new Date(segundos * 1000);
  const hora = formatoHora.format(fecha);
  const dia = formatoDiaClave.format(fecha);
  if (dia === formatoDiaClave.format(new Date())) return `hoy ${hora}`;
  if (dia === formatoDiaClave.format(new Date(Date.now() - 86_400_000))) return `ayer ${hora}`;
  return `${formatoDiaCorto.format(fecha).replace('.', '')} ${hora}`;
}

export const hoyEnSantiago = () => formatoDiaClave.format(new Date());

/** "2026-10-31" + 1 -> "2026-11-01". */
export function sumarDias(iso, dias) {
  const [anio, mes, dia] = String(iso).split('-').map(Number);
  return new Date(Date.UTC(anio, mes - 1, dia + dias)).toISOString().slice(0, 10);
}

export const soloDigitos = (telefono) => String(telefono ?? '').replace(/\D/g, '');

export function telefonoLegible(telefono) {
  const digitos = soloDigitos(telefono);
  const movil = /^56(9)(\d{4})(\d{4})$/.exec(digitos);
  return movil ? `+56 ${movil[1]} ${movil[2]} ${movil[3]}` : digitos ? `+${digitos}` : '';
}

export function enlaceWhatsApp(telefono) {
  const digitos = soloDigitos(telefono);
  if (!digitos) return h('span', { clase: 'suave' }, 'sin teléfono');
  return h('a', { href: `https://wa.me/${digitos}`, target: '_blank', rel: 'noopener noreferrer' }, telefonoLegible(digitos));
}

export const humanizarEstados = (texto) =>
  String(texto).replace(new RegExp(Object.keys(ESTADOS).join('|'), 'g'), (nombre) => ESTADOS[nombre].texto);

/**
 * Quién hizo algo, para mostrarlo (D145): el bot guarda "bot" y la operadora, su correo. "El bot, solo" deja claro que no lo
 * revisó una persona: lo que confirma solo (D126) se puede mirar con ojo crítico.
 */
export const quienHizo = (quien) => (quien === 'bot' ? 'el bot, solo' : quien);

export function totalDe(lineas) {
  if (lineas.length === 0) return null;
  let suma = 0;
  for (const linea of lineas) {
    if (!Number.isFinite(linea.precioUnitario) || !Number.isFinite(linea.cantidad)) return null;
    suma += linea.precioUnitario * linea.cantidad;
  }
  return suma;
}

/** Qué le falta a un pedido anotado a mano para salir confirmado: '' si nada, 'el precio', 'la dirección' o los dos. */
const EXPLICACION_DEL_PRECIO = { Lista: 'el precio de lista', 'Su precio': 'el precio de su ficha', Mayorista: 'el precio mayorista' };

/**
 * El precio que se sugiere para una línea al anotar a mano, o null si lo escribe la persona. Primero el de la ficha del
 * cliente (D215): su precio especial de 20 L o el mayorista, que el servidor calcula con las reglas del bot, mientras el tipo
 * elegido en el formulario sea el de su ficha. Si no, la lista por tramos (D71) para un hogar o un cliente sin tipo, con la
 * cantidad total de ese tamaño. Un minimarket o una empresa sin ese precio en su ficha se cobran distinto: van a mano.
 */
export function precioSugerido({ tipo, cantidad, tipoCliente, condiciones, tabla }) {
  const deFicha = condiciones && condiciones.tipoCliente === tipoCliente ? condiciones.precios?.[tipo] : null;
  let sugerido = null;
  if (deFicha) sugerido = { precio: deFicha.precio, etiqueta: deFicha.regla === 'mayorista' ? 'Mayorista' : 'Su precio' };
  else if (tipoCliente === '' || tipoCliente === 'hogar') {
    const tramo = (tabla ?? []).find((t) => t.tipo === tipo && cantidad >= t.desde && (t.hasta === null || cantidad <= t.hasta));
    if (tramo) sugerido = { precio: tramo.precio, etiqueta: 'Lista' };
  }
  return sugerido && { ...sugerido, explicacion: EXPLICACION_DEL_PRECIO[sugerido.etiqueta] };
}

export const loQueFaltaParaConfirmar = ({ total, direccion }) =>
  [total === null && 'el precio', !direccion.trim() && 'la dirección'].filter(Boolean).join(' y ');

/** Se puede confirmar junto a otros, sin mirarlo: con precio, con dirección y en zona. Lo demás se confirma de a uno. */
export const seConfirmaJuntoAOtros = (pedido) =>
  pedido.estado === 'Pendiente_Confirmacion' && pedido.total !== null && pedido.direccion.trim() !== '';
