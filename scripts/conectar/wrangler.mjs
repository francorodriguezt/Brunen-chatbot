/**
 * Wrangler desde un script. En Windows "npx" es `npx.cmd` y `spawnSync('npx', …)` falla con ENOENT, así que se ejecuta
 * con Node el archivo de wrangler instalado en el proyecto.
 */

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('../../', import.meta.url));
const WRANGLER = fileURLToPath(new URL('../../node_modules/wrangler/bin/wrangler.js', import.meta.url));

/** Corre wrangler en la raíz del proyecto y devuelve su código de salida (null si no se pudo lanzar). */
export function ejecutarWrangler(argumentos, opciones = {}) {
  return spawnSync(process.execPath, [WRANGLER, ...argumentos], { cwd: RAIZ, encoding: 'utf8', ...opciones }).status;
}

/** La versión de la Graph API que usa el bot (`wrangler.toml`), o la de otro archivo de configuración que se le pase. */
export function versionDelBot(toml = readFileSync(new URL('../../wrangler.toml', import.meta.url), 'utf8')) {
  return /^GRAPH_API_VERSION\s*=\s*"([^"]*)"/m.exec(toml)?.[1];
}
