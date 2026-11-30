/**
 * Restaura desde el respaldo (D66, D118, D136), por si la base D1 se pierde o se daña.
 *
 * 1. Descarga el respaldo: en la planilla, cada hoja RESPALDO_… con "Archivo > Descargar > Valores separados por comas
 *    (.csv)"; los pedidos también salen del panel, Equipo > "Descargar todos los pedidos (Excel)".
 * 2. Corre:  npm run restaurar-respaldo -- "clientes.csv" "pedidos.csv" "pagos.csv" "rendiciones.csv" "fijos.csv" "dias.csv"
 *    Reconoce cada archivo por sus columnas (pueden ser uno o varios), imprime solo totales (ningún dato de clientes) y
 *    escribe un restaurar-….sql junto a cada uno.
 * 3. Revisa los totales y aplica los SQL en el orden que indica (en la base real, con un punto de restauración antes;
 *    ver docs/RESPALDO.md).
 *
 * Lo que en la base está más nuevo que en el respaldo no se toca.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import {
  clientesDelRespaldo,
  diasSinRepartoDelRespaldo,
  leerCsv,
  pagosDelRespaldo,
  pedidosFijosDelRespaldo,
  pedidosVigentes,
  rendicionesDelRespaldo,
  sentenciasDeClientes,
  sentenciasDeDiasSinReparto,
  sentenciasDePagos,
  sentenciasDePedidosFijos,
  sentenciasDeRendiciones,
  sqlDeRestauracion,
  tipoDeRespaldo,
} from './restaurar/nucleo.mjs';

const archivos = process.argv.slice(2);
if (archivos.length === 0) {
  console.log('Uso: npm run restaurar-respaldo -- "ruta/del/respaldo.csv" ["otra/hoja.csv" …]');
  process.exit(1);
}

const copia = (leer, sentencias) => (filas) => {
  const { filas: registros, descartadas } = leer(filas);
  return { sql: sentencias(registros).join('\n'), total: registros.length, descartadas };
};

/**
 * En el orden en que hay que aplicarlos: los pedidos y los fijos apuntan a las fichas, y los pagos a los pedidos. Los
 * días sin reparto van antes que todo: así, si la tarea programada corre entre un archivo y otro, no crea un pedido
 * fijo para un día cerrado.
 */
const TIPOS = {
  dias: copia(diasSinRepartoDelRespaldo, sentenciasDeDiasSinReparto),
  clientes: copia(clientesDelRespaldo, sentenciasDeClientes),
  pedidos: (filas) => {
    const { pedidos, descartadas } = pedidosVigentes(filas);
    return { sql: sqlDeRestauracion(pedidos), total: pedidos.length, descartadas };
  },
  pagos: copia(pagosDelRespaldo, sentenciasDePagos),
  rendiciones: copia(rendicionesDelRespaldo, sentenciasDeRendiciones),
  fijos: copia(pedidosFijosDelRespaldo, sentenciasDePedidosFijos),
};

const salidas = new Map();
for (const archivo of archivos) {
  const filas = leerCsv(readFileSync(archivo, 'utf8'));
  const tipo = tipoDeRespaldo(filas[0]);
  if (salidas.has(tipo)) throw new Error(`Hay dos archivos de ${tipo}: deja uno solo.`);
  const { sql, total, descartadas } = TIPOS[tipo](filas);
  const salida = join(dirname(archivo), `restaurar-${tipo}.sql`);
  writeFileSync(salida, `${sql}\n`);
  salidas.set(tipo, salida);
  console.log(`${tipo}: ${filas.length - 1} filas leídas, ${total} para restaurar.`);
  if (descartadas.length > 0) {
    console.log(`  Filas que no sirven (revisar a mano en el archivo): ${descartadas.length}`);
    for (const d of descartadas.slice(0, 20)) console.log(`    fila ${d.fila}: ${d.motivo}`);
  }
}

console.log('\nAplica los SQL en este orden:');
for (const tipo of Object.keys(TIPOS)) if (salidas.has(tipo)) console.log(`  ${salidas.get(tipo)}`);
