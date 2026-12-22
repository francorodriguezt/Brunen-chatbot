/**
 * Ruta eficiente del repartidor (fase C, D63): de la planta, por todas las paradas del día, hasta volver a la planta,
 * con la recarga en la planta o en Actum cuando el furgón se queda sin bidones.
 *
 * Todo se calcula aquí, sin enviar nada a ningún servicio (D32, D62). Cuánto hay entre dos puntos lo dice un `Medidor`:
 * el de las calles (`src/calles.ts`, D204) o, si no está, la línea recta por un factor de rodeo. Los kilómetros y los
 * minutos son referenciales: no ven el tráfico del momento.
 *
 * El orden se busca con el vecino más cercano y se mejora con 2-opt y mover una parada de lugar. Para las 30 paradas
 * como máximo de un día es instantáneo y no tiene cupo. En 7 paradas queda a menos del 3 % del mejor orden posible.
 */

import { detectarComuna } from './comunas';
import { ACTUM, CAPACIDAD_DEL_FURGON, CENTRO_DE_COMUNA, PLANTA } from './negocio';

export interface Punto {
  lat: number;
  lng: number;
}

/** Las plantas, el centro de cada comuna y lo que lleva el furgón son datos del negocio (D197). */
export { ACTUM, CENTRO_DE_COMUNA, PLANTA };
export const CAPACIDAD_POR_VIAJE = CAPACIDAD_DEL_FURGON;
/** Por calle se anda, en promedio, 1,3 veces la línea recta en una ciudad (valor típico, no medido en Santiago). */
export const FACTOR_DE_RODEO = 1.3;
/** Referenciales hasta que el dueño confirme la hora de salida y cuánto se demora en cada parada. */
export const VELOCIDAD_KMH = 25;
export const MINUTOS_POR_PARADA = 5;
export const MINUTOS_DE_RECARGA = 15;

export type Deposito = 'planta' | 'actum';
const DEPOSITOS: ReadonlyArray<readonly [Deposito, Punto]> = [
  ['planta', PLANTA],
  ['actum', ACTUM],
];

/** El punto de una parada: el exacto si se conoce; si no, el centro de su comuna (aproximado); si no, ninguno. */
export function puntoDeParada(exacto: Punto | null, comuna: string): { punto: Punto; aproximado: boolean } | null {
  if (exacto) return { punto: exacto, aproximado: false };
  const centro = CENTRO_DE_COMUNA[detectarComuna(comuna)?.nombre ?? ''];
  return centro ? { punto: centro, aproximado: true } : null;
}

const aRadianes = (grados: number): number => (grados * Math.PI) / 180;

/** Kilómetros entre dos puntos (fórmula de haversine) por el factor de rodeo. Con `factor` = 1 es la línea recta. */
export function distanciaKm(a: Punto, b: Punto, factor: number = FACTOR_DE_RODEO): number {
  const dLat = aRadianes(b.lat - a.lat);
  const dLng = aRadianes(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(aRadianes(a.lat)) * Math.cos(aRadianes(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371.0088 * 2 * Math.asin(Math.min(1, Math.sqrt(h))) * factor;
}

/** Cuánto hay de un punto a otro. La ida y la vuelta pueden ser distintas, por el sentido de las calles. */
export type Medidor = (desde: Punto, hasta: Punto) => { km: number; minutos: number };

/** Sin datos de calles: la línea recta con su rodeo, a la velocidad promedio. */
export const enLineaRecta: Medidor = (desde, hasta) => {
  const km = distanciaKm(desde, hasta);
  return { km, minutos: (km / VELOCIDAD_KMH) * 60 };
};

export interface ParadaParaRuta {
  id: string;
  punto: Punto;
  bidones: number;
  /** Desde y hasta qué minuto del día recibe ese cliente (D186); null = da lo mismo. */
  recibe?: { desde: number | null; hasta: number | null };
}

/** Se toma las 10:00 (Franco, 2026-11-27). */
export const SALIDA_MINUTO = 10 * 60;
/** Para el orden todo se cuenta en minutos: uno de atraso con un cliente pesa como casi 5 de manejo (2 km). */
const MINUTOS_POR_MINUTO_TARDE = (2 / VELOCIDAD_KMH) * 60;
/** Llegar un poco antes no es un problema. */
const ESPERA_TOLERADA_MINUTOS = 15;

export interface TramoDeRuta {
  /** 'planta', 'actum' o el id de una parada. */
  desde: string;
  hasta: string;
  km: number;
  /** Lo que se demora manejando. */
  minutos: number;
}

export interface CargaDeRuta {
  numero: number;
  /** Ids de las paradas de este viaje, en orden. */
  paradas: string[];
  bidones: number;
  /** Un solo pedido con más bidones de los que caben: hay que repartirlo en dos viajes a mano. */
  excedeFurgon: boolean;
  /** Dónde se recarga antes de este viaje; null en el primero, que sale cargado de la planta. */
  recargaEn: Deposito | null;
}

export interface PlanDeRuta {
  orden: string[];
  cargas: CargaDeRuta[];
  tramos: TramoDeRuta[];
  km: number;
  minutos: number;
  /** A qué minuto del día se llegaría a cada parada saliendo a la hora de siempre (D204). Aproximado: no ve el tráfico. */
  llegadas: Record<string, number>;
  /** A quiénes se llegaría fuera de su horario (D186), con la hora aproximada en minutos del día. */
  fueraDeHorario: Array<{ id: string; llega: number }>;
}

/** Recorre los tramos desde la hora de salida: a qué hora se llega a cada parada y a quién tarde o demasiado temprano. */
function horasDe(
  paradas: readonly ParadaParaRuta[],
  tramos: readonly TramoDeRuta[],
  salida: number,
): Pick<PlanDeRuta, 'llegadas' | 'fueraDeHorario'> {
  const porId = new Map(paradas.map((p) => [p.id, p]));
  const llegadas: Record<string, number> = {};
  const fueraDeHorario: Array<{ id: string; llega: number }> = [];
  let minuto = salida;
  for (const { hasta, minutos } of tramos) {
    minuto += minutos;
    const parada = porId.get(hasta);
    if (!parada) {
      minuto += MINUTOS_DE_RECARGA; // la planta o Actum
      continue;
    }
    llegadas[parada.id] = Math.round(minuto);
    const { desde = null, hasta: cierra = null } = parada.recibe ?? {};
    if ((cierra !== null && minuto > cierra) || (desde !== null && desde - minuto > ESPERA_TOLERADA_MINUTOS))
      fueraDeHorario.push({ id: parada.id, llega: Math.round(minuto) });
    minuto = Math.max(minuto, desde ?? 0) + MINUTOS_POR_PARADA;
  }
  return { llegadas, fueraDeHorario };
}

/**
 * Calcula las cargas, los tramos y los kilómetros de un orden dado. Parte las cargas donde el furgón se queda sin bidones,
 * o, con `viajeDe` (el viaje de cada parada en la ruta publicada, D86), donde cambia el viaje, con ese mismo número.
 */
function planDe(
  paradas: readonly ParadaParaRuta[],
  capacidad: number,
  viajeDe?: ReadonlyMap<string, number>,
  salida = SALIDA_MINUTO,
  medir: Medidor = enLineaRecta,
): PlanDeRuta {
  // Se llena el furgón en el orden de la ruta; cuando la siguiente parada no cabe, empieza otro viaje.
  const conViajes = viajeDe !== undefined && paradas.every((p) => viajeDe.has(p.id));
  const viajes: ParadaParaRuta[][] = [];
  const numeros: number[] = [];
  let enViaje = 0;
  for (const parada of paradas) {
    const numero = conViajes ? (viajeDe?.get(parada.id) ?? null) : null;
    if (viajes.length === 0 || (numero !== null ? numero !== numeros[numeros.length - 1] : enViaje + parada.bidones > capacidad)) {
      viajes.push([]);
      numeros.push(numero ?? viajes.length);
      enViaje = 0;
    }
    (viajes[viajes.length - 1] as ParadaParaRuta[]).push(parada);
    enViaje += parada.bidones;
  }
  const cargas: CargaDeRuta[] = viajes.map((viaje, i) => {
    const bidones = viaje.reduce((suma, p) => suma + p.bidones, 0);
    return { numero: numeros[i] ?? i + 1, paradas: viaje.map((p) => p.id), bidones, excedeFurgon: bidones > capacidad, recargaEn: null };
  });

  const tramos: TramoDeRuta[] = [];
  const tramo = (desde: string, a: Punto, hasta: string, b: Punto): void => void tramos.push({ desde, hasta, ...medir(a, b) });
  let ultimo: { id: string; punto: Punto } = { id: 'planta', punto: PLANTA };
  viajes.forEach((viaje, i) => {
    const primero = viaje[0] as ParadaParaRuta;
    if (i > 0) {
      // Entre dos viajes se recarga donde se pierda menos tiempo: en la planta o en Actum.
      const desvio = (deposito: Punto): number => medir(ultimo.punto, deposito).minutos + medir(deposito, primero.punto).minutos;
      let mejor = DEPOSITOS[0] as (typeof DEPOSITOS)[number];
      for (const deposito of DEPOSITOS) if (desvio(deposito[1]) < desvio(mejor[1]) - 1e-9) mejor = deposito;
      tramo(ultimo.id, ultimo.punto, mejor[0], mejor[1]);
      ultimo = { id: mejor[0], punto: mejor[1] };
      (cargas[i] as CargaDeRuta).recargaEn = mejor[0];
    }
    for (const parada of viaje) {
      tramo(ultimo.id, ultimo.punto, parada.id, parada.punto);
      ultimo = { id: parada.id, punto: parada.punto };
    }
  });
  if (paradas.length > 0) tramo(ultimo.id, ultimo.punto, 'planta', PLANTA);

  const km = tramos.reduce((suma, t) => suma + t.km, 0);
  const recargas = Math.max(0, cargas.length - 1);
  const manejando = tramos.reduce((suma, t) => suma + t.minutos, 0);
  const minutos = Math.round(manejando + paradas.length * MINUTOS_POR_PARADA + recargas * MINUTOS_DE_RECARGA);
  return { orden: paradas.map((p) => p.id), cargas, tramos, km, minutos, ...horasDe(paradas, tramos, salida) };
}

/**
 * El plan de las paradas en el orden que se le da, sin reordenar. Lanza un error si el orden no usa cada parada una vez.
 * `viajeDe`: el viaje de cada parada en la ruta publicada (D86), para dibujar los mismos viajes que ve el repartidor.
 */
export function evaluarOrden(
  paradas: readonly ParadaParaRuta[],
  orden: readonly string[],
  capacidad: number = CAPACIDAD_POR_VIAJE,
  viajeDe?: ReadonlyMap<string, number>,
  salida = SALIDA_MINUTO,
  medir: Medidor = enLineaRecta,
): PlanDeRuta {
  const porId = new Map(paradas.map((p) => [p.id, p]));
  if (orden.length !== paradas.length || new Set(orden).size !== orden.length || orden.some((id) => !porId.has(id))) {
    throw new Error('El orden no usa cada parada exactamente una vez');
  }
  return planDe(
    orden.map((id) => porId.get(id) as ParadaParaRuta),
    capacidad,
    viajeDe,
    salida,
    medir,
  );
}

const MAXIMO_DE_PASADAS = 60;
const MEJORA_MINIMA = 1e-6;
/** Cuánto se busca, en paradas recorridas al medir órdenes: unos 3 ms de CPU. No se mide con el reloj, que en el Worker no avanza. */
const PRESUPUESTO_DE_BUSQUEDA = 300_000;

/**
 * Busca un orden corto: vecino más cercano desde la planta y mejoras locales (2-opt y mover una o más paradas) hasta que ya
 * no ayuden. Después cambia de lugar un pedazo del recorrido y vuelve a mejorar, mientras quede presupuesto: así no se queda
 * con el primer orden "bueno" cuando hay uno mejor (D204). Siempre da lo mismo con las mismas paradas.
 *
 * Lo que se acorta es el tiempo manejando (D204): con la línea recta es lo mismo que acortar los kilómetros. Corre dentro
 * del Worker, que en el plan gratis tiene 10 ms de CPU por solicitud: los tiempos se calculan una sola vez en una tabla y
 * cada intento se mide sobre un arreglo reutilizado, sin armar el plan completo. Da los mismos minutos que `planDe` (el
 * mismo reparto en viajes y la misma recarga), pero sin crear objetos.
 */
export function optimizar(
  paradas: readonly ParadaParaRuta[],
  capacidad: number = CAPACIDAD_POR_VIAJE,
  /** Minuto del día en que sale: más tarde si la ruta se recalcula con el reparto empezado. */
  salida = SALIDA_MINUTO,
  medir: Medidor = enLineaRecta,
): PlanDeRuta {
  if (paradas.length === 0) return planDe([], capacidad);

  // Con empate, por id, para que dé siempre lo mismo.
  const lista = [...paradas].sort((a, b) => (a.id < b.id ? -1 : 1));
  const n = lista.length;
  const bidones = lista.map((p) => p.bidones);
  const desdePlanta = Float64Array.from(lista, (p) => medir(PLANTA, p.punto).minutos);
  const haciaPlanta = Float64Array.from(lista, (p) => medir(p.punto, PLANTA).minutos);
  const desdeActum = Float64Array.from(lista, (p) => medir(ACTUM, p.punto).minutos);
  const haciaActum = Float64Array.from(lista, (p) => medir(p.punto, ACTUM).minutos);
  const entre = new Float64Array(n * n);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++)
      if (i !== j) entre[i * n + j] = medir((lista[i] as ParadaParaRuta).punto, (lista[j] as ParadaParaRuta).punto).minutos;
  /** De una parada a la siguiente pasando a recargar donde menos se pierde. */
  let recorridas = 0;
  const conRecarga = (de: number, a: number): number =>
    Math.min((haciaPlanta[de] as number) + (desdePlanta[a] as number), (haciaActum[de] as number) + (desdeActum[a] as number));

  /**
   * Los minutos manejando de un orden, como en `planDe`: viajes llenados en orden y recarga donde menos se pierde. En
   * cuanto pasa de `tope` se deja de contar: ese orden ya no sirve.
   */
  const manejoDe = (orden: ArrayLike<number>, tope: number): number => {
    let anterior = orden[0] as number;
    let minutos = desdePlanta[anterior] as number;
    let enViaje = bidones[anterior] as number;
    for (let k = 1; k < n; k++) {
      const actual = orden[k] as number;
      const b = bidones[actual] as number;
      if (enViaje + b > capacidad) {
        minutos += conRecarga(anterior, actual);
        enViaje = b;
      } else {
        minutos += entre[anterior * n + actual] as number;
        enViaje += b;
      }
      anterior = actual;
      if (minutos > tope) {
        recorridas += k;
        return Infinity;
      }
    }
    recorridas += n;
    return minutos + (haciaPlanta[anterior] as number);
  };

  // Con algún horario, al costo se le suma lo que se llegue tarde o se espere (D186). Sin ninguno, es solo el manejo.
  const conHorario = lista.some((p) => p.recibe?.desde != null || p.recibe?.hasta != null);
  const abre = Float64Array.from(lista, (p) => p.recibe?.desde ?? 0);
  const cierra = Float64Array.from(lista, (p) => p.recibe?.hasta ?? Infinity);
  const castigoDe = (orden: ArrayLike<number>): number => {
    let castigo = 0;
    let minuto = salida;
    let enViaje = 0;
    for (let k = 0; k < n; k++) {
      const actual = orden[k] as number;
      const anterior = k > 0 ? (orden[k - 1] as number) : -1;
      const b = bidones[actual] as number;
      let manejo = anterior < 0 ? (desdePlanta[actual] as number) : (entre[anterior * n + actual] as number);
      if (anterior >= 0 && enViaje + b > capacidad) {
        manejo = conRecarga(anterior, actual);
        minuto += MINUTOS_DE_RECARGA;
        enViaje = 0;
      }
      enViaje += b;
      minuto += manejo;
      castigo += Math.max(0, minuto - (cierra[actual] as number)) * MINUTOS_POR_MINUTO_TARDE;
      const espera = Math.max(0, (abre[actual] as number) - minuto);
      castigo += espera;
      minuto += espera + MINUTOS_POR_PARADA;
    }
    return castigo;
  };
  const costoDe = (orden: ArrayLike<number>, tope = Infinity): number => {
    const manejo = manejoDe(orden, tope);
    return conHorario && manejo < Infinity ? manejo + castigoDe(orden) : manejo;
  };

  // Vecino más cercano desde la planta.
  const orden = new Int32Array(n);
  const usada = new Uint8Array(n);
  let aqui = -1;
  for (let k = 0; k < n; k++) {
    let mejor = -1;
    let mejorTiempo = Infinity;
    for (let i = 0; i < n; i++) {
      if (usada[i]) continue;
      const t = aqui < 0 ? (desdePlanta[i] as number) : (entre[aqui * n + i] as number);
      if (t < mejorTiempo - 1e-9) {
        mejor = i;
        mejorTiempo = t;
      }
    }
    orden[k] = mejor;
    usada[mejor] = 1;
    aqui = mejor;
  }

  const candidato = new Int32Array(n);
  /** Mejora `orden` en su lugar hasta que ningún cambio chico ayude y devuelve su costo. */
  const mejorar = (orden: Int32Array): number => {
    let costo = costoDe(orden);
    const probar = (): boolean => {
      const c = costoDe(candidato, costo);
      if (c >= costo - MEJORA_MINIMA) return false;
      orden.set(candidato);
      costo = c;
      return true;
    };
    for (let pasada = 0; pasada < MAXIMO_DE_PASADAS; pasada++) {
      let mejoro = false;
      // 2-opt: invertir un tramo del recorrido.
      for (let i = 0; i < n - 1; i++) {
        for (let j = i + 1; j < n; j++) {
          candidato.set(orden);
          for (let a = i, b = j; a <= j; a++, b--) candidato[a] = orden[b] as number;
          if (probar()) mejoro = true;
        }
      }
      // Mover una parada, o dos o tres seguidas, a otro lugar del recorrido: con calles de un sentido, invertir no alcanza.
      for (let largo = 1; largo <= Math.min(3, n - 1); largo++) {
        for (let i = 0; i + largo <= n; i++) {
          for (let j = 0; j + largo <= n; j++) {
            if (i === j) continue;
            candidato.set(orden);
            // Sacar las que parten en la posición i y ponerlas en la posición j del recorrido que queda.
            if (j < i) candidato.copyWithin(j + largo, j, i);
            else candidato.copyWithin(i, i + largo, j + largo);
            for (let k = 0; k < largo; k++) candidato[j + k] = orden[i + k] as number;
            if (probar()) mejoro = true;
          }
        }
      }
      if (!mejoro) break;
    }
    return costo;
  };

  let mejorCosto = mejorar(orden);
  // Azar de mentira, siempre igual: con las mismas paradas, la misma ruta.
  let semilla = 20_261;
  const azar = (hasta: number): number => {
    semilla = (semilla * 48_271) % 2_147_483_647;
    return semilla % hasta;
  };
  const intento = new Int32Array(n);
  while (n >= 5 && recorridas < PRESUPUESTO_DE_BUSQUEDA) {
    // Se cambian de lugar dos pedazos seguidos del mejor orden (a|b|c|d → a|c|b|d) y se vuelve a mejorar.
    const cortes = [azar(n + 1), azar(n + 1), azar(n + 1)].sort((x, y) => x - y) as [number, number, number];
    const [a, b, c] = cortes;
    if (a === b || b === c) {
      recorridas += n; // que un corte sin efecto también gaste: el ciclo siempre termina
      continue;
    }
    intento.set(orden);
    intento.set(orden.subarray(b, c), a);
    intento.set(orden.subarray(a, b), a + c - b);
    const costo = mejorar(intento);
    if (costo < mejorCosto - MEJORA_MINIMA) {
      orden.set(intento);
      mejorCosto = costo;
    }
  }
  return planDe(
    Array.from(orden, (i) => lista[i] as ParadaParaRuta),
    capacidad,
    undefined,
    salida,
    medir,
  );
}
