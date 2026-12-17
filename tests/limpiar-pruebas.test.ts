import { describe, expect, it } from 'vitest';
import { anotarLatido, type ModoDelBot } from '../src/latido';
import { RepositorioD1 } from '../src/repositorio';
// @ts-expect-error: script de Node sin tipos (scripts/limpiar/nucleo.mjs)
import { FICHAS, SE_BORRA, sqlDeLimpieza, tablasDesconocidas } from '../scripts/limpiar/nucleo.mjs';
import { crearBaseSqlite } from './ayudas';

// Limpieza de los datos de prueba antes de abrir (D162). Datos ficticios.
const T = 1_797_430_000;

async function conDatos(modo: ModoDelBot | null) {
  const db = crearBaseSqlite();
  if (modo) await anotarLatido(db, { modo, numeros: modo === 'todos' ? null : 2, encendido: true }, new Date(T * 1000));
  await new RepositorioD1(db, () => 1).guardarPedido(
    {
      idPedido: 'P261216-AAAAA',
      telefono: '56900000001',
      nombre: 'Ana Prueba',
      lineas: [{ tipo: '20L', cantidad: 2, precioUnitario: 3300, subtotal: 6600 }],
      fechaEntrega: '2026-12-17',
      estado: 'Pendiente_Confirmacion',
      comuna: 'Ñuñoa',
      direccion: 'Calle Falsa 123',
      notasRepartidor: '',
      envasesARetirar: 0,
      observaciones: '',
    },
    T,
  );
  db.sql(`INSERT INTO clientes (nombre, creado_en, actualizado_en) VALUES ('Ana Prueba', ${T}, ${T})`);
  db.sql(`INSERT INTO mensajes_procesados (wamid, recibido_en) VALUES ('wamid.1', ${T})`);
  const cuantos = async (tabla: string) =>
    Number(((await db.prepare(`SELECT COUNT(*) AS n FROM ${tabla}`).bind().run()).results?.[0] as { n: number }).n);
  // La base de las pruebas ejecuta una sentencia por llamada.
  const limpiar = (opciones?: { fichas: boolean }) => {
    const sentencias = (sqlDeLimpieza(opciones) as string).split('\n').filter((linea) => linea.endsWith(';'));
    for (const sentencia of sentencias) db.sql(sentencia);
    return sentencias.length;
  };
  return { db, cuantos, limpiar };
}

describe('limpiar los datos de prueba', () => {
  it('borra los pedidos y conserva las fichas, salvo que se pidan', async () => {
    const { cuantos, limpiar } = await conDatos('lista');
    expect(limpiar()).toBe(SE_BORRA.length);
    for (const tabla of SE_BORRA) expect(await cuantos(tabla), tabla).toBe(0);
    expect(await cuantos('clientes')).toBe(1);
    expect(await cuantos('mensajes_procesados')).toBe(1);
    expect(await cuantos('estado_sistema')).toBe(1);

    expect(limpiar({ fichas: true })).toBe(SE_BORRA.length + FICHAS.length);
    for (const tabla of FICHAS) expect(await cuantos(tabla), tabla).toBe(0);
  });

  it.each(['todos', 'copiloto', null] as const)('con el bot en modo %s no borra nada', async (modo) => {
    const { cuantos, limpiar } = await conDatos(modo);
    limpiar({ fichas: true });
    expect(await cuantos('pedidos')).toBe(1);
    expect(await cuantos('clientes')).toBe(1);
  });

  it('con el historial real ya cargado no borra nada, aunque el bot siga en modo de prueba (D168)', async () => {
    const { db, cuantos, limpiar } = await conDatos('lista');
    db.sql(
      `INSERT INTO pedidos (id, creado_en, telefono, fecha_entrega, lineas, estado, actualizado_en) VALUES ('H260105-AAAAA', ${T}, '', '2026-01-05', '[]', 'Entregado', ${T})`,
    );
    limpiar({ fichas: true });
    expect(await cuantos('pedidos')).toBe(2);
    expect(await cuantos('clientes')).toBe(1);
  });

  it('conoce todas las tablas: una tabla nueva obliga a decidir si se borra o se conserva', async () => {
    const { db } = await conDatos(null);
    const r = await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").bind().run();
    expect(tablasDesconocidas((r.results as Array<{ name: string }>).map((f) => f.name))).toEqual([]);
  });
});
