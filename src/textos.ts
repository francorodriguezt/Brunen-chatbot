/**
 * Textos que el bot le escribe al cliente (Etapa 4). Son BORRADORES para que el dueño los apruebe
 * (docs/PENDIENTES.md): el tono y las frases se ajustan aquí, en un solo lugar.
 *
 * Reglas de redacción: una sola respuesta por mensaje del cliente (el cupo gratis de WhatsApp es de
 * 1.000 al mes), cercana y breve, sin inventar datos: horarios, comunas y precios salen del documento
 * de conocimiento o de las hojas, nunca de la memoria del modelo.
 */

import { COMUNAS_ATENDIDAS, esComunaAtendida } from './comunas';
import { diaSemana, fechaHoraLocal } from './despacho';
import { fechaEnPalabras } from './fechas';
import type { PropuestaEntrega } from './entrega';
import type { EstadoDeMiPedido } from './llegada';
import type { ItemInterpretado } from './interprete';
import { HORA_DE_CORTE, NOMBRE_DEL_NEGOCIO, REPARTO } from './negocio';
import { formatearCLP, type TipoBidon, type TramoPrecio } from './precios';

const litros = (tipo: TipoBidon): string => tipo.replace('L', ' L');
const bidones = (cantidad: number): string => (cantidad === 1 ? 'bidón' : 'bidones');

// Un negocio no tiene "primer nombre": "¡Listo Minimarket!" suena raro (D164). Se saluda con el nombre completo.
const ES_NEGOCIO =
  /^(?:mini|minimarket|market|supermercado|almacen|botilleria|panaderia|pasteleria|amasanderia|verduleria|carniceria|provisiones|kiosko|kiosco|quiosco|bazar|tienda|local|restaurante?|restorant?|cafe|cafeteria|hotel|hostal|residencia|residencial|colegio|escuela|liceo|jardin|sala|universidad|instituto|clinica|consulta|centro|farmacia|veterinaria|peluqueria|barberia|salon|gimnasio|gym|taller|ferreteria|lavanderia|imprenta|constructora|inmobiliaria|comercial|distribuidora|importadora|transportes|servicios|sociedad|empresa|oficina|edificio|condominio|comunidad|iglesia|parroquia|fundacion|corporacion|municipalidad)$/;
const ES_TRATO = /^(?:don|dona|sr|sra|srta|senor|senora|senorita)$/;

/** Cómo saludar: "Ana", "Don Pedro" o "Minimarket Beto". */
function primerNombre(nombre: string): string {
  const palabras = nombre.trim().split(/\s+/);
  const primera = (palabras[0] ?? '').normalize('NFD').replace(/[̀-ͯ.]/g, '').toLowerCase();
  if (ES_NEGOCIO.test(primera)) return palabras.slice(0, 4).join(' ');
  return palabras.slice(0, ES_TRATO.test(primera) ? 2 : 1).join(' ');
}

const LISTA_COMUNAS = COMUNAS_ATENDIDAS.join(', ');

// Estilo (D126, Franco 2026-12-01): respuestas con algo de vida. Un emoji por idea y siempre relacionado: 👋😊 al saludar,
// 📍 para lugares, un reloj para las horas, 📅 para fechas, 💳 para el pago, ♻️ para los vacíos, ✅ cuando algo quedó listo.
// Sin pasarse: máximo uno o dos por frase, y el texto se entiende igual sin ellos.

/** El reloj que corresponde a la hora ("10" → 🕙), para acompañar un horario. */
const RELOJES = ['🕛', '🕐', '🕑', '🕒', '🕓', '🕔', '🕕', '🕖', '🕗', '🕘', '🕙', '🕚'] as const;
export const reloj = (hora: number): string => RELOJES[((hora % 12) + 12) % 12] ?? '🕐';

export const saludo = (nombre?: string): string =>
  `¡Hola${nombre && primerNombre(nombre) ? ` ${primerNombre(nombre)}` : ''}! 👋😊 Soy el asistente de ${NOMBRE_DEL_NEGOCIO} 💧. Cuéntame qué necesitas: ¿cuántos bidones y de cuántos litros (20, 12 o 10)?`;

/** `chicos`: dijo "pequeños" o "chicos" (D128), así que solo se le pregunta por los de 12 y 10. */
export const preguntarTipo = (chicos = false): string =>
  chicos ? '💧 ¿De 12 o de 10 litros son los bidones?' : '💧 ¿De cuántos litros son los bidones: 20, 12 o 10?';

/**
 * Un cliente nuevo que ya dio su dirección en el primer mensaje (D128): se le confirma dónde se entrega en vez de volver a
 * pedírsela. Una persona confirma el pedido y le escribe si falta algo (por ejemplo su nombre).
 */
export const pedidoNuevoConDireccion = (lineas: readonly Pick<LineaTexto, 'tipo' | 'cantidad'>[], lugar: string): string =>
  `¡Hola! 👋 Anotamos tu pedido de ${resumenLineas(lineas)} 📝.\n📍 Entrega en: ${lugar}. Si algo no está bien, escríbenos.\nUna persona del equipo lo confirma y te escribe si falta algún dato (por ejemplo tu nombre).`;

/** Dijo que no dejó los vacíos (D128): sin ellos el día no se promete. */
export const sinVaciosNoPrometer = (): string =>
  '♻️ Gracias por avisar. Sin los vacíos listos no podemos asegurar la entrega: lo revisamos y te confirmamos por aquí.';

export function preguntarCantidad(items: readonly ItemInterpretado[]): string {
  const falta = items.find((item) => item.cantidad === null && item.tipo !== 'no_especificado');
  return falta && falta.tipo !== 'no_especificado'
    ? `💧 ¿Cuántos bidones de ${litros(falta.tipo)} necesitas?`
    : '💧 ¿Cuántos bidones necesitas?';
}

export const preguntarPedido = (): string => '💧 ¿Qué necesitas? Dime cuántos bidones y de cuántos litros (20, 12 o 10).';

/** A un cliente conocido que escribe "quiero pedir" sin detalle (D69): su último pedido, para que conteste solo "sí". */
export const ofrecerLoDeSiempre = (lineas: readonly Pick<LineaTexto, 'tipo' | 'cantidad'>[]): string =>
  `¿Te mandamos lo de siempre: ${resumenLineas(lineas)}? 💧 Responde «sí», o dime qué necesitas.`;

export const repetirSinHistorial = (): string =>
  'No tengo anotado tu último pedido 🤔. ¿Cuántos bidones necesitas y de cuántos litros (20, 12 o 10)?';

export const imagenRecibida = (): string => 'Recibimos tu imagen 📸. Una persona del equipo la revisará.';

/** "12:05", en la hora de Santiago. */
function horaDeSantiago(segundos: number): string {
  const { hora, minuto } = fechaHoraLocal(new Date(segundos * 1000));
  return `${hora}:${String(minuto).padStart(2, '0')}`;
}

/**
 * El horario en que se despacha ese día (conocimiento, sección 6): lunes a viernes de 10:00 a 18:00, sábado de 10:00 a 15:00.
 * Es la ventana del día, nunca una hora exacta: no se promete lo que el reparto no puede cumplir.
 */
export function ventanaDeDespacho(fecha: string): string {
  const hasta = diaSemana(fecha) === 6 ? REPARTO.sabadoHasta : REPARTO.hasta;
  return `${reloj(REPARTO.desde)} Despachamos entre las ${REPARTO.desde}:00 y las ${hasta}:00 (no podemos dar una hora exacta).`;
}

/**
 * "¿Cuándo llega?" de un cliente con pedido (D78). Dice en qué está; una hora solo como ventana aproximada y solo cuando
 * va en camino a su dirección (D80).
 */
export function estadoDeMiPedido(estado: EstadoDeMiPedido): string {
  const texto = enQueVaMiPedido(estado);
  return estado.tipo === 'en_reparto' && estado.enlace ? `${texto}\nSíguelo aquí: ${estado.enlace}` : texto;
}

function enQueVaMiPedido(estado: EstadoDeMiPedido): string {
  switch (estado.tipo) {
    case 'agendado':
      return `✅ Tu pedido está confirmado para el ${fechaEnPalabras(estado.fecha)}.\n${ventanaDeDespacho(estado.fecha)}\nSi algo cambia, te avisamos por aquí.`;
    case 'por_confirmar':
      return `📝 Tu pedido para el ${fechaEnPalabras(estado.fecha)} está anotado; lo estamos revisando y te confirmamos por aquí.`;
    case 'entregado':
      return '✅ Según nuestro registro, tu pedido de hoy ya se entregó. Si no lo recibiste, escríbenos y lo revisamos de inmediato.';
    case 'no_se_pudo':
      return '😕 Hoy no pudimos entregarte tu pedido. Una persona del equipo te escribe por aquí para coordinar un nuevo día.';
    case 'en_reparto':
      if (estado.antes === null) return '🚚 Tu pedido va en el reparto de hoy. Si algo cambia, te avisamos por aquí.';
      if (estado.antes === 0 && estado.ventana) {
        return `🚚 Tu pedido va en camino: eres la próxima entrega y llegaría entre las ${horaDeSantiago(estado.ventana.desde)} y las ${horaDeSantiago(estado.ventana.hasta)}, aprox.`;
      }
      if (estado.antes === 0) return '🚚 Tu pedido va en el reparto de hoy y eres la próxima entrega.';
      return `🚚 Tu pedido va en el reparto de hoy: antes del tuyo ${estado.antes === 1 ? 'queda 1 entrega' : `quedan ${estado.antes} entregas`}.${estado.momento ? ` Llegaría ${estado.momento}, aprox.` : ''}`;
  }
}

/** La ubicación que compartió el cliente (D77): queda para que el repartidor llegue directo. */
export const ubicacionRecibida = (): string => '¡Gracias! 📍 Guardamos tu ubicación para que el repartidor llegue directo.';

/** Un documento: los bancos chilenos suelen compartir el comprobante de transferencia en PDF. */
export const archivoRecibido = (): string => 'Recibimos tu archivo 📎. Una persona del equipo lo revisará.';

export const cancelado = (): string => 'Listo, no anoté nada 👍. Cuando quieras, escríbeme.';

/** El mensaje se recibió pero lo debe ver una persona. */
export const recibidoEscalar = (): string => 'Recibimos tu mensaje 🙌. Una persona del equipo te responderá en breve.';

/** Escribió con el teléfono oculto (D169): va con un botón de WhatsApp para compartirlo. */
export const pedirTelefono = (): string =>
  `¡Hola! 👋😊 Soy el asistente de ${NOMBRE_DEL_NEGOCIO} 💧. WhatsApp no nos muestra tu número, y lo necesitamos para anotar tu pedido y coordinar la entrega. Toca el botón para compartirlo y sigo con lo que me escribiste.`;
/** Lo mismo, si el botón no se pudo mandar. */
export const telefonoOculto = (): string =>
  `¡Hola! 👋😊 Soy el asistente de ${NOMBRE_DEL_NEGOCIO} 💧. WhatsApp no nos muestra tu número, así que una persona del equipo seguirá contigo por aquí.`;
/** Escribió el número en vez de tocar el botón: podría ser el de otra persona. */
export const telefonoEscritoAMano = (): string =>
  'Gracias 🙌. Para cuidar los datos de todos no podemos usar un número escrito: comparte el tuyo con el botón de más arriba 👆 o espera a que una persona del equipo te responda.';

/** Quiere cancelar su pedido (D126): se le pregunta por qué y lo gestiona una persona. */
export const preguntarMotivoDeCancelacion = (): string =>
  'Entiendo 😕. ¿Me cuentas por qué quieres cancelar tu pedido? Una persona del equipo lo gestiona contigo.';

/** Ya dijo por qué quiere cancelar, o contestó la pregunta de arriba (D126). */
export const cancelacionEnCurso = (): string =>
  'Gracias por contarnos 🙏. Una persona del equipo gestiona tu cancelación y te confirma por aquí.';

export const reclamo = (): string =>
  'Lamentamos el inconveniente 🙏. Ya avisamos al equipo: te contactarán a la brevedad y lo resolvemos a más tardar mañana.';

export const pagoRecibido = (): string => 'Recibimos tu aviso de pago 💳, gracias. Lo revisamos y, si falta algo, te escribimos.';

export function envasesAnotados(cantidad?: number): string {
  if (!cantidad) return '♻️ Anotado: retiramos tus envases vacíos en la próxima entrega.';
  return `♻️ Anotado: retiramos ${cantidad} ${cantidad === 1 ? 'envase vacío' : 'envases vacíos'} en tu próxima entrega.`;
}

/**
 * Solo se agrega a lo que realmente espera a una persona (un reclamo, una factura, una cancelación): el bot atiende
 * a cualquier hora (D126), pero el equipo responde en su horario.
 */
export const fueraDeHorario = (): string => `${reloj(8)} Nuestro equipo atiende de 8:00 a 21:00: te respondemos apenas abramos.`;
/** Meta entregó el mensaje sin su contenido (tipo "unsupported"): se pide repetirlo en vez de esperar a una persona (46h). */
export const mensajeSinContenido = (): string => 'No pudimos ver tu mensaje 🙏. ¿Nos lo escribes de nuevo?';

/** Despacho: docs/conocimiento_brunen.md, sección 6. El bot recibe pedidos a cualquier hora (D126). */
export const horarios = (): string =>
  `${reloj(REPARTO.desde)} Despachamos de lunes a viernes de ${REPARTO.desde}:00 a ${REPARTO.hasta}:00 y los sábados de ${REPARTO.desde}:00 a ${REPARTO.sabadoHasta}:00. No despachamos domingos ni festivos. Puedes pedir a cualquier hora: los pedidos hechos hasta las ${HORA_DE_CORTE.hora}:00 salen el mismo día; los posteriores, el siguiente día de despacho.`;

export function zona(comuna?: string): string {
  if (comuna && esComunaAtendida(comuna)) return `📍 Sí, despachamos a ${comuna}. Atendemos: ${LISTA_COMUNAS}.`;
  if (comuna) return `📍 Por ahora no despachamos a ${comuna}. Atendemos: ${LISTA_COMUNAS}.`;
  return `📍 Atendemos estas comunas: ${LISTA_COMUNAS}. El despacho es gratis.`;
}

export function fueraDeZona(comuna: string): string {
  return `📍 Por ahora no despachamos a ${comuna}. Atendemos: ${LISTA_COMUNAS}. Dejamos anotado tu pedido por si más adelante llegamos a tu comuna.`;
}

function tramo(t: TramoPrecio): string {
  if (t.desde === 1 && t.hasta === null) return `${formatearCLP(t.precio)} c/u`;
  if (t.hasta === null) return `${t.desde} o más: ${formatearCLP(t.precio)} c/u`;
  if (t.desde === t.hasta) return `${t.desde}: ${formatearCLP(t.precio)}`;
  return `${t.desde} a ${t.hasta}: ${formatearCLP(t.precio)} c/u`;
}

/**
 * Lo que costaría lo que preguntó (D95): su precio, el de su ficha si tiene uno especial o es mayorista, y una oferta
 * para anotarlo con un "sí". A quien no tiene ficha se le aclara que es el precio de recarga.
 */
export function cotizacion(lineas: readonly LineaTexto[], total: number, recarga: boolean): string {
  const unitario = (l: LineaTexto) => (l.cantidad > 1 && l.subtotal !== null ? ` (${formatearCLP(l.subtotal / l.cantidad)} c/u)` : '');
  const [unica] = lineas;
  const filas =
    lineas.length === 1 && unica
      ? [`${itemTexto(unica)}: ${formatearCLP(unica.subtotal ?? 0)}${unitario(unica)}.`]
      : [...lineas.map((l) => `- ${itemTexto(l)}: ${formatearCLP(l.subtotal ?? 0)}`), `Total: ${formatearCLP(total)}.`];
  if (recarga)
    filas.push('Es el precio de recarga: si no tienes bidones para cambiar, se cobra la carga inicial y te confirmamos el valor.');
  const uno = lineas.reduce((suma, l) => suma + l.cantidad, 0) === 1;
  filas.push(`🚚 El despacho es gratis. ¿Te ${uno ? 'lo' : 'los'} anoto? Responde «sí».`);
  return filas.join('\n');
}

/** Después de contestar una pregunta en la que nombró bidones (D95). */
export const ofrecerAnotar = (lineas: readonly Pick<LineaTexto, 'tipo' | 'cantidad'>[]): string =>
  `¿Te anoto ${resumenLineas(lineas)}? Responde «sí».`;

/**
 * "¿Para hoy se puede?", "¿alcanzo?", "¿cuánto se demoran?" (D127): cuándo le entregan si pide ahora, calculado con el corte de
 * las 9:00 y los feriados, no de memoria. Sin fecha segura, el horario general.
 */
export function cuandoPuedenEntregar(entrega: PropuestaEntrega, fechaDeSuPedido?: string): string {
  if (!entrega.fecha || !entrega.feriadosAlDia) return horarios();
  const dia = fechaEnPalabras(entrega.fecha);
  const base = entrega.mismoDia
    ? `📅 Si lo pides ahora, lo anotamos para hoy, ${dia}, y confirmamos si la agenda alcanza.`
    : `📅 Los pedidos hechos hasta las 9:00 salen el mismo día. Si pides ahora, la entrega más cercana es el ${dia}.`;
  // Si ya pidió (D198), no se le vuelve a preguntar cuántos: se le recuerda para cuándo está.
  const cierre = fechaDeSuPedido
    ? `📝 Tu pedido está anotado para el ${fechaEnPalabras(fechaDeSuPedido)}. Si quieres moverlo, escríbenos.`
    : '💧 ¿Cuántos bidones necesitas y de cuántos litros (20, 12 o 10)?';
  return `${base}\n${ventanaDeDespacho(entrega.fecha)}\n${cierre}`;
}

/** Por qué no se despacha el día que pidió. Se reparte los sábados: si no es domingo ni un día marcado en el panel, es feriado. */
function porQueNoHayReparto({ fechaPedida, motivoSinReparto }: PropuestaEntrega): string {
  // Un día marcado en el panel (D74) lleva su motivo, escrito para el cliente.
  if (fechaPedida && motivoSinReparto !== undefined)
    return `El ${fechaEnPalabras(fechaPedida)} no hay reparto${motivoSinReparto ? ` (${motivoSinReparto})` : ''}`;
  if (fechaPedida && diaSemana(fechaPedida) === 0) return 'Los domingos no despachamos';
  return fechaPedida ? `El ${fechaEnPalabras(fechaPedida)} es feriado y no despachamos` : 'Ese día es feriado y no despachamos';
}

/** "¿Reparten el 24?", "¿trabajan en Navidad?" (D198): sí o no para ese día, con los feriados y los días sin reparto de verdad. */
export function diaDeReparto(entrega: PropuestaEntrega): string {
  if (!entrega.fecha || !entrega.feriadosAlDia || entrega.motivoAjuste === 'no_entendida') return horarios();
  const dia = fechaEnPalabras(entrega.fecha);
  const respuesta =
    entrega.motivoAjuste === 'sin_despacho'
      ? `📅 ${porQueNoHayReparto(entrega)}; la entrega más cercana es el ${dia}.`
      : entrega.motivoAjuste === 'muy_pronto'
        ? `📅 Para ese día ya no alcanzamos; la entrega más cercana es el ${dia}.`
        : `📅 Sí, el ${dia} repartimos.`;
  return `${respuesta}\n${ventanaDeDespacho(entrega.fecha)}\n💧 Si quieres pedir, dime cuántos bidones y de cuántos litros (20, 12 o 10).`;
}

/** Había pedido cancelar y ahora sí quiere su pedido (D198): una persona lo vuelve a confirmar. */
export const noCancelamos = (): string =>
  '¡Perfecto! 🙌 Entonces no cancelamos tu pedido. Una persona del equipo lo revisa y te lo confirma por aquí.';

/** Dio su nombre después de pedir (D198). */
export const nombreAnotado = (nombre: string): string => `¡Gracias, ${primerNombre(nombre)}! 🙌 Lo anotamos en tu pedido.`;

/** Pidió que borren sus datos o que no le escriban más (D198): lo hace una persona desde su ficha. */
export const borrarSusDatos = (): string => 'Entendido 🙏. Una persona del equipo lo hace y te confirma por aquí.';

/** Contestó cómo va a pagar, después de que el bot se lo preguntó (D127): se anota en su pedido. */
export function formaDePagoAnotada(forma: 'efectivo' | 'transferencia', datosDeTransferencia = ''): string {
  if (forma === 'efectivo') return '💵 ¡Anotado! Pagas en efectivo al recibir. ¡Gracias!';
  return `💳 ¡Anotado! Pagas por transferencia. Los datos están abajo 👇 y nos mandas el comprobante por aquí. 🧾${bloqueDeDatos(datosDeTransferencia)}`;
}

const SEPARADOR = '━'.repeat(15);
/**
 * Los datos de transferencia, solos y entre dos líneas (D182): un dato por renglón, sin emojis ni frases en medio. Así se
 * copian fácil y las aplicaciones de banco que llenan el destinatario al pegar no reciben otra cosa.
 */
const bloqueDeDatos = (datos: string, total?: number | null): string =>
  `\n\n${SEPARADOR}\n*Datos para transferir*\n${datos.trim()}${total ? `\nMonto: ${formatearCLP(total)}` : ''}\n${SEPARADOR}`;
const BLOQUE_DE_DATOS = new RegExp(String.raw`\n\n${SEPARADOR}\n[\s\S]*?\n${SEPARADOR}`);

/** Deja el bloque de datos al final del mensaje, después de todo lo que se le haya agregado. */
export function datosAlFinal(respuesta: string): string {
  const bloque = BLOQUE_DE_DATOS.exec(respuesta)?.[0];
  return bloque === undefined ? respuesta : `${respuesta.replace(bloque, () => '')}${bloque}`;
}

/** Pregunta si puede pagar con tarjeta u otro medio: el conocimiento solo dice efectivo y transferencia, así que lo confirma una persona. */
export const pagoConOtroMedio = (): string => '💳 Eso te lo confirma una persona del equipo y te responde por aquí.';

/** Avisa que cambió de dirección (D127): una persona la corrige en su ficha y en su último pedido. */
export const cambioDeDireccion = (): string =>
  '📍 ¡Gracias por avisar! Una persona del equipo actualiza tu dirección y te confirma por aquí.';

/** Respuesta corta a "¿a qué hora llegan?" dentro de la respuesta de un pedido (D95). Despacho: conocimiento, sección 6. */
export const horarioDelReparto = (): string =>
  `${reloj(REPARTO.desde)} Repartimos entre las ${REPARTO.desde}:00 y las ${REPARTO.hasta}:00 (los sábados hasta las ${REPARTO.sabadoHasta}:00); no podemos darte una hora exacta.`;

/** "¿Cómo pago?" dentro de la respuesta de un pedido (D95). Pagos: conocimiento, sección 7. Los datos los envía una persona. */
export const comoPagar = (datosDeTransferencia = '', total?: number | null): string =>
  datosDeTransferencia
    ? `💳 Puedes pagar en efectivo al recibir o por transferencia, antes o después de la entrega. Si transfieres, los datos están abajo 👇 y nos mandas el comprobante por aquí. 🧾${bloqueDeDatos(datosDeTransferencia, total)}`
    : '💳 Puedes pagar en efectivo al recibir o por transferencia, antes o después de la entrega. Si quieres transferir, te enviamos los datos.';

/**
 * Al final de la respuesta de un pedido (D126): le pregunta cómo va a pagar y le da de una vez los datos de transferencia,
 * en el mismo mensaje (un solo mensaje por pedido). Si ya dijo cómo paga, lo anota en vez de preguntar.
 */
export function pagoDelPedido(
  datosDeTransferencia = '',
  forma?: 'efectivo' | 'transferencia' | 'redcompra',
  total?: number | null,
): string {
  if (forma === 'efectivo') return '💵 Anotamos que pagas en efectivo al recibir.';
  if (forma === 'redcompra') return '💳 Anotamos que pagas con tarjeta al recibir.';
  if (forma === 'transferencia') {
    return datosDeTransferencia
      ? `💳 Anotamos que pagas por transferencia. Los datos están abajo 👇 y nos mandas el comprobante por aquí. 🧾${bloqueDeDatos(datosDeTransferencia, total)}`
      : '💳 Anotamos que pagas por transferencia: te enviamos los datos.';
  }
  return `¿Cómo prefieres pagar? ${comoPagar(datosDeTransferencia, total)}`;
}

/**
 * "¿Son retornables?", "¿tengo que tener bidones?" (chats reales, D110). Sin precios: la carga inicial de varios tamaños y
 * cantidades todavía no está definida (PENDIENTE en el conocimiento, §2), y una persona confirma el valor.
 */
export const comoFuncionanLosEnvases = (): string =>
  '♻️ Los bidones son retornables: al recargar entregas un vacío por cada bidón lleno que recibes, y los que queden pendientes los retiramos en la siguiente entrega. Si aún no tienes bidones, la primera vez se cobra la carga inicial (el envase con su carga) y una persona te confirma el valor.';

/** "¿Cómo funciona?", "quiero información" (D181): los precios, los envases y qué contestar, con los textos ya aprobados. */
export const informacion = (tabla: readonly TramoPrecio[]): string =>
  `${precios(tabla)}\n${comoFuncionanLosEnvases()}\n¿Cuántos bidones necesitas y para qué comuna?`;

/** Una indicación para el repartidor que llegó después del pedido (D181). */
export const indicacionAnotada = (): string => '📝 Anotado para el repartidor.';

/** "¿Hay un mínimo de pedido?" (respuesta 43 de Franco, 2026-11-27: no hay). */
export const sinMinimo = (): string => 'No hay mínimo de pedido 👍: puedes pedir desde 1 bidón. El despacho es gratis 🚚.';

/** Los valores de la hoja PRECIOS, por tipo de bidón. */
export function precios(tabla: readonly TramoPrecio[]): string {
  const lineas = (['20L', '12L', '10L'] as const)
    .map((tipo) => ({ tipo, tramos: tabla.filter((t) => t.tipo === tipo).sort((a, b) => a.desde - b.desde) }))
    .filter(({ tramos }) => tramos.length > 0)
    .map(({ tipo, tramos }) => `- Bidón ${litros(tipo)}: ${tramos.map(tramo).join(' · ')}`);
  return `💰 Estos son nuestros valores:\n${lineas.join('\n')}\n🚚 El despacho es gratis.`;
}

export interface LineaTexto {
  tipo: TipoBidon;
  cantidad: number;
  subtotal: number | null;
}

const itemTexto = (l: Pick<LineaTexto, 'tipo' | 'cantidad'>): string => `${l.cantidad} ${bidones(l.cantidad)} de ${litros(l.tipo)}`;

/** Lo que se le muestra al cliente de su dirección como máximo (D57). */
const MAXIMO_DIRECCION_VISIBLE = 80;

/**
 * "Calle 1" y "Ñuñoa" → "Calle 1, Ñuñoa"; si la comuna ya viene escrita en la dirección, no se repite. Lo que va entre
 * paréntesis no se muestra: en el Excel histórico a veces se anotaban notas internas junto a la dirección (D57).
 */
function lugarDeEntrega(direccion = '', comuna = ''): string {
  const visible = direccion.split('(')[0] ?? '';
  const corta = visible.length > MAXIMO_DIRECCION_VISIBLE ? visible.slice(0, MAXIMO_DIRECCION_VISIBLE).replace(/\s+\S*$/, '') : visible;
  const d = corta.trim().replace(/[\s,.]+$/, '');
  if (!d) return '';
  const c = comuna.trim();
  const sinTildes = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  return c && !sinTildes(d).includes(sinTildes(c)) ? `${d}, ${c}` : d;
}

export function pedidoAnotado(datos: {
  lineas: readonly LineaTexto[];
  /** Solo si el precio es seguro; si no, se avisa que lo confirma una persona. */
  total: number | null;
  entrega: PropuestaEntrega;
  /** false si la fecha puede estar mal (feriados sin cargar, fecha pedida que no se entendió). */
  fechaSegura: boolean;
  /**
   * Dónde se va a entregar, cuando el bot ya la conoce (ficha o pedido anterior). Se muestra para que el cliente que
   * se cambió de casa lo note en el mismo mensaje (el 14 % de los clientes del Excel se mudó alguna vez, D55).
   */
  direccion?: string;
  comuna?: string;
  /** La respuesta a lo que además preguntó (D95), antes del cierre. */
  extra?: string;
  /**
   * El pedido quedó confirmado por el bot (D126): "¡Listo!", el día y la ventana de despacho. Sin esto, el pedido solo quedó
   * anotado y una persona lo revisa.
   */
  confirmado?: boolean;
  /** Para saludar por su nombre en un pedido confirmado. */
  nombre?: string;
  /** La hora que pidió ("en la tarde", "después de las 5"), tal como la dijo (D127): se le avisa que se revisa. */
  horarioPedido?: string;
  /** Dijo algo para el repartidor ("toquen el timbre"): se le avisa que quedó anotado (D127). */
  indicacion?: boolean;
  /**
   * Cómo paga (D126): si viene, la respuesta cierra con la pregunta de cómo prefiere pagar y los datos de transferencia
   * (o anota lo que ya dijo). Sin esto no se habla del pago (ya lo contestó `extra`).
   */
  pago?: { datos: string; forma?: 'efectivo' | 'transferencia' | 'redcompra' };
  /**
   * Los vacíos que debe de antes (D108), para recordárselos junto al cambio. null = no aplica el recordatorio (cliente sin
   * envases: carga inicial). Chats reales (D110): varios clientes "no alcanzaron a dejar los vacíos" y la visita se perdió.
   */
  vaciosPendientes?: number | null;
  /** No dijo el tamaño y se anotó el que pide siempre (D176): se le dice, para que lo corrija si esta vez es otro. */
  tamanoDeSiempre?: TipoBidon;
}): string {
  const conPrecio = datos.total !== null;
  const filas = datos.lineas.map((l) => `- ${itemTexto(l)}${conPrecio && l.subtotal !== null ? `: ${formatearCLP(l.subtotal)}` : ''}`);
  const nombre = datos.nombre && primerNombre(datos.nombre) ? ` ${primerNombre(datos.nombre)}` : '';
  const partes = [datos.confirmado ? `¡Listo${nombre}! ✅ Tu pedido quedó confirmado:` : '📝 Anotamos tu pedido:', ...filas];
  if (datos.total !== null && datos.lineas.length > 1) partes.push(`Total: ${formatearCLP(datos.total)}`);
  if (!conPrecio) partes.push('El valor te lo confirmamos a la brevedad.');
  if (datos.tamanoDeSiempre) {
    const uno = datos.lineas.reduce((suma, l) => suma + l.cantidad, 0) === 1;
    partes.push(
      `${uno ? 'Lo anotamos' : 'Los anotamos'} de ${litros(datos.tamanoDeSiempre)}, como siempre. Si necesitas otro tamaño, escríbenos.`,
    );
  }

  if (!datos.fechaSegura) {
    partes.push('📅 La fecha de entrega te la confirmamos a la brevedad.');
  } else {
    const fecha = `${datos.entrega.mismoDia ? 'hoy, ' : ''}${fechaEnPalabras(datos.entrega.fecha)}`;
    if (datos.entrega.motivoAjuste === 'sin_despacho') {
      partes.push(
        `📅 ${porQueNoHayReparto(datos.entrega)}; la entrega más cercana es el ${fecha}. Si no te sirve ese día, avísanos por aquí.`,
      );
    } else if (datos.entrega.motivoAjuste === 'muy_pronto')
      partes.push(`📅 Para ese día ya no alcanzamos; la entrega más cercana es ${fecha}. Si no te sirve ese día, avísanos por aquí.`);
    else partes.push(datos.confirmado ? `📅 Lo recibes ${fecha}.` : `📅 Entrega estimada: ${fecha}.`);
    // Con el pedido confirmado, el día y el horario de despacho van claros (D126).
    if (datos.confirmado) partes.push(ventanaDeDespacho(datos.entrega.fecha));
  }
  const lugar = lugarDeEntrega(datos.direccion, datos.comuna);
  if (lugar) partes.push(`📍 Entrega en: ${lugar}. Si cambiaste de dirección, escríbenos la nueva.`);
  if (datos.horarioPedido) {
    partes.push(
      `${reloj(10)} Anotamos tu preferencia de horario («${datos.horarioPedido}»): despachamos durante el día y no podemos asegurar una hora, pero la revisamos.`,
    );
  }
  if (datos.indicacion) partes.push('🗒️ Anotamos tu indicación para el repartidor.');
  if (datos.extra) partes.push(datos.extra);
  if (datos.vaciosPendientes !== undefined && datos.vaciosPendientes !== null) {
    const n = datos.vaciosPendientes;
    partes.push(
      n > 0
        ? `♻️ ${n === 1 ? 'Te queda 1 vacío por devolver: déjalo listo' : `Te quedan ${n} vacíos por devolver: déjalos listos`} junto con los del cambio (en conserjería si no vas a estar).`
        : '♻️ Deja tus bidones vacíos listos para retirarlos al entregar (en conserjería si no vas a estar).',
    );
  }
  if (datos.pago) partes.push(pagoDelPedido(datos.pago.datos, datos.pago.forma, datos.total));
  if (!datos.confirmado) {
    // Para hoy no se promete (D128): se confirma si la agenda del día alcanza.
    partes.push(
      datos.fechaSegura && datos.entrega.mismoDia
        ? '🔎 Confirmamos si alcanzamos para hoy y te avisamos por aquí.'
        : '🔎 Lo estamos revisando y te confirmamos por aquí.',
    );
  }
  partes.push('Si algo cambia, te avisamos por aquí. 🙌');
  return datosAlFinal(partes.join('\n'));
}

/** Cliente sin ficha: se anota el pedido y, en un solo mensaje, se le pide lo que falta para coordinar la entrega (D37). */
export function pedirDatos(lineas: readonly Pick<LineaTexto, 'tipo' | 'cantidad'>[]): string {
  const pedido = lineas.map(itemTexto).join(' y ');
  return `¡Hola! 👋 Anotamos tu pedido de ${pedido}. Para coordinar la entrega, ¿me dices tu nombre y tu dirección con comuna 📍? Si es departamento, también el edificio y el número.`;
}

/** Al final de la primera respuesta a un cliente nuevo, cuando el aviso está publicado (D171). */
export const avisoDePrivacidad = (pagina: string): string => `🔒 Usamos tus datos solo para tus pedidos: ${pagina}`;

export const pedirLaDireccion = (nombre: string): string =>
  `Gracias, ${nombre.split(' ')[0]} 🙌. ¿Y tu dirección, con calle, número y comuna?`;
export const pedirDatosDeNuevo = (): string => 'No alcancé a entender tu dirección 🤔. ¿Me la escribes con calle, número y comuna?';

export const datosRecibidos = (): string => 'Gracias, anotamos tu dirección 📍. Una persona del equipo confirmará tu pedido.';

/** La comuna decide si se atiende: sin ella se pregunta una vez, junto con el edificio si también falta (D181). */
export const datosRecibidosPedirComuna = (faltaEdificio: boolean): string =>
  `Gracias, anotamos tu dirección 📍. ¿En qué comuna es${faltaEdificio ? ' y cómo se llama el edificio' : ''}? Una persona del equipo confirmará tu pedido.`;

export const datosRecibidosPedirEdificio = (): string =>
  'Gracias, anotamos tu dirección 📍. ¿Cómo se llama el edificio? Una persona del equipo confirmará tu pedido.';

/** Resumen de las líneas para las alertas internas: "2 bidones de 20 L y 1 bidón de 12 L". */
export const resumenLineas = (lineas: readonly Pick<LineaTexto, 'tipo' | 'cantidad'>[]): string => lineas.map(itemTexto).join(' y ');

interface PedidoConTotal {
  fecha: string;
  lineas: readonly Pick<LineaTexto, 'tipo' | 'cantidad'>[];
  total: number | null;
}

/** "¿Cuánto es?" de un cliente con pedido anotado (D174): la cifra que ya se le dio. Si tiene varios, van todos (D181). */
export const totalesDeMisPedidos = (pedidos: readonly PedidoConTotal[]): string => {
  const [unico] = pedidos;
  if (pedidos.length === 1 && unico && unico.total !== null)
    return `💰 Tu pedido de ${resumenLineas(unico.lineas)} para el ${fechaEnPalabras(unico.fecha)} suma ${formatearCLP(unico.total)}.`;
  const renglon = (p: PedidoConTotal): string =>
    `- ${resumenLineas(p.lineas)} para el ${fechaEnPalabras(p.fecha)}: ${p.total === null ? 'el valor te lo confirmamos' : formatearCLP(p.total)}`;
  return [`💰 Tienes ${pedidos.length} pedidos anotados:`, ...pedidos.map(renglon)].join('\n');
};
