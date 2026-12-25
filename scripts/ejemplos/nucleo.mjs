/**
 * Pedidos de ejemplo para mostrar la app y el panel (D210). Todo es inventado: nombres, montos y notas; las direcciones
 * son de lugares públicos, para que el mapa y la ruta se vean reales. Sin teléfono, para que nadie reciba nada.
 * Sin red: lo usan `scripts/ejemplos.mjs` y las pruebas.
 *
 * Un pedido es de ejemplo solo si cumple las tres cosas: su id dice EJEM, no tiene teléfono y lo "confirmó" `ejemplo`.
 * Quitar no toca nada que no cumpla eso.
 */

import { claveDeDireccion } from '../../src/identidad.ts';

const linea = (tipo, cantidad, precioUnitario) => ({ tipo, cantidad, precioUnitario, subtotal: cantidad * precioUnitario });

/**
 * Los precios son los de la lista (src/precios.ts): una prueba lo comprueba. El minimarket paga el precio mayorista; la
 * empresa, el de los tramos como referencia (conocimiento §3).
 */
export const EJEMPLOS = [
  {
    nombre: 'Casa Rojas',
    direccion: 'Av. Irarrázaval 3550',
    comuna: 'Ñuñoa',
    lat: -33.4525463,
    lng: -70.62947,
    lineas: [linea('20L', 4, 2750)],
    formaPago: 'transferencia',
    estadoPago: 'pagado',
    envases: 0,
    notas: 'Si no hay nadie, dejar en conserjería.',
    tipoCliente: 'hogar',
  },
  {
    nombre: 'Minimarket El Sol',
    direccion: 'Av. Santa Rosa 2606',
    comuna: 'San Joaquín',
    lat: -33.4791679,
    lng: -70.6412975,
    lineas: [linea('20L', 15, 1250)],
    formaPago: 'efectivo',
    estadoPago: 'pendiente',
    envases: 0,
    notas: 'Entrar por el portón lateral.',
    tipoCliente: 'minimarket',
  },
  {
    nombre: 'Familia Muñoz',
    direccion: 'Los Plátanos 3120',
    comuna: 'Macul',
    lat: -33.4818386,
    lng: -70.5997057,
    lineas: [linea('20L', 2, 3300)],
    formaPago: 'efectivo',
    estadoPago: 'pendiente',
    envases: 0,
    notas: '',
    tipoCliente: 'hogar',
  },
  {
    nombre: 'Oficina Grecia',
    direccion: 'Av. Grecia 8735',
    comuna: 'Peñalolén',
    lat: -33.4768306,
    lng: -70.541767,
    lineas: [linea('20L', 6, 2750)],
    formaPago: 'transferencia',
    estadoPago: 'pendiente',
    envases: 0,
    notas: 'Recepción, piso 1.',
    tipoCliente: 'empresa',
  },
  {
    nombre: 'Depto. Vargas',
    direccion: 'Av. Alcalde Fernando Castillo Velasco 9925',
    comuna: 'La Reina',
    lat: -33.4532324,
    lng: -70.5305076,
    lineas: [linea('20L', 1, 4500)],
    formaPago: 'efectivo',
    estadoPago: 'pendiente',
    envases: 2,
    notas: 'Depto 504. Debe 2 vacíos de la vez pasada.',
    tipoCliente: 'hogar',
  },
  {
    nombre: 'Casa Herrera',
    direccion: 'Presidente Riesco 5330',
    comuna: 'Las Condes',
    lat: -33.4029072,
    lng: -70.5742324,
    lineas: [linea('20L', 5, 2750)],
    formaPago: 'transferencia',
    estadoPago: 'pagado',
    envases: 0,
    notas: '',
    tipoCliente: 'hogar',
  },
  {
    nombre: 'Oficina Vitacura',
    direccion: 'Paseo Bicentenario 3800',
    comuna: 'Vitacura',
    lat: -33.3991317,
    lng: -70.6011968,
    lineas: [linea('20L', 10, 2750)],
    formaPago: 'transferencia',
    estadoPago: 'pendiente',
    envases: 0,
    notas: 'Preguntar en la entrada.',
    tipoCliente: 'empresa',
  },
  {
    nombre: 'Casa Díaz',
    direccion: 'Av. El Rodeo 12777',
    comuna: 'Lo Barnechea',
    lat: -33.3534762,
    lng: -70.5199671,
    lineas: [linea('20L', 3, 3300)],
    formaPago: 'efectivo',
    estadoPago: 'pendiente',
    envases: 0,
    notas: 'Perro amistoso, tocar timbre 2 veces.',
    tipoCliente: 'hogar',
  },
  {
    nombre: 'Familia Castro',
    direccion: 'Pedro de Valdivia 963',
    comuna: 'Providencia',
    lat: -33.4324467,
    lng: -70.6103355,
    lineas: [linea('12L', 2, 2400)],
    formaPago: '',
    estadoPago: 'pendiente',
    envases: 0,
    notas: '',
    tipoCliente: 'hogar',
  },
  {
    nombre: 'Estudio Centro',
    direccion: 'José Miguel de la Barra 650',
    comuna: 'Santiago Centro',
    lat: -33.4353388,
    lng: -70.643578,
    lineas: [linea('20L', 8, 2750)],
    formaPago: 'transferencia',
    estadoPago: 'pendiente',
    envases: 0,
    notas: '',
    tipoCliente: 'empresa',
  },
  {
    nombre: 'Casa Silva',
    direccion: 'Av. Recoleta 2774',
    comuna: 'Recoleta',
    lat: -33.4018513,
    lng: -70.6436675,
    lineas: [linea('20L', 3, 3300)],
    formaPago: 'efectivo',
    estadoPago: 'pendiente',
    envases: 0,
    notas: '',
    tipoCliente: 'hogar',
  },
  {
    nombre: 'Bodega Norte',
    direccion: 'San Pedro de Atacama 1200',
    comuna: 'Huechuraba',
    lat: -33.3601618,
    lng: -70.6867809,
    lineas: [linea('20L', 12, 2750)],
    formaPago: 'transferencia',
    estadoPago: 'pendiente',
    envases: 0,
    notas: 'Horario de bodega: hasta las 17:00.',
    tipoCliente: 'empresa',
  },
];

/** "P261228-EJEM1" … "P261228-EJEMC": como los ids de siempre, con EJEM en vez de las letras al azar. */
export const idDeEjemplo = (fecha, indice) => `P${fecha.slice(2).replaceAll('-', '')}-EJEM${(indice + 1).toString(36).toUpperCase()}`;

const texto = (v) => (v === null ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replaceAll("'", "''")}'`);

/** Las tres marcas de un pedido de ejemplo (con alias de tabla si hace falta). */
const esEjemplo = (t = '') =>
  `(${t}id LIKE 'P______-EJEM%' AND COALESCE(${t}telefono, '') = '' AND COALESCE(${t}confirmado_por, '') = 'ejemplo')`;
const IDS = `(SELECT id FROM pedidos WHERE ${esEjemplo()})`;

/**
 * Carga los ejemplos para `fecha`, confirmados. No carga nada si ese día ya tiene pedidos reales: el repartidor los vería
 * mezclados con las entregas de verdad. Cargar dos veces no duplica.
 */
export function sqlParaCargar({ fecha, ahora }) {
  const sinReales = `NOT EXISTS (SELECT 1 FROM pedidos r WHERE COALESCE(r.fecha_confirmada, r.fecha_entrega) = ${texto(fecha)} AND r.estado != 'Cancelado' AND NOT ${esEjemplo('r.')})`;
  const lineas = ['-- Pedidos de ejemplo (D210). Todo inventado y sin teléfono. Se quitan con: npm run ejemplos -- quitar'];
  EJEMPLOS.forEach((e, i) => {
    const id = idDeEjemplo(fecha, i);
    const total = e.lineas.reduce((suma, l) => suma + l.subtotal, 0);
    const notas = `Ejemplo, no hay que ir.${e.notas ? ` ${e.notas}` : ''}`;
    const valores = [
      id,
      ahora,
      '',
      `EJEMPLO ${e.nombre}`,
      e.comuna,
      e.direccion,
      fecha,
      fecha,
      'Confirmado',
      JSON.stringify(e.lineas),
      total,
      notas,
      e.envases,
      'Pedido de ejemplo para mostrar la app. No es de un cliente.',
      'ejemplo',
      ahora,
      e.formaPago,
      e.estadoPago,
      e.tipoCliente,
    ];
    lineas.push(
      `INSERT INTO pedidos (id, creado_en, telefono, nombre, comuna, direccion, fecha_entrega, fecha_confirmada, estado, lineas, total, notas_repartidor, envases_a_retirar, observaciones, confirmado_por, actualizado_en, forma_pago, estado_pago, tipo_cliente) SELECT ${valores.map(texto).join(', ')} WHERE ${sinReales} ON CONFLICT (id) DO NOTHING;`,
      `INSERT INTO historial_pedidos (pedido_id, en, quien, accion, detalle) SELECT ${texto(id)}, ${ahora}, 'ejemplo', 'creado', 'para mostrar la app' WHERE EXISTS (SELECT 1 FROM pedidos WHERE id = ${texto(id)} AND ${esEjemplo()}) AND NOT EXISTS (SELECT 1 FROM historial_pedidos WHERE pedido_id = ${texto(id)});`,
      `INSERT INTO puntos (clave, lat, lng, origen, actualizado_en) SELECT ${[claveDeDireccion(e.direccion, e.comuna), e.lat, e.lng, 'manual', ahora].map(texto).join(', ')} WHERE EXISTS (SELECT 1 FROM pedidos WHERE id = ${texto(id)} AND ${esEjemplo()}) ON CONFLICT (clave) DO NOTHING;`,
    );
  });
  return `${lineas.join('\n')}\n`;
}

/**
 * Quita los ejemplos y todo lo que dejaron al mostrarlos: historial, avisos, cobros, enlaces, la ruta publicada de ese día
 * (si no tenía pedidos reales) y los puntos del mapa de sus direcciones (si ningún pedido ni ficha real usa esa dirección).
 * Las fotos de entrega, si hubo, se borran solas a los 30 días (D199).
 */
export function sqlParaQuitar() {
  const real = (t) => `NOT ${esEjemplo(t)}`;
  return [
    '-- Quita los pedidos de ejemplo (D210) y lo que dejaron. No toca un pedido con teléfono ni uno que confirmó una persona.',
    `DELETE FROM historial_pedidos WHERE pedido_id IN ${IDS};`,
    `DELETE FROM avisos WHERE id_pedido IN ${IDS};`,
    `DELETE FROM pagos WHERE pedido_id IN ${IDS};`,
    `DELETE FROM enlaces_seguimiento WHERE pedido_id IN ${IDS};`,
    `DELETE FROM rutas_publicadas WHERE fecha IN (SELECT COALESCE(fecha_confirmada, fecha_entrega) FROM pedidos WHERE ${esEjemplo()}) AND NOT EXISTS (SELECT 1 FROM pedidos r WHERE COALESCE(r.fecha_confirmada, r.fecha_entrega) = rutas_publicadas.fecha AND ${real('r.')});`,
    `DELETE FROM viajes_publicados WHERE pedido_id IN ${IDS};`,
    ...EJEMPLOS.map(
      (e) =>
        `DELETE FROM puntos WHERE clave = ${texto(claveDeDireccion(e.direccion, e.comuna))} AND NOT EXISTS (SELECT 1 FROM direcciones_cliente WHERE clave = puntos.clave) AND NOT EXISTS (SELECT 1 FROM pedidos r WHERE lower(trim(r.direccion)) = lower(${texto(e.direccion)}) AND lower(trim(r.comuna)) = lower(${texto(e.comuna)}) AND ${real('r.')});`,
    ),
    `DELETE FROM pedidos WHERE ${esEjemplo()};`,
    '',
  ].join('\n');
}

/** Cuántos ejemplos hay y qué dejaron, para mostrarlo antes de quitarlos. Solo lectura. */
export const sqlDeConteo = () =>
  [
    `SELECT 'pedidos de ejemplo' AS que, COUNT(*) AS n FROM pedidos WHERE ${esEjemplo()}`,
    `SELECT 'entregados' AS que, COUNT(*) AS n FROM pedidos WHERE ${esEjemplo()} AND estado = 'Entregado'`,
    `SELECT 'cobros' AS que, COUNT(*) AS n FROM pagos WHERE pedido_id IN ${IDS}`,
    `SELECT 'avisos' AS que, COUNT(*) AS n FROM avisos WHERE id_pedido IN ${IDS}`,
    `SELECT 'líneas de historial' AS que, COUNT(*) AS n FROM historial_pedidos WHERE pedido_id IN ${IDS}`,
  ].join('; ');

/** Si ese día ya tiene pedidos reales (solo lectura). */
export const sqlDeRealesDelDia = (fecha) =>
  `SELECT COUNT(*) AS n FROM pedidos WHERE COALESCE(fecha_confirmada, fecha_entrega) = ${texto(fecha)} AND estado != 'Cancelado' AND NOT ${esEjemplo()}`;
