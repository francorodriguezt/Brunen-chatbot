import { describe, expect, it } from 'vitest';
import type { BaseDatos } from '../src/almacen';
import { manejarApi } from '../src/panel/api';
import type { PedidoARegistrar } from '../src/pedidos';
import { RepositorioD1 } from '../src/repositorio';
import { RepositorioSobrantes, aBidones, cuantosSacar, deberianQuedar } from '../src/sobrantes';
import { crearBaseSqlite } from './ayudas';

// Bidones que sobran del turno (D160). Datos ficticios. 2026-12-14 es lunes.
const T = 1_797_300_000;
const b = (de20: number, de12 = 0, de10 = 0) => ({ '20L': de20, '12L': de12, '10L': de10 });

describe('la cuenta', () => {
  it('el ejemplo del dueño: hacen falta 60, quedaron 5, saca 55', () => {
    expect(cuantosSacar(b(60), b(5))).toEqual(b(55));
  });

  it('cada tamaño por separado, y nunca menos de cero', () => {
    expect(cuantosSacar(b(10, 2), b(15, 1, 3))).toEqual(b(0, 1, 0));
  });

  it('lo que debería quedar: lo que había en el furgón menos lo entregado', () => {
    expect(deberianQuedar(b(60), null, b(55))).toEqual(b(5));
    // Con 8 de ayer y un día de 5, el furgón salió con 8: si entregó 5, quedan 3.
    expect(deberianQuedar(b(5), b(8), b(5))).toEqual(b(3));
  });

  it.each([
    [{ '20L': 5 }, b(5)],
    [{ '20L': '7', '12L': '' }, b(7)],
    [{ '20L': -1 }, null],
    [{ '20L': 1.5 }, null],
    [{ '20L': 501 }, null],
    ['cinco', null],
  ])('valida lo que se escribe: %j', (entrada, esperado) => {
    expect(aBidones(entrada)).toEqual(esperado);
  });
});

async function preparar() {
  const db = crearBaseSqlite();
  const repositorio = new RepositorioD1(db, () => 1);
  const sobrantes = new RepositorioSobrantes(db as BaseDatos);
  const pedido = async (id: string, fecha: string, cantidad: number, estado: 'Confirmado' | 'Entregado') => {
    const nuevo: PedidoARegistrar = {
      idPedido: id,
      telefono: '56900000001',
      nombre: 'Ana Prueba',
      lineas: [{ tipo: '20L', cantidad, precioUnitario: 2750, subtotal: 2750 * cantidad }],
      fechaEntrega: fecha,
      estado: 'Pendiente_Confirmacion',
      comuna: 'Ñuñoa',
      direccion: 'Calle Falsa 123',
      notasRepartidor: '',
      envasesARetirar: 0,
      observaciones: '',
    };
    await repositorio.guardarPedido(nuevo, T);
    db.sql(`UPDATE pedidos SET estado = '${estado}', fecha_confirmada = '${fecha}' WHERE id = '${id}'`);
  };
  const pedir = async (ruta: string, cuerpo?: unknown) => {
    const url = new URL(ruta, 'https://panel.example');
    const solicitud =
      cuerpo === undefined
        ? new Request(url)
        : new Request(url, {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'x-panel': '1', origin: url.origin },
            body: JSON.stringify(cuerpo),
          });
    const r = await manejarApi(solicitud, url, { repositorio, sobrantes, correo: 'operadora@brunen.test', ahoraSegundos: T });
    return { estado: r.status, datos: (await r.json()) as Record<string, unknown> };
  };
  return { db, sobrantes, pedido, pedir };
}

describe('/api/reparto con sobrantes', () => {
  it('anotar lo que sobró un día descuenta de la carga del siguiente día con reparto', async () => {
    const { pedido, pedir } = await preparar();
    await pedido('P261214-AAAAA', '2026-12-14', 60, 'Entregado');
    await pedido('P261216-AAAAA', '2026-12-16', 60, 'Confirmado');

    // Todavía nadie lo anotó: se pregunta por el último día que tuvo entregas, no por "ayer".
    const antes = await pedir('/api/reparto?fecha=2026-12-16');
    expect(antes.datos.furgon).toMatchObject({ anterior: { fecha: '2026-12-14', bidones: null }, sacar: null });

    expect((await pedir('/api/reparto/sobrantes', { fecha: '2026-12-14', bidones: { '20L': 5 } })).estado).toBe(200);
    const despues = await pedir('/api/reparto?fecha=2026-12-16');
    expect(despues.datos.furgon).toMatchObject({ anterior: { fecha: '2026-12-14', bidones: b(5) }, sacar: b(55) });
    expect(despues.datos.texto).toContain('\nSacar de la planta: 55 de 20 L (el resto ya está en el furgón)\n');
    expect(antes.datos.texto).not.toContain('Sacar de la planta');
    expect((await pedir('/api/reparto?fecha=2026-12-14')).datos.furgon).toMatchObject({
      delDia: { bidones: b(5), anotadoPor: 'operadora@brunen.test' },
      deberian: b(0),
    });
  });

  it('corregir lo anotado reemplaza, y "cero" es distinto de "nadie lo anotó"', async () => {
    const { sobrantes, pedido, pedir } = await preparar();
    await pedido('P261214-AAAAA', '2026-12-14', 10, 'Entregado');
    await pedir('/api/reparto/sobrantes', { fecha: '2026-12-14', bidones: { '20L': 5 } });
    await pedir('/api/reparto/sobrantes', { fecha: '2026-12-14', bidones: { '20L': 0 } });
    expect((await sobrantes.deDia('2026-12-14'))?.bidones).toEqual(b(0));
    expect(await sobrantes.deDia('2026-12-15')).toBeNull();
  });

  it('no acepta un día que todavía no llega ni cantidades raras', async () => {
    const { pedir } = await preparar();
    expect((await pedir('/api/reparto/sobrantes', { fecha: '2027-01-20', bidones: { '20L': 5 } })).estado).toBe(400);
    expect((await pedir('/api/reparto/sobrantes', { fecha: '2026-12-14', bidones: { '20L': -5 } })).estado).toBe(400);
    expect((await pedir('/api/reparto/sobrantes', { fecha: 'ayer', bidones: { '20L': 5 } })).estado).toBe(400);
  });

  it('sin la migración 0028 el reparto se ve igual, sin esta parte', async () => {
    const { db, pedido, pedir } = await preparar();
    await pedido('P261214-AAAAA', '2026-12-14', 10, 'Confirmado');
    db.sql('ALTER TABLE sobrantes RENAME TO otra');
    const r = await pedir('/api/reparto?fecha=2026-12-14');
    expect(r.estado).toBe(200);
    expect(r.datos.furgon).toBeNull();
  });
});
