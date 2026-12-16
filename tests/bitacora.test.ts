import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BaseDatos } from '../src/almacen';
import { DIAS_DE_BITACORA, RepositorioBitacora, type EntradaDeBitacora } from '../src/bitacora';
import { RepositorioClientes } from '../src/fichas';
import { revisionDiaria } from '../src/vigia';
import { crearBaseSqlite, stubMundo } from './ayudas';

// Bitácora del bot (D157). Teléfonos y textos ficticios.
const T = 1_794_300_000;
const ANA = '56900000001';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const entrada = (n: number, cambios: Partial<EntradaDeBitacora> = {}): EntradaDeBitacora => ({
  wamid: `wamid.${n}`,
  telefono: ANA,
  texto: `mensaje ${n}`,
  intencion: 'pedido',
  respuesta: `respuesta ${n}`,
  enviada: true,
  conIa: false,
  ...cambios,
});

describe('bitácora del bot', () => {
  it('guarda cada mensaje una sola vez y lo lista del más nuevo al más viejo, con el nombre de la ficha', async () => {
    const db = crearBaseSqlite();
    db.sql("INSERT INTO clientes (id, nombre, creado_en, actualizado_en) VALUES (1, 'Ana Prueba', 1, 1)");
    db.sql(`INSERT INTO telefonos_cliente (telefono, cliente_id, agregado_en) VALUES ('${ANA}', 1, 1)`);
    const bitacora = new RepositorioBitacora(db as BaseDatos);
    await bitacora.anotar(entrada(1, { respuesta: null, conIa: true }), T);
    await bitacora.anotar(entrada(2, { enviada: false, idPedido: 'P1' }), T + 60);
    await bitacora.anotar(entrada(2, { texto: 'repetido' }), T + 61); // Meta reintentó el mismo mensaje
    const { mensajes, hayMas } = await bitacora.listar('todos');
    expect(hayMas).toBe(false);
    expect(mensajes).toMatchObject([
      { texto: 'mensaje 2', respuesta: 'respuesta 2', enviada: false, idPedido: 'P1', nombre: 'Ana Prueba', veredicto: '' },
      { texto: 'mensaje 1', respuesta: null, enviada: true, conIa: true },
    ]);
  });

  it('se marca bien o mal, se puede deshacer, y el resumen cuenta lo del período', async () => {
    const db = crearBaseSqlite();
    const bitacora = new RepositorioBitacora(db as BaseDatos);
    await bitacora.anotar(entrada(4), T - 100 * 86_400);
    for (const n of [1, 2, 3]) await bitacora.anotar(entrada(n, n === 3 ? { idPedido: 'P3' } : {}), T + n);
    const [tres, dos] = (await bitacora.listar('todos')).mensajes;
    expect(await bitacora.calificar(tres?.id ?? 0, 'bien', '', 'operadora@brunen.test', T + 10)).toBe(true);
    expect(await bitacora.calificar(dos?.id ?? 0, 'mal', 'eran de 12', 'operadora@brunen.test', T + 10)).toBe(true);
    expect(await bitacora.calificar(999, 'mal', '', 'x', T)).toBe(false);
    expect(await bitacora.resumen(T - 86_400)).toEqual({ mensajes: 3, pedidos: 1, conIa: 0, bien: 1, mal: 1 });
    expect((await bitacora.listar('mal')).mensajes).toMatchObject([{ texto: 'mensaje 2', nota: 'eran de 12' }]);
    expect((await bitacora.listar('sin_revisar')).mensajes.map((m) => m.texto)).toEqual(['mensaje 1', 'mensaje 4']);
    await bitacora.calificar(dos?.id ?? 0, '', '', 'operadora@brunen.test', T + 20);
    expect(db.sql("SELECT revisado_por, revisado_en FROM bitacora_bot WHERE texto = 'mensaje 2'")).toEqual([
      { revisado_por: null, revisado_en: null },
    ]);
  });

  it('pagina de a 40', async () => {
    const bitacora = new RepositorioBitacora(crearBaseSqlite() as BaseDatos);
    for (let n = 1; n <= 45; n++) await bitacora.anotar(entrada(n), T + n);
    const primera = await bitacora.listar('todos');
    expect([primera.mensajes.length, primera.hayMas]).toEqual([40, true]);
    const segunda = await bitacora.listar('todos', primera.mensajes.at(-1)?.id);
    expect([segunda.mensajes.map((m) => m.texto), segunda.hayMas]).toEqual([
      ['mensaje 5', 'mensaje 4', 'mensaje 3', 'mensaje 2', 'mensaje 1'],
      false,
    ]);
  });

  it('la revisión diaria borra lo de más de 30 días (lo que promete el aviso de privacidad)', async () => {
    stubMundo({});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const db = crearBaseSqlite();
    const bitacora = new RepositorioBitacora(db as BaseDatos);
    await bitacora.anotar(entrada(1), T - (DIAS_DE_BITACORA * 86_400 + 60));
    await bitacora.anotar(entrada(2), T - (DIAS_DE_BITACORA * 86_400 - 60));
    const env = { DB: db as BaseDatos, FLUJO_PEDIDO: 'SI', WHATSAPP_TOKEN: 't', WHATSAPP_PHONE_NUMBER_ID: '1', GRAPH_API_VERSION: 'v25.0' };
    await revisionDiaria(env, new Date(T * 1000));
    expect(db.sql('SELECT texto FROM bitacora_bot')).toEqual([{ texto: 'mensaje 2' }]);
  });

  it('al borrar los datos de un cliente se van también sus mensajes; sin la migración 0027 el borrado funciona igual', async () => {
    for (const conTabla of [true, false]) {
      const db = crearBaseSqlite();
      db.sql("INSERT INTO clientes (id, nombre, creado_en, actualizado_en) VALUES (1, 'Ana Prueba', 1, 1)");
      db.sql(`INSERT INTO telefonos_cliente (telefono, cliente_id, agregado_en) VALUES ('${ANA}', 1, 1)`);
      await new RepositorioBitacora(db as BaseDatos).anotar(entrada(1), T);
      await new RepositorioBitacora(db as BaseDatos).anotar(entrada(2, { telefono: '56900000002' }), T);
      if (!conTabla) db.sql('DROP TABLE bitacora_bot');
      const r = await new RepositorioClientes(db as BaseDatos).olvidar(1, 'operadora@brunen.test', T);
      expect(r.ok).toBe(true);
      if (conTabla) expect(db.sql('SELECT telefono FROM bitacora_bot')).toEqual([{ telefono: '56900000002' }]);
    }
  });
});
