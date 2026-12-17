/**
 * Prepara la limpieza de los datos de prueba, antes de abrir el bot a los clientes (D162). NO borra nada:
 *  1. cuenta cuántas filas hay en cada tabla de la base real (solo totales, ningún dato);
 *  2. escribe el SQL en `.wrangler/limpiar-pruebas.sql` y muestra los comandos para ejecutarlo.
 *
 * Uso:  npm run limpiar-pruebas              pedidos, avisos, pagos, rutas y conversaciones
 *       npm run limpiar-pruebas -- --fichas  además, las fichas de clientes (solo si todas son de prueba)
 *
 * Seguro: cada borrado mira el latido del bot. Si ya contesta a todos, o está en modo copiloto, no borra nada.
 */

import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { FICHAS, SE_BORRA, SE_CONSERVA, sqlDeConteo, sqlDeLimpieza, tablasDesconocidas } from './limpiar/nucleo.mjs';

const BASE = 'brunen-chatbot';
const SALIDA = '.wrangler/limpiar-pruebas.sql';
const fichas = process.argv.includes('--fichas');

/** Corre consultas de solo lectura en la base real. */
function consultar(sql) {
  const argumentos = ['node_modules/wrangler/bin/wrangler.js', 'd1', 'execute', BASE, '--remote', '--json', '--command', sql];
  const r = spawnSync(process.execPath, argumentos, { encoding: 'utf8' });
  if (r.status !== 0) {
    console.error('No se pudo leer la base. ¿Está iniciada la sesión? Prueba con: npx wrangler login');
    process.exit(1);
  }
  return JSON.parse(r.stdout).flatMap((parte) => parte.results);
}

const tablas = consultar("SELECT name FROM sqlite_master WHERE type = 'table'").map((f) => f.name);
const desconocidas = tablasDesconocidas(tablas);
if (desconocidas.length > 0) {
  console.error(`Hay tablas que esta limpieza no conoce: ${desconocidas.join(', ')}. Agrégalas en scripts/limpiar/nucleo.mjs.`);
  process.exit(1);
}

const [latido] = consultar("SELECT json_extract(valor, '$.modo') AS modo FROM estado_sistema WHERE clave = 'bot'");
if (latido?.modo !== 'lista') {
  console.error(`El bot está en modo "${latido?.modo ?? 'desconocido'}": puede haber datos de clientes reales. No se prepara nada.`);
  process.exit(1);
}

const [historial] = consultar("SELECT COUNT(*) AS n FROM pedidos WHERE id LIKE 'H%'");
if (historial?.n > 0) {
  console.error('El historial del Excel ya está cargado: hay pedidos de clientes reales. No se prepara nada.');
  process.exit(1);
}

const aBorrar = [...SE_BORRA, ...(fichas ? FICHAS : [])];
const filas = consultar(sqlDeConteo([...SE_BORRA, ...FICHAS]).join('; '));
const cuenta = Object.fromEntries(filas.map((f) => [f.tabla, f.filas]));

console.log('\nSe borraría:');
for (const t of aBorrar) if (cuenta[t] > 0) console.log(`  ${String(cuenta[t]).padStart(5)}  ${t}`);
if (!fichas) console.log(`\nSe conservan ${cuenta.clientes} fichas de clientes (con --fichas también se borran).`);
console.log(`\nNo se toca: ${Object.keys(SE_CONSERVA).join(', ')}.`);

mkdirSync('.wrangler', { recursive: true });
writeFileSync(SALIDA, sqlDeLimpieza({ fichas }));
console.log(`
Todavía no se borró nada. El SQL quedó en ${SALIDA}. Para ejecutarlo:
  1. Anota el punto de vuelta (sirve 7 días):  npx wrangler d1 time-travel info ${BASE}
  2. Ejecuta:                                  npx wrangler d1 execute ${BASE} --remote --file ${SALIDA}
  3. Las hojas RESPALDO_… de la planilla conservan las filas de prueba: ver docs/RESPALDO.md.
`);
