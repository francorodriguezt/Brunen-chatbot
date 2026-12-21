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
export const loQueFaltaParaConfirmar = ({ total, direccion }) =>
  [total === null && 'el precio', !direccion.trim() && 'la dirección'].filter(Boolean).join(' y ');

/** Se puede confirmar junto a otros, sin mirarlo: con precio, con dirección y en zona. Lo demás se confirma de a uno. */
export const seConfirmaJuntoAOtros = (pedido) =>
  pedido.estado === 'Pendiente_Confirmacion' && pedido.total !== null && pedido.direccion.trim() !== '';
