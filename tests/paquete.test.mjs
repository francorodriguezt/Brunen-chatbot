import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SECCIONES, armarPaquete } from '../scripts/actualizar-paquete.mjs';

let base;
let raiz;
let destino;

function escribir(relativo, texto) {
  const ruta = join(raiz, relativo);
  mkdirSync(dirname(ruta), { recursive: true });
  writeFileSync(ruta, texto);
}

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'brunen-paquete-'));
  raiz = join(base, 'repo');
  destino = join(base, 'paquete');
  escribir('docs/TODO_LO_PENDIENTE.md', 'lista');
  escribir('docs/GUIA_PANEL.md', 'guía');
  escribir('CLAUDE.md', 'reglas');
});

afterEach(() => rmSync(base, { recursive: true, force: true }));

describe('npm run paquete (la carpeta Brunen-paquete)', () => {
  it('copia lo que existe, avisa lo que falta y escribe el LEEME y el actualizador', () => {
    const r = armarPaquete({ raiz, destino, ahora: new Date('2026-12-01T12:00:00Z') });
    expect(readFileSync(join(destino, '1-Estado-y-pendientes', 'TODO_LO_PENDIENTE.md'), 'utf8')).toBe('lista');
    expect(readFileSync(join(destino, '4-Panel-y-operacion', 'GUIA_PANEL.md'), 'utf8')).toBe('guía');
    expect(readFileSync(join(destino, 'CLAUDE.md'), 'utf8')).toBe('reglas');
    expect(r.nuevos).toHaveLength(3);
    expect(r.faltantes).toContain('docs/DECISIONES.md');
    const leeme = readFileSync(join(destino, 'LEEME.md'), 'utf8');
    expect(leeme).toContain('TODO_LO_PENDIENTE.md');
    expect(leeme).toContain('No se pudieron copiar');
    const actualizador = readFileSync(join(destino, 'Actualizar paquete.bat'), 'utf8');
    expect(actualizador).toContain(`cd /d "${raiz}"`);
    expect(actualizador).toContain('npm.cmd run paquete');
  });

  it('al repetirlo solo copia lo que cambió', () => {
    armarPaquete({ raiz, destino });
    escribir('docs/TODO_LO_PENDIENTE.md', 'lista nueva');
    const r = armarPaquete({ raiz, destino });
    expect(r.cambiados).toEqual([join('1-Estado-y-pendientes', 'TODO_LO_PENDIENTE.md')]);
    expect(r.nuevos).toEqual([]);
    expect(r.iguales).toHaveLength(2);
    expect(readFileSync(join(destino, '1-Estado-y-pendientes', 'TODO_LO_PENDIENTE.md'), 'utf8')).toBe('lista nueva');
  });

  it('retira de sus carpetas lo que ya no va, y no toca lo que esté fuera de ellas', () => {
    armarPaquete({ raiz, destino });
    writeFileSync(join(destino, '1-Estado-y-pendientes', 'vieja.md'), 'x');
    writeFileSync(join(destino, 'mis-notas.txt'), 'mías');
    const r = armarPaquete({ raiz, destino });
    expect(r.retirados).toEqual([join('1-Estado-y-pendientes', 'vieja.md')]);
    expect(existsSync(join(destino, '1-Estado-y-pendientes', 'vieja.md'))).toBe(false);
    expect(readFileSync(join(destino, 'mis-notas.txt'), 'utf8')).toBe('mías');
  });

  it('se niega a escribir en una carpeta ajena que ya tiene archivos', () => {
    mkdirSync(destino);
    writeFileSync(join(destino, 'otra-cosa.txt'), 'importante');
    expect(() => armarPaquete({ raiz, destino })).toThrow(/no es un paquete de Brunen/);
    expect(readFileSync(join(destino, 'otra-cosa.txt'), 'utf8')).toBe('importante');
  });

  it('solo incluye documentos del repositorio y la guía del dueño: nada de secretos ni de datos', () => {
    const origenes = SECCIONES.flatMap((s) => s.archivos.map(([origen]) => origen));
    for (const origen of origenes) {
      expect(origen).toMatch(/^(docs\/[^/]+\.md|docs\/instructivo\/Guia_panel_Brunen\.pdf|CLAUDE\.md|README\.md)$/);
      expect(origen).not.toMatch(/dev\.vars|datos|\.xlsx|\.csv|secret/i);
    }
  });
});
