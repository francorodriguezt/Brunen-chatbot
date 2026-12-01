#!/usr/bin/env node
/**
 * Pruebas de pantalla del panel de administración (D139). Recorre cada pestaña, el pedido nuevo y la ficha de un cliente
 * en un computador y en un teléfono, y guarda lo que se ve: una captura y el HTML de la pantalla. Sirve para comprobar que
 * un cambio interno (separar `panel/admin/app.js` en módulos, por ejemplo) no cambió nada de lo que ve la operadora.
 *
 *   1. npm run datos-locales
 *   2. npm run dev:panel -- --env admin --port 8788 --var PANEL_DEV_CORREO:prueba@correo.test
 *   3. npm run pantallas -- antes            (con la versión de antes)
 *      npm run pantallas -- despues          (con la versión nueva)
 *      npm run pantallas -- --comparar antes despues
 *
 * Usa Playwright: si no lo tienes, `npm i --no-save playwright` y `npx playwright install chromium`. Todo es local y con datos ficticios.
 * Las capturas quedan en `datos-anonimos/pantallas/<nombre>/` (ignorada por git). La hora del navegador se congela, para
 * que "hace 3 minutos" no cambie entre una vuelta y otra.
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const BASE = process.env.PANEL_URL ?? 'http://localhost:8788';
const CARPETA = 'datos-anonimos/pantallas';
const HORA_FIJA = new Date('2026-12-01T11:00:00-03:00');
const TAMANOS = { computador: { width: 1280, height: 900 }, telefono: { width: 390, height: 844 } };
const VISTAS = ['hoy', 'pedidos', 'clientes', 'reparto', 'cobros', 'avisos', 'equipo'];

/** El HTML de lo visible, sin lo que cambia solo (horas, contadores de tiempo, ids al azar). */
export function normalizar(html) {
  return html
    .replace(/\b\d{1,2}:\d{2}\b/g, '[HORA]')
    .replace(/hace \d+ (?:segundos?|minutos?|horas?|días?)/g, 'hace [N]')
    .replace(/\s+/g, ' ')
    .replace(/\s*(<[^>]+>)\s*/g, '$1')
    .trim();
}

async function esperarQuieto(pagina) {
  await pagina.waitForLoadState('networkidle').catch(() => {});
  await pagina.waitForTimeout(400);
}

/** Entra con una cuenta de prueba local (la primera vez la crea). RUT y clave ficticios. */
async function entrar(pagina) {
  const formulario = pagina.locator('form.ingreso');
  if ((await formulario.count()) === 0 || !(await formulario.isVisible())) return;
  const nombre = formulario.getByLabel('Tu nombre');
  if ((await nombre.count()) > 0) await nombre.fill('Persona de Prueba');
  await formulario.getByLabel('RUT').fill('12.345.678-5');
  await formulario.getByLabel(/clave de 4 dígitos/i).fill('4826');
  const repetir = formulario.getByLabel('Repite la clave');
  if ((await repetir.count()) > 0) await repetir.fill('4826');
  await formulario.locator('button[type="submit"]').click();
  await pagina.locator('#pestana-hoy').waitFor({ state: 'visible' });
  await esperarQuieto(pagina);
}

async function recorrer(nombre) {
  const { chromium } = createRequire(import.meta.url)('playwright');
  const navegador = await chromium.launch();
  const salida = join(CARPETA, nombre);
  mkdirSync(salida, { recursive: true });
  try {
    for (const [equipo, viewport] of Object.entries(TAMANOS)) {
      // La sesión se guarda y se reusa: así "dispositivos con la sesión abierta" no sube en cada vuelta.
      const sesion = join(CARPETA, 'sesion.json');
      const contexto = await navegador.newContext({
        viewport,
        deviceScaleFactor: 1,
        locale: 'es-CL',
        timezoneId: 'America/Santiago',
        ...(existsSync(sesion) && { storageState: sesion }),
      });
      const pagina = await contexto.newPage();
      await pagina.clock.setFixedTime(HORA_FIJA);
      const errores = [];
      pagina.on('pageerror', (error) => errores.push(String(error)));
      await pagina.goto(`${BASE}/admin/`);
      await esperarQuieto(pagina);
      await entrar(pagina);
      await contexto.storageState({ path: sesion });
      const guardar = async (cual) => {
        await esperarQuieto(pagina);
        await pagina.screenshot({ path: join(salida, `${equipo}-${cual}.png`), fullPage: true });
        const html = await pagina.evaluate(() => globalThis.document.body.outerHTML);
        writeFileSync(join(salida, `${equipo}-${cual}.html`), `${normalizar(html)}\n`);
      };
      for (const vista of VISTAS) {
        await pagina.click(vista === 'equipo' ? '#ir-equipo' : `#pestana-${vista}`);
        await guardar(vista);
      }
      await pagina.click('#pestana-pedidos');
      await pagina.click('#nuevo-pedido');
      await guardar('pedido-nuevo');
      await pagina.keyboard.press('Escape');
      await pagina.click('#pestana-clientes');
      await esperarQuieto(pagina);
      const ficha = pagina.locator('#vista-clientes .tarjeta button, #vista-clientes .tarjeta').first();
      if ((await ficha.count()) > 0) {
        await ficha.click();
        await guardar('ficha');
      }
      writeFileSync(join(salida, `${equipo}-errores.txt`), `${errores.join('\n')}\n`);
      await contexto.close();
    }
  } finally {
    await navegador.close();
  }
  console.log(`Pantallas guardadas en ${salida}.`);
}

/**
 * Compara dos vueltas: las capturas byte a byte (mismos píxeles, mismo archivo) y los errores de la página. El HTML queda
 * guardado para ver qué cambió si una captura es distinta.
 */
function comparar(a, b) {
  const archivos = readdirSync(join(CARPETA, a)).filter((n) => n.endsWith('.png') || n.endsWith('-errores.txt'));
  let distintas = 0;
  for (const archivo of archivos) {
    const uno = readFileSync(join(CARPETA, a, archivo));
    let otro = Buffer.alloc(0);
    try {
      otro = readFileSync(join(CARPETA, b, archivo));
    } catch {
      /* falta en la segunda vuelta: cuenta como distinta */
    }
    if (!uno.equals(otro)) {
      distintas += 1;
      console.log(`Distinta: ${archivo}`);
    }
  }
  console.log(distintas === 0 ? `Iguales: ${archivos.length} pantallas.` : `${distintas} de ${archivos.length} pantallas cambiaron.`);
  process.exitCode = distintas === 0 ? 0 : 1;
}

const args = process.argv.slice(2);
if (args[0] === '--comparar' && args[1] && args[2]) comparar(args[1], args[2]);
else if (args[0] && !args[0].startsWith('--')) await recorrer(args[0]);
else {
  console.error('Uso: npm run pantallas -- <nombre>   o   npm run pantallas -- --comparar <antes> <despues>');
  process.exitCode = 1;
}
