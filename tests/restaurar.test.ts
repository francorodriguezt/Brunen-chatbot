import { describe, expect, it } from 'vitest';
// prettier-ignore
// @ts-expect-error: script de Node sin tipos (scripts/restaurar/nucleo.mjs)
import { clientesDelRespaldo, diasSinRepartoDelRespaldo, leerCsv, pagosDelRespaldo, pedidosFijosDelRespaldo, pedidosVigentes, rendicionesDelRespaldo, sentenciasDeClientes, sentenciasDeDiasSinReparto, sentenciasDePagos, sentenciasDePedidosFijos, sentenciasDeRendiciones, sqlDeRestauracion, tipoDeRespaldo } from '../scripts/restaurar/nucleo.mjs';
import { RepositorioCobros } from '../src/cobros';
import { RepositorioEntregas } from '../src/entregas';
import { RepositorioClientes } from '../src/fichas';
import type { PedidoARegistrar } from '../src/pedidos';
import { ENCABEZADO_PEDIDOS, RepositorioRespaldo, filaDePedido, type HojasDeRespaldo } from '../src/respaldo';
import { RepositorioD1 } from '../src/repositorio';
import { copiarTodo, crearBaseSqlite } from './ayudas';

const AHORA = Math.floor(new Date('2026-11-14T10:30:00-03:00').getTime() / 1000);

// Todo ficticio, con los casos difíciles: comillas, punto y coma, saltos de línea y algo que parece fórmula.
function pedido(id: string, cambios: Partial<PedidoARegistrar> = {}): PedidoARegistrar {
  return {
    idPedido: id,
    telefono: '56911111111',
    nombre: 'Ana Prueba',
    lineas: [{ tipo: '20L', cantidad: 3, precioUnitario: 3300, subtotal: 9900 }],
    fechaEntrega: '2026-11-14',
    estado: 'Confirmado' as PedidoARegistrar['estado'],
    comuna: 'Ñuñoa',
    direccion: 'Calle Falsa 123',
    notasRepartidor: '',
    envasesARetirar: 2,
    observaciones: '',
    ...cambios,
  };
}

const COLUMNAS = `id, creado_en, telefono, nombre, comuna, direccion, fecha_entrega, fecha_confirmada, estado, lineas, total, notas_repartidor,
  envases_a_retirar, observaciones, confirmado_por, actualizado_en, forma_pago, estado_pago, documento, numero_documento, tipo_cliente,
  entregado_en, vacios_retirados, cobrado_en_entrega, no_entregado_en, no_entregado_motivo`;

async function baseConPedidos() {
  const db = crearBaseSqlite();
  const r = new RepositorioD1(db, () => 1);
  await r.guardarPedido(
    pedido('P261114-AAAAA', { nombre: 'Ana "la del 3B"; Prueba', observaciones: 'Línea 1\nLínea 2', formaPago: 'efectivo' }),
    AHORA - 500,
  );
  await r.guardarPedido(
    pedido('P261114-BBBBB', {
      nombre: '=SUMA(1;2)',
      direccion: '-Pasaje, sin número',
      lineas: [{ tipo: '12L', cantidad: 1, precioUnitario: null, subtotal: null }],
    }),
    AHORA - 400,
  );
  await r.guardarPedido(pedido('P261114-CCCCC', { estado: 'Pendiente_Confirmacion' }), AHORA - 300);
  await new RepositorioEntregas(db).entregar(
    'P261114-AAAAA',
    { vacios: 1, cobrado: true },
    { fecha: '2026-11-14', quien: 'Repartidor: Prueba', ahora: AHORA - 100 },
  );
  return db;
}

/** Como lo exporta Google Sheets: separado por comas y con comillas donde hace falta. */
const csvDeSheets = (filas: Array<Array<string | number>>) =>
  filas.map((f) => f.map((v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v))).join(',')).join('\n');

/** Como lo arma el panel (panel/admin/modulos/respaldo.js, celdaDeExcel): punto y coma, BOM y apóstrofo ante lo que parece fórmula. */
const csvDelPanel = (filas: Array<Array<string | number>>) =>
  `﻿${filas
    .map((f) =>
      f
        .map((v) => {
          if (typeof v === 'number') return String(v);
          const t = /^[=+\-@]/.test(v) ? `'${v}` : v;
          return /[";\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
        })
        .join(';'),
    )
    .join('\r\n')}\r\n`;

function aplicar(db: ReturnType<typeof crearBaseSqlite>, sql: string) {
  for (const sentencia of sql.split(/(?<=WHERE excluded\.actualizado_en > pedidos\.actualizado_en;)\n?/).filter((s) => s.trim()))
    db.sql(sentencia);
}

describe('restaurar desde el respaldo (D66)', () => {
  it.each([
    ['la hoja de Google Sheets', csvDeSheets],
    ['el Excel del panel', csvDelPanel],
  ])('con %s, la base queda igual a la original', async (_nombre, aCsv) => {
    const original = await baseConPedidos();
    const filas = (await new RepositorioRespaldo(original).pagina('', 100)).map((p) => filaDePedido(p, AHORA));
    const { pedidos, descartadas } = pedidosVigentes(leerCsv(aCsv([[...ENCABEZADO_PEDIDOS], ...filas])));
    expect(descartadas).toEqual([]);
    expect(pedidos).toHaveLength(3);

    const nueva = crearBaseSqlite();
    aplicar(nueva, sqlDeRestauracion(pedidos));
    const leer = (db: ReturnType<typeof crearBaseSqlite>) => db.sql(`SELECT ${COLUMNAS} FROM pedidos ORDER BY id`);
    expect(leer(nueva)).toEqual(leer(original));
  });

  it('con varias versiones del mismo pedido, queda la más nueva; y un pedido más nuevo en la base no se pisa', async () => {
    const db = await baseConPedidos();
    const repo = new RepositorioRespaldo(db);
    const antes = (await repo.pagina('', 100)).map((p) => filaDePedido(p, AHORA));
    await new RepositorioD1(db, () => 1).cambiarEstado('P261114-CCCCC', 'Confirmado', 'operadora@brunen.test', AHORA + 50);
    const despues = (await repo.pagina('', 100)).map((p) => filaDePedido(p, AHORA + 60));
    const { pedidos } = pedidosVigentes(leerCsv(csvDeSheets([[...ENCABEZADO_PEDIDOS], ...despues, ...antes])));
    expect(pedidos.find((p: { id: string }) => p.id === 'P261114-CCCCC')?.estado).toBe('Confirmado');

    // La base tiene una versión más nueva que el respaldo viejo: restaurar el viejo no la cambia.
    const soloViejo = pedidosVigentes(leerCsv(csvDeSheets([[...ENCABEZADO_PEDIDOS], ...antes]))).pedidos;
    aplicar(db, sqlDeRestauracion(soloViejo));
    expect(db.sql("SELECT estado FROM pedidos WHERE id = 'P261114-CCCCC'")).toEqual([{ estado: 'Confirmado' }]);
  });

  it('descarta las filas que no sirven y avisa por qué, sin cortar el resto', () => {
    const fila = (cambios: Record<string, string | number>) => ENCABEZADO_PEDIDOS.map((c) => cambios[c] ?? '');
    const buena = {
      ID_Pedido: 'P261114-AAAAA',
      Estado: 'Confirmado',
      Fecha_Entrega: '2026-11-14',
      Lineas_JSON: '[]',
      Creado_Unix: 1,
      Actualizado_Unix: 2,
      Envases_A_Retirar: 0,
    };
    const { pedidos, descartadas } = pedidosVigentes(
      leerCsv(
        csvDeSheets([
          [...ENCABEZADO_PEDIDOS],
          fila(buena),
          fila({ ...buena, ID_Pedido: 'hola' }),
          fila({ ...buena, ID_Pedido: 'P261114-BBBBB', Estado: 'Perdido' }),
          fila({ ...buena, ID_Pedido: 'P261114-CCCCC', Lineas_JSON: '{roto' }),
          fila({ ...buena, ID_Pedido: 'P261114-DDDDD', Total: 'mil' }),
        ]),
      ),
    );
    expect(pedidos).toHaveLength(1);
    expect(descartadas.map((d: { motivo: string }) => d.motivo)).toEqual([
      'número de pedido no válido',
      'estado no válido',
      'Lineas_JSON no válido',
      'Total no es un número entero',
    ]);
  });

  it('un archivo que no es el respaldo se rechaza con un mensaje claro', () => {
    expect(() => pedidosVigentes(leerCsv('Nombre,Telefono\nAna,569'))).toThrow('le faltan columnas');
  });
});

/** Las hojas que escriben las copias completas (fichas, pagos y rendiciones), en memoria. */
async function copiasDe(db: ReturnType<typeof crearBaseSqlite>) {
  const hojas = new Map<string, Array<Array<string | number>>>();
  const destino: HojasDeRespaldo = {
    titulosDeHojas: async () => [...hojas.keys()],
    crearHoja: async (titulo) => void hojas.set(titulo, []),
    agregarFilas: async () => {},
    prepararHoja: async (titulo) => void (hojas.has(titulo) || hojas.set(titulo, [])),
    escribirRango: async (rango, filas) =>
      void hojas.set(
        rango.split('!')[0] as string,
        filas.map((f) => [...f]),
      ),
    limpiarRango: async () => {},
  };
  await copiarTodo(db, destino, AHORA);
  return (nombre: string) => leerCsv(csvDeSheets(hojas.get(nombre) ?? []));
}

const sentencias = (db: ReturnType<typeof crearBaseSqlite>, lista: string[]) => lista.forEach((s) => db.sql(s));

async function baseConCobros() {
  const db = await baseConPedidos();
  await new RepositorioClientes(db).vincularPendientes(AHORA - 50);
  db.sql(
    "UPDATE clientes SET precio_especial_20l = 3500, vacios_pendientes = 2, bloqueado = 1, credito = 1, recibe_desde = '09:00' RETURNING id",
  );
  const cobros = new RepositorioCobros(db);
  await cobros.registrar(
    'P261114-BBBBB',
    { monto: 1000, forma: 'transferencia', verificado: true, nota: "con 'comillas'; y punto y coma" },
    { quien: 'operadora@brunen.test', ahora: AHORA - 20, origen: 'panel' },
  );
  db.sql(
    "INSERT INTO rendiciones (fecha, efectivo_cobrado, bencina, entregado, nota, registrado_por, registrado_en) VALUES ('2026-11-14', 9900, 2000, 7900, 'ok', 'operadora@brunen.test', ?1) RETURNING fecha",
    AHORA - 10,
  );
  // D136: un pedido fijo de la primera ficha y dos días sin reparto, con un motivo que parece fórmula.
  db.sql(
    `INSERT INTO pedidos_fijos (id, cliente_id, telefono, lineas, cada_dias, proxima_fecha, activo, notas, creado_en, actualizado_en)
     VALUES (7, (SELECT MIN(id) FROM clientes), '56911111111', '[{"tipo":"20L","cantidad":10}]', 7, '2026-11-17', 1, 'Portería; "lunes"', ?1, ?1) RETURNING id`,
    AHORA - 5,
  );
  db.sql(
    "INSERT INTO dias_sin_reparto (fecha, motivo, creado_por, creado_en) VALUES ('2026-11-20', 'Mantención del furgón', 'operadora@brunen.test', ?1), ('2026-12-25', '=Navidad', 'operadora@brunen.test', ?1) RETURNING fecha",
    AHORA - 4,
  );
  return db;
}

const LEER = {
  fichas:
    'SELECT id, nombre, tipo_cliente, notas, precio_especial_20l, vacios_pendientes, bloqueado, credito, recibe_desde, actualizado_en FROM clientes ORDER BY id',
  telefonos: 'SELECT telefono, cliente_id FROM telefonos_cliente ORDER BY telefono',
  // La copia guarda la dirección vigente de cada cliente (las anteriores solo quedan en sus pedidos).
  direccionVigente:
    'SELECT cliente_id, clave, direccion, comuna FROM direcciones_cliente d WHERE d.id = (SELECT id FROM direcciones_cliente WHERE cliente_id = d.cliente_id ORDER BY ultimo_uso DESC, id DESC LIMIT 1) ORDER BY cliente_id',
  pagos:
    'SELECT pedido_id, monto, forma, origen, fecha, estado, nota, informado_por, informado_en, verificado_por, verificado_en FROM pagos ORDER BY informado_en, pedido_id',
  rendiciones: 'SELECT * FROM rendiciones ORDER BY fecha',
  sumas: 'SELECT id, monto_pagado, monto_verificado, estado_pago FROM pedidos ORDER BY id',
  fijos: 'SELECT * FROM pedidos_fijos ORDER BY id',
  dias: 'SELECT * FROM dias_sin_reparto ORDER BY fecha',
};

describe('restaurar fichas, pagos, rendiciones (D118), pedidos fijos y días sin reparto (D136)', () => {
  async function restaurarEn(nueva: ReturnType<typeof crearBaseSqlite>, original: ReturnType<typeof crearBaseSqlite>) {
    const hoja = await copiasDe(original);
    const pedidos = (await new RepositorioRespaldo(original).pagina('', 100)).map((p) => filaDePedido(p, AHORA));
    sentencias(nueva, sentenciasDeClientes(clientesDelRespaldo(hoja('RESPALDO_CLIENTES')).filas));
    aplicar(nueva, sqlDeRestauracion(pedidosVigentes(leerCsv(csvDeSheets([[...ENCABEZADO_PEDIDOS], ...pedidos]))).pedidos));
    sentencias(nueva, sentenciasDePagos(pagosDelRespaldo(hoja('RESPALDO_PAGOS')).filas));
    sentencias(nueva, sentenciasDeRendiciones(rendicionesDelRespaldo(hoja('RESPALDO_RENDICIONES')).filas));
    sentencias(nueva, sentenciasDeDiasSinReparto(diasSinRepartoDelRespaldo(hoja('RESPALDO_DIAS_SIN_REPARTO')).filas));
    sentencias(nueva, sentenciasDePedidosFijos(pedidosFijosDelRespaldo(hoja('RESPALDO_PEDIDOS_FIJOS')).filas));
  }

  it('en una base vacía vuelven las condiciones de cada cliente, sus teléfonos, los pagos, las rendiciones, los fijos y los días cerrados', async () => {
    const original = await baseConCobros();
    const nueva = crearBaseSqlite();
    await restaurarEn(nueva, original);
    expect(nueva.sql(LEER.fijos)).toHaveLength(1);
    expect(nueva.sql(LEER.dias)).toHaveLength(2);
    for (const [nombre, consulta] of Object.entries(LEER)) expect(nueva.sql(consulta), nombre).toEqual(original.sql(consulta));
  });

  it('aplicado dos veces, o sobre la base viva, no duplica nada', async () => {
    const original = await baseConCobros();
    const antes = Object.values(LEER).map((c) => original.sql(c));
    await restaurarEn(original, original);
    await restaurarEn(original, original);
    expect(Object.values(LEER).map((c) => original.sql(c))).toEqual(antes);
  });

  it('no le pone las condiciones de un cliente a otra ficha que tomó su número interno', async () => {
    const original = await baseConCobros();
    const otra = crearBaseSqlite();
    otra.sql("INSERT INTO clientes (id, nombre, creado_en, actualizado_en) VALUES (1, 'Otro Ficticio', 1, 1) RETURNING id");
    otra.sql("INSERT INTO telefonos_cliente (telefono, cliente_id, agregado_en) VALUES ('56999999999', 1, 1) RETURNING telefono");
    sentencias(otra, sentenciasDeClientes(clientesDelRespaldo((await copiasDe(original))('RESPALDO_CLIENTES')).filas));
    expect(otra.sql('SELECT nombre, bloqueado, precio_especial_20l FROM clientes WHERE id = 1')).toEqual([
      { nombre: 'Otro Ficticio', bloqueado: 0, precio_especial_20l: null },
    ]);
    expect(otra.sql('SELECT COUNT(*) AS n FROM telefonos_cliente WHERE cliente_id = 1')).toEqual([{ n: 1 }]);
  });

  it('un pedido fijo no se escribe sin su ficha, ni sobre el fijo que el cliente ya tiene en la base, ni pisa uno más nuevo', async () => {
    const original = await baseConCobros();
    const hoja = await copiasDe(original);
    const fijos = pedidosFijosDelRespaldo(hoja('RESPALDO_PEDIDOS_FIJOS')).filas;

    const sinFichas = crearBaseSqlite();
    sentencias(sinFichas, sentenciasDePedidosFijos(fijos));
    expect(sinFichas.sql(LEER.fijos)).toEqual([]);

    // En la base, el mismo cliente ya tiene otro fijo (otro número) o el mismo, cambiado después de la copia.
    const viva = await baseConCobros();
    viva.sql('UPDATE pedidos_fijos SET id = 8, cada_dias = 14 RETURNING id');
    sentencias(viva, sentenciasDePedidosFijos(fijos));
    expect(viva.sql('SELECT id, cada_dias FROM pedidos_fijos')).toEqual([{ id: 8, cada_dias: 14 }]);
    viva.sql('UPDATE pedidos_fijos SET id = 7, cada_dias = 21, actualizado_en = ?1 RETURNING id', AHORA + 100);
    sentencias(viva, sentenciasDePedidosFijos(fijos));
    expect(viva.sql('SELECT id, cada_dias FROM pedidos_fijos')).toEqual([{ id: 7, cada_dias: 21 }]);
  });

  it('un día sin reparto que ya está en la base no se cambia, y las filas que no sirven se descartan', async () => {
    const original = await baseConCobros();
    const hoja = await copiasDe(original);
    const viva = crearBaseSqlite();
    viva.sql(
      "INSERT INTO dias_sin_reparto (fecha, motivo, creado_por, creado_en) VALUES ('2026-11-20', 'Otro motivo', 'x@y.test', 1) RETURNING fecha",
    );
    sentencias(viva, sentenciasDeDiasSinReparto(diasSinRepartoDelRespaldo(hoja('RESPALDO_DIAS_SIN_REPARTO')).filas));
    expect((viva.sql(LEER.dias) as Array<Record<string, unknown>>).map((d) => [d.fecha, d.motivo])).toEqual([
      ['2026-11-20', 'Otro motivo'],
      ['2026-12-25', '=Navidad'],
    ]);

    const malas = diasSinRepartoDelRespaldo([
      ['Fecha', 'Motivo', 'Creado_Por', 'Creado', 'Creado_Unix'],
      ['mañana', 'x', 'y', '', '1'],
    ]);
    expect(malas.descartadas).toEqual([{ fila: 2, motivo: 'fecha no válida' }]);
    const fijoMalo = pedidosFijosDelRespaldo([
      [
        'Fijo_Id',
        'Cliente_Id',
        'Telefono',
        'Lineas_JSON',
        'Cada_Dias',
        'Proxima_Fecha',
        'Activo',
        'Notas',
        'Creado_Unix',
        'Actualizado_Unix',
      ],
      ['1', '1', '56911111111', '[{"tipo":"25L","cantidad":1}]', '7', '2026-11-17', '1', '', '1', '1'],
    ]);
    expect(fijoMalo.descartadas).toEqual([{ fila: 2, motivo: 'bidones no válidos' }]);
  });

  it('reconoce de qué hoja es cada archivo', async () => {
    const hoja = await copiasDe(await baseConCobros());
    expect(
      ['RESPALDO_CLIENTES', 'RESPALDO_PAGOS', 'RESPALDO_RENDICIONES', 'RESPALDO_PEDIDOS_FIJOS', 'RESPALDO_DIAS_SIN_REPARTO'].map((n) =>
        tipoDeRespaldo(hoja(n)[0]),
      ),
    ).toEqual(['clientes', 'pagos', 'rendiciones', 'fijos', 'dias']);
    expect(tipoDeRespaldo([...ENCABEZADO_PEDIDOS])).toBe('pedidos');
    expect(() => tipoDeRespaldo(['Nombre', 'Telefono'])).toThrow('le faltan columnas');
  });
});
