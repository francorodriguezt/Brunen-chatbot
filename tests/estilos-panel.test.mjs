import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// La administración carga estilos.css y encima tablero.css. Si las dos definen la misma clase, el tablero cambia sin querer
// las tarjetas de las otras pestañas: pasó con .cifras y con .datos (D172, D175).
const leer = (ruta) => readFileSync(new URL(`../panel/${ruta}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** Las clases sueltas (".datos", no ".dato dd") con regla propia, dentro o fuera de un @media. */
function clasesSueltas(css) {
  return new Set([...css.matchAll(/([^{}]+)\{/g)].flatMap((m) => m[1].split(',').map((s) => s.trim())).filter((s) => /^\.[\w-]+$/.test(s)));
}

describe('estilos de la administración', () => {
  it('el tablero no redefine una clase que ya usan las otras pestañas', () => {
    const comunes = clasesSueltas(leer('estilos.css'));
    const repetidas = [...clasesSueltas(leer('admin/tablero.css'))].filter((clase) => comunes.has(clase));
    // A propósito: .marca gana la gota y .barra, el azul de la marca en el teléfono.
    expect(repetidas).toEqual(['.marca', '.barra']);
  });
});
