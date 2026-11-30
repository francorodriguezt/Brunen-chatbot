/**
 * Conversa con el bot en la terminal: la misma lógica que atiende WhatsApp, sin red, sin secretos y con datos inventados.
 * No envía nada a nadie ni gasta mensajes.
 *
 *   npm run probar-bot                      escribe y el bot contesta (/ayuda para los comandos)
 *   npm run probar-bot -- "hola" "2 de 20"  manda esos mensajes y termina
 *   Opción: --hora 2026-12-01T08:00         como si fuera ese momento (hora de Santiago)
 */

import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
// esbuild viene con wrangler: arma el código TypeScript del bot en memoria para usarlo desde Node.
import { build } from 'esbuild';
import { crearSimulador, describir } from './probar/nucleo.mjs';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const argumentos = process.argv.slice(2);
const indiceHora = argumentos.indexOf('--hora');
const hora = indiceHora >= 0 ? argumentos.splice(indiceHora, 2)[1] : null;
const ahora = hora ? new Date(`${hora}:00-03:00`) : new Date();
if (Number.isNaN(ahora.getTime())) {
  console.log('✗  --hora se escribe así: 2026-12-01T08:00');
  process.exit(1);
}

const armado = await build({
  stdin: {
    contents: [
      "export { atenderTexto } from './src/flujo';",
      "export { proponerEntrega } from './src/entrega';",
      "export { interpretarConRespaldo } from './src/llm';",
      "export { TABLA_PRECIOS } from './src/precios';",
    ].join('\n'),
    resolveDir: raiz,
    loader: 'ts',
  },
  bundle: true,
  format: 'esm',
  platform: 'node',
  write: false,
  logLevel: 'error',
});
const modulos = await import(`data:text/javascript;base64,${Buffer.from(armado.outputFiles[0].text).toString('base64')}`);

// Los feriados de prueba (en el bot real vienen de la hoja FERIADOS).
const deLasPruebas = readFileSync(new URL('../tests/ayudas.ts', import.meta.url), 'utf8').match(/FERIADOS_2026_2027[\s\S]*?\]\);/)?.[0] ?? '';
const feriados = new Set([...deLasPruebas.matchAll(/'(\d{4}-\d{2}-\d{2})'/g)].map((m) => m[1]));

const simulador = crearSimulador(modulos, { feriados, ahora });
// El flujo registra sus fallas en la consola; aquí solo importa la conversación.
console.log = ((original) => (...a) => (typeof a[0] === 'string' && a[0].startsWith('Respaldo con IA') ? undefined : original(...a)))(console.log);

const mostrar = (lineas) => console.log(lineas.join('\n'));
async function enviar(texto) {
  mostrar(describir(await simulador.enviar(texto)));
}

if (argumentos.length > 0) {
  for (const texto of argumentos) {
    console.log(`\ntú: ${texto}`);
    await enviar(texto);
  }
  console.log(`\nMensajes de WhatsApp que habría usado: ${simulador.mensajesUsados}`);
  process.exit(0);
}

const AYUDA = '/cliente (ya tiene ficha) · /nuevo · /reiniciar · /salir';
console.log(`Escribe como un cliente. Datos inventados; no se envía nada.\n${AYUDA}\n`);
const entrada = createInterface({ input: process.stdin, output: process.stdout });
for (;;) {
  const texto = (await entrada.question('tú: ').catch(() => '/salir')).trim();
  if (texto === '/salir') break;
  if (texto === '/cliente' || texto === '/nuevo') {
    simulador.comoCliente(texto === '/cliente' ? 'conocido' : 'nuevo');
    simulador.reiniciar();
    console.log(texto === '/cliente' ? 'Ahora eres Ana Prueba, de Ñuñoa, con 1 vacío por devolver.' : 'Ahora eres un cliente nuevo.');
  } else if (texto === '/reiniciar') {
    simulador.reiniciar();
    console.log('Conversación olvidada.');
  } else if (texto.startsWith('/')) {
    console.log(AYUDA);
  } else if (texto) {
    await enviar(texto);
  }
}
console.log(`Mensajes de WhatsApp que habría usado: ${simulador.mensajesUsados}`);
entrada.close();
