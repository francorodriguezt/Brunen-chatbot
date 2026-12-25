/**
 * Cierre del día (fase G, D64): lo que el repartidor debería traer y lo que trae, a partir de lo que marcó en su teléfono.
 * Hoy esto se cuadra a mano al final del turno; aquí queda listo en la pestaña Reparto.
 *
 * Solo suma lo que ya está en la base: lo que cobró en efectivo al entregar (D61), los vacíos que retiró y los pedidos que
 * no se pudieron entregar. No decide nada: si algo no cuadra, lo mira una persona.
 */

import type { EstadoDeEntrega } from './entregas';
import type { TipoBidon } from './precios';
import { vaciosEsperados, type ParadaDeReparto, type RepartoDelDia } from './reparto';
import type { PedidoGuardado } from './repositorio';

export interface FaltanteDeVacios {
  idPedido: string;
  nombre: string;
  comuna: string;
  retirados: number;
  esperados: number;
  /** '' si no escribió por qué. */
  nota: string;
}

export interface CierreDelDia {
  paradas: number;
  entregadas: number;
  noSePudo: number;
  pendientes: number;
  /** Bidones dejados en las paradas ya entregadas, por tamaño. */
  bidonesEntregados: Record<TipoBidon, number>;
  efectivo: {
    /** Lo que suman los pedidos en efectivo de ese día que tienen precio. */
    esperado: number;
    /** Lo que el repartidor marcó como cobrado. */
    cobrado: number;
    /** Entregados en efectivo que no marcó como cobrados: hay que preguntarle. */
    entregadosSinCobrar: number;
    /** Pedidos en efectivo sin precio: el esperado no los incluye. */
    sinPrecio: number;
  };
  vacios: {
    /** De todo el día: lo que habría que traer al terminar. */
    esperados: number;
    /** Solo de las paradas ya entregadas: contra esto se compara lo retirado a mitad del día (D72). */
    esperadosEntregadas: number;
    retirados: number;
    /** Paradas entregadas donde retiró menos vacíos de los que había que retirar. */
    paradasConFaltante: number;
    /** Esas paradas, con el motivo que escribió el repartidor (D209): lo ve la oficina, no va en el resumen que se copia. */
    faltantes: FaltanteDeVacios[];
  };
}

const VACIO: Record<TipoBidon, number> = { '10L': 0, '12L': 0, '20L': 0 };

export function cierreDelDia(
  reparto: RepartoDelDia,
  pedidos: readonly PedidoGuardado[],
  entregas: ReadonlyMap<string, EstadoDeEntrega>,
): CierreDelDia {
  const pedidoDe = new Map(pedidos.map((p) => [p.id, p]));
  const cierre: CierreDelDia = {
    paradas: reparto.paradas.length,
    entregadas: 0,
    noSePudo: 0,
    pendientes: 0,
    bidonesEntregados: { ...VACIO },
    efectivo: { esperado: 0, cobrado: 0, entregadosSinCobrar: 0, sinPrecio: 0 },
    vacios: { esperados: 0, esperadosEntregadas: 0, retirados: 0, paradasConFaltante: 0, faltantes: [] },
  };
  for (const parada of reparto.paradas) {
    const entrega = entregas.get(parada.idPedido);
    const entregada = parada.estado === 'Entregado';
    if (entregada) cierre.entregadas++;
    else if (entrega?.noEntregado) cierre.noSePudo++;
    else cierre.pendientes++;

    if (entregada) sumarBidones(cierre.bidonesEntregados, parada);
    cierre.vacios.esperados += vaciosEsperados(parada);
    if (entregada) cierre.vacios.esperadosEntregadas += vaciosEsperados(parada);
    if (entrega?.vaciosRetirados !== null && entrega?.vaciosRetirados !== undefined) {
      cierre.vacios.retirados += entrega.vaciosRetirados;
      if (entregada && entrega.vaciosRetirados < vaciosEsperados(parada)) {
        cierre.vacios.paradasConFaltante++;
        cierre.vacios.faltantes.push({
          idPedido: parada.idPedido,
          nombre: parada.nombre,
          comuna: parada.comuna,
          retirados: entrega.vaciosRetirados,
          esperados: vaciosEsperados(parada),
          nota: entrega.nota ?? '',
        });
      }
    }

    if (entrega?.cobrado) cierre.efectivo.cobrado += entrega.cobrado;
    if (pedidoDe.get(parada.idPedido)?.formaPago !== 'efectivo') continue;
    if (parada.total === null) cierre.efectivo.sinPrecio++;
    else cierre.efectivo.esperado += parada.total;
    if (entregada && !entrega?.cobrado && !['pagado', 'informado'].includes(pedidoDe.get(parada.idPedido)?.estadoPago ?? ''))
      cierre.efectivo.entregadosSinCobrar++;
  }
  return cierre;
}

function sumarBidones(suma: Record<TipoBidon, number>, parada: ParadaDeReparto): void {
  for (const tipo of Object.keys(suma) as TipoBidon[]) suma[tipo] += parada.bidones[tipo] ?? 0;
}
