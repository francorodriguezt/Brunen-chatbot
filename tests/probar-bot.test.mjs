import { describe, expect, it } from 'vitest';
import { crearSimulador, describir } from '../scripts/probar/nucleo.mjs';
import { proponerEntrega } from '../src/entrega';
import { atenderTexto } from '../src/flujo';
import { interpretarConRespaldo } from '../src/llm';
import { TABLA_PRECIOS } from '../src/precios';
import { FERIADOS_2026_2027 } from './ayudas';

const MODULOS = { atenderTexto, proponerEntrega, interpretarConRespaldo, TABLA_PRECIOS };
// Martes 1 de diciembre de 2026, 8:00 en Santiago.
const simulador = () => crearSimulador(MODULOS, { feriados: FERIADOS_2026_2027, ahora: new Date('2026-12-01T08:00:00-03:00') });

describe('simulador del bot en la terminal (sin WhatsApp ni red)', () => {
  it('un cliente nuevo pide, el bot le pide los datos y los suma al mismo pedido', async () => {
    const sim = simulador();
    const primera = await sim.enviar('2 de 20 para mañana');
    expect(primera.respuesta).toContain('2 bidones de 20 L');
    expect(primera.pedido).toMatchObject({ estado: 'Pendiente_Confirmacion', fechaEntrega: '2026-12-02' });
    const segunda = await sim.enviar('Ana Prueba, Calle Falsa 123, Ñuñoa');
    expect(segunda.completaPedido).toBe(primera.pedido.idPedido);
    expect(sim.mensajesUsados).toBe(2);
  });

  it('a un cliente conocido le dice el total y le recuerda los vacíos; un pulgar no gasta mensaje', async () => {
    const sim = simulador();
    sim.comoCliente('conocido');
    const pedido = await sim.enviar('2 de 20');
    expect(pedido.respuesta).toContain('$6.600');
    expect(pedido.respuesta).toContain('vacío');
    expect((await sim.enviar('👍')).respuesta).toBeNull();
    // Es para hoy (la hora del simulador es antes de las 9:00), así que no se confirma solo (D128).
    expect((await sim.enviar('a que hora llegan?')).respuesta).toContain('lo estamos revisando');
    expect(sim.mensajesUsados).toBe(2);
  });

  it('muestra lo que quedaría en el panel: el pedido y el aviso para una persona', async () => {
    const sim = simulador();
    const lineas = describir(await sim.enviar('el bidón llegó roto')).join('\n');
    expect(lineas).toContain('bot: Lamentamos');
    expect(lineas).toContain('aviso (reclamo)');
  });

  it('los comandos sirven igual al conversar y al mandar los mensajes de una vez', async () => {
    const sim = simulador();
    expect(sim.comando('/cliente')).toContain('Ana Prueba');
    expect((await sim.enviar('2 de 20')).respuesta).toContain('$6.600');
    expect(sim.comando('/nuevo')).toContain('nuevo');
    expect((await sim.enviar('2 de 20')).respuesta).not.toContain('$6.600');
    expect(sim.comando('/reiniciar')).toContain('olvidada');
    expect(sim.comando('/otro')).toContain('/cliente');
    expect(sim.comando('2 de 20')).toBeNull(); // no es un comando: es un mensaje
  });

  it('reiniciar olvida la conversación y el cliente vuelve a ser nuevo', async () => {
    const sim = simulador();
    await sim.enviar('2 de 20');
    sim.reiniciar();
    expect((await sim.enviar('Ana Prueba, Calle Falsa 123, Ñuñoa')).completaPedido).toBeUndefined();
    expect(sim.mensajesUsados).toBe(1);
  });
});
