/**
 * Resumen del día (D161): un texto corto para mandarle al dueño al terminar, con lo que ya está en la base. No lleva nombres,
 * teléfonos ni direcciones: se comparte fuera del panel.
 */

import type { CierreDelDia } from './caja';
import { fechaEnPalabras } from './fechas';
import { NOMBRE_DEL_NEGOCIO } from './negocio';
import { formatearCLP } from './precios';
import type { RepartoDelDia } from './reparto';
import type { Bidones } from './sobrantes';

export interface DatosDelResumen {
  fecha: string;
  caja: CierreDelDia;
  /** Llenos que quedaron en el furgón (D160); null si nadie lo anotó. */
  quedaron: Bidones | null;
  /** El siguiente día con pedidos; null si no hay ninguno. */
  proximo: RepartoDelDia | null;
}

const enTexto = (bidones: Bidones): string =>
  (['20L', '12L', '10L'] as const)
    .filter((tipo) => bidones[tipo] > 0)
    .map((tipo) => `${bidones[tipo]} de ${tipo.replace('L', ' L')}`)
    .join(', ') || 'ninguno';

const contar = (n: number, uno: string, varios: string): string => `${n} ${n === 1 ? uno : varios}`;

function lineasDelDia({ caja, quedaron }: DatosDelResumen): string[] {
  if (caja.paradas === 0) return ['Sin entregas este día.'];
  const { efectivo, vacios } = caja;
  const faltas = [
    caja.noSePudo > 0 ? `${caja.noSePudo} no se ${caja.noSePudo === 1 ? 'pudo' : 'pudieron'}: hay que reagendar` : '',
    caja.pendientes > 0 ? `${caja.pendientes === 1 ? 'falta' : 'faltan'} ${caja.pendientes}` : '',
  ].filter(Boolean);
  return [
    `Entregas: ${caja.entregadas} de ${caja.paradas}${faltas.length > 0 ? ` (${faltas.join('; ')})` : ''}`,
    caja.entregadas > 0 ? `Bidones entregados: ${enTexto(caja.bidonesEntregados)}` : '',
    efectivo.esperado > 0 || efectivo.cobrado > 0
      ? `Efectivo: ${formatearCLP(efectivo.cobrado)} de ${formatearCLP(efectivo.esperado)}${
          efectivo.entregadosSinCobrar > 0
            ? ` (${contar(efectivo.entregadosSinCobrar, 'entrega sin marcar como cobrada', 'entregas sin marcar como cobradas')})`
            : ''
        }`
      : '',
    vacios.esperadosEntregadas > 0 || vacios.retirados > 0
      ? `Vacíos retirados: ${vacios.retirados} de ${vacios.esperadosEntregadas}${
          // Solo cuántas: el resumen se manda por WhatsApp y no lleva datos de clientes (D161, D209).
          vacios.paradasConFaltante > 0 ? ` (faltaron en ${contar(vacios.paradasConFaltante, 'parada', 'paradas')})` : ''
        }`
      : '',
    quedaron ? `Quedaron llenos en el furgón: ${enTexto(quedaron)}` : '',
  ].filter(Boolean);
}

function lineaDelProximo(proximo: RepartoDelDia | null): string {
  if (!proximo) return 'No hay pedidos agendados para más adelante.';
  const { paradas, sinConfirmar } = proximo;
  const confirmado =
    paradas.length > 0 ? `${contar(paradas.length, 'parada', 'paradas')}, ${enTexto(proximo.carga)}.` : 'sin paradas confirmadas.';
  return [
    `Próximo reparto, ${fechaEnPalabras(proximo.fecha)}: ${confirmado}`,
    sinConfirmar > 0 ? `Falta confirmar ${contar(sinConfirmar, 'pedido', 'pedidos')}.` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

export function textoDelResumen(datos: DatosDelResumen): string {
  return [`${NOMBRE_DEL_NEGOCIO} · ${fechaEnPalabras(datos.fecha)}`, ...lineasDelDia(datos), '', lineaDelProximo(datos.proximo)].join('\n');
}
