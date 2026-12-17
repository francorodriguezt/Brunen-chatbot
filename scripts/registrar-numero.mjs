#!/usr/bin/env node
/**
 * Conecta al bot un número nuevo de WhatsApp (D170). Pasos completos en docs/NUMERO_NUEVO.md.
 *
 *   npm run registrar-numero -- --waba <identificador de la cuenta>
 *
 * Antes: agregar el número en WhatsApp Manager y verificarlo con el SMS. El comando pide un PIN de 6 números que eliges tú
 * (la verificación en dos pasos del número): guárdalo en tu gestor de claves, porque Meta lo pide si algún día lo cambias.
 *
 * Usa WHATSAPP_TOKEN de .dev.vars, que no se muestra. Al final cambia el secreto WHATSAPP_PHONE_NUMBER_ID del bot: desde ese
 * momento el bot contesta desde el número nuevo, todavía solo a los de NUMEROS_PERMITIDOS.
 */

import { existsSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { ErrorDeConexion } from './conectar/nucleo.mjs';
import { registrarNumero } from './conectar/numero-nuevo.mjs';
import { ejecutarWrangler, versionDelBot } from './conectar/wrangler.mjs';
import { argumento, leerVars } from './vars.mjs';

function pedirEnSecreto(pregunta) {
  return new Promise((resolver) => {
    const mudo = new Writable({ write: (_trozo, _codificacion, listo) => listo() });
    const lector = createInterface({ input: process.stdin, output: mudo, terminal: true });
    process.stdout.write(pregunta);
    lector.question('', (respuesta) => {
      lector.close();
      process.stdout.write('\n');
      resolver(respuesta.trim());
    });
  });
}

try {
  // Cambia el número por el que el bot le habla a los clientes: solo con una persona delante.
  if (!process.stdin.isTTY) throw new ErrorDeConexion('Este comando se corre en una ventana de terminal.');
  if (ejecutarWrangler(['secret', 'list'], { stdio: 'ignore' }) !== 0)
    throw new ErrorDeConexion('Wrangler no pudo leer los secretos del bot. Corre antes: npx.cmd wrangler login');
  const vars = existsSync('.dev.vars') ? leerVars('.dev.vars') : {};
  const pin = await pedirEnSecreto('PIN de 6 números para este número (no se muestra): ');
  if (pin !== (await pedirEnSecreto('Escríbelo otra vez: '))) throw new ErrorDeConexion('Los dos PIN no son iguales. No se hizo nada.');
  const r = await registrarNumero(
    {
      version: argumento('version', versionDelBot()),
      token: process.env.WHATSAPP_TOKEN ?? vars.WHATSAPP_TOKEN,
      waba: argumento('waba'),
      telefono: argumento('telefono'),
      pin,
    },
    {
      fetch,
      avisar: (texto) => console.log(texto),
      guardar: (id) =>
        ejecutarWrangler(['secret', 'put', 'WHATSAPP_PHONE_NUMBER_ID'], { input: id, stdio: ['pipe', 'inherit', 'inherit'] }) === 0,
    },
  );
  console.log(`\nListo: el bot ya habla desde el ${r.numero}${r.nombre ? ` (${r.nombre})` : ''}.`);
  console.log('Guarda el PIN en tu gestor de claves y escríbele "hola" desde un teléfono de la lista de prueba.');
} catch (falla) {
  console.error(
    falla instanceof ErrorDeConexion ? `\n${falla.message}` : `\nError inesperado: ${falla?.constructor?.name ?? 'desconocido'}`,
  );
  process.exitCode = 1;
}
