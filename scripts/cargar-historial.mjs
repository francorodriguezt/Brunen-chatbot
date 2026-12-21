/**
 * Carga el historial del Excel de control de pedidos a la base (fase B, D54).
 *
 * Dos pasos (D168):
 *   1. npm run cargar-historial -- "datos/CONTROL PEDIDOS.xlsx"
 *      No toca la base. Muestra los totales y lo que el Excel contesta (precios cobrados, carga inicial, comunas), y deja
 *      datos/revisar-clientes.csv con los precios propios, minimarkets y pedidos fijos que encontró. Ábrelo en Excel,
 *      escribe SI en la primera columna de lo que esté bien y guárdalo.
 *   2. npm run cargar-historial -- "datos/CONTROL PEDIDOS.xlsx" --cargar
 *      Carga los pedidos, los clientes y lo marcado con SI en la base real. Antes revisa que se pueda, anota el punto de
 *      vuelta y pide confirmación escrita; después comprueba que quedó todo.
 *
 * Otras opciones: --hasta AAAA-MM-DD (solo pedidos hasta ese día) · --generar (escribe el SQL y no lo carga) · --local (con
 * --cargar, a la base de este computador; con --persist-to CARPETA, a una base aparte) · --hoja NOMBRE · --salida CARPETA (en vez de datos/) · --rehacer (vuelve a
 * escribir la hoja de revisión aunque ya exista).
 *
 * Los archivos que escribe tienen datos reales de clientes: quedan en `datos/`, que git ignora. Lo que se imprime son solo
 * totales. Correrlo dos veces no duplica nada.
 */

import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { leerArchivo } from './anonimizar/lector.mjs';
import {
  csvDeRevision,
  hastaElDia,
  leerRevision,
  proponer,
  puedeCargar,
  respuestasDelExcel,
  sentenciasDeCondiciones,
} from './historial/condiciones.mjs';
import { convertir, direccionesConNotas, escriturasEstimadas, sentencias } from './historial/convertir.mjs';

const BASE = 'brunen-chatbot';

/** `detectarComuna` del bot, tal como corre publicado. */
async function cargarComunas() {
  const { outputFiles } = await build({
    entryPoints: [fileURLToPath(new URL('../src/comunas.ts', import.meta.url))],
    bundle: true,
    write: false,
    format: 'esm',
    logLevel: 'error',
  });
  return (await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)).detectarComuna;
}

function wrangler(...argumentos) {
  return spawnSync(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'd1', ...argumentos], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
}

/** Una fila de números de la base. Lanza si no se pudo leer. */
function contarEnLaBase(donde, sql) {
  const r = wrangler('execute', BASE, ...donde, '--json', '--command', sql);
  if (r.status !== 0) throw new Error('No se pudo leer la base. ¿Está iniciada la sesión? Prueba con: npx.cmd wrangler login');
  return JSON.parse(r.stdout)[0].results[0];
}

const CONTEO = `SELECT (SELECT COUNT(*) FROM pedidos WHERE id LIKE 'H%') AS historicos, (SELECT COUNT(*) FROM pedidos WHERE id NOT LIKE 'H%') AS otros,
  (SELECT COUNT(*) FROM clientes) AS clientes, (SELECT COUNT(*) FROM clientes WHERE precio_especial_20l IS NOT NULL) AS especiales,
  (SELECT COUNT(*) FROM clientes WHERE tipo_cliente = 'minimarket') AS minimarkets, (SELECT COUNT(*) FROM pedidos_fijos WHERE activo = 1) AS fijos`;

/** Carga el archivo en la base, con la confirmación escrita de quien lo corre. Devuelve el código de salida. */
async function cargar(archivoSql, { local, carpeta, hasta, pedidos }) {
  const donde = local ? ['--local', ...(carpeta ? ['--persist-to', carpeta] : [])] : ['--remote'];
  // La base real solo la carga una persona que está mirando: una respuesta que llega desde otro programa no vale.
  if (!local && !process.stdin.isTTY) {
    console.error('\nNo se cargó nada. La base real se carga escribiendo la confirmación en una ventana de terminal.');
    return 1;
  }
  const antes = contarEnLaBase(donde, CONTEO);
  const motivo = puedeCargar({ ...antes, hasta });
  if (motivo) {
    console.error(`\nNo se cargó nada. ${motivo}`);
    return 1;
  }
  if (!local) {
    const punto = wrangler('time-travel', 'info', BASE).stdout?.match(/[0-9a-f]{8}-[0-9a-f]{8}-[0-9a-f]{8}-[0-9a-f]{32}/)?.[0];
    if (!punto) throw new Error('No se pudo anotar el punto de vuelta, así que no se cargó nada.');
    console.log(`\nPunto de vuelta (sirve 7 días):  npx.cmd wrangler d1 time-travel restore ${BASE} --bookmark=${punto}`);
  }
  const consola = createInterface({ input: process.stdin, output: process.stdout });
  const respuesta = await consola.question(
    `\nSe van a cargar ${pedidos} pedidos en la base ${local ? 'de este computador' : 'REAL'}. Escribe CARGAR para seguir: `,
  );
  consola.close();
  if (respuesta.trim().toUpperCase() !== 'CARGAR') {
    console.log('No se cargó nada.');
    return 1;
  }
  console.log('Cargando (puede tardar un minuto)...');
  const r = wrangler('execute', BASE, ...donde, '--file', archivoSql, '--yes');
  if (r.status !== 0) {
    // El error de la base puede citar una sentencia con datos de un cliente: se muestra solo su primera línea útil, sin valores.
    const error = /(SQLITE_\w+|limit|quota|timed? ?out|unauthori[sz]ed)/i.exec(`${r.stderr}${r.stdout}`)?.[0] ?? 'sin detalle';
    throw new Error(`La base rechazó la carga (${error}). Revisa con el punto de vuelta de arriba antes de repetir.`);
  }
  const despues = contarEnLaBase(donde, CONTEO);
  console.log(
    `\nListo. En la base: ${despues.historicos} pedidos del Excel, ${despues.clientes} clientes, ${despues.minimarkets} minimarkets, ${despues.especiales} con precio propio y ${despues.fijos} pedidos fijos.`,
  );
  if (despues.historicos < pedidos) {
    console.error(`OJO: se esperaban al menos ${pedidos} pedidos del Excel. No repitas la carga todavía: avísale a Claude.`);
    return 1;
  }
  return 0;
}

function hoyEnSantiago() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(new Date());
}

const CON_VALOR = ['--hoja', '--hasta', '--salida', '--persist-to'];
const SIN_VALOR = ['--cargar', '--generar', '--local', '--rehacer'];

async function main() {
  const argumentos = process.argv.slice(2);
  const opcion = (nombre, siFalta) => (argumentos.includes(nombre) ? argumentos[argumentos.indexOf(nombre) + 1] : siFalta);
  const archivo = argumentos.find((a, i) => !a.startsWith('--') && !CON_VALOR.includes(argumentos[i - 1]));
  if (!archivo) {
    console.log(
      'Uso: npm run cargar-historial -- "datos/CONTROL PEDIDOS.xlsx" [--cargar] [--hasta AAAA-MM-DD] [--generar] [--hoja PEDIDOS]',
    );
    return 1;
  }
  // Una opción mal escrita no se ignora: "--locl" terminaría apuntando a la base real.
  const desconocida = argumentos.find((a) => a.startsWith('--') && !CON_VALOR.includes(a) && !SIN_VALOR.includes(a));
  if (desconocida) throw new Error(`No conozco la opción ${desconocida}. No se hizo nada.`);
  const hasta = opcion('--hasta', null);
  if (hasta !== null && !/^\d{4}-\d{2}-\d{2}$/.test(hasta ?? '')) throw new Error('--hasta lleva una fecha: --hasta 2026-12-19');
  const salida = opcion('--salida', 'datos');
  const nombreHoja = opcion('--hoja', 'PEDIDOS');
  const hoja = leerArchivo(readFileSync(archivo), archivo).find((h) => h.nombre.trim().toUpperCase() === nombreHoja.toUpperCase());
  if (!hoja) throw new Error(`No encontré la hoja "${nombreHoja}".`);
  const filaEncabezado = hoja.filas.findIndex((f) => f.some((v) => String(v).trim().toLowerCase() === 'monto'));
  if (filaEncabezado < 0) throw new Error('No encontré la fila de encabezados (la que dice "Monto").');

  const hoy = hoyEnSantiago();
  const resultado = hastaElDia(convertir(hoja.filas, filaEncabezado, hoy), hasta);
  const { pedidos, clientes, descartes } = resultado;
  const cuenta = (lista, f) => lista.reduce((m, x) => m.set(f(x), (m.get(f(x)) ?? 0) + 1), new Map());
  const mostrar = (titulo, mapa) =>
    console.log(
      `${titulo}: ${[...mapa]
        .sort((a, b) => b[1] - a[1])
        .map(([k, n]) => `${k || 'sin dato'} ${n}`)
        .join(' · ')}`,
    );

  console.log(`\nHoja "${hoja.nombre}" (hoy: ${hoy})`);
  console.log(`Pedidos que se cargarían: ${pedidos.length}. Descartados: ${[...descartes.values()].reduce((a, b) => a + b, 0)}.`);
  for (const [motivo, n] of descartes) console.log(`  - ${motivo}: ${n}`);
  console.log(
    `Clientes (uno por teléfono): ${clientes.length}. Direcciones distintas: ${clientes.reduce((a, c) => a + c.direcciones.size, 0)}.`,
  );
  console.log(`Pedidos sin teléfono válido (quedan sin cliente; se pueden unir a mano): ${pedidos.filter((p) => !p.telefono).length}.`);
  console.log(
    `Pedidos sin monto: ${pedidos.filter((p) => p.total === null).length}. Con monto que no se divide exacto por la cantidad: ${pedidos.filter((p) => p.total !== null && p.lineas[0].precioUnitario === null).length}.`,
  );
  mostrar(
    'Estado',
    cuenta(pedidos, (p) => p.estado),
  );
  mostrar(
    'Tamaño',
    cuenta(pedidos, (p) => p.lineas[0].tipo),
  );
  mostrar(
    'Forma de pago',
    cuenta(pedidos, (p) => p.formaPago),
  );
  mostrar(
    'Pago',
    cuenta(pedidos, (p) => p.estadoPago),
  );
  mostrar(
    'Documento',
    cuenta(pedidos, (p) => p.documento),
  );
  mostrar(
    'Tipo de cliente',
    cuenta(pedidos, (p) => p.tipoCliente),
  );
  console.log(`Fechas: de ${pedidos[0]?.fecha} a ${pedidos.at(-1)?.fecha}.`);
  const escrituras = escriturasEstimadas(resultado);
  console.log(
    `Escrituras estimadas en la base: ~${escrituras.toLocaleString('es-CL')} de las 100.000 diarias del plan gratis (D57). Cárgalo una sola vez ese día.`,
  );
  if (escrituras > 80_000) console.log('  OJO: queda muy cerca del límite diario; divide la carga en dos días.');
  console.log(
    `Direcciones que parecen traer notas internas (paréntesis o más de 80 letras): ${direccionesConNotas(pedidos)}. El bot no le muestra al cliente lo que va entre paréntesis; conviene limpiarlas en el panel.`,
  );

  console.log(respuestasDelExcel(pedidos, hoy, { comunaDe: await cargarComunas() }).join('\n'));

  const hojaDeRevision = join(salida, 'revisar-clientes.csv');
  const propuestas = proponer(pedidos, hoy);
  mostrar(
    '\nEncontrado para revisar',
    cuenta(propuestas, (p) => p.que),
  );
  mkdirSync(salida, { recursive: true });
  // 'wx' crea la hoja solo si no existe, en un paso: nunca pisa una que ya tenga marcas (D194).
  let yaExiste = false;
  try {
    writeFileSync(hojaDeRevision, csvDeRevision(propuestas), { encoding: 'utf8', flag: argumentos.includes('--rehacer') ? 'w' : 'wx' });
  } catch (falla) {
    if (falla.code !== 'EEXIST') throw falla;
    yaExiste = true;
  }
  const { acciones, errores } = leerRevision(leerArchivo(readFileSync(hojaDeRevision), hojaDeRevision)[0].filas);

  if (!argumentos.includes('--generar') && !argumentos.includes('--cargar')) {
    console.log(
      `\nLa base no se tocó. ${yaExiste ? 'La hoja de revisión ya existía y se conservó' : 'Quedó la hoja de revisión'}: ${hojaDeRevision}`,
    );
    console.log('  1. Ábrela en Excel. En "Aplicar", escribe SI en lo que esté bien (puedes corregir el valor). Guarda y cierra.');
    console.log('  2. Corre lo mismo agregando --cargar al final.');
    return 0;
  }
  if (errores.length > 0) {
    console.error(`\nHay filas marcadas con SI que no se entienden en ${hojaDeRevision}. Corrígelas y vuelve a correr:`);
    for (const e of errores) console.error(`  ${e}`);
    return 1;
  }
  mostrar(
    'Aprobado en la hoja (se aplica)',
    cuenta(acciones, (a) => a.que),
  );
  const ahora = Math.floor(Date.now() / 1000);
  const archivoSql = join(salida, 'historial.sql');
  writeFileSync(archivoSql, sentencias(resultado, ahora) + sentenciasDeCondiciones(acciones, ahora), 'utf8');
  if (argumentos.includes('--cargar')) {
    const carpeta = opcion('--persist-to', null);
    return cargar(archivoSql, { local: argumentos.includes('--local') || carpeta !== null, carpeta, hasta, pedidos: pedidos.length });
  }
  console.log(`\nListo: ${archivoSql} (tiene datos reales: no lo compartas ni lo subas).`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.exitCode = await main();
  } catch (error) {
    console.error(`\nError: ${error.message}`);
    process.exitCode = 1;
  }
}
