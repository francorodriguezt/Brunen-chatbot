// La sección "Ruta" del panel (D63, D205): qué pide y cuándo. El mapa no se dibuja aquí (no hay navegador): eso no cambia la lista.
import { describe, expect, it, vi } from 'vitest';
import { crearRutaDelDia } from '../panel/admin/mapa.js';

const nodo = () => ({
  hidden: false,
  classList: { add() {}, remove() {} },
  replaceChildren() {},
  append() {},
  addEventListener() {},
  scrollIntoView() {},
  querySelectorAll: () => [],
});
const ruta = {
  publicada: false,
  sigueLaPublicada: false,
  porCalles: true,
  plan: { orden: ['A'], km: 1, minutos: 10, cargas: [{ numero: 1, bidones: 2, paradas: ['A'] }], tramos: [], llegadas: {} },
  paradas: [{ idPedido: 'A', nombre: 'Ficticia', direccion: 'Calle Inventada 1', comuna: 'Macul', bidones: 2, lat: -33.4, lng: -70.6 }],
  entregadas: [],
  sinUbicar: [],
};

function seccion() {
  vi.spyOn(console, 'warn').mockImplementation(() => {}); // "No se pudo dibujar el mapa": esperado sin navegador
  const api = vi.fn(async () => structuredClone(ruta));
  const partes = { contenedor: nodo(), h: nodo, boton: nodo, avisar: vi.fn(), alPublicar: vi.fn() };
  return { api, seccion: crearRutaDelDia({ ...partes, api }) };
}

describe('volver a la parte Ruta', () => {
  it('pide la ruta de nuevo si el reparto cambió mientras se miraba otra parte', async () => {
    const { api, seccion: s } = seccion();
    s.actualizar('2027-01-11', true);
    await vi.waitFor(() => expect(api).toHaveBeenCalledTimes(1));
    s.actualizar('2027-01-11', false); // llegó un pedido con la parte Paradas a la vista
    expect(api).toHaveBeenCalledTimes(1);
    s.abrir('2027-01-11');
    await vi.waitFor(() => expect(api).toHaveBeenCalledTimes(2));
  });

  it('no la pide otra vez si nada cambió', async () => {
    const { api, seccion: s } = seccion();
    s.actualizar('2027-01-11', true);
    await vi.waitFor(() => expect(api).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 20));
    s.abrir('2027-01-11');
    expect(api).toHaveBeenCalledTimes(1);
  });
});
