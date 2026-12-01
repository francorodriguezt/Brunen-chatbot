// ESLint (D138): por ahora solo JavaScript (el panel, los scripts y sus pruebas). Los .ts quedan fuera porque
// typescript-eslint todavía no acepta TypeScript 7; cuando lo acepte, se suman aquí con su configuración recomendada.
// Los tipos de los .ts ya los revisa `npm run typecheck`.
import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['node_modules/', '.wrangler/', 'panel/admin/vendor/', 'datos/', 'datos-anonimos/', '**/*.ts'] },
  js.configs.recommended,
  {
    files: ['panel/**/*.js'],
    languageOptions: { sourceType: 'module', globals: { ...globals.browser } },
  },
  {
    files: ['panel/sw.js', 'panel/admin/sw.js'],
    languageOptions: { sourceType: 'script', globals: { ...globals.serviceworker } },
  },
  {
    files: ['scripts/**/*.mjs', 'tests/**/*.mjs', 'eslint.config.js', 'vitest.config.mjs'],
    languageOptions: { sourceType: 'module', globals: { ...globals.node } },
  },
  {
    rules: {
      // Un error a propósito sin usar ("catch {}") o un argumento que se deja por el orden no es un descuido.
      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }],
      // Las expresiones que limpian chats exportados buscan justo esos espacios raros (D96).
      'no-irregular-whitespace': ['error', { skipRegExps: true }],
    },
  },
];
