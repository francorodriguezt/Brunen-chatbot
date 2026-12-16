import { describe, expect, it, vi } from 'vitest';
import { enlaceDeSeguimiento, seguirPorEnlace } from '../src/enlaces';
import panel, { type EntornoPanel } from '../src/panel/index';
import type { PedidoARegistrar } from '../src/pedidos';
import { RepositorioD1 } from '../src/repositorio';
import { estadoDeMiPedido } from '../src/textos';
import { crearBaseSqlite } from './ayudas';

// Link de seguimiento (D163). Todo ficticio.
const HOY = '2026-11-18';
const AHORA = Math.floor(new Date('2026-11-18T11:00:00-03:00').getTime() / 1000);
const ANA = '56911111111';
const PAGINA = 'https://panel.example/seguir';

const pedido = (id: string, telefono: string, fecha = HOY): PedidoARegistrar => ({
  idPedido: id,
  telefono,
  nombre: 'Ana Prueba',
  lineas: [{ tipo: '20L', cantidad: 2, precioUnitario: 3300, subtotal: 6600 }],
  fechaEntrega: fecha,
  estado: 'Pendiente_Confirmacion',
  comuna: 'Ñuñoa',
  direccion: 'Calle Falsa 123',
  notasRepartidor: '',
  envasesARetirar: 0,
  observaciones: '',
});

async function preparar() {
  const db = crearBaseSqlite();
  const r = new RepositorioD1(db);
  for (const [id, telefono] of [
    ['P261118-AAAAA', '56922222222'],
    ['P261118-BBBBB', ANA],
  ] as const) {
    await r.guardarPedido(pedido(id, telefono), AHORA - 100);
    await r.cambiarEstado(id, 'Confirmado', 'prueba', AHORA - 90);
  }
  db.sql("UPDATE pedidos SET orden_ruta = CASE id WHEN 'P261118-AAAAA' THEN 1 ELSE 2 END");
  const enlace = (await enlaceDeSeguimiento(db, PAGINA, ANA, HOY, AHORA)) ?? '';
  return { db, r, enlace, token: enlace.split('#')[1] ?? '' };
}

describe('el enlace', () => {
  it('lleva un código al azar después de "#" y es el mismo si vuelve a preguntar', async () => {
    const { db, enlace } = await preparar();
    expect(enlace).toMatch(/^https:\/\/panel\.example\/seguir#[A-Za-z0-9_-]{22}$/);
    expect(enlace).not.toContain('P261118');
    expect(await enlaceDeSeguimiento(db, PAGINA, ANA, HOY, AHORA + 600)).toBe(enlace);
  });

  it('sigue el pedido: cuántas quedan antes, la próxima y entregado', async () => {
    const { db, r, token } = await preparar();
    expect(await seguirPorEnlace(db, token, HOY, AHORA)).toEqual({ tipo: 'en_reparto', antes: 1 });
    await r.cambiarEstado('P261118-AAAAA', 'Entregado', 'prueba', AHORA);
    expect(await seguirPorEnlace(db, token, HOY, AHORA)).toMatchObject({ tipo: 'en_reparto', antes: 0 });
    await r.cambiarEstado('P261118-BBBBB', 'Entregado', 'prueba', AHORA);
    expect(await seguirPorEnlace(db, token, HOY, AHORA)).toEqual({ tipo: 'entregado' });
  });

  it('deja de servir al día siguiente, si se cancela o con un código que no existe', async () => {
    const { db, r, token } = await preparar();
    expect(await seguirPorEnlace(db, token, '2026-11-19', AHORA + 86_400)).toBeNull();
    expect(await seguirPorEnlace(db, 'A'.repeat(22), HOY, AHORA)).toBeNull();
    expect(await seguirPorEnlace(db, "' OR 1=1 --", HOY, AHORA)).toBeNull();
    expect(await seguirPorEnlace(db, undefined, HOY, AHORA)).toBeNull();
    await r.cambiarEstado('P261118-BBBBB', 'Cancelado', 'prueba', AHORA);
    expect(await seguirPorEnlace(db, token, HOY, AHORA)).toBeNull();
  });

  it('sin pedido, sin página o sin la migración 0029 no hay enlace y nada se cae', async () => {
    const { db } = await preparar();
    const errores = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(await enlaceDeSeguimiento(db, PAGINA, '56933333333', HOY, AHORA)).toBeUndefined();
    expect(await enlaceDeSeguimiento(db, '', ANA, HOY, AHORA)).toBeUndefined();
    expect(await enlaceDeSeguimiento(db, 'http://panel.example/seguir', ANA, HOY, AHORA)).toBeUndefined();
    expect(await enlaceDeSeguimiento(crearBaseSqlite('0029'), PAGINA, ANA, HOY, AHORA)).toBeUndefined();
    errores.mockRestore();
  });

  it('el bot lo agrega a su respuesta solo si existe', () => {
    expect(estadoDeMiPedido({ tipo: 'en_reparto', antes: 1, enlace: `${PAGINA}#x` })).toBe(
      `🚚 Tu pedido va en el reparto de hoy: antes del tuyo queda 1 entrega.\nSíguelo aquí: ${PAGINA}#x`,
    );
    expect(estadoDeMiPedido({ tipo: 'en_reparto', antes: 1 })).not.toContain('aquí:');
  });
});

describe('la página pública', () => {
  const pedir = (db: ReturnType<typeof crearBaseSqlite>, cuerpo: unknown, metodo = 'POST') =>
    panel.fetch(
      new Request('https://panel.example/api/seguir', {
        method: metodo,
        ...(metodo === 'POST' && { headers: { 'content-type': 'application/json' }, body: JSON.stringify(cuerpo) }),
      }),
      { DB: db, PANEL_SECRETO: 'x'.repeat(40), ASSETS: { fetch: async () => new Response('archivo') } } as unknown as EntornoPanel,
    );

  it('con el código responde solo el estado: ningún dato del cliente', async () => {
    vi.useFakeTimers({ now: AHORA * 1000, toFake: ['Date'] });
    try {
      const { db, token } = await preparar();
      const r = await pedir(db, { token });
      expect(r.status).toBe(200);
      expect(r.headers.get('cache-control')).toBe('no-store');
      expect(await r.json()).toEqual({ pedido: { tipo: 'en_reparto', antes: 1 } });
    } finally {
      vi.useRealTimers();
    }
  });

  it('sin el código, o con otro método, no dice nada', async () => {
    const { db } = await preparar();
    expect((await pedir(db, { token: 'A'.repeat(22) })).status).toBe(404);
    expect((await pedir(db, {})).status).toBe(404);
    expect((await pedir(db, null, 'GET')).status).toBe(404);
  });
});
