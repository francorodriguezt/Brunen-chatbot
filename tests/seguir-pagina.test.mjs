import { describe, expect, it } from 'vitest';
import { vistaDelPedido } from '../panel/seguir.js';

// Lo que ve el cliente en el link de seguimiento (D163).
describe('vistaDelPedido', () => {
  it.each([
    [{ tipo: 'agendado', fecha: '2026-12-18' }, 'Tu pedido está confirmado', 'Llega el viernes 18 de diciembre.', 0],
    [{ tipo: 'en_reparto', antes: null }, 'Tu pedido va en el reparto de hoy', 'Si algo cambia, te avisamos por WhatsApp.', 1],
    [{ tipo: 'en_reparto', antes: 1 }, 'Queda 1 entrega antes de la tuya', 'Tu pedido va en el reparto de hoy.', 1],
    [{ tipo: 'en_reparto', antes: 4 }, 'Quedan 4 entregas antes de la tuya', 'Tu pedido va en el reparto de hoy.', 1],
    [{ tipo: 'en_reparto', antes: 0 }, 'Eres la próxima entrega', 'Deja tus bidones vacíos a mano.', 1],
  ])('%j', (pedido, titulo, detalle, paso) => {
    expect(vistaDelPedido(pedido)).toEqual({ titulo, detalle, paso });
  });

  it('da la ventana en hora de Chile, siempre como aproximada', () => {
    const desde = Date.parse('2026-12-16T12:05:00-03:00') / 1000;
    expect(vistaDelPedido({ tipo: 'en_reparto', antes: 0, ventana: { desde, hasta: desde + 1200 } })).toMatchObject({
      detalle: 'Llegaría entre las 12:05 y las 12:25, aprox. Deja tus bidones vacíos a mano.',
      paso: 2,
    });
  });

  it('una entrega que no se pudo no dice que va en camino (D164)', () => {
    expect(vistaDelPedido({ tipo: 'no_se_pudo' })).toEqual({
      titulo: 'Hoy no pudimos entregarte',
      detalle: 'Te escribimos por WhatsApp para coordinar un nuevo día.',
      paso: null,
    });
  });

  it('un enlace vencido o un estado que no conoce no muestran pasos', () => {
    expect(vistaDelPedido(null).paso).toBeNull();
    expect(vistaDelPedido({ tipo: 'otro' }).titulo).toBe('Este enlace ya no está disponible');
  });
});
