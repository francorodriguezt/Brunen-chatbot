// La foto opcional que el repartidor deja al entregar (D199). Todo ficticio.
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BaseDatos } from '../src/almacen';
import { RepositorioClientes } from '../src/fichas';
import type { EspacioKV } from '../src/comprobantes';
import { DIAS_DE_LA_FOTO, MAXIMO_BYTES_FOTO } from '../src/fotosEntrega';
import panel, { type EntornoPanel } from '../src/panel';
import { manejarComprobantes } from '../src/panel/comprobantes-api';
import { Cuentas } from '../src/panel/cuentas';
import type { PedidoARegistrar } from '../src/pedidos';
import { RepositorioD1 } from '../src/repositorio';
import { crearBaseSqlite, kvFalso } from './ayudas';

const AHORA_FECHA = new Date('2026-11-13T12:00:00-03:00');
const AHORA = Math.floor(AHORA_FECHA.getTime() / 1000);
const HOY = '2026-11-13';
const SECRETO = 'secreto-de-prueba-con-mas-de-32-caracteres';
const CORREO = 'operadora@brunen.test';
const ID = 'P261113-AAAAA';
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(AHORA_FECHA);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function entorno(kv: ReturnType<typeof kvFalso> | null = kvFalso()) {
  const db = crearBaseSqlite();
  const cuentas = new Cuentas(db, SECRETO);
  await cuentas.crearUsuario(
    { rut: '22.222.222-2', nombre: 'Repartidor Prueba', rol: 'repartidor', clave: '2580' },
    'prueba',
    AHORA - 1000,
  );
  await cuentas.crearUsuario(
    { rut: '11.111.111-1', nombre: 'Operadora Prueba', rol: 'administrador', clave: '2580', correo: CORREO },
    'prueba',
    AHORA - 1000,
  );
  const base: PedidoARegistrar = {
    idPedido: ID,
    telefono: '56911111111',
    nombre: 'Ana Prueba',
    lineas: [{ tipo: '20L', cantidad: 3, precioUnitario: 3300, subtotal: 9900 }],
    fechaEntrega: HOY,
    estado: 'Confirmado' as PedidoARegistrar['estado'],
    comuna: 'Ñuñoa',
    direccion: 'Calle Falsa 123',
    notasRepartidor: '',
    envasesARetirar: 0,
    observaciones: '',
  };
  const repositorio = new RepositorioD1(db, () => 1);
  await repositorio.guardarPedido(base, AHORA - 600);
  await repositorio.guardarPedido({ ...base, idPedido: 'P261113-BBBBB', direccion: 'Calle Otra 9' }, AHORA - 500);
  const entrar = async (rol: 'repartidor' | 'administrador', rut: string) => {
    const r = await cuentas.entrar(
      {
        rol,
        rut,
        clave: '2580',
        recordar: false,
        origen: `p-${rol}`,
        dispositivo: 'Prueba',
        ...(rol === 'administrador' && { correo: CORREO }),
      },
      AHORA - 900,
    );
    if (!r.ok) throw new Error('no entró');
    return r.token;
  };
  const env = {
    DB: db,
    PANEL_SECRETO: SECRETO,
    ASSETS: { fetch: async () => new Response('ok') },
    ...(kv && { FOTOS_ENTREGA: kv }),
  } as unknown as EntornoPanel;
  return {
    db,
    env,
    kv,
    repartidor: await entrar('repartidor', '22.222.222-2'),
    administrador: await entrar('administrador', '11.111.111-1'),
  };
}

const marcar = (env: EntornoPanel, token: string, id: string, tipo: string, cuerpo: unknown) =>
  panel.fetch(
    new Request(`https://panel.example/api/repartidor/pedidos/${id}/${tipo}`, {
      method: 'POST',
      headers: { cookie: `brunen_sesion=${token}`, 'content-type': 'application/json', 'x-panel': '1' },
      body: JSON.stringify(cuerpo),
    }),
    env,
  );
const mandarFoto = (
  env: EntornoPanel,
  token: string | null,
  id = ID,
  datos: Uint8Array = JPEG,
  extra: Record<string, string> = {},
  consulta = '',
) =>
  panel.fetch(
    new Request(`https://panel.example/api/repartidor/pedidos/${id}/foto${consulta}`, {
      method: 'POST',
      headers: { ...(token && { cookie: `brunen_sesion=${token}` }), 'content-type': 'image/jpeg', 'x-panel': '1', ...extra },
      body: datos as unknown as BodyInit,
    }),
    env,
  );

describe('la foto al entregar (D199)', () => {
  it('se guarda 30 días, queda en el historial y la ve la administración', async () => {
    const { env, db, kv, repartidor } = await entorno();
    expect((await marcar(env, repartidor, ID, 'entregado', { vacios: 3, cobrado: false })).status).toBe(200);
    const r = await mandarFoto(env, repartidor);
    expect(r.status).toBe(200);
    const [clave, guardada] = [...kv!.valores.entries()][0]!;
    expect(clave).toBe(`entrega:${ID}`);
    expect(guardada).toMatchObject({ mime: 'image/jpeg', ttl: 30 * 86_400 });
    const pedido = await new RepositorioD1(db).obtenerPedido(ID);
    expect(pedido?.fotoEntregaEn).toBe(AHORA);
    expect(db.sql("SELECT accion FROM historial_pedidos WHERE pedido_id = ?1 AND accion = 'foto'", ID)).toHaveLength(1);
  });

  it('sirve también para mostrar por qué no se pudo entregar', async () => {
    const { env, repartidor } = await entorno();
    await marcar(env, repartidor, ID, 'no-se-pudo', { motivo: 'no_estaba', detalle: '' });
    expect((await mandarFoto(env, repartidor)).status).toBe(200);
  });

  it('no se acepta en una parada sin marcar, de otro día o que no existe', async () => {
    const { env, kv, repartidor } = await entorno();
    expect((await mandarFoto(env, repartidor)).status).toBe(409);
    expect((await mandarFoto(env, repartidor, 'P261113-ZZZZZ')).status).toBe(404);
    await marcar(env, repartidor, ID, 'entregado', { vacios: 0, cobrado: false });
    expect((await mandarFoto(env, repartidor, ID, JPEG, {}, '?fecha=2026-11-01')).status).toBe(409);
    expect(kv!.valores.size).toBe(0);
  });

  it('solo un JPEG de verdad y de tamaño razonable', async () => {
    const { env, kv, repartidor } = await entorno();
    await marcar(env, repartidor, ID, 'entregado', { vacios: 0, cobrado: false });
    expect((await mandarFoto(env, repartidor, ID, new TextEncoder().encode('<script>alert(1)</script>'))).status).toBe(415);
    expect((await mandarFoto(env, repartidor, ID, JPEG, { 'content-type': 'text/html' })).status).toBe(400);
    const enorme = new Uint8Array(MAXIMO_BYTES_FOTO + 1);
    enorme.set(JPEG);
    expect((await mandarFoto(env, repartidor, ID, enorme)).status).toBe(413);
    expect(kv!.valores.size).toBe(0);
  });

  it('solo el repartidor con su sesión, y desde la misma dirección', async () => {
    const { env, repartidor, administrador } = await entorno();
    await marcar(env, repartidor, ID, 'entregado', { vacios: 0, cobrado: false });
    expect((await mandarFoto(env, null)).status).toBe(401);
    expect((await mandarFoto(env, administrador)).status).toBe(401);
    expect((await mandarFoto(env, repartidor, ID, JPEG, { origin: 'https://otro.example' })).status).toBe(403);
    expect((await mandarFoto(env, repartidor, ID, JPEG, { 'x-panel': '' })).status).toBe(400);
  });

  it('sin el espacio configurado, o si está lleno, la entrega queda igual', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    for (const kv of [null, kvFalso({ fallar: true })]) {
      const { env, db, repartidor } = await entorno(kv);
      expect((await marcar(env, repartidor, ID, 'entregado', { vacios: 1, cobrado: false })).status).toBe(200);
      expect((await mandarFoto(env, repartidor)).status).toBe(503);
      const pedido = await new RepositorioD1(db).obtenerPedido(ID);
      expect(pedido).toMatchObject({ estado: 'Entregado', fotoEntregaEn: null });
    }
  });

  it('la app sabe si puede ofrecer la foto y en qué paradas ya hay una', async () => {
    const ver = async (env: EntornoPanel, token: string) =>
      (await (
        await panel.fetch(new Request('https://panel.example/api/repartidor/ruta', { headers: { cookie: `brunen_sesion=${token}` } }), env)
      ).json()) as { fotos: boolean; paradas: Array<{ idPedido: string; conFoto: boolean }> };
    const con = await entorno();
    await marcar(con.env, con.repartidor, ID, 'entregado', { vacios: 0, cobrado: false });
    await mandarFoto(con.env, con.repartidor);
    const ruta = await ver(con.env, con.repartidor);
    expect(ruta.fotos).toBe(true);
    expect(ruta.paradas.map((p) => [p.idPedido, p.conFoto])).toEqual([
      [ID, true],
      ['P261113-BBBBB', false],
    ]);
    const sin = await entorno(null);
    expect((await ver(sin.env, sin.repartidor)).fotos).toBe(false);
  });

  it('la administración la abre, sin que el navegador la guarde, y dice cuándo ya no está', async () => {
    const { env, kv, db, repartidor } = await entorno();
    await marcar(env, repartidor, ID, 'entregado', { vacios: 0, cobrado: false });
    await mandarFoto(env, repartidor);
    const url = new URL(`https://panel.example/api/pedidos/${ID}/foto?v=1`);
    const abrir = (fotos: EspacioKV | undefined, cabeceras: Record<string, string> = { 'x-panel': '1' }, direccion = url) =>
      manejarComprobantes(new Request(direccion, { headers: cabeceras }), direccion, {
        repositorio: new RepositorioD1(db),
        ...(fotos && { fotos }),
        ahoraSegundos: AHORA,
      });
    const r = (await abrir(kv!))!;
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('image/jpeg');
    expect(r.headers.get('cache-control')).toBe('no-store');
    expect(r.headers.get('content-security-policy')).toContain('sandbox');
    expect(new Uint8Array(await r.arrayBuffer())).toEqual(JPEG);
    expect((await abrir(kv!, {}))!.status).toBe(400);
    expect((await abrir(undefined))!.status).toBe(503);
    kv!.valores.clear();
    expect((await abrir(kv!))!.status).toBe(404);
  });

  it('el panel ofrece la foto los mismos días que se guarda', () => {
    expect(readFileSync('panel/admin/modulos/fotos.js', 'utf8')).toContain(`export const DIAS_DE_LA_FOTO = ${DIAS_DE_LA_FOTO};`);
  });

  it('la dirección pública puede guardar fotos pero no ve los comprobantes', () => {
    const [publico = '', administracion = ''] = readFileSync('wrangler.panel.toml', 'utf8').split('[env.admin]');
    expect(publico).toMatch(/binding = "FOTOS_ENTREGA"/);
    expect(publico).not.toMatch(/binding = "COMPROBANTES"/);
    const id = (texto: string) => /binding = "FOTOS_ENTREGA"\nid = "([0-9a-f]{32})"/.exec(texto.replace(/\r/g, ''))?.[1];
    expect(id(publico)).toBeDefined();
    expect(id(administracion)).toBe(id(publico));
  });

  it('al borrar los datos de un cliente se borran sus fotos', async () => {
    const { env, db, kv, repartidor } = await entorno();
    await marcar(env, repartidor, ID, 'entregado', { vacios: 0, cobrado: false });
    await marcar(env, repartidor, 'P261113-BBBBB', 'entregado', { vacios: 0, cobrado: false });
    await mandarFoto(env, repartidor);
    const fichas = new RepositorioClientes(db as BaseDatos);
    await fichas.vincularPendientes(AHORA);
    const [cliente] = db.sql('SELECT cliente_id AS id FROM telefonos_cliente WHERE telefono = ?1', '56911111111') as [{ id: number }];
    const r = await fichas.olvidar(cliente.id, 'prueba', AHORA);
    expect(r).toMatchObject({ ok: true, valor: { fotosDeEntrega: [ID] } });
    expect(kv!.valores.size).toBe(1); // la base solo dice cuáles; las borra la ruta del panel
  });
});
