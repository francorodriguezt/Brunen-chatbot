/**
 * Vacíos que faltan al entregar (conocimiento §15, D209): si el cliente entrega menos de los que había que retirar, el
 * repartidor avisa y justifica el faltante. La app pide el motivo antes de confirmar; la diferencia ya queda como deuda
 * del cliente (D108) y el motivo lo ve la oficina en el cierre del día. Funciones puras, para probarlas sin navegador.
 */

const vacios = (n) => `${n} ${n === 1 ? 'vacío' : 'vacíos'}`;

/** Cuántos faltan: 0 si retiró los que había o más (los de más son los que debía de antes, D72). */
export const vaciosQueFaltan = (retirados, esperados) => Math.max(0, (Number(esperados) || 0) - retirados);

/**
 * El aviso si faltan vacíos y no escribió por qué; null si puede confirmar. Al corregir una entrega (`antes`: lo que
 * marcó la primera vez) solo se pide si ahora retira menos que antes: el motivo de entonces ya quedó anotado.
 */
export function faltaElMotivo({ retirados, esperados, antes = null, nota = '' }) {
  const faltan = vaciosQueFaltan(retirados, esperados);
  if (faltan === 0 || nota.trim() !== '') return null;
  if (antes !== null && retirados >= antes) return null;
  return `${faltan === 1 ? 'Falta' : 'Faltan'} ${vacios(faltan)}: escribe por qué en la nota.`;
}

/** Lo que dice la casilla de la nota. */
export const notaDeEntrega = (faltan) =>
  faltan > 0 ? `¿Por qué ${faltan === 1 ? 'falta' : 'faltan'} ${vacios(faltan)}?` : 'Observación (opcional)';

/** Para tocar en vez de escribir. Un cliente nuevo no tiene vacíos que devolver (carga inicial, D108). */
export const MOTIVOS_DE_FALTANTE = ['Cliente nuevo: no tenía vacíos', 'Los devuelve la próxima vez'];
