/**
 * Horas reales contra las calculadas (D212). Cada tramo va de una entrega a la siguiente: lo real es el tiempo entre las
 * dos marcas de "Entregado"; lo calculado, el manejo por las calles (D204) más los minutos de una parada. Con unos días
 * reales se ve si la velocidad estimada se queda corta o larga, para ajustarla. Función pura: no guarda nada, y no usa la
 * posición del repartidor (que se borra a los 3 días, D80), solo la hora de cada entrega.
 */

import { MINUTOS_POR_PARADA, type Medidor, type Punto } from './ruta';

export interface EntregaConPunto {
  idPedido: string;
  nombre: string;
  /** Segundos: cuándo marcó "Entregado". */
  entregadoEn: number;
  /** El punto exacto de la dirección; null si solo se conoce la comuna (un tramo así no sirve para medir). */
  punto: Punto | null;
  /** El viaje del furgón: entre dos viajes hay una recarga, que no es manejo. */
  viaje: number;
}

/** Por qué un tramo no cuenta: una recarga en medio, una dirección sin punto, una pausa larga o dos marcadas juntas. */
export type MotivoNoCuenta = 'recarga' | 'sin_punto' | 'pausa' | 'juntas';

export interface Tramo {
  desde: string;
  hasta: string;
  realMin: number;
  calculadoMin: number | null;
  cuenta: boolean;
  noCuenta?: MotivoNoCuenta;
}

export interface ComparacionDeTramos {
  tramos: Tramo[];
  /** Lo real dividido por lo calculado, sumando los tramos que cuentan; null si no cuenta ninguno. */
  razon: number | null;
  contados: number;
}

/** Más de esto (tres veces lo calculado y 20 minutos) es una pausa: colación, una espera, un desvío. */
const esPausa = (real: number, calculado: number): boolean => real > calculado * 3 + 20;

export function compararTramos(entregas: readonly EntregaConPunto[], medir: Medidor): ComparacionDeTramos {
  const orden = [...entregas].sort((a, b) => a.entregadoEn - b.entregadoEn);
  const tramos: Tramo[] = [];
  for (let i = 1; i < orden.length; i++) {
    const antes = orden[i - 1] as EntregaConPunto;
    const ahora = orden[i] as EntregaConPunto;
    const realMin = (ahora.entregadoEn - antes.entregadoEn) / 60;
    const base = { desde: antes.nombre, hasta: ahora.nombre, realMin };
    if (antes.viaje !== ahora.viaje) {
      tramos.push({ ...base, calculadoMin: null, cuenta: false, noCuenta: 'recarga' });
      continue;
    }
    if (!antes.punto || !ahora.punto) {
      tramos.push({ ...base, calculadoMin: null, cuenta: false, noCuenta: 'sin_punto' });
      continue;
    }
    const calculadoMin = medir(antes.punto, ahora.punto).minutos + MINUTOS_POR_PARADA;
    const noCuenta: MotivoNoCuenta | null = realMin < 1 ? 'juntas' : esPausa(realMin, calculadoMin) ? 'pausa' : null;
    tramos.push(noCuenta ? { ...base, calculadoMin, cuenta: false, noCuenta } : { ...base, calculadoMin, cuenta: true });
  }
  const contados = tramos.filter((t) => t.cuenta);
  const calculado = contados.reduce((suma, t) => suma + (t.calculadoMin ?? 0), 0);
  const real = contados.reduce((suma, t) => suma + t.realMin, 0);
  return { tramos, razon: contados.length > 0 && calculado > 0 ? real / calculado : null, contados: contados.length };
}

/** Lo que se lee en el cierre del día. Con menos de 3 tramos no se saca ninguna conclusión. */
export function resumenDeTramos({ razon, contados }: ComparacionDeTramos): string {
  if (razon === null || contados < 3) {
    return `Hay ${contados} ${contados === 1 ? 'tramo medido' : 'tramos medidos'}: hacen falta al menos 3 para comparar.`;
  }
  const porcentaje = Math.round((razon - 1) * 100);
  const cuanto = Math.abs(porcentaje) < 5 ? 'casi lo mismo' : `un ${Math.abs(porcentaje)} % ${porcentaje > 0 ? 'más' : 'menos'}`;
  return `En ${contados} tramos, lo real tomó ${cuanto} que lo calculado.`;
}
