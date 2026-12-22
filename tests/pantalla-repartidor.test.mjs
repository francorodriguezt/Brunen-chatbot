// La pantalla encendida en ruta (D64, D207): el iPhone solo la acepta después de un toque, y la app dice en qué está.
import { describe, expect, it, vi } from 'vitest';
import { crearPantalla, seApagaIgual, textoDePantalla } from '../panel/repartidor/pantalla.js';

/** Un teléfono de mentira: `acepta()` dice si el sistema da el bloqueo en ese momento. */
function telefono(acepta = () => true) {
  const bloqueos = [];
  const pedir = vi.fn(async () => {
    if (!acepta()) throw new Error('NotAllowedError');
    const oyentes = [];
    const bloqueo = {
      addEventListener: (_, f) => oyentes.push(f),
      release: vi.fn(async () => oyentes.forEach((f) => f())),
    };
    bloqueos.push(bloqueo);
    return bloqueo;
  });
  return { pedir, bloqueos };
}

describe('mantener la pantalla encendida', () => {
  it('en iPhone se rechaza al cargar y se consigue con el primer toque', async () => {
    let toco = false;
    const { pedir } = telefono(() => toco);
    const pantalla = crearPantalla({ pedir, debe: () => true });
    await pantalla.ajustar();
    expect(pantalla.encendida()).toBe(false);
    toco = true;
    await pantalla.ajustar();
    expect(pantalla.encendida()).toBe(true);
  });

  it('si ni con un toque la da, lo recuerda para no pedir otro toque en vano', async () => {
    let acepta = false;
    const { pedir } = telefono(() => acepta);
    const pantalla = crearPantalla({ pedir, debe: () => true });
    await pantalla.ajustar();
    expect(pantalla.rechazada()).toBe(false); // sin toque, el rechazo es lo normal en un iPhone
    await pantalla.ajustar({ conToque: true });
    expect(pantalla.rechazada()).toBe(true);
    acepta = true;
    await pantalla.ajustar({ conToque: true });
    expect(pantalla.rechazada()).toBe(false);
  });

  it('con el bloqueo tomado, los toques siguientes no piden otro', async () => {
    const { pedir } = telefono();
    const pantalla = crearPantalla({ pedir, debe: () => true });
    await pantalla.ajustar();
    await Promise.all([pantalla.ajustar(), pantalla.ajustar()]);
    expect(pedir).toHaveBeenCalledTimes(1);
  });

  it('si la casilla se apaga mientras el teléfono contesta, no queda encendida', async () => {
    let quiere = true;
    const { pedir, bloqueos } = telefono();
    const pantalla = crearPantalla({ pedir, debe: () => quiere });
    const enCurso = pantalla.ajustar();
    quiere = false;
    await pantalla.ajustar();
    await enCurso;
    expect(bloqueos[0].release).toHaveBeenCalled();
    expect(pantalla.encendida()).toBe(false);
  });

  it('cuando el sistema la suelta (cambió de app), se vuelve a pedir y se avisa del cambio', async () => {
    const alCambiar = vi.fn();
    const { pedir, bloqueos } = telefono();
    const pantalla = crearPantalla({ pedir, debe: () => true, alCambiar });
    await pantalla.ajustar();
    await bloqueos[0].release();
    expect(pantalla.encendida()).toBe(false);
    await pantalla.ajustar();
    expect(pedir).toHaveBeenCalledTimes(2);
    expect(alCambiar).toHaveBeenCalled();
  });
});

describe('lo que dice bajo la casilla', () => {
  const base = { quiere: true, quedan: true, encendida: false, seApaga: false };
  it('dice por qué no hace nada sin entregas, en vez de quedarse callada', () => {
    expect(textoDePantalla({ ...base, quedan: false })).toMatch(/cuando tengas entregas pendientes/);
  });
  it('pide un toque si el teléfono todavía no la acepta, y confirma cuando sí', () => {
    expect(textoDePantalla(base)).toMatch(/[Tt]oca/);
    expect(textoDePantalla({ ...base, encendida: true })).toMatch(/no se apaga/);
  });
  it('si el teléfono la rechaza después de un toque, manda a sus ajustes', () => {
    expect(textoDePantalla({ ...base, rechazada: true })).toMatch(/no lo permitió.*Bloqueo automático/);
  });
  it('en un iPhone antiguo dice la verdad aunque el sistema responda que sí', () => {
    expect(textoDePantalla({ ...base, encendida: true, seApaga: true })).toMatch(/Bloqueo automático/);
  });
  it('con la casilla apagada no dice nada', () => {
    expect(textoDePantalla({ ...base, quiere: false, seApaga: true })).toBe('');
  });
});

describe('iPhone con la app en la pantalla de inicio, antes de iOS 18.4 (WebKit 254545)', () => {
  const iphone = (v) => `Mozilla/5.0 (iPhone; CPU iPhone OS ${v} like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148`;
  it.each([
    ['16_4', true, true],
    ['17_5_1', true, true],
    ['18_3_1', true, true],
    ['18_4', true, false],
    ['18_7', true, false],
    ['26_1', true, false],
    ['17_5_1', false, false], // en Safari sí funciona
  ])('iOS %s, instalada %s: se apaga igual = %s', (version, instalada, esperado) => {
    expect(seApagaIgual(iphone(version), instalada)).toBe(esperado);
  });
  it('en Android no aplica', () => {
    expect(seApagaIgual('Mozilla/5.0 (Linux; Android 14) Chrome/130.0 Mobile', true)).toBe(false);
  });
});
