/**
 * Entiende la respuesta del cliente a una pregunta del bot ("¿de qué tamaño?" -> "de 20") a partir del
 * pedido a medias que quedó guardado (conversacion.ts). Sin red y sin IA: solo reconoce respuestas
 * cortas y claras. Todo lo demás devuelve null y sigue el camino normal (reglas y, si hace falta, la IA),
 * que es lo correcto cuando el cliente cambia de tema o manda un pedido completo.
 *
 * Es estricto a propósito: "para mañana a las 10" no debe leerse como un bidón de 10 litros.
 */

import type { EstadoConversacion } from './conversacion';
import { diceQueNoHayEdificio, leerComplemento, leerDatosDelCliente, leerEdificio, type DatosDelCliente } from './datos';
import {
  accionDePedido,
  enteroValido,
  esVistoBueno,
  interpretar,
  validarItems,
  type Interpretacion,
  type ItemInterpretado,
  type TipoBidonPedido,
} from './interprete';
import { preparar } from './texto';

export type RespuestaContextual =
  /** El cliente desistió: hay que borrar el pedido a medias. */
  | { tipo: 'cancelar' }
  | { tipo: 'interpretacion'; interpretacion: Interpretacion }
  /** Contestó con su nombre y su dirección (D37). */
  | { tipo: 'datos'; datos: DatosDelCliente }
  /** Se esperaba la comuna y llegó el departamento o la casa (D181). */
  | { tipo: 'complemento'; complemento: string }
  /** Contestó con el nombre de su edificio (D37). */
  | { tipo: 'edificio'; edificio: string }
  /** Contestó que el edificio no tiene nombre, o que no sabe: es una respuesta, aunque no haya nada que anotar como nombre. */
  | { tipo: 'sin_edificio' };

const RELLENO = /\b(?:por favor|porfa|porfis|gracias|dale|ok|okey|si)\b/g;
// "sí", "dale", "ya", "perfecto", "lo mismo", "sí, gracias"... para aceptar lo de siempre (D69).
const ACEPTA =
  /^(?:si+|sip|sii|sipo|yapo|dale|ya|ok|okey|oka|bueno|perfecto|claro|eso|eso mismo|lo mismo|lo de siempre|de una|obvio|correcto|exacto|confirmo)(?: (?:si|dale|po|porfa|por favor|gracias|igual|nomas|no mas|lo mismo|lo de siempre|eso|perfecto|muchas gracias|mandalo|mandamelo|mandemelo|traelo|traigalo|anotalo))*$/;
// Después de una cotización (D95) "ok", "ya", "perfecto" o "bueno" suelen cerrar la charla, no pedir: solo un sí claro
// la anota (D97). Con "lo de siempre" (D69) el cliente ya había dicho que quería pedir, y vale ACEPTA.
const ACEPTA_COTIZACION =
  /^(?:si+|sip|sipo|dale|confirmo|anotalo|anotamelo|anotelo|de una)(?: (?:si|dale|porfa|por favor|porfis|gracias|muchas gracias|anotalo|anotamelo|confirmo|po))*$/;
const CANCELAR =
  /^(?:no|nada|nada mas|ya no|no gracias|no quiero|no necesito|mejor no|cancela|cancelar|cancelalo|olvidalo|olvida|dejalo|dejalo asi|no importa)$/;
// "20", "de 20", "los de 20 litros", "quiero 12"...
const SOLO_TIPO =
  /^(?:(?:ah+|eh+|mm+) )?(?:(?:los|las|el|la|del|es|son|seria|serian|quiero|necesito|bidones|bidon|botellones|botellon|de a|de) )*(10|12|20)(?: (?:l|lt|lts|ltr|ltrs|litros|litro))?$/;
// "2", "son 3", "necesito 4 bidones", "unos 3", "con 3 está bien"...
const SOLO_CANTIDAD =
  /^(?:(?:son|seria|serian|necesito|quiero|quisiera|queria|dame|ponme|mandame|mandeme|traeme|traigame|anotame|me das|me traes|me mandas|que sean|que sea|nomas|solo|solamente|y|de|unos|unas|con) )*(\d{1,3})(?: (?:bidones|bidon|botellones|botellon|unidades|unidad))?(?: (?:esta bien|estan bien|estaria bien|seria|de esos|de esas|y ya|y listo|y nada mas))?$/;
// A "¿qué necesitas?": "de 12" o "20 litros" son un tamaño; un "20" a secas podría ser 20 bidones y no se adivina.
const TAMANO_CLARO =
  /^(?:(?:los|las|el|la) )?(?:de (10|12|20)(?: (?:l|lt|lts|ltr|ltrs|litros|litro))?|(10|12|20) (?:l|lt|lts|ltr|ltrs|litros|litro))$/;
const TAMANOS: ReadonlySet<number> = new Set([10, 12, 20]);
// Mientras el bot espera la dirección, esto no es la dirección: lo ve una persona.
const NO_SON_DATOS: ReadonlySet<string> = new Set(['cambio', 'reclamo', 'factura', 'proveedor', 'pago']);
// "Los grandes" al preguntar "¿20, 12 o 10?": solo puede ser el de 20.
const LOS_GRANDES = /^(?:(?:los|las|el|la|de|del|son|seria|serian|quiero|necesito|bidones|bidon) )*(?:mas )?grandes?$/;

function comoPedido(estado: EstadoConversacion, items: ItemInterpretado[]): Interpretacion {
  const accion = accionDePedido(items);
  return {
    intencion: 'pedido',
    items,
    ...(estado.fecha_texto && { fecha_texto: estado.fecha_texto }),
    ...(estado.comuna_mencionada && { comuna_mencionada: estado.comuna_mencionada }),
    ...(accion && { accion }),
  };
}

/**
 * "De a 12", "no, de 12", "los de 12 litros": solo un tamaño, sin nada más (D200). Después de que el bot anotó el tamaño de
 * siempre (D176) es la respuesta a "si necesitas otro tamaño, escríbenos".
 */
export function soloUnTamano(texto: string): boolean {
  const t = preparar(texto)
    .replace(/^(?:no|ah|ups|perdon)\b ?/, '')
    .replace(RELLENO, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return t.length <= 40 && (SOLO_TIPO.test(t) || TAMANO_CLARO.test(t));
}

export function responderEnContexto(texto: string, estado: EstadoConversacion): RespuestaContextual | null {
  // Con estas dos preguntas el pedido ya está anotado: un "no" no lo cancela, y la respuesta (el nombre y la dirección)
  // no pasa por el intérprete ni por la IA.
  if (estado.espera === 'datos' || estado.espera === 'comuna') {
    const dice = interpretar(texto);
    // "Mejor 2 de 12" tampoco: nombra bidones con tamaño y ninguna comuna.
    const pideOtraCosa =
      dice.intencion === 'pedido' && !dice.comuna_mencionada && dice.items.some((item) => item.tipo !== 'no_especificado');
    if (NO_SON_DATOS.has(dice.intencion) || pideOtraCosa) return null;
    const datos = leerDatosDelCliente(texto);
    if (estado.espera === 'comuna' && !datos?.comuna) {
      const complemento = leerComplemento(texto);
      return complemento ? { tipo: 'complemento', complemento } : null;
    }
    return datos ? { tipo: 'datos', datos } : null;
  }
  if (estado.espera === 'edificio') {
    const edificio = leerEdificio(texto);
    if (edificio) return { tipo: 'edificio', edificio };
    return diceQueNoHayEdificio(texto) ? { tipo: 'sin_edificio' } : null;
  }

  // Se le ofreció lo de siempre (D69) o lo que cotizó (D95): un "sí" lo anota tal cual. Se mira antes de quitar el relleno, que borra el "si".
  const comoSi = preparar(texto)
    .replace(/[?/!.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const aceptaSiempre = estado.espera === 'lo_de_siempre' && (ACEPTA.test(comoSi) || esVistoBueno(texto));
  if (aceptaSiempre || (estado.espera === 'cotizacion' && ACEPTA_COTIZACION.test(comoSi))) {
    const items = validarItems(estado.items);
    return items && items.length > 0 ? { tipo: 'interpretacion', interpretacion: comoPedido(estado, items) } : null;
  }

  // "20 nomás", "de 20 po": la muletilla del final no cambia la respuesta.
  const t = preparar(texto)
    .replace(RELLENO, ' ')
    .replace(/[?/]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/ (?:no mas|nomas|po)$/, '');
  if (CANCELAR.test(t)) return { tipo: 'cancelar' };

  if (estado.espera === 'pedido') {
    const tamano = TAMANO_CLARO.exec(t);
    const litros = tamano?.[1] ?? tamano?.[2] ?? (LOS_GRANDES.test(t) ? '20' : undefined);
    if (litros)
      return { tipo: 'interpretacion', interpretacion: comoPedido(estado, [{ tipo: `${litros}L` as TipoBidonPedido, cantidad: null }]) };
    const cantidad = enteroValido(Number(SOLO_CANTIDAD.exec(t)?.[1]));
    if (cantidad === null || TAMANOS.has(cantidad)) return null;
    return { tipo: 'interpretacion', interpretacion: comoPedido(estado, [{ tipo: 'no_especificado', cantidad }]) };
  }

  if (estado.espera === 'tipo') {
    const litros = SOLO_TIPO.exec(t)?.[1] ?? (LOS_GRANDES.test(t) ? '20' : undefined);
    if (!litros) return null;
    const items = validarItems(estado.items.map((item) => (item.tipo === 'no_especificado' ? { ...item, tipo: `${litros}L` } : item)));
    return items ? { tipo: 'interpretacion', interpretacion: comoPedido(estado, items) } : null;
  }

  if (estado.espera === 'cantidad') {
    const sinCantidad = estado.items.filter((item) => item.cantidad === null);
    const cantidad = enteroValido(Number(SOLO_CANTIDAD.exec(t)?.[1]));
    // Con más de un ítem sin cantidad no se sabe a cuál se refiere: que lo resuelva el camino normal.
    if (sinCantidad.length !== 1 || cantidad === null) return null;
    const items = estado.items.map((item) => (item.cantidad === null ? { ...item, cantidad } : item));
    return { tipo: 'interpretacion', interpretacion: comoPedido(estado, items) };
  }

  return null;
}

/**
 * Cuando el cliente manda un pedido completo en vez de contestar la pregunta, el pedido nuevo reemplaza
 * al viejo, pero conserva lo que ya había dicho y no repite: la fecha y la comuna.
 */
/**
 * "Mándame 4 para mañana" a "¿cuántos?": el intérprete lee 4 bidones sin tamaño, pero el tamaño ya lo había dicho. Solo se completa
 * cuando no hay duda: el bot esperaba una cantidad, el cliente dio una sola cifra sin tamaño y un solo ítem la esperaba.
 */
function completarCantidad(interpretacion: Interpretacion, estado: EstadoConversacion): Interpretacion {
  const [dicho] = interpretacion.items;
  if (estado.espera !== 'cantidad' || interpretacion.items.length !== 1 || dicho?.tipo !== 'no_especificado' || dicho.cantidad === null) {
    return interpretacion;
  }
  if (estado.items.filter((item) => item.cantidad === null).length !== 1) return interpretacion;
  const items = validarItems(estado.items.map((item) => (item.cantidad === null ? { ...item, cantidad: dicho.cantidad } : item)));
  if (!items) return interpretacion;
  const { accion: _preguntaVieja, ...resto } = interpretacion;
  const accion = accionDePedido(items);
  return { ...resto, items, ...(accion && { accion }) };
}

export function fusionarConEstado(interpretacion: Interpretacion, estado: EstadoConversacion | null): Interpretacion {
  if (!estado || interpretacion.intencion !== 'pedido') return interpretacion;
  return {
    ...completarCantidad(interpretacion, estado),
    ...(interpretacion.fecha_texto === undefined && estado.fecha_texto && { fecha_texto: estado.fecha_texto }),
    ...(interpretacion.comuna_mencionada === undefined && estado.comuna_mencionada && { comuna_mencionada: estado.comuna_mencionada }),
  };
}
