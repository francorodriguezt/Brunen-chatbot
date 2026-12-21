// El panel se sirve desde `panel/` e importa sus módulos con rutas absolutas ("/admin/modulos/formatos.js"), como las
// pide el navegador. En las pruebas, esas rutas apuntan a la carpeta `panel/` (D139).
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const panel = fileURLToPath(new URL('./panel/', import.meta.url));

export default defineConfig({
  // Con varias partes a la vez y el equipo cargado, una prueba de muchas conversaciones pasaba de los 5 s y fallaba en falso.
  test: { testTimeout: 15_000 },
  resolve: {
    alias: [
      { find: /^\/admin\//, replacement: `${panel}admin/` },
      { find: /^\/ingreso\.js$/, replacement: `${panel}ingreso.js` },
    ],
  },
});
