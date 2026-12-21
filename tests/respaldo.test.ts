import { describe, expect, it } from 'vitest';
import type { PedidoARegistrar } from '../src/pedidos';
import { RepositorioD1 } from '../src/repositorio';
import { RepositorioClientes } from '../src/fichas';
import {
  ENCABEZADO_CLIENTES,
  ENCABEZADO_DIAS_SIN_REPARTO,
  ENCABEZADO_PAGOS,
  ENCABEZADO_PEDIDOS,
  ENCABEZADO_PEDIDOS_FIJOS,
  ENCABEZADO_RENDICIONES,
  FILAS_DE_COPIA,
  FILAS_DE_COPIA_CHICA,
  FILAS_POR_VUELTA,
  HOJA_CLIENTES,
  HOJA_DIAS_SIN_REPARTO,
  HOJA_PAGOS,
  HOJA_PEDIDOS,
  HOJA_PEDIDOS_FIJOS,
  HOJA_RENDICIONES,
  PEDIDOS_POR_VUELTA,
  RepositorioRespaldo,
  bidonesEnTexto,
  copiarTanda,
  copiasAtrasadas,
  fechaHoraLegible,
  respaldarPedidos,
  respaldoAtrasado,
  type HojasDeRespaldo,
} from '../src/respaldo';
import { fechaHoraLocal } from '../src/despacho';
import { copiarTodo, crearBaseSqlite } from './ayudas';

const AHORA = Math.floor(new Date('2026-11-14T10:30:00-03:00').getTime() / 1000);

// Todo ficticio.
function pedido(id: string, cambios: Partial<PedidoARegistrar> = {}): PedidoARegistrar {
  return {
    idPedido: id,
    telefono: '56911111111',
    nombre: 'Ana Prueba',
    lineas: [{ tipo: '20L', cantidad: 3, precioUnitario: 3300, subtotal: 9900 }],
    fechaEntrega: '2026-11-16',
    estado: 'Pendiente_Confirmacion',
    comuna: 'Ñuñoa',
    direccion: 'Calle Falsa 123',
    notasRepartidor: '',
    envasesARetirar: 0,
    observaciones: '',
    ...cambios,
  };
}

/** Una planilla en memoria: guarda lo que se escribe en cada hoja. */
function planillaFalsa(opciones: { fallar?: boolean } = {}) {
  const hojas = new Map<string, Array<Array<string | number>>>([['CLIENTES', []]]);
  const llamadas: string[] = [];
  const revisar = () => {
    if (opciones.fallar) throw new Error('Google Sheets respondió 503');
  };
  const destino: HojasDeRespaldo = {
    async titulosDeHojas() {
      revisar();
      return [...hojas.keys()];
    },
    async crearHoja(titulo) {
      revisar();
      llamadas.push(`crear ${titulo}`);
      hojas.set(titulo, []);
    },
    async agregarFilas(hoja, filas) {
      revisar();
      llamadas.push(`agregar ${hoja} ${filas.length}`);
      hojas.get(hoja)?.push(...filas.map((f) => [...f]));
    },
    async prepararHoja(titulo, filas) {
      revisar();
      llamadas.push(`preparar ${titulo} ${filas}`);
      if (!hojas.has(titulo)) hojas.set(titulo, []);
    },
    async escribirRango(rango, filas) {
      revisar();
      llamadas.push(`escribir ${rango} ${filas.length}`);
      const [nombre, celda] = rango.split('!') as [string, string];
      const desde = Number(/A(\d+)/.exec(celda)?.[1] ?? 1) - 1;
      const hoja = hojas.get(nombre) as Array<Array<string | number>>;
      filas.forEach((f, i) => (hoja[desde + i] = [...f]));
    },
    async limpiarRango(rango) {
      revisar();
      llamadas.push(`limpiar ${rango}`);
      const [nombre, celdas] = rango.split('!') as [string, string];
      const desde = Number(/A(\d+)/.exec(celdas)?.[1] ?? 1) - 1;
      hojas.get(nombre)?.splice(desde);
    },
  };
  return { destino, hojas, llamadas };
}

describe('respaldo de pedidos en Google Sheets (D66)', () => {
  it('la primera vez crea la hoja con su encabezado y copia todos los pedidos; después, solo los que cambiaron', async () => {
    const db = crearBaseSqlite();
    const r = new RepositorioD1(db, () => 1);
    await r.guardarPedido(pedido('P261114-AAAAA'), AHORA - 300);
    await r.guardarPedido(pedido('P261114-BBBBB', { nombre: '=HIPERVINCULO("x")', formaPago: 'efectivo' }), AHORA - 200);
    const { destino, hojas, llamadas } = planillaFalsa();

    expect(await respaldarPedidos(db, destino, AHORA)).toBe(2);
    const hoja = hojas.get(HOJA_PEDIDOS) as Array<Array<string | number>>;
    expect(hoja[0]).toEqual([...ENCABEZADO_PEDIDOS]);
    expect(hoja).toHaveLength(3);
    const fila = Object.fromEntries(ENCABEZADO_PEDIDOS.map((c, i) => [c, hoja[2]?.[i]]));
    expect(fila).toMatchObject({
      ID_Pedido: 'P261114-BBBBB',
      Nombre: '=HIPERVINCULO("x")',
      Telefono: '56911111111',
      Bidones: '3 × 20 L',
      Total: 9900,
      Forma_Pago: 'efectivo',
      Estado: 'Pendiente_Confirmacion',
    });
    expect(JSON.parse(String(fila.Lineas_JSON))).toEqual([{ tipo: '20L', cantidad: 3, precioUnitario: 3300, subtotal: 9900 }]);

    // Nada cambió: no se escribe nada.
    expect(await respaldarPedidos(db, destino, AHORA + 60)).toBe(0);
    // Cambia uno: se agrega su nuevo estado al final, sin tocar las filas anteriores.
    await r.cambiarEstado('P261114-AAAAA', 'Confirmado', 'operadora@brunen.test', AHORA + 100);
    expect(await respaldarPedidos(db, destino, AHORA + 1800)).toBe(1);
    expect(hojas.get(HOJA_PEDIDOS)).toHaveLength(4);
    expect(hojas.get(HOJA_PEDIDOS)?.[3]?.[1]).toBe('P261114-AAAAA');
    expect(llamadas.filter((l) => l.startsWith('crear'))).toEqual([`crear ${HOJA_PEDIDOS}`]);
  });

  it('copia de a tandas: lo que no alcanzó queda para la vuelta siguiente', async () => {
    const db = crearBaseSqlite();
    const r = new RepositorioD1(db, () => 1);
    for (let i = 0; i < PEDIDOS_POR_VUELTA + 3; i++) await r.guardarPedido(pedido(`P261114-${String(i).padStart(5, '0')}`), AHORA - 1000);
    const { destino } = planillaFalsa();
    expect(await respaldarPedidos(db, destino, AHORA)).toBe(PEDIDOS_POR_VUELTA);
    expect(await respaldarPedidos(db, destino, AHORA + 1800)).toBe(3);
    expect(await respaldarPedidos(db, destino, AHORA + 3600)).toBe(0);
  });

  it('si Google falla no avanza: la vuelta siguiente copia lo mismo, y pasado un día la revisión avisa', async () => {
    const db = crearBaseSqlite();
    await new RepositorioD1(db, () => 1).guardarPedido(pedido('P261114-AAAAA'), AHORA - 300);
    await expect(respaldarPedidos(db, planillaFalsa({ fallar: true }).destino, AHORA)).rejects.toThrow('503');
    const atraso = await respaldoAtrasado(db, AHORA + 60);
    expect(atraso?.error).toContain('503');
    const { destino } = planillaFalsa();
    expect(await respaldarPedidos(db, destino, AHORA + 1800)).toBe(1);
    expect(await respaldoAtrasado(db, AHORA + 1900)).toBeNull();
  });

  it('no avisa de atraso si no hay nada pendiente, ni antes de la primera vuelta', async () => {
    const db = crearBaseSqlite();
    expect(await respaldoAtrasado(db, AHORA)).toBeNull();
    await new RepositorioD1(db, () => 1).guardarPedido(pedido('P261114-AAAAA'), AHORA - 300);
    expect(await respaldoAtrasado(db, AHORA)).toBeNull(); // recién publicado: todavía no corrió
    await respaldarPedidos(db, planillaFalsa().destino, AHORA);
    await new RepositorioD1(db, () => 1).guardarPedido(pedido('P261115-BBBBB'), AHORA + 100);
    expect(await respaldoAtrasado(db, AHORA + 3600)).toBeNull(); // pendiente, pero hace menos de un día
    expect((await respaldoAtrasado(db, AHORA + 27 * 3600))?.segundos).toBe(27 * 3600);
  });
});

describe('respaldo de las fichas de clientes', () => {
  it('escribe una copia completa y borra lo que sobra de la copia anterior', async () => {
    const db = crearBaseSqlite();
    const r = new RepositorioD1(db, () => 1);
    await r.guardarPedido(pedido('P261114-AAAAA'), AHORA - 300);
    await r.guardarPedido(
      pedido('P261114-BBBBB', { telefono: '56922222222', nombre: 'Luis Ficticio', direccion: 'Pasaje Uno 9', comuna: 'Macul' }),
      AHORA - 200,
    );
    await new RepositorioClientes(db).vincularPendientes(AHORA);
    const { destino, hojas } = planillaFalsa();
    hojas.set(
      HOJA_CLIENTES,
      Array.from({ length: 10 }, () => ['viejo']),
    );

    expect(await copiarTodo(db, destino, AHORA)).toMatchObject({ [HOJA_CLIENTES]: 2 });
    const hoja = hojas.get(HOJA_CLIENTES) as Array<Array<string | number>>;
    expect(hoja).toHaveLength(3);
    expect(hoja[0]).toEqual([...ENCABEZADO_CLIENTES]);
    expect(hoja.slice(1).map((f) => [f[1], f[3], f[4], f[5]])).toEqual([
      ['Ana Prueba', '56911111111', 'Calle Falsa 123', 'Ñuñoa'],
      ['Luis Ficticio', '56922222222', 'Pasaje Uno 9', 'Macul'],
    ]);
  });
});

describe('respaldo de cobros, rendiciones y condiciones (D118)', () => {
  const filaPorNombre = (hoja: Array<Array<string | number>>, n: number) =>
    Object.fromEntries((hoja[0] as string[]).map((c, i) => [c, hoja[n]?.[i]]));

  it('la copia de las fichas lleva el precio especial, los vacíos que debe, el bloqueo y el crédito', async () => {
    const db = crearBaseSqlite();
    await new RepositorioD1(db, () => 1).guardarPedido(pedido('P261114-AAAAA'), AHORA - 300);
    await new RepositorioClientes(db).vincularPendientes(AHORA);
    db.sql(
      "UPDATE clientes SET precio_especial_20l = 3500, vacios_pendientes = 2, bloqueado = 1, credito = 1, recibe_hasta = '13:00' RETURNING id",
    );
    const { destino, hojas } = planillaFalsa();
    await copiarTodo(db, destino, AHORA);
    const fila = filaPorNombre(hojas.get(HOJA_CLIENTES) as Array<Array<string | number>>, 1);
    expect(fila).toMatchObject({
      Precio_Especial_20L: 3500,
      Vacios_Pendientes: 2,
      Bloqueado: 1,
      Credito: 1,
      Recibe_Desde: '',
      Recibe_Hasta: '13:00',
    });
  });

  it('copia los pagos y las rendiciones completos, en hojas con espacio para años', async () => {
    const db = crearBaseSqlite();
    db.sql(
      "INSERT INTO pagos (pedido_id, monto, forma, origen, fecha, estado, informado_por, informado_en) VALUES ('P261114-AAAAA', 9900, 'efectivo', 'repartidor', '2026-11-14', 'informado', 'Repartidor: Prueba', ?1) RETURNING id",
      AHORA,
    );
    db.sql(
      "INSERT INTO rendiciones (fecha, efectivo_cobrado, bencina, entregado, nota, registrado_por, registrado_en) VALUES ('2026-11-14', 9900, 2000, 7900, '', 'operadora@brunen.test', ?1) RETURNING fecha",
      AHORA,
    );
    const { destino, hojas } = planillaFalsa();

    expect(await copiarTodo(db, destino, AHORA)).toMatchObject({ [HOJA_PAGOS]: 1, [HOJA_RENDICIONES]: 1 });
    const pagos = hojas.get(HOJA_PAGOS) as Array<Array<string | number>>;
    expect(pagos[0]).toEqual([...ENCABEZADO_PAGOS]);
    expect(filaPorNombre(pagos, 1)).toMatchObject({
      ID_Pedido: 'P261114-AAAAA',
      Monto: 9900,
      Forma: 'efectivo',
      Estado: 'informado',
      Informado: '2026-11-14 10:30',
      Informado_Unix: AHORA,
      Verificado_Unix: '',
    });
    const rendiciones = hojas.get(HOJA_RENDICIONES) as Array<Array<string | number>>;
    expect(rendiciones[0]).toEqual([...ENCABEZADO_RENDICIONES]);
    expect(filaPorNombre(rendiciones, 1)).toMatchObject({
      Fecha: '2026-11-14',
      Efectivo_Cobrado: 9900,
      Bencina: 2000,
      Entregado: 7900,
      Registrado_Unix: AHORA,
    });

    // Un pago que se borra en la base también sale de la copia.
    db.sql('DELETE FROM pagos RETURNING id');
    await copiarTodo(db, destino, AHORA + 86_400);
    expect(hojas.get(HOJA_PAGOS)).toHaveLength(1);
  });

  it('copia los pedidos fijos con el nombre de su ficha y los días sin reparto, los próximos arriba (D136)', async () => {
    const db = crearBaseSqlite();
    await new RepositorioD1(db, () => 1).guardarPedido(pedido('P261114-AAAAA'), AHORA - 300);
    await new RepositorioClientes(db).vincularPendientes(AHORA);
    db.sql(
      `INSERT INTO pedidos_fijos (cliente_id, telefono, lineas, cada_dias, proxima_fecha, activo, notas, creado_en, actualizado_en)
       VALUES ((SELECT MIN(id) FROM clientes), '56911111111', '[{"tipo":"20L","cantidad":10}]', 7, '2026-11-17', 1, 'Portería', ?1, ?1) RETURNING id`,
      AHORA,
    );
    db.sql(
      "INSERT INTO dias_sin_reparto (fecha, motivo, creado_por, creado_en) VALUES ('2026-11-20', 'Mantención', 'operadora@brunen.test', ?1), ('2026-12-25', 'Navidad', 'operadora@brunen.test', ?1) RETURNING fecha",
      AHORA,
    );
    const { destino, hojas } = planillaFalsa();

    expect(await copiarTodo(db, destino, AHORA)).toMatchObject({ [HOJA_PEDIDOS_FIJOS]: 1, [HOJA_DIAS_SIN_REPARTO]: 2 });
    const fijos = hojas.get(HOJA_PEDIDOS_FIJOS) as Array<Array<string | number>>;
    expect(fijos[0]).toEqual([...ENCABEZADO_PEDIDOS_FIJOS]);
    expect(filaPorNombre(fijos, 1)).toMatchObject({
      Nombre: 'Ana Prueba',
      Telefono: '56911111111',
      Bidones: '10 × 20 L',
      Cada_Dias: 7,
      Proxima_Fecha: '2026-11-17',
      Activo: 1,
      Notas: 'Portería',
      Actualizado_Unix: AHORA,
    });
    const dias = hojas.get(HOJA_DIAS_SIN_REPARTO) as Array<Array<string | number>>;
    expect(dias[0]).toEqual([...ENCABEZADO_DIAS_SIN_REPARTO]);
    expect(dias.slice(1).map((d) => [d[0], d[1]])).toEqual([
      ['2026-12-25', 'Navidad'],
      ['2026-11-20', 'Mantención'],
    ]);

    // Un fijo o un día que se borran en la base también salen de la copia de la noche siguiente.
    db.sql('DELETE FROM pedidos_fijos RETURNING id');
    db.sql("DELETE FROM dias_sin_reparto WHERE fecha = '2026-11-20' RETURNING fecha");
    await copiarTodo(db, destino, AHORA + 86_400);
    expect(hojas.get(HOJA_PEDIDOS_FIJOS)).toHaveLength(1);
    expect(hojas.get(HOJA_DIAS_SIN_REPARTO)).toHaveLength(2);
  });

  it('si Google falla queda anotado en el estado del respaldo', async () => {
    const db = crearBaseSqlite();
    await expect(copiarTanda(db, planillaFalsa({ fallar: true }).destino, AHORA)).rejects.toThrow('503');
    expect((await new RepositorioRespaldo(db).estado()).find((e) => e.hoja === HOJA_CLIENTES)?.ultimoError).toContain('503');
  });
});

describe('copias nocturnas por tandas (D120)', () => {
  const agregarPagos = (db: ReturnType<typeof crearBaseSqlite>, cuantos: number) =>
    db.sql(
      `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ?1)
       INSERT INTO pagos (pedido_id, monto, forma, origen, fecha, informado_por, informado_en)
       SELECT 'P261114-AAAAA', 1000, 'efectivo', 'panel', '2026-11-14', 'operadora@brunen.test', i FROM n RETURNING id`,
      cuantos,
    );
  const estadoDe = async (db: ReturnType<typeof crearBaseSqlite>, hoja: string) =>
    (await new RepositorioRespaldo(db).estado()).find((e) => e.hoja === hoja);

  it('cada vuelta copia una sola tanda: las fichas, los pagos, las rendiciones, los pedidos fijos y los días sin reparto', async () => {
    const db = crearBaseSqlite();
    await new RepositorioD1(db, () => 1).guardarPedido(pedido('P261114-AAAAA'), AHORA - 300);
    await new RepositorioClientes(db).vincularPendientes(AHORA);
    agregarPagos(db, 2);
    const { destino, llamadas } = planillaFalsa();

    expect(await copiarTanda(db, destino, AHORA)).toEqual({ hoja: HOJA_CLIENTES, filas: 1, terminada: true });
    expect(await copiarTanda(db, destino, AHORA + 300)).toEqual({ hoja: HOJA_PAGOS, filas: 2, terminada: true });
    expect(await copiarTanda(db, destino, AHORA + 600)).toEqual({ hoja: HOJA_RENDICIONES, filas: 0, terminada: true });
    expect(await copiarTanda(db, destino, AHORA + 900)).toEqual({ hoja: HOJA_PEDIDOS_FIJOS, filas: 0, terminada: true });
    expect(await copiarTanda(db, destino, AHORA + 1200)).toEqual({ hoja: HOJA_DIAS_SIN_REPARTO, filas: 0, terminada: true });
    expect(await copiarTanda(db, destino, AHORA + 1500)).toBeNull();
    // Cada hoja se prepara con espacio para años antes de escribir en ella; las de pocos registros, con menos filas.
    expect(llamadas.filter((l) => l.startsWith('preparar'))).toEqual([
      ...[HOJA_CLIENTES, HOJA_PAGOS, HOJA_RENDICIONES].map((h) => `preparar ${h} ${FILAS_DE_COPIA}`),
      ...[HOJA_PEDIDOS_FIJOS, HOJA_DIAS_SIN_REPARTO].map((h) => `preparar ${h} ${FILAS_DE_COPIA_CHICA}`),
    ]);
    // La noche siguiente empieza de nuevo.
    expect((await copiarTanda(db, destino, AHORA + 86_400))?.hoja).toBe(HOJA_CLIENTES);
  });

  it('con muchos pagos, escribe una tanda a continuación de la otra y recién al terminar borra lo que sobra', async () => {
    const db = crearBaseSqlite();
    const total = 2 * FILAS_POR_VUELTA + 5;
    agregarPagos(db, total);
    const { destino, hojas, llamadas } = planillaFalsa();
    hojas.set(
      HOJA_PAGOS,
      Array.from({ length: total + 50 }, () => ['copia anterior']),
    );
    await copiarTanda(db, destino, AHORA); // las fichas (no hay ninguna)
    llamadas.length = 0;

    expect(await copiarTanda(db, destino, AHORA)).toEqual({ hoja: HOJA_PAGOS, filas: FILAS_POR_VUELTA, terminada: false });
    // Mientras no termine, abajo sigue la copia anterior y no se anota como hecha.
    expect(hojas.get(HOJA_PAGOS)?.at(-1)).toEqual(['copia anterior']);
    expect((await estadoDe(db, HOJA_PAGOS))?.ultimoOk).toBeNull();
    await copiarTanda(db, destino, AHORA);
    expect(await copiarTanda(db, destino, AHORA)).toEqual({ hoja: HOJA_PAGOS, filas: total, terminada: true });

    expect(llamadas.filter((l) => !l.startsWith('preparar'))).toEqual([
      `escribir ${HOJA_PAGOS}!A1 ${FILAS_POR_VUELTA + 1}`,
      `escribir ${HOJA_PAGOS}!A${FILAS_POR_VUELTA + 2} ${FILAS_POR_VUELTA}`,
      `escribir ${HOJA_PAGOS}!A${2 * FILAS_POR_VUELTA + 2} 5`,
      `limpiar ${HOJA_PAGOS}!A${total + 2}:Z`,
    ]);
    // Del más nuevo al más antiguo, sin repetir ni saltarse ninguno.
    expect(
      hojas
        .get(HOJA_PAGOS)
        ?.slice(1)
        .map((f) => f[0]),
    ).toEqual(Array.from({ length: total }, (_, i) => total - i));
    expect((await estadoDe(db, HOJA_PAGOS))?.ultimoOk).toBe(AHORA);
  });

  it('una tanda que falla se reintenta desde el mismo punto, sin detener las otras copias', async () => {
    const db = crearBaseSqlite();
    agregarPagos(db, FILAS_POR_VUELTA + 5);
    const { destino, hojas } = planillaFalsa();
    await copiarTanda(db, destino, AHORA); // las fichas
    await copiarTanda(db, destino, AHORA); // la primera tanda de pagos
    const caida: HojasDeRespaldo = {
      ...destino,
      escribirRango: async () => {
        throw new Error('Google Sheets respondió 503');
      },
    };
    await expect(copiarTanda(db, caida, AHORA)).rejects.toThrow('503');

    // Las otras copias siguen; después se retoma la que falló.
    for (const hoja of [HOJA_RENDICIONES, HOJA_PEDIDOS_FIJOS, HOJA_DIAS_SIN_REPARTO])
      expect((await copiarTanda(db, destino, AHORA))?.hoja).toBe(hoja);
    expect(await copiarTanda(db, destino, AHORA)).toEqual({ hoja: HOJA_PAGOS, filas: FILAS_POR_VUELTA + 5, terminada: true });
    expect(hojas.get(HOJA_PAGOS)).toHaveLength(FILAS_POR_VUELTA + 6);
    expect((await estadoDe(db, HOJA_PAGOS))?.ultimoError).toBe('');
  });

  it('se sabe si una copia lleva más de un día sin completarse, aunque se haya cortado sin dejar error', async () => {
    const db = crearBaseSqlite();
    expect(await copiasAtrasadas(db, AHORA)).toBeNull(); // recién publicado: no ha corrido ninguna
    const { destino } = planillaFalsa();
    // La tarea se corta a mitad de la primera tanda (por ejemplo, por CPU): no queda ningún error anotado.
    void copiarTanda(db, { ...destino, escribirRango: () => new Promise<void>(() => {}) }, AHORA);
    await new Promise((listo) => setTimeout(listo, 20));
    expect(await copiasAtrasadas(db, AHORA + 3600)).toEqual({ hojas: [HOJA_CLIENTES], error: '' });

    await copiarTodo(db, destino, AHORA + 86_400);
    expect(await copiasAtrasadas(db, AHORA + 86_400 + 3600)).toBeNull();
    expect((await copiasAtrasadas(db, AHORA + 86_400 + 27 * 3600))?.hojas).toEqual([
      HOJA_CLIENTES,
      HOJA_PAGOS,
      HOJA_RENDICIONES,
      HOJA_PEDIDOS_FIJOS,
      HOJA_DIAS_SIN_REPARTO,
    ]);
  });
});

describe('formatos del respaldo', () => {
  it('fechas en hora de Santiago y bidones legibles', () => {
    expect(fechaHoraLegible(AHORA)).toBe('2026-11-14 10:30');
    expect(fechaHoraLegible(null)).toBe('');
    expect(bidonesEnTexto('[{"tipo":"20L","cantidad":3},{"tipo":"12L","cantidad":1}]')).toBe('3 × 20 L, 1 × 12 L');
    expect(bidonesEnTexto('no es json')).toBe('');
  });

  it('la hora es exacta también los días en que Chile cambia de horario (se calcula el desfase una vez por día)', () => {
    const comoAntes = (s: number) => {
      const l = fechaHoraLocal(new Date(s * 1000));
      return `${l.fecha} ${String(l.hora).padStart(2, '0')}:${String(l.minuto).padStart(2, '0')}`;
    };
    for (const desde of ['2026-04-03T00:00:00Z', '2026-09-04T00:00:00Z', '2027-04-02T00:00:00Z']) {
      const inicio = Date.parse(desde) / 1000;
      for (let s = inicio; s < inicio + 4 * 86_400; s += 37 * 60 + 11) expect(fechaHoraLegible(s)).toBe(comoAntes(s));
    }
  });
});
