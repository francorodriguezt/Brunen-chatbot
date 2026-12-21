/**
 * Los datos del negocio, en un solo lugar (D197). Para instalar el sistema en otra empresa se cambia este archivo y lo que
 * dice `docs/OTRA_EMPRESA.md`; el resto del código no nombra comunas, precios, plantas ni horarios.
 *
 * Son los valores de partida: los precios y la hora de corte que estén en las hojas PRECIOS y CONFIGURACION mandan sobre
 * estos. Fuente de verdad de Brunen: `docs/conocimiento_brunen.md`. Aquí no van datos bancarios ni teléfonos.
 */

import type { TipoBidon, TramoPrecio } from './precios';

/** Como se presenta el bot y como se titulan las notificaciones y los informes. */
export const NOMBRE_DEL_NEGOCIO = 'Brunen';

// ---- Dónde se reparte ----

/** Las comunas que se atienden (sección 6), con su centro aproximado para ubicar una parada sin punto exacto. */
export const CENTRO_DE_COMUNA: Readonly<Record<string, { lat: number; lng: number }>> = {
  Ñuñoa: { lat: -33.4569, lng: -70.5976 },
  Macul: { lat: -33.49, lng: -70.594 },
  'San Joaquín': { lat: -33.495, lng: -70.623 },
  Peñalolén: { lat: -33.485, lng: -70.54 },
  'Santiago Centro': { lat: -33.4489, lng: -70.6693 },
  Providencia: { lat: -33.432, lng: -70.612 },
  'Las Condes': { lat: -33.408, lng: -70.567 },
  Vitacura: { lat: -33.385, lng: -70.578 },
  'Lo Barnechea': { lat: -33.35, lng: -70.52 },
  Recoleta: { lat: -33.405, lng: -70.64 },
  Huechuraba: { lat: -33.365, lng: -70.635 },
  'La Reina': { lat: -33.445, lng: -70.535 },
};
export const COMUNAS_ATENDIDAS: readonly string[] = Object.keys(CENTRO_DE_COMUNA);

/** Donde parte y termina la ruta (Padre Orellana 1989, Santiago). Coordenadas buscadas una vez en OpenStreetMap. */
export const PLANTA = { lat: -33.4703, lng: -70.6289 };
/** Recarga a mitad de ruta (Isabel La Católica 5019, Las Condes). */
export const ACTUM = { lat: -33.4261, lng: -70.5713 };
/**
 * Bidones de 20 L que caben en el furgón: unos 60 a 65 (Franco, 2026-11-27, respuesta 47). Los de 12 y 10 L van encima
 * sin problema, así que **no cuentan** para la capacidad (D111).
 */
export const CAPACIDAD_DEL_FURGON = 65;

// ---- Cuándo se reparte (sección 6) ----

/** Hasta esta hora, inclusive, un pedido puede salir el mismo día. */
export const HORA_DE_CORTE = { hora: 9, minuto: 0 };
/** Horas del reparto: de lunes a viernes y el sábado. Domingos y feriados no se reparte (`src/despacho.ts`). */
export const REPARTO = { desde: 10, hasta: 18, sabadoHasta: 15 };

// ---- Cuánto cuesta (sección 2) ----

/** Precios por tipo y cantidad. */
export const TABLA_PRECIOS: readonly TramoPrecio[] = [
  { tipo: '20L', desde: 1, hasta: 1, precio: 4500 },
  { tipo: '20L', desde: 2, hasta: 3, precio: 3300 },
  { tipo: '20L', desde: 4, hasta: null, precio: 2750 },
  { tipo: '12L', desde: 1, hasta: 1, precio: 2500 },
  { tipo: '12L', desde: 2, hasta: null, precio: 2400 },
  { tipo: '10L', desde: 1, hasta: null, precio: 2200 },
];

/** Mayorista (minimarket): recarga por bidón. */
export const PRECIO_MAYORISTA = 1250;
export const PRECIO_MAYORISTA_12_Y_10L = 1100;

export interface PreciosCargaInicial {
  uno: number;
  /** Total por dos envases. */
  dos: number;
  /** Por envase, desde el tercero. `null` = el dueño no lo definió (PENDIENTE). */
  desdeTres: number | null;
}

/** Cliente sin envase (respuestas del dueño, D36). Los 3 o más de 20 L son la promoción vigente. */
export const CARGA_INICIAL: Record<TipoBidon, PreciosCargaInicial> = {
  '20L': { uno: 5500, dos: 10000, desdeTres: 5000 },
  '12L': { uno: 4500, dos: 8000, desdeTres: null },
  '10L': { uno: 4500, dos: 8000, desdeTres: null },
};
/** Carga inicial mayorista, por envase (respuesta del dueño, D36; confirmado con un cobro real, D187). */
export const CARGA_INICIAL_MAYORISTA: Record<TipoBidon, number> = { '20L': 3250, '12L': 2000, '10L': 2000 };
