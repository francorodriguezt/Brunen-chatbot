/**
 * Qué se borra y qué se conserva al limpiar los datos de prueba antes de abrir (D162). Sin red: lo usan
 * `scripts/limpiar-pruebas.mjs` y las pruebas.
 */

/** Lo que dejaron las pruebas. Primero lo que depende de un pedido, después el pedido. */
export const SE_BORRA = [
  'historial_pedidos',
  'avisos',
  'pagos',
  'rendiciones',
  'viajes_publicados',
  'rutas_publicadas',
  'jornadas',
  'posiciones',
  'sobrantes',
  'enlaces_seguimiento',
  'pedidos',
  'pedidos_fijos',
  'ultimos_pedidos',
  'conversaciones',
  'conversaciones_tomadas',
  'mensajes_pendientes',
  'bitacora_bot',
];

/** Las fichas, solo con `--fichas`: si ya se cargó el historial de clientes reales, hay que conservarlas. */
export const FICHAS = ['telefonos_cliente', 'usuarios_whatsapp', 'direcciones_cliente', 'puntos', 'clientes'];

/** Lo que nunca se toca, y por qué. */
export const SE_CONSERVA = {
  usuarios: 'las cuentas del equipo',
  sesiones: 'quién tiene el panel abierto',
  intentos_de_ingreso: 'el bloqueo por claves equivocadas',
  suscripciones_push: 'los teléfonos con avisos activados',
  consentimientos_ubicacion: 'el permiso que dio el repartidor',
  dias_sin_reparto: 'los días marcados en el panel',
  tiempos_de_calle: 'los minutos entre zonas de la ciudad (datos públicos, D204)',
  zonas_de_calle: 'las zonas de esa tabla (D204)',
  mensajes_procesados: 'evita responder dos veces si Meta reenvía un mensaje',
  respaldos: 'hasta dónde llegó la copia en la planilla',
  uso_llm: 'el tope diario de la IA',
  uso_mensajes: 'el contador de mensajes gratis del mes',
  estado_sistema: 'el latido del bot',
  d1_migrations: 'las migraciones aplicadas',
};

/**
 * Solo borra si el bot sigue atendiendo únicamente a los números de prueba, en el momento en que se ejecuta, y si todavía
 * no se carga el historial del Excel (pedidos "H", D54). Desde que se carga, el panel se usa con clientes reales aunque el
 * bot siga en modo de prueba, y esta limpieza borraría sus pedidos (D168).
 */
const SEGURO =
  "EXISTS (SELECT 1 FROM estado_sistema WHERE clave = 'bot' AND json_extract(valor, '$.modo') = 'lista') AND NOT EXISTS (SELECT 1 FROM pedidos WHERE id LIKE 'H%')";

export function sqlDeLimpieza({ fichas = false } = {}) {
  const tablas = [...SE_BORRA, ...(fichas ? FICHAS : [])];
  return [
    '-- Limpieza de los datos de prueba (D162). Cada línea borra solo si el bot sigue en modo lista de prueba.',
    ...tablas.map((tabla) => `DELETE FROM ${tabla} WHERE ${SEGURO};`),
    '',
  ].join('\n');
}

/** Una consulta por tabla que cuenta sus filas. */
export const sqlDeConteo = (tablas) => tablas.map((t) => `SELECT '${t}' AS tabla, COUNT(*) AS filas FROM ${t}`);

/** Tablas de la base que este archivo no conoce: mejor avisar que olvidarlas o borrarlas sin pensar. */
export function tablasDesconocidas(tablas) {
  const conocidas = new Set([...SE_BORRA, ...FICHAS, ...Object.keys(SE_CONSERVA)]);
  return tablas.filter((t) => !conocidas.has(t) && !t.startsWith('sqlite_') && !t.startsWith('_cf'));
}
