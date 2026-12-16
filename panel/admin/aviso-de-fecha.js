/**
 * Aviso al elegir la fecha de entrega en el panel (D101): el bot nunca ofrece un domingo ni un día marcado sin reparto
 * (D74), pero al anotar o cambiar un pedido a mano se podía elegir sin darse cuenta. No bloquea: puede haber una
 * excepción (una empresa que recibe el domingo); solo lo dice. Los feriados llegan junto con los días marcados (D166).
 */

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

const diaDeLaSemana = (iso) => new Date(`${iso}T12:00:00Z`).getUTCDay();

/** true si ese día se reparte: ni domingo, ni feriado, ni un día cerrado. */
export const hayReparto = (iso, sinReparto = {}) => diaDeLaSemana(iso) !== 0 && !Object.hasOwn(sinReparto, iso);

/** El primer día con reparto después de `hoy` (D166). Con todo cerrado por dos meses, devuelve el último que miró. */
export function siguienteDiaAbierto(hoy, sinReparto = {}) {
  const dia = new Date(`${hoy}T12:00:00Z`);
  let iso = hoy;
  for (let vueltas = 0; vueltas < 60; vueltas++) {
    dia.setUTCDate(dia.getUTCDate() + 1);
    iso = dia.toISOString().slice(0, 10);
    if (hayReparto(iso, sinReparto)) return iso;
  }
  return iso;
}

/**
 * "" si la fecha está bien, o el aviso en palabras. `hoy` en YYYY-MM-DD (hora de Santiago) y `sinReparto` como
 * { "2026-12-24": "Nochebuena" }.
 */
export function avisoDeFecha(iso, hoy, sinReparto = {}) {
  const [anio, mes, dia] = String(iso).split('-').map(Number);
  if (!anio || !mes || !dia) return '';
  if (iso < hoy) return 'Esa fecha ya pasó.';
  if (Object.hasOwn(sinReparto, iso)) return `Ese día está marcado sin reparto${sinReparto[iso] ? ` (${sinReparto[iso]})` : ''}.`;
  const semana = new Date(Date.UTC(anio, mes - 1, dia, 12)).getUTCDay();
  if (semana === 0) return 'Es domingo: no hay reparto.';
  if (semana === 6) return `Es ${DIAS[6]}: el reparto es hasta las 15:00.`;
  return '';
}
