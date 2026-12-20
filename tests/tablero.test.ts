import { describe, expect, it } from 'vitest';
import { csvDeFinanzas, finanzasDe, periodoDe, tableroDelDia } from '../src/tablero';
import { crearBaseSqlite } from './ayudas';

type Base = ReturnType<typeof crearBaseSqlite>;

interface PedidoDePrueba {
  id: string;
  dia: string;
  estado?: string;
  lineas?: Array<{ tipo: string; cantidad: number }>;
  total?: number | null;
  telefono?: string;
  clienteId?: number | null;
  comuna?: string;
  formaPago?: string;
  estadoPago?: string;
  pagado?: number;
  verificado?: number;
  tipoCliente?: string;
  confirmadoPor?: string | null;
  noEntregado?: boolean;
  creadoEn?: number;
}

let contador = 0;
function pedido(db: Base, p: PedidoDePrueba): void {
  contador++;
  const lineas = p.lineas ?? [{ tipo: '20L', cantidad: 2 }];
  db.sql(
    `INSERT INTO pedidos (id, creado_en, telefono, nombre, comuna, direccion, fecha_entrega, fecha_confirmada, estado, lineas, total,
       actualizado_en, forma_pago, estado_pago, tipo_cliente, cliente_id, monto_pagado, monto_verificado, confirmado_por, no_entregado_en)
     VALUES (?1, ?2, ?3, 'Cliente de prueba', ?4, 'Calle Falsa 123', ?5, ?5, ?6, ?7, ?8, ?2, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16)`,
    p.id,
    p.creadoEn ?? 1_790_000_000 + contador,
    p.telefono ?? `5699000${String(contador).padStart(4, '0')}`,
    p.comuna ?? 'Ñuñoa',
    p.dia,
    p.estado ?? 'Entregado',
    JSON.stringify(lineas),
    p.total === undefined ? 6600 : p.total,
    p.formaPago ?? 'transferencia',
    p.estadoPago ?? 'pendiente',
    p.tipoCliente ?? 'hogar',
    p.clienteId ?? null,
    p.pagado ?? 0,
    p.verificado ?? 0,
    p.confirmadoPor === undefined ? 'operadora@brunen.test' : p.confirmadoPor,
    p.noEntregado ? 1_790_000_500 : null,
  );
}

describe('periodoDe', () => {
  const hoy = '2026-12-20';
  it('los últimos 7 y 30 días terminan hoy y se agrupan por día', () => {
    expect(periodoDe('7d', hoy)).toEqual({ nombre: '7d', desde: '2026-12-14', hasta: hoy, agrupar: 'dia' });
    expect(periodoDe('30d', hoy)).toEqual({ nombre: '30d', desde: '2026-11-21', hasta: hoy, agrupar: 'dia' });
  });
  it('este mes, el mes pasado y el año', () => {
    expect(periodoDe('mes', hoy)).toEqual({ nombre: 'mes', desde: '2026-12-01', hasta: hoy, agrupar: 'dia' });
    expect(periodoDe('mes-anterior', hoy)).toEqual({ nombre: 'mes-anterior', desde: '2026-11-01', hasta: '2026-11-30', agrupar: 'dia' });
    expect(periodoDe('mes-anterior', '2026-01-15')).toMatchObject({ desde: '2025-12-01', hasta: '2025-12-31' });
    expect(periodoDe('anio', hoy)).toEqual({ nombre: 'anio', desde: '2026-01-01', hasta: hoy, agrupar: 'mes' });
  });
  it('un período que no existe es null', () => {
    expect(periodoDe('siempre', hoy)).toBeNull();
    expect(periodoDe('', hoy)).toBeNull();
  });
});

describe('tableroDelDia', () => {
  const hoy = '2026-12-21';

  function baseConElDia(): Base {
    const db = crearBaseSqlite();
    pedido(db, { id: 'A', dia: hoy, estado: 'Pendiente_Confirmacion', lineas: [{ tipo: '20L', cantidad: 3 }], total: 9900 });
    pedido(db, { id: 'B', dia: hoy, estado: 'Confirmado', lineas: [{ tipo: '12L', cantidad: 2 }], total: 4800 });
    pedido(db, {
      id: 'C',
      dia: hoy,
      estado: 'En_Ruta',
      lineas: [
        { tipo: '20L', cantidad: 1 },
        { tipo: '10L', cantidad: 2 },
      ],
      total: 8900,
    });
    pedido(db, { id: 'D', dia: hoy, estado: 'Entregado', lineas: [{ tipo: '20L', cantidad: 4 }], total: 11000, estadoPago: 'pagado' });
    pedido(db, {
      id: 'E',
      dia: hoy,
      estado: 'Entregado',
      lineas: [{ tipo: '20L', cantidad: 2 }],
      total: 6600,
      estadoPago: 'abonado',
      pagado: 3000,
    });
    pedido(db, { id: 'F', dia: hoy, estado: 'Confirmado', noEntregado: true, lineas: [{ tipo: '20L', cantidad: 1 }], total: 4500 });
    pedido(db, { id: 'G', dia: hoy, estado: 'Cancelado', lineas: [{ tipo: '20L', cantidad: 9 }], total: 24750 });
    pedido(db, { id: 'H', dia: '2026-12-14', estado: 'Entregado', lineas: [{ tipo: '20L', cantidad: 5 }], total: 13750 });
    pedido(db, { id: 'I', dia: '2026-12-19', estado: 'Entregado', lineas: [{ tipo: '12L', cantidad: 1 }], total: 2500 });
    return db;
  }

  it('cuenta los pedidos de hoy por estado, sin los cancelados', async () => {
    const t = await tableroDelDia(baseConElDia(), hoy);
    expect(t.fecha).toBe(hoy);
    expect(t.pedidos).toEqual({ total: 6, porConfirmar: 1, confirmados: 1, enRuta: 1, entregados: 2, noEntregados: 1 });
  });

  it('suma los bidones de hoy por tamaño y los ya entregados', async () => {
    const t = await tableroDelDia(baseConElDia(), hoy);
    expect(t.bidones).toEqual({ '20L': 11, '12L': 2, '10L': 2, total: 15 });
    expect(t.entregados).toEqual({ '20L': 6, '12L': 0, '10L': 0, total: 6 });
  });

  it('lo vendido hoy son los entregados; lo cobrado cuenta el total de los pagados y el abono de los demás', async () => {
    const t = await tableroDelDia(baseConElDia(), hoy);
    expect(t.dinero).toEqual({ vendido: 17600, cobrado: 14000, sinPrecio: 0 });
  });

  it('compara con el mismo día de la semana pasada', async () => {
    const t = await tableroDelDia(baseConElDia(), hoy);
    expect(t.semanaPasada).toEqual({ fecha: '2026-12-14', pedidos: 1, bidones: 5 });
  });

  it('trae los bidones entregados y lo vendido de los últimos 14 días, uno por día', async () => {
    const t = await tableroDelDia(baseConElDia(), hoy);
    expect(t.dias).toHaveLength(14);
    expect(t.dias[0]?.fecha).toBe('2026-12-08');
    expect(t.dias[13]).toEqual({ fecha: hoy, bidones: 6, vendido: 17600 });
    expect(t.dias.find((d) => d.fecha === '2026-12-14')).toEqual({ fecha: '2026-12-14', bidones: 5, vendido: 13750 });
    expect(t.dias.find((d) => d.fecha === '2026-12-10')).toEqual({ fecha: '2026-12-10', bidones: 0, vendido: 0 });
  });

  it('un pedido sin precio no suma pesos, pero se cuenta para avisarlo', async () => {
    const db = crearBaseSqlite();
    pedido(db, { id: 'X', dia: hoy, estado: 'Entregado', total: null });
    const t = await tableroDelDia(db, hoy);
    expect(t.dinero).toEqual({ vendido: 0, cobrado: 0, sinPrecio: 1 });
    expect(t.entregados.total).toBe(2);
  });

  it('una línea dañada no rompe la cuenta', async () => {
    const db = crearBaseSqlite();
    pedido(db, { id: 'Z', dia: hoy, estado: 'Entregado' });
    db.sql("UPDATE pedidos SET lineas = 'no es json' WHERE id = 'Z'");
    pedido(db, { id: 'Y', dia: hoy, estado: 'Entregado', lineas: [{ tipo: '20L', cantidad: 3 }] });
    const t = await tableroDelDia(db, hoy);
    expect(t.pedidos.entregados).toBe(2);
    expect(t.entregados.total).toBe(3);
  });
});

describe('finanzasDe', () => {
  const periodo = { nombre: 'mes', desde: '2026-12-01', hasta: '2026-12-20', agrupar: 'dia' } as const;

  function baseDelMes(): Base {
    const db = crearBaseSqlite();
    // Del período: tres entregados (uno pagado del Excel, uno abonado, uno informado), uno sin precio y uno sin entregar.
    pedido(db, {
      id: 'M1',
      dia: '2026-12-02',
      telefono: '56911110001',
      lineas: [{ tipo: '20L', cantidad: 4 }],
      total: 11000,
      estadoPago: 'pagado',
      formaPago: 'efectivo',
      tipoCliente: 'minimarket',
      comuna: 'Macul',
      confirmadoPor: 'Excel histórico',
    });
    pedido(db, {
      id: 'M2',
      dia: '2026-12-10',
      telefono: '56911110002',
      lineas: [
        { tipo: '20L', cantidad: 2 },
        { tipo: '12L', cantidad: 1 },
      ],
      total: 9100,
      estadoPago: 'abonado',
      pagado: 4000,
      verificado: 4000,
      formaPago: 'transferencia',
      confirmadoPor: 'bot',
    });
    pedido(db, {
      id: 'M3',
      dia: '2026-12-10',
      telefono: '56911110001',
      lineas: [{ tipo: '10L', cantidad: 3 }],
      total: 6600,
      estadoPago: 'informado',
      pagado: 6600,
      formaPago: 'transferencia',
      tipoCliente: 'minimarket',
      comuna: 'Macul',
    });
    pedido(db, { id: 'M4', dia: '2026-12-15', telefono: '56911110003', total: null, lineas: [{ tipo: '20L', cantidad: 1 }] });
    pedido(db, { id: 'M5', dia: '2026-12-18', estado: 'Confirmado', total: 4500 });
    // Fuera del período: no cuentan en las cifras, sí para saber quién es cliente nuevo y para la deuda total.
    pedido(db, { id: 'V1', dia: '2026-11-20', telefono: '56911110002', total: 4500 });
    pedido(db, { id: 'V2', dia: '2026-12-21', telefono: '56911110004', total: 4500 });
    db.sql(
      "INSERT INTO rendiciones (fecha, efectivo_cobrado, bencina, entregado, registrado_por, registrado_en) VALUES ('2026-12-02', 11000, 3000, 8000, 'operadora@brunen.test', 1)",
    );
    db.sql(
      "INSERT INTO rendiciones (fecha, efectivo_cobrado, bencina, entregado, registrado_por, registrado_en) VALUES ('2026-11-28', 9000, 1000, 8000, 'operadora@brunen.test', 1)",
    );
    return db;
  }

  it('separa lo vendido, lo cobrado, lo verificado y lo que falta cobrar', async () => {
    const f = await finanzasDe(baseDelMes(), periodo);
    // Vendido: 11.000 + 9.100 + 6.600. Cobrado: 11.000 (pagado) + 4.000 + 6.600. Verificado: 11.000 + 4.000 + 0.
    expect(f.dinero).toEqual({ vendido: 26700, cobrado: 21600, verificado: 15000, porCobrar: 5100, sinPrecio: 1 });
    expect(f.pedidos).toBe(4);
    expect(f.bidones).toEqual({ '20L': 7, '12L': 1, '10L': 3, total: 11 });
  });

  it('agrupa lo vendido por forma de pago, por tipo de cliente y por comuna', async () => {
    const f = await finanzasDe(baseDelMes(), periodo);
    expect(f.porFormaDePago).toEqual([
      { clave: 'transferencia', pedidos: 3, vendido: 15700, bidones: 7 },
      { clave: 'efectivo', pedidos: 1, vendido: 11000, bidones: 4 },
    ]);
    expect(f.porTipoDeCliente).toEqual([
      { clave: 'minimarket', pedidos: 2, vendido: 17600, bidones: 7 },
      { clave: 'hogar', pedidos: 2, vendido: 9100, bidones: 4 },
    ]);
    expect(f.porComuna[0]).toEqual({ clave: 'Macul', pedidos: 2, vendido: 17600, bidones: 7 });
  });

  it('cuenta los clientes activos y los nuevos del período', async () => {
    const f = await finanzasDe(baseDelMes(), periodo);
    // Activos: 56911110001, 56911110002 y 56911110003. Nuevos: 0001 y 0003 (0002 ya había pedido en noviembre).
    expect(f.clientes).toEqual({ activos: 3, nuevos: 2 });
  });

  it('dice quién confirmó los pedidos entregados', async () => {
    const f = await finanzasDe(baseDelMes(), periodo);
    expect(f.confirmacion).toEqual({ bot: 1, personas: 2, historial: 1 });
  });

  it('trae la caja de las rendiciones del período: efectivo, bencina y lo entregado', async () => {
    const f = await finanzasDe(baseDelMes(), periodo);
    expect(f.caja).toEqual({ dias: 1, efectivo: 11000, bencina: 3000, entregado: 8000 });
  });

  it('arma la serie día por día, con los días sin ventas en cero', async () => {
    const f = await finanzasDe(baseDelMes(), periodo);
    expect(f.serie).toHaveLength(20);
    expect(f.serie.find((s) => s.clave === '2026-12-10')).toEqual({ clave: '2026-12-10', vendido: 15700, cobrado: 10600, bidones: 6 });
    expect(f.serie.find((s) => s.clave === '2026-12-03')).toEqual({ clave: '2026-12-03', vendido: 0, cobrado: 0, bidones: 0 });
  });

  it('en el año agrupa por mes', async () => {
    const f = await finanzasDe(baseDelMes(), { nombre: 'anio', desde: '2026-01-01', hasta: '2026-12-31', agrupar: 'mes' });
    expect(f.serie).toHaveLength(12);
    expect(f.serie.find((s) => s.clave === '2026-11')).toEqual({ clave: '2026-11', vendido: 4500, cobrado: 0, bidones: 2 });
    expect(f.serie.find((s) => s.clave === '2026-12')?.vendido).toBe(26700 + 4500);
  });

  it('la deuda de los clientes es la de siempre, no solo la del período (la misma cuenta que Cobros)', async () => {
    const f = await finanzasDe(baseDelMes(), periodo);
    // Fuera del período: V1 y V2 deben 4.500 cada uno. Del período: M2 debe 5.100 (M3 está informado completo).
    expect(f.deudaDeClientes).toBe(5100 + 4500 + 4500);
  });

  it('un período sin nada devuelve ceros, no errores', async () => {
    const f = await finanzasDe(crearBaseSqlite(), periodo);
    expect(f.dinero).toEqual({ vendido: 0, cobrado: 0, verificado: 0, porCobrar: 0, sinPrecio: 0 });
    expect(f.porFormaDePago).toEqual([]);
    expect(f.caja).toEqual({ dias: 0, efectivo: 0, bencina: 0, entregado: 0 });
  });
});

describe('csvDeFinanzas', () => {
  it('trae un resumen y la serie, separados por punto y coma para Excel', async () => {
    const db = crearBaseSqlite();
    pedido(db, { id: 'C1', dia: '2026-12-02', total: 6600, estadoPago: 'pagado', comuna: 'La Reina; Alta' });
    const f = await finanzasDe(db, { nombre: 'mes', desde: '2026-12-01', hasta: '2026-12-03', agrupar: 'dia' });
    const csv = csvDeFinanzas(f);
    expect(csv.startsWith('\ufeff')).toBe(true);
    expect(csv).toContain('Vendido (entregado);6600');
    expect(csv).toContain('Cobrado;6600');
    expect(csv).toContain('2026-12-02;6600;6600;2');
    expect(csv).toContain('"La Reina; Alta";1;6600;2');
  });
});

describe('rutas del tablero', () => {
  // 2026-12-21 12:00 en Santiago (UTC-3).
  const ahoraSegundos = Date.parse('2026-12-21T15:00:00Z') / 1000;
  const pedir = async (ruta: string, db = crearBaseSqlite(), metodo = 'GET') => {
    const { manejarTablero } = await import('../src/panel/tablero-api');
    const url = new URL(`http://localhost${ruta}`);
    return manejarTablero(new Request(url, { method: metodo }), url, { db, ahoraSegundos });
  };

  it('GET /api/tablero usa el día de hoy en Santiago si no se pide otro', async () => {
    const db = crearBaseSqlite();
    pedido(db, { id: 'R1', dia: '2026-12-21', estado: 'Confirmado' });
    const r = await pedir('/api/tablero', db);
    expect(r?.status).toBe(200);
    const cuerpo = (await r?.json()) as { fecha: string; pedidos: { confirmados: number } };
    expect(cuerpo.fecha).toBe('2026-12-21');
    expect(cuerpo.pedidos.confirmados).toBe(1);
  });

  it('GET /api/tablero con una fecha mala responde 400', async () => {
    expect((await pedir('/api/tablero?fecha=ayer'))?.status).toBe(400);
    expect((await pedir('/api/tablero?fecha=2026-13-40'))?.status).toBe(400);
  });

  it('GET /api/finanzas usa este mes por defecto y acepta los otros períodos', async () => {
    const r = await pedir('/api/finanzas');
    expect(r?.status).toBe(200);
    expect(((await r?.json()) as { periodo: { desde: string } }).periodo.desde).toBe('2026-12-01');
    const anio = (await (await pedir('/api/finanzas?periodo=anio'))?.json()) as { periodo: { agrupar: string } };
    expect(anio.periodo.agrupar).toBe('mes');
    expect((await pedir('/api/finanzas?periodo=siempre'))?.status).toBe(400);
  });

  it('GET /api/finanzas.csv descarga el archivo del período', async () => {
    const r = await pedir('/api/finanzas.csv?periodo=7d');
    expect(r?.status).toBe(200);
    expect(r?.headers.get('content-type')).toContain('text/csv');
    expect(r?.headers.get('content-disposition')).toContain('finanzas-2026-12-15-a-2026-12-21.csv');
  });

  it('las demás rutas y métodos siguen su camino', async () => {
    expect(await pedir('/api/pedidos')).toBeNull();
    expect(await pedir('/api/tablero', crearBaseSqlite(), 'POST')).toBeNull();
  });
});
