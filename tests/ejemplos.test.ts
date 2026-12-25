import { describe, expect, it } from 'vitest';
import { RepositorioEntregas } from '../src/entregas';
import { claveDeDireccion } from '../src/identidad';
import { cotizarPedido, type TipoCliente } from '../src/precios';
import { RepositorioD1 } from '../src/repositorio';
// @ts-expect-error: script de Node sin tipos (scripts/ejemplos/nucleo.mjs)
import { EJEMPLOS, idDeEjemplo, sqlParaCargar, sqlParaQuitar } from '../scripts/ejemplos/nucleo.mjs';
import { crearBaseSqlite } from './ayudas';

// Pedidos de ejemplo para mostrar la app (D210): todo inventado, sin teléfono, y se quitan sin dejar rastro.
const FECHA = '2026-12-28';
const T = 1_798_200_000;

interface Ejemplo {
  nombre: string;
  direccion: string;
  comuna: string;
  tipoCliente: string;
  lineas: Array<{ tipo: '20L' | '12L' | '10L'; cantidad: number; precioUnitario: number; subtotal: number }>;
}

const correr = (db: ReturnType<typeof crearBaseSqlite>, sql: string) => {
  for (const sentencia of sql.split('\n').filter((linea) => linea.endsWith(';'))) db.sql(sentencia);
};
const contar = (db: ReturnType<typeof crearBaseSqlite>, consulta: string) => Number((db.sql(consulta)[0] as { n: number }).n);

function pedidoReal(id: string, direccion = 'Calle Falsa 123') {
  return {
    idPedido: id,
    telefono: '56900000001',
    nombre: 'Ana Prueba',
    lineas: [{ tipo: '20L' as const, cantidad: 2, precioUnitario: 3300, subtotal: 6600 }],
    fechaEntrega: FECHA,
    estado: 'Pendiente_Confirmacion' as const,
    comuna: 'Ñuñoa',
    direccion,
    notasRepartidor: '',
    envasesARetirar: 0,
    observaciones: '',
  };
}

describe('pedidos de ejemplo', () => {
  it('se cargan para el día pedido: confirmados, sin teléfono y con su punto en el mapa', () => {
    const db = crearBaseSqlite();
    correr(db, sqlParaCargar({ fecha: FECHA, ahora: T }));
    const filas = db.sql('SELECT id, telefono, estado, fecha_confirmada, confirmado_por, nombre FROM pedidos ORDER BY id') as Array<
      Record<string, string>
    >;
    expect(filas).toHaveLength(EJEMPLOS.length);
    expect(filas[0]).toMatchObject({
      id: 'P261228-EJEM1',
      telefono: '',
      estado: 'Confirmado',
      fecha_confirmada: FECHA,
      confirmado_por: 'ejemplo',
    });
    expect(filas.every((f) => (f.nombre ?? '').startsWith('EJEMPLO '))).toBe(true);
    expect(contar(db, 'SELECT COUNT(*) AS n FROM puntos')).toBe(EJEMPLOS.length);
    // Cargar dos veces no los duplica.
    correr(db, sqlParaCargar({ fecha: FECHA, ahora: T }));
    expect(contar(db, 'SELECT COUNT(*) AS n FROM pedidos')).toBe(EJEMPLOS.length);
  });

  it('los ids siguen el formato de los pedidos: P + fecha + EJEM + 1..9, A..', () => {
    expect(idDeEjemplo(FECHA, 0)).toBe('P261228-EJEM1');
    expect(idDeEjemplo(FECHA, 9)).toBe('P261228-EJEMA');
  });

  it('los precios son los de la lista (src/precios.ts), no inventados', () => {
    const cliente: Record<string, TipoCliente> = { hogar: 'normal', minimarket: 'mayorista', empresa: 'empresa' };
    for (const e of EJEMPLOS as Ejemplo[]) {
      const cotizado = cotizarPedido(
        e.lineas.map((l) => ({ tipo: l.tipo, cantidad: l.cantidad })),
        { tipo: cliente[e.tipoCliente] ?? 'normal' },
      );
      expect(
        e.lineas.map((l) => l.precioUnitario),
        e.nombre,
      ).toEqual(cotizado.lineas.map((l) => l.precioUnitario));
      expect(e.lineas.every((l) => l.subtotal === l.cantidad * l.precioUnitario)).toBe(true);
    }
  });

  it('la clave de cada punto es la misma que usa el mapa (src/identidad.ts)', () => {
    const db = crearBaseSqlite();
    correr(db, sqlParaCargar({ fecha: FECHA, ahora: T }));
    const claves = new Set((db.sql('SELECT clave FROM puntos') as Array<{ clave: string }>).map((f) => f.clave));
    for (const e of EJEMPLOS as Ejemplo[]) expect(claves.has(claveDeDireccion(e.direccion, e.comuna)), e.nombre).toBe(true);
  });

  it('no se cargan en un día que ya tiene pedidos reales: el repartidor los vería mezclados', async () => {
    const db = crearBaseSqlite();
    await new RepositorioD1(db, () => 1).guardarPedido(pedidoReal('P261228-AAAAA'), T);
    db.sql("UPDATE pedidos SET estado = 'Confirmado', fecha_confirmada = ?1 WHERE id = 'P261228-AAAAA'", FECHA);
    correr(db, sqlParaCargar({ fecha: FECHA, ahora: T }));
    expect(contar(db, "SELECT COUNT(*) AS n FROM pedidos WHERE id LIKE '%-EJEM%'")).toBe(0);
  });

  it('quitarlos borra todo lo que dejaron (entregas, cobros, avisos, ruta) y nada de lo real', async () => {
    const db = crearBaseSqlite();
    correr(db, sqlParaCargar({ fecha: FECHA, ahora: T }));
    // Un pedido real de otro día, en la misma dirección que un ejemplo: su punto se queda.
    const repositorio = new RepositorioD1(db, () => 1);
    const [compartida] = EJEMPLOS as [Ejemplo, ...Ejemplo[]];
    await repositorio.guardarPedido(
      { ...pedidoReal('P261229-AAAAA', compartida.direccion), comuna: compartida.comuna, fechaEntrega: '2026-12-29' },
      T,
    );
    // Lo que pasa en una demostración: entregas con cobro, un "No se pudo", la ruta publicada y un enlace de seguimiento.
    const entregas = new RepositorioEntregas(db);
    const opciones = { fecha: FECHA, quien: 'Repartidor: Prueba', ahora: T };
    const conEfectivo = db.sql("SELECT id FROM pedidos WHERE id LIKE '%-EJEM%' AND forma_pago = 'efectivo' LIMIT 1")[0] as { id: string };
    // El primero en efectivo es el minimarket (EJEM2); el "No se pudo" va en otro, Casa Rojas (EJEM1).
    const entregado = await entregas.entregar(
      conEfectivo.id,
      { vacios: 0, cobrado: true, observacion: 'Cliente nuevo: no tenía vacíos' },
      opciones,
    );
    expect(entregado.ok).toBe(true);
    expect((await entregas.noEntregado(idDeEjemplo(FECHA, 0), { motivo: 'no_estaba', detalle: '' }, opciones)).ok).toBe(true);
    db.sql("INSERT INTO viajes_publicados (pedido_id, fecha, viaje) SELECT id, ?1, 1 FROM pedidos WHERE id LIKE '%-EJEM%'", FECHA);
    db.sql('INSERT INTO rutas_publicadas (fecha, version, publicada_en) VALUES (?1, 1, ?2)', FECHA, T);
    db.sql(
      "INSERT INTO enlaces_seguimiento (token, pedido_id, creado_en) VALUES ('abcdefghijklmnopqrstuv', ?1, ?2)",
      idDeEjemplo(FECHA, 2),
      T,
    );
    expect(contar(db, 'SELECT COUNT(*) AS n FROM pagos')).toBeGreaterThan(0);
    expect(contar(db, 'SELECT COUNT(*) AS n FROM avisos')).toBeGreaterThan(0);

    correr(db, sqlParaQuitar());

    expect(contar(db, "SELECT COUNT(*) AS n FROM pedidos WHERE id LIKE '%-EJEM%'")).toBe(0);
    expect(contar(db, "SELECT COUNT(*) AS n FROM historial_pedidos WHERE pedido_id LIKE '%-EJEM%'")).toBe(0);
    expect(contar(db, 'SELECT COUNT(*) AS n FROM pagos')).toBe(0);
    expect(contar(db, 'SELECT COUNT(*) AS n FROM avisos')).toBe(0);
    expect(contar(db, 'SELECT COUNT(*) AS n FROM viajes_publicados')).toBe(0);
    expect(contar(db, 'SELECT COUNT(*) AS n FROM rutas_publicadas')).toBe(0);
    expect(contar(db, 'SELECT COUNT(*) AS n FROM enlaces_seguimiento')).toBe(0);
    // Lo real sigue: el pedido, su historial y el punto de su dirección.
    expect(contar(db, "SELECT COUNT(*) AS n FROM pedidos WHERE id = 'P261229-AAAAA'")).toBe(1);
    expect(contar(db, "SELECT COUNT(*) AS n FROM historial_pedidos WHERE pedido_id = 'P261229-AAAAA'")).toBeGreaterThan(0);
    expect(contar(db, 'SELECT COUNT(*) AS n FROM puntos')).toBe(1);
  });

  it('quitar no toca un pedido que se parece a un ejemplo pero tiene teléfono', async () => {
    const db = crearBaseSqlite();
    await new RepositorioD1(db, () => 1).guardarPedido(pedidoReal('P261228-EJEMZ'), T);
    db.sql("UPDATE pedidos SET confirmado_por = 'ejemplo' WHERE id = 'P261228-EJEMZ'");
    correr(db, sqlParaQuitar());
    expect(contar(db, "SELECT COUNT(*) AS n FROM pedidos WHERE id = 'P261228-EJEMZ'")).toBe(1);
  });
});
