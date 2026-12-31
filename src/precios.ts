/**
 * Cálculo determinista de precios de Brunen.
 *
 * Principio 1 del proyecto: el LLM extrae, el CÓDIGO calcula.
 * Fuente de verdad: docs/conocimiento_brunen.md, secciones 2 y 3.
 *
 * Reglas implementadas (en este orden):
 *   1. Cliente con precio especial  -> se usa su precio por bidón (solo definido para 20 L; un hogar paga la lista en
 *                                      12 y 10 L, D214).
 *   2. Cliente mayorista            -> $1.250 por bidón de 20 L y $1.100 por bidón de 12 L o 10 L (dueño, D36).
 *   3. Resto                        -> tramos por tipo y cantidad.
 *   Pedidos mezclados: cada tipo se calcula por separado (los tramos NO se suman entre tipos).
 *
 * Todo lo que el documento marca como PENDIENTE no se inventa: se calcula con la regla
 * general y se devuelve `requiereRevision = true` con el motivo, para que la operadora decida.
 */

import { CARGA_INICIAL, CARGA_INICIAL_MAYORISTA, PRECIO_MAYORISTA, PRECIO_MAYORISTA_12_Y_10L, TABLA_PRECIOS } from './negocio';

export type TipoBidon = '20L' | '12L' | '10L';
export type TipoCliente = 'normal' | 'mayorista' | 'empresa' | 'especial';

export interface ItemPedido {
  tipo: TipoBidon;
  cantidad: number;
}

export interface ClientePrecio {
  tipo: TipoCliente;
  /** Precio por bidón de 20 L acordado (columna Precio_Especial_20L de CLIENTES). */
  precioEspecial20L?: number | null;
  /**
   * Para un cliente "especial": qué es aparte de su precio (hogar = 'normal', minimarket = 'mayorista' o empresa).
   * Un hogar paga el precio de lista en 12 y 10 L (dueño, D214); sin saberlo, ese pedido lo revisa una persona.
   */
  tipoBase?: TipoCliente;
}

/** Una fila de la tabla de precios. `hasta = null` significa "o más". */
export interface TramoPrecio {
  tipo: TipoBidon;
  desde: number;
  hasta: number | null;
  precio: number;
}

export type ReglaAplicada = 'especial' | 'mayorista' | 'tramo';

export interface LineaCotizacion {
  tipo: TipoBidon;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
  regla: ReglaAplicada;
}

export interface Cotizacion {
  lineas: LineaCotizacion[];
  total: number;
  requiereRevision: boolean;
  motivos: string[];
}

export { PRECIO_MAYORISTA, PRECIO_MAYORISTA_12_Y_10L };

/**
 * Tabla por defecto (sección 2 del documento de conocimiento).
 * Más adelante se cargará desde la hoja PRECIOS; por eso las funciones la reciben como parámetro.
 */
export { TABLA_PRECIOS };

export class ErrorPrecio extends Error {}

function validarCantidad(cantidad: number): void {
  if (!Number.isInteger(cantidad) || cantidad < 1) {
    throw new ErrorPrecio(`Cantidad inválida: ${cantidad}. Debe ser un entero mayor o igual a 1.`);
  }
}

/** Precio unitario por tramos para un tipo y cantidad. */
export function precioPorTramo(tipo: TipoBidon, cantidad: number, tabla: readonly TramoPrecio[] = TABLA_PRECIOS): number {
  validarCantidad(cantidad);
  const tramo = tabla.find((t) => t.tipo === tipo && cantidad >= t.desde && (t.hasta === null || cantidad <= t.hasta));
  if (!tramo) {
    throw new ErrorPrecio(`No hay tramo de precio para ${cantidad} x ${tipo}. Revisa la tabla PRECIOS.`);
  }
  return tramo.precio;
}

/** Cotiza un pedido completo. No confirma nada: solo calcula y marca lo que necesita revisión. */
export function cotizarPedido(
  items: readonly ItemPedido[],
  cliente: ClientePrecio = { tipo: 'normal' },
  tabla: readonly TramoPrecio[] = TABLA_PRECIOS,
): Cotizacion {
  if (items.length === 0) {
    throw new ErrorPrecio('El pedido no tiene productos.');
  }

  // Agrupa por tipo: "2 de 20 y 1 de 20" en el mismo pedido = 3 de 20.
  const porTipo = new Map<TipoBidon, number>();
  for (const item of items) {
    validarCantidad(item.cantidad);
    porTipo.set(item.tipo, (porTipo.get(item.tipo) ?? 0) + item.cantidad);
  }

  const motivos: string[] = [];
  const lineas: LineaCotizacion[] = [];

  if (cliente.tipo === 'empresa') {
    motivos.push('Empresa con plan mensual: condiciones pendientes, la operadora debe revisar el precio.');
  }

  for (const [tipo, cantidad] of porTipo) {
    let precioUnitario: number;
    let regla: ReglaAplicada;

    const especial = cliente.precioEspecial20L;
    const tieneEspecial = typeof especial === 'number' && especial > 0;

    if (cliente.tipo === 'especial' && tieneEspecial && tipo === '20L') {
      precioUnitario = especial;
      regla = 'especial';
    } else if (cliente.tipo === 'mayorista') {
      precioUnitario = tipo === '20L' ? PRECIO_MAYORISTA : PRECIO_MAYORISTA_12_Y_10L;
      regla = 'mayorista';
    } else {
      precioUnitario = precioPorTramo(tipo, cantidad, tabla);
      regla = 'tramo';
      if (cliente.tipo === 'especial' && !tieneEspecial) {
        motivos.push('Cliente marcado como especial sin precio especial registrado.');
      } else if (cliente.tipo === 'especial' && cliente.tipoBase !== 'normal') {
        motivos.push(
          `Precio especial definido solo para 20 L; ${tipo} se calculó con tramos: el precio de lista vale para un hogar (D214) y no se sabe si este cliente lo es.`,
        );
      }
    }

    lineas.push({ tipo, cantidad, precioUnitario, subtotal: precioUnitario * cantidad, regla });
  }

  if (porTipo.size > 1) {
    motivos.push('Pedido mezclado: tramos calculados por tipo, sin sumar entre tipos (confirmado por el dueño el 2026-10-29).');
  }

  const total = lineas.reduce((suma, l) => suma + l.subtotal, 0);
  // El supuesto de pedidos mezclados es informativo; solo bloquean los demás motivos.
  const requiereRevision = motivos.some((m) => !m.startsWith('Pedido mezclado'));
  return { lineas, total, requiereRevision, motivos };
}

/** Un precio por bidón que vale para cualquier cantidad, y de dónde sale. */
export interface PrecioFijo {
  precio: number;
  regla: Exclude<ReglaAplicada, 'tramo'>;
}

/**
 * El precio por bidón de un cliente que no depende de la cantidad (D215): su precio especial de 20 L o el mayorista. Sirve
 * para sugerirlo en el panel al anotar un pedido a mano, con las mismas reglas que usa el bot. Lo que va por tramos (un hogar)
 * lo sugiere el panel con la lista, y lo que no tiene un precio seguro (una empresa, o un minimarket con precio propio en
 * 12 o 10 L) no aparece: lo escribe una persona.
 */
export function preciosFijosDelCliente(cliente: ClientePrecio): Partial<Record<TipoBidon, PrecioFijo>> {
  const precios: Partial<Record<TipoBidon, PrecioFijo>> = {};
  if (cliente.tipo === 'empresa') return precios;
  for (const tipo of ['20L', '12L', '10L'] as const) {
    const linea = cotizarPedido([{ tipo, cantidad: 1 }], cliente).lineas[0];
    if (linea && linea.regla !== 'tramo') precios[tipo] = { precio: linea.precioUnitario, regla: linea.regla };
  }
  return precios;
}

export interface CotizacionCargaInicial {
  envases: number;
  total: number | null;
  requiereRevision: boolean;
  motivo?: string;
}

/**
 * Carga inicial para un cliente sin envase. Lo que el dueño no definió no se inventa: va a revisión con el motivo.
 */
export function cotizarCargaInicial(tipo: TipoBidon, envases: number, cliente: TipoCliente = 'normal'): CotizacionCargaInicial {
  validarCantidad(envases);
  if (cliente === 'empresa') {
    return { envases, total: null, requiereRevision: true, motivo: 'Empresa con plan mensual: la operadora define la carga inicial.' };
  }
  if (cliente === 'mayorista') {
    const total = envases * CARGA_INICIAL_MAYORISTA[tipo];
    if (envases === 1) return { envases, total, requiereRevision: false };
    return {
      envases,
      total,
      requiereRevision: true,
      motivo: 'Carga inicial mayorista calculada por envase: confirmar con el dueño que el precio es por envase (D36).',
    };
  }

  const precios = CARGA_INICIAL[tipo];
  let total: number | null;
  if (envases === 1) total = precios.uno;
  else if (envases === 2) total = precios.dos;
  else total = precios.desdeTres === null ? null : envases * precios.desdeTres;
  if (total === null) {
    return {
      envases,
      total,
      requiereRevision: true,
      motivo: `Precio de carga inicial de ${tipo} para 3 o más envases no definido (PENDIENTE).`,
    };
  }
  if (cliente === 'especial') {
    return { envases, total, requiereRevision: true, motivo: 'Cliente con precio especial: confirmar la carga inicial.' };
  }
  return { envases, total, requiereRevision: false };
}

/** La carga inicial de un hogar por tamaño, para el mensaje listo del panel (D183). Lo que el dueño no definió no se nombra. */
export function cargaInicialEnPalabras(): string[] {
  return (['20L', '12L', '10L'] as const).map((tipo) => {
    const { uno, dos, desdeTres } = CARGA_INICIAL[tipo];
    const hasta = `1 por ${formatearCLP(uno)}`;
    const par = `2 por ${formatearCLP(dos)}`;
    return `${tipo.replace('L', ' L')}: ${desdeTres === null ? `${hasta} y ${par}` : `${hasta}, ${par} y desde 3 a ${formatearCLP(desdeTres)} cada uno`}`;
  });
}

/** Formatea pesos chilenos sin depender del locale del entorno: 9900 -> "$9.900". */
export function formatearCLP(monto: number): string {
  if (!Number.isInteger(monto)) {
    throw new ErrorPrecio(`Monto no entero: ${monto}`);
  }
  const signo = monto < 0 ? '-' : '';
  const digitos = Math.abs(monto)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${signo}$${digitos}`;
}
