import { describe, expect, it } from 'vitest';
import { interpretar, quiereCancelar } from '../src/interprete';
import type { PedidoARegistrar } from '../src/pedidos';
import { RepositorioD1, SEGUNDOS_PARA_CORREGIR_LO_CONFIRMADO } from '../src/repositorio';
import { crearBaseSqlite } from './ayudas';

// Cambios sobre lo que el bot confirmó solo (D192). Todo inventado.
const T = 1_800_000_000;

function pedido(id: string): PedidoARegistrar {
  return {
    idPedido: id,
    telefono: '56900000101',
    nombre: 'Cliente de Prueba',
    lineas: [{ tipo: '20L', cantidad: 2, precioUnitario: 3300, subtotal: 6600 }],
    fechaEntrega: '2027-01-15',
    estado: 'Pendiente_Confirmacion',
    comuna: 'Ñuñoa',
    direccion: 'Calle Falsa 123',
    notasRepartidor: '',
    envasesARetirar: 0,
    observaciones: '',
  };
}

async function confirmado(quien: string, creado: number) {
  const r = new RepositorioD1(crearBaseSqlite());
  await r.guardarPedido(pedido('P270101-AAAAA'), creado);
  await r.cambiarEstado('P270101-AAAAA', 'Confirmado', quien, creado);
  return r;
}

describe('aRevisionSiLoConfirmoElBot', () => {
  it('devuelve a "Por confirmar" lo que el bot confirmó hace poco', async () => {
    const r = await confirmado('bot', T);
    expect(await r.aRevisionSiLoConfirmoElBot('P270101-AAAAA', T + 60)).toBe(true);
    const p = await r.obtenerPedido('P270101-AAAAA');
    expect(p?.estado).toBe('Pendiente_Confirmacion');
    expect(p?.confirmadoPor).toBeNull();
  });

  it('no toca lo que confirmó una persona', async () => {
    const r = await confirmado('persona@ejemplo.test', T);
    expect(await r.aRevisionSiLoConfirmoElBot('P270101-AAAAA', T + 60)).toBe(false);
    expect((await r.obtenerPedido('P270101-AAAAA'))?.estado).toBe('Confirmado');
  });

  it('no toca un pedido de hace más de 30 minutos', async () => {
    const r = await confirmado('bot', T);
    expect(await r.aRevisionSiLoConfirmoElBot('P270101-AAAAA', T + SEGUNDOS_PARA_CORREGIR_LO_CONFIRMADO + 1)).toBe(false);
    expect((await r.obtenerPedido('P270101-AAAAA'))?.estado).toBe('Confirmado');
  });

  it('un pedido que no existe no falla', async () => {
    const r = new RepositorioD1(crearBaseSqlite());
    expect(await r.aRevisionSiLoConfirmoElBot('P270101-ZZZZZ', T)).toBe(false);
  });
});

describe('cancelar con el pronombre pegado', () => {
  it.each(['mejor cancélalo', 'cancelala porfa', 'cancélalos', 'mejor cancelalo'])('"%s" pide cancelar', (texto) => {
    expect(quiereCancelar(texto)).toBe(true);
    expect(interpretar(texto).intencion).toBe('cambio');
  });
  it('"cancelo en efectivo" sigue siendo pagar', () => {
    expect(quiereCancelar('cancelo en efectivo')).toBe(false);
  });
});
