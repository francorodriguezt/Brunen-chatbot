// El panel se sirve desde `panel/` e importa sus módulos con rutas absolutas ("/admin/modulos/formatos.js"), como las
// pide el navegador. En las pruebas, esas rutas apuntan a la carpeta `panel/` (D139).
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const panel = fileURLToPath(new URL('./panel/', import.meta.url));

export default defineConfig({
  resolve: {
    alias: [
      { find: /^\/admin\//, replacement: `${panel}admin/` },
      { find: /^\/ingreso\.js$/, replacement: `${panel}ingreso.js` },
    ],
  },
});
