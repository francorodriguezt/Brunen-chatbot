// El calentamiento del arranque (D202): Cloudflare descuenta 10 ms de CPU por mensaje, y la primera vez que se usa cada
// expresión regular hay que compilarla. Eso se hace al arrancar, que tiene su propio límite de 1 segundo.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { describe, expect, it, vi } from 'vitest';
import { REGLAS_DE_UN_TEXTO, calentar, pasosDeCalentamiento } from '../src/calentar';

const importadasDe = (archivo, modulo) => {
  const bloque = new RegExp(String.raw`import \{([^}]+)\} from '\./${modulo}';`).exec(readFileSync(archivo, 'utf8'))?.[1] ?? '';
  return bloque
    .split(',')
    .map((n) => n.trim())
    .filter((n) => n !== '' && !n.startsWith('type ') && /^[a-z]/.test(n));
};
/** No reciben solo el texto del cliente: se ejercitan con `decidir`, o no usan expresiones regulares. */
const CON_OTROS_DATOS = new Set([
  'accionDePedido',
  'interpretar',
  'indicacionSuelta',
  'extraerItems',
  'lugarMencionado',
  'enteroValido',
  'validarItems',
]);

describe('calentar al arrancar (D202)', () => {
  it('ningún paso falla ni sale a la red', () => {
    const red = vi.spyOn(globalThis, 'fetch');
    for (const paso of pasosDeCalentamiento()) expect(paso).not.toThrow();
    expect(red).not.toHaveBeenCalled();
    red.mockRestore();
  });

  it('un error al calentar no impide que el bot arranque', () => {
    expect(() =>
      calentar([
        () => {
          throw new Error('una regla rota');
        },
      ]),
    ).not.toThrow();
  });

  it('cada regla que usan el motor y el flujo está en la lista', () => {
    const lista = new Set(REGLAS_DE_UN_TEXTO.map((f) => f.name));
    const usadas = ['src/motor.ts', 'src/flujo.ts'].flatMap((a) => importadasDe(a, 'interprete')).filter((n) => !CON_OTROS_DATOS.has(n));
    expect(usadas.length).toBeGreaterThan(15);
    expect(usadas.filter((n) => !lista.has(n))).toEqual([]);
  });

  it('en un proceso recién creado, el primer mensaje cuesta mucho menos', { retry: 2, timeout: 60_000 }, async () => {
    const carpeta = mkdtempSync(join(tmpdir(), 'calentar-'));
    const paquete = join(carpeta, 'bot.mjs');
    await build({
      stdin: {
        contents: "export { calentar } from './src/calentar'; export { interpretar } from './src/interprete';",
        resolveDir: process.cwd(),
        loader: 'ts',
      },
      bundle: true,
      format: 'esm',
      platform: 'node',
      outfile: paquete,
      logLevel: 'error',
    });
    const guion = join(carpeta, 'medir.mjs');
    writeFileSync(
      guion,
      `const { calentar, interpretar } = await import(${JSON.stringify(pathToFileURL(paquete).href)});
       if (process.argv[2] === 'si') calentar();
       const a = performance.now(); interpretar('Hola! necesito 3 de 20 para mañana porfa 🙏'); console.log(performance.now() - a);`,
    );
    const medir = (caliente) => {
      const veces = Array.from({ length: 3 }, () => Number(execFileSync(process.execPath, [guion, caliente]).toString()));
      return veces.sort((p, q) => p - q)[1];
    };
    expect(medir('si')).toBeLessThan(medir('no') / 4);
  });
});
