/**
 * Pedidos de ejemplo para mostrarle la app a alguien (D210). Prepara el SQL; NO cambia la base por sí solo.
 *
 * Uso:  npm run ejemplos -- cargar [AAAA-MM-DD]   12 pedidos inventados, sin teléfono, para ese día (por defecto, hoy)
 *       npm run ejemplos -- quitar                 los quita con todo lo que dejaron (entregas, cobros, avisos, ruta)
 *
 * Cargar no hace nada si ese día ya tiene pedidos reales: el repartidor los vería mezclados. La app del repartidor muestra
 * solo los pedidos de HOY: cárgalos para el día en que se van a mostrar.
 */

import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { EJEMPLOS, sqlDeConteo, sqlDeRealesDelDia, sqlParaCargar, sqlParaQuitar } from './ejemplos/nucleo.mjs';

const BASE = 'brunen-chatbot';
const SALIDA = '.wrangler/ejemplos.sql';
const [accion, fechaPedida] = process.argv.slice(2);

/** Consultas de solo lectura en la base real. */
function consultar(sql) {
  const argumentos = ['node_modules/wrangler/bin/wrangler.js', 'd1', 'execute', BASE, '--remote', '--json', '--command', sql];
  const r = spawnSync(process.execPath, argumentos, { encoding: 'utf8' });
  if (r.status !== 0) {
    console.error('No se pudo leer la base. ¿Está iniciada la sesión? Prueba con: npx wrangler login');
    process.exit(1);
  }
  return JSON.parse(r.stdout).flatMap((parte) => parte.results);
}

function guardar(sql) {
  mkdirSync('.wrangler', { recursive: true });
  writeFileSync(SALIDA, sql);
  console.log(`\nTodavía no cambió nada. El SQL quedó en ${SALIDA}. Para ejecutarlo:
  1. Anota el punto de vuelta (sirve 7 días):  npx wrangler d1 time-travel info ${BASE}
  2. Ejecuta:                                  npx wrangler d1 execute ${BASE} --remote --file ${SALIDA}
`);
}

if (accion === 'cargar') {
  const fecha = fechaPedida ?? new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(new Date());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    console.error('La fecha va como AAAA-MM-DD, por ejemplo 2026-12-28.');
    process.exit(1);
  }
  const [{ n }] = consultar(sqlDeRealesDelDia(fecha));
  if (n > 0) {
    console.error(`El ${fecha} ya tiene ${n} pedidos reales: los ejemplos se verían mezclados en la app del repartidor. Elige otro día.`);
    process.exit(1);
  }
  console.log(`Se cargarían ${EJEMPLOS.length} pedidos de ejemplo para el ${fecha}, confirmados y sin teléfono.`);
  console.log('Después: en el panel, Reparto ▸ Calcular la más eficiente ▸ Publicar ruta; en la app, «Actualizar la ruta».');
  guardar(sqlParaCargar({ fecha, ahora: Math.floor(Date.now() / 1000) }));
} else if (accion === 'quitar') {
  const filas = consultar(sqlDeConteo());
  console.log('\nSe quitaría:');
  for (const f of filas) console.log(`  ${String(f.n).padStart(4)}  ${f.que}`);
  if (filas[0]?.n === 0) console.log('\nNo hay pedidos de ejemplo cargados.');
  guardar(sqlParaQuitar());
} else {
  console.log('Uso: npm run ejemplos -- cargar [AAAA-MM-DD]   o   npm run ejemplos -- quitar');
  process.exit(1);
}
