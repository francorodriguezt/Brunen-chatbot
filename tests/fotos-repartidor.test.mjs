// La cola de fotos del teléfono (D199): sin señal esperan, y nunca frenan una entrega.
import { describe, expect, it, vi } from 'vitest';
import { enviarFotos, medidas, vencida } from '../panel/repartidor/fotos.js';

const almacen = (fotos) => {
  const datos = new Map(fotos.map((f) => [f.id, f]));
  return { datos, listar: async () => [...datos.values()], quitar: async (id) => void datos.delete(id) };
};
const foto = (id, tomadaEn = 1000) => ({ id, fecha: '2026-11-13', datos: `foto-${id}`, tomadaEn });

describe('fotos de entrega en el teléfono (D199)', () => {
  it('envía las de paradas ya marcadas y las quita', async () => {
    const a = almacen([foto('A'), foto('B')]);
    const enviar = vi.fn(async () => ({ estado: 200 }));
    expect(await enviarFotos({ ...a, enviar, lista: (id) => id === 'A', ahoraMs: 2000 })).toEqual({ enviadas: ['A'], perdidas: [] });
    expect([...a.datos.keys()]).toEqual(['B']); // B todavía no está marcada: espera
  });

  it.each([0, 401, 429, 500, 503])('con un %i queda guardada para después', async (estado) => {
    const a = almacen([foto('A')]);
    await enviarFotos({ ...a, enviar: async () => ({ estado }), lista: () => true, ahoraMs: 2000 });
    expect(a.datos.size).toBe(1);
  });

  it('sin señal se detiene y no pierde ninguna', async () => {
    const a = almacen([foto('A'), foto('B')]);
    const enviar = vi.fn(async () => {
      throw new Error('sin red');
    });
    await enviarFotos({ ...a, enviar, lista: () => true, ahoraMs: 2000 });
    expect(enviar).toHaveBeenCalledTimes(1);
    expect(a.datos.size).toBe(2);
  });

  it('si el servidor no la acepta, no la reintenta para siempre', async () => {
    const a = almacen([foto('A')]);
    expect(await enviarFotos({ ...a, enviar: async () => ({ estado: 409 }), lista: () => true, ahoraMs: 2000 })).toEqual({
      enviadas: [],
      perdidas: ['A'],
    });
    expect(a.datos.size).toBe(0);
  });

  it('una foto de hace más de tres días se descarta', async () => {
    const vieja = foto('A', 0);
    expect(vencida(vieja, 4 * 86_400_000)).toBe(true);
    const a = almacen([vieja]);
    const enviar = vi.fn();
    await enviarFotos({ ...a, enviar, lista: () => true, ahoraMs: 4 * 86_400_000 });
    expect(enviar).not.toHaveBeenCalled();
    expect(a.datos.size).toBe(0);
  });

  it('achica al lado mayor sin agrandar ni deformar', () => {
    expect(medidas(4000, 3000)).toEqual({ ancho: 1280, alto: 960 });
    expect(medidas(3000, 4000)).toEqual({ ancho: 960, alto: 1280 });
    expect(medidas(800, 600)).toEqual({ ancho: 800, alto: 600 });
  });
});
