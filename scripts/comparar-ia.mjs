#!/usr/bin/env node
/**
 * Compara a Groq con Workers AI (Cloudflare) como respaldo del intérprete (D114). Corre en tu computador y usa solo los
 * mensajes ficticios de tests/mensajes.json: ningún dato de clientes sale de aquí.
 *
 *   npm run comparar-ia                  (los mensajes que las reglas no entienden, más los casos dudosos)
 *   npm run comparar-ia -- --todos       (todos los casos del archivo: gasta más cupo)
 *
 * Sin claves también corre (2026-12-21): prueba solo Workers AI, con la sesión de `wrangler login`. Para comparar con Groq
 * hace falta GROQ_API_KEY en .dev.vars. Los dos usan el mismo modelo (gpt-oss-20b): lo que puede cambiar es si devuelven un
 * JSON que el bot acepta y cuánto demoran.
 * Para cada mensaje mira si el modelo devuelve un JSON que el bot acepta y si coincide con lo esperado (intención y
 * productos). Con eso decides si Workers AI sirve de respaldo. Cuesta unas 2 llamadas por mensaje: usa el cupo gratis.
 */

import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { getPlatformProxy } from 'wrangler';
import { leerVars } from './vars.mjs';

const rutaDeVars = fileURLToPath(new URL('../.dev.vars', import.meta.url));
const { GROQ_API_KEY: claveDeGroq } = existsSync(rutaDeVars) ? leerVars(rutaDeVars) : {};
if (!claveDeGroq) console.log('Sin GROQ_API_KEY en .dev.vars: se prueba solo Workers AI.');

async function cargar(archivo) {
  const { outputFiles } = await build({
    entryPoints: [fileURLToPath(new URL(archivo, import.meta.url))],
    bundle: true,
    format: 'esm',
    platform: 'neutral',
    write: false,
    logLevel: 'silent',
  });
  return import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`);
}

const llm = await cargar('../src/llm.ts');
const { interpretar } = await cargar('../src/interprete.ts');

/** El mismo `env.AI` que usa el bot, a través de la sesión de wrangler. No se tocan la base ni los demás recursos. */
const plataforma = await getPlatformProxy({
  configPath: fileURLToPath(new URL('../wrangler.toml', import.meta.url)),
  envFiles: [],
  persist: false,
});
const ia = plataforma.env.AI;

const todos = process.argv.includes('--todos');
const casos = JSON.parse(readFileSync(new URL('../tests/mensajes.json', import.meta.url), 'utf8')).casos;
const lista = casos.filter(
  (c) => todos || interpretar(c.mensaje).intencion === 'desconocido' || c.esperado.intencion === 'desconocido' || c.mensaje.length > 40,
);

function coincide(obtenido, esperado) {
  if (!obtenido) return false;
  if (obtenido.intencion !== esperado.intencion) return false;
  if (!esperado.items) return true;
  const clave = (items) =>
    items
      .map((i) => `${i.tipo}:${i.cantidad}`)
      .sort()
      .join(',');
  return clave(obtenido.items) === clave(esperado.items);
}

async function probar(nombre, consulta, caso) {
  const reglas = interpretar(caso.mensaje);
  const inicio = Date.now();
  try {
    const crudo = await consulta(caso.mensaje);
    const interpretacion = llm.completarConRespuesta(crudo, reglas);
    return {
      nombre,
      ms: Date.now() - inicio,
      json: true,
      valido: interpretacion !== null,
      acierta: coincide(interpretacion, caso.esperado),
    };
  } catch (error) {
    return { nombre, ms: Date.now() - inicio, json: false, valido: false, acierta: false, error: error.message };
  }
}

const resultados = { ...(claveDeGroq && { groq: [] }), cloudflare: [] };
console.log(`Comparando ${lista.length} mensajes de tests/mensajes.json…`);
const A_LA_VEZ = 6;
for (let i = 0; i < lista.length; i += A_LA_VEZ) {
  await Promise.all(
    lista.slice(i, i + A_LA_VEZ).map(async (caso) => {
      if (claveDeGroq) resultados.groq.push(await probar('groq', (t) => llm.consultarGroq(t, claveDeGroq), caso));
      resultados.cloudflare.push(await probar('cloudflare', (t) => llm.consultarCloudflare(t, ia), caso));
    }),
  );
}
await plataforma.dispose();

for (const [nombre, filas] of Object.entries(resultados)) {
  const n = filas.length;
  const cuenta = (f) => filas.filter(f).length;
  const lentitud = Math.round(filas.reduce((s, r) => s + r.ms, 0) / n);
  console.log(
    `\n${nombre}: ${cuenta((r) => r.json)}/${n} devolvieron JSON · ${cuenta((r) => r.valido)}/${n} aceptados por el bot · ${cuenta((r) => r.acierta)}/${n} coinciden con lo esperado · ${lentitud} ms en promedio`,
  );
  const errores = [...new Set(filas.filter((r) => r.error).map((r) => r.error))];
  if (errores.length > 0) console.log(`  errores: ${errores.join(' | ')}`);
}
console.log('\nSi Workers AI acierta parecido a Groq y casi siempre devuelve JSON, sirve de respaldo. Si no, deja solo Groq.');
