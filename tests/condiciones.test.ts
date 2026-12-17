import { describe, expect, it } from 'vitest';
// prettier-ignore
// @ts-expect-error: módulo de JavaScript sin tipos (scripts/), se prueba igual
import { csvDeRevision, hastaElDia, leerRevision, proponer, puedeCargar, respuestasDelExcel, sentenciasDeCondiciones } from '../scripts/historial/condiciones.mjs';
// @ts-expect-error: módulo de JavaScript sin tipos (scripts/), se prueba igual
import { convertir, sentencias } from '../scripts/historial/convertir.mjs';
// @ts-expect-error: módulo de JavaScript sin tipos (scripts/), se prueba igual
import { leerCsv } from '../scripts/anonimizar/lector.mjs';
import { detectarComuna } from '../src/comunas';
import { RepositorioClientes } from '../src/fichas';
import { RepositorioFijos } from '../src/fijos';
import { crearBaseSqlite } from './ayudas';

/**
 * Lo que el Excel de pedidos ya contesta (D168): quién tiene un precio propio, qué negocios pagan mayorista sin estar
 * marcados y qué empresas piden siempre lo mismo. El programa lo propone y una persona lo aprueba. Datos ficticios.
 */
const ENCABEZADO = [
  'Fecha',
  'Cliente',
  'Direccion',
  'Comuna',
  'Contacto',
  'Tipo de Cliente',
  'Pedido',
  '20L - 12L',
  'Monto',
  'Forma de pago',
  'Boleta - Factura',
  'Estado',
  'N° Fact.',
  'Comentarios',
  'Importante',
];
const HOY = '2026-12-16';
interface Fila {
  fecha: string;
  nombre: string;
  telefono: string;
  tipo?: string;
  cantidad?: number;
  tamano?: string;
  monto: number;
  pago?: string;
  nota?: string;
  comuna?: string;
}
const fila = (f: Fila): string[] => [
  f.fecha,
  f.nombre,
  'Calle Falsa 123',
  f.comuna ?? 'Ñuñoa',
  f.telefono,
  f.tipo ?? 'Hogar',
  String(f.cantidad ?? 2),
  f.tamano ?? '20Lts',
  String(f.monto),
  f.pago ?? 'Transferencia',
  f.nota ?? '',
  '',
  '',
  'PAGADO',
  '',
];
const leer = (filas: Fila[]) => convertir([ENCABEZADO, ...filas.map(fila)], 0, HOY);
const propuestas = (filas: Fila[]): Array<{ que: string; nombre: string; telefono: string; valor: string; porque: string }> =>
  proponer(leer(filas).pedidos, HOY);

const ANA = '56911111111';
const varias = (fechas: string[], resto: Omit<Fila, 'fecha'>): Fila[] => fechas.map((fecha) => ({ fecha, ...resto }));

describe('precio propio', () => {
  it('quien pagó lo mismo las últimas 3 veces, distinto de la lista, se propone con ese precio', () => {
    const r = propuestas(varias(['2026-10-20', '2026-11-10', '2026-12-01'], { nombre: 'Ana Prueba', telefono: ANA, monto: 7000 }));
    expect(r).toMatchObject([{ que: 'precio especial', nombre: 'Ana Prueba', telefono: ANA, valor: '3500' }]);
    expect(r[0]?.porque).toContain('últimos 3 pedidos');
    expect(r[0]?.porque).toContain('$3.300');
  });

  it('no se propone con solo 2 pedidos, ni si los precios cambian, ni si son de hace más de 6 meses', () => {
    expect(propuestas(varias(['2026-11-10', '2026-12-01'], { nombre: 'A', telefono: ANA, monto: 7000 }))).toEqual([]);
    expect(
      propuestas([
        ...varias(['2026-10-20', '2026-11-10'], { nombre: 'A', telefono: ANA, monto: 7000 }),
        { fecha: '2026-12-01', nombre: 'A', telefono: ANA, monto: 6000 },
      ]),
    ).toEqual([]);
    expect(propuestas(varias(['2026-03-01', '2026-04-01', '2026-05-01'], { nombre: 'A', telefono: ANA, monto: 7000 }))).toEqual([]);
  });

  it('quien paga la lista no se propone, aunque pida cantidades distintas', () => {
    expect(
      propuestas([
        { fecha: '2026-10-20', nombre: 'A', telefono: ANA, cantidad: 1, monto: 4500 },
        { fecha: '2026-11-10', nombre: 'A', telefono: ANA, cantidad: 3, monto: 9900 },
        { fecha: '2026-12-01', nombre: 'A', telefono: ANA, cantidad: 5, monto: 13750 },
      ]),
    ).toEqual([]);
  });

  it('un precio antiguo que pagaban todos en ese mes no es un precio propio', () => {
    const todos = ['1', '2', '3', '4', '5', '6'].flatMap((n) =>
      varias(['2026-08-04', '2026-08-11', '2026-08-18'], { nombre: `Cliente ${n}`, telefono: `5691111111${n}`, monto: 6000 }),
    );
    expect(propuestas(todos)).toEqual([]);
  });

  it('la carga inicial no cuenta como precio por bidón', () => {
    const filas = varias(['2026-10-20', '2026-11-10', '2026-12-01'], { nombre: 'A', telefono: ANA, monto: 10000, nota: 'carga inicial' });
    expect(propuestas(filas)).toEqual([]);
  });
});

describe('minimarkets', () => {
  const fechas = ['2026-11-10', '2026-11-20', '2026-12-01'];
  it('el que paga mayorista está bien; el que paga otro precio fijo, se propone con ese precio', () => {
    const base = { telefono: ANA, tipo: 'Minimarket', cantidad: 10 };
    expect(propuestas(varias(fechas, { ...base, nombre: 'Uno', monto: 12500 }))).toEqual([]);
    expect(propuestas(varias(fechas, { ...base, nombre: 'Dos', monto: 13110 }))).toMatchObject([{ que: 'precio especial', valor: '1311' }]);
  });

  it('un "hogar" que paga precio mayorista se propone como minimarket: sin eso el bot le cobraría de más', () => {
    const r = propuestas(varias(fechas, { nombre: 'Almacén Prueba', telefono: ANA, cantidad: 10, monto: 12500 }));
    expect(r).toMatchObject([{ que: 'minimarket', valor: 'SI' }]);
  });
});

describe('pedidos fijos', () => {
  const semanal = ['2026-11-04', '2026-11-11', '2026-11-18', '2026-11-25', '2026-12-02', '2026-12-09'];
  const empresa = { nombre: 'Oficina Prueba', telefono: ANA, tipo: 'Empresa', cantidad: 10, monto: 27500 };

  it('una empresa que pide siempre lo mismo cada semana se propone, con su próxima fecha', () => {
    expect(propuestas(varias(semanal, empresa))).toMatchObject([
      { que: 'pedido fijo', nombre: 'Oficina Prueba', valor: '10 de 20 L cada 7 días desde 2026-12-23' },
    ]);
  });

  it('un atraso de un día (un feriado) no rompe el ritmo', () => {
    expect(propuestas(varias([...semanal.slice(0, 5), '2026-12-10'], empresa))[0]?.valor).toMatch(/cada 7 días/);
  });

  it('sin ritmo, con cantidades que cambian o si es un hogar, no se propone', () => {
    expect(propuestas(varias(['2026-09-01', '2026-09-04', '2026-10-15', '2026-11-30', '2026-12-09'], empresa))).toEqual([]);
    expect(propuestas(semanal.map((fecha, i) => ({ fecha, ...empresa, cantidad: 4 + i, monto: 2750 * (4 + i) })))).toEqual([]);
    expect(propuestas(varias(semanal, { ...empresa, tipo: 'Hogar' }))).toEqual([]);
  });

  it('la próxima fecha nunca cae en domingo', () => {
    const domingo = varias(['2026-11-07', '2026-11-15', '2026-11-23', '2026-12-01', '2026-12-12'], empresa);
    const valor = propuestas(domingo)[0]?.valor ?? '';
    expect(new Date(`${valor.slice(-10)}T12:00:00Z`).getUTCDay()).not.toBe(0);
  });
});

describe('la hoja para revisar', () => {
  const filas = [
    ...varias(['2026-10-20', '2026-11-10', '2026-12-01'], { nombre: '=Ana; "Prueba"', telefono: ANA, monto: 7000 }),
    ...varias(['2026-11-10', '2026-11-20', '2026-12-01'], { nombre: 'Almacén', telefono: '56922222222', cantidad: 10, monto: 12500 }),
  ];
  const abrir = (texto: string) => leerCsv(new TextEncoder().encode(texto))[0].filas as string[][];
  const marcar = (texto: string, cambiar: (f: string[], i: number) => void) => {
    const hoja = abrir(texto);
    hoja.forEach((f, i) => i > 0 && cambiar(f, i));
    return hoja;
  };

  it('nace sin nada aprobado, se abre en Excel y un nombre que empieza con = no es una fórmula', () => {
    const texto: string = csvDeRevision(propuestas(filas));
    const hoja = abrir(texto);
    expect(hoja[0]).toEqual(['Aplicar', 'Qué', 'Cliente', 'Teléfono', 'Valor', 'Por qué']);
    expect(hoja.slice(1).map((f) => f[0])).toEqual(['', '']);
    expect(hoja.find((f) => f[1] === 'precio especial')?.[2]).toBe(`'=Ana; "Prueba"`);
    expect(hoja[1]?.[3]).toBe('+56 9 1111 1111'); // con espacios: Excel no lo convierte en número
    expect(leerRevision(hoja)).toEqual({ acciones: [], errores: [] });
  });

  it('toma solo lo marcado con SI, y el valor que corrigió la persona', () => {
    const hoja = marcar(csvDeRevision(propuestas(filas)), (f) => {
      if (f[1] === 'precio especial') [f[0], f[4]] = ['sí', '$3.400'];
      else f[0] = 'NO';
    });
    expect(leerRevision(hoja)).toEqual({ acciones: [{ que: 'precio especial', telefono: ANA, precio: 3400 }], errores: [] });
  });

  it('lo que no se entiende se avisa por fila y no se aplica', () => {
    const hoja = [
      ['Aplicar', 'Qué', 'Cliente', 'Teléfono', 'Valor', 'Por qué'],
      ['SI', 'precio especial', 'A', ANA, 'tres mil', ''],
      ['SI', 'pedido fijo', 'B', ANA, '10 de 20 L cada 7 días desde 2026-02-31', ''],
      ['SI', 'otra cosa', 'C', ANA, '1', ''],
      ['SI', 'minimarket', 'D', '123', 'SI', ''],
    ];
    const r = leerRevision(hoja);
    expect(r.acciones).toEqual([]);
    expect(r.errores).toHaveLength(4);
    expect(r.errores.join(' ')).toMatch(/fila 2.*fila 3.*fila 4.*fila 5/i);
    expect(r.errores.join(' ')).not.toContain(ANA);
  });
});

describe('lo aprobado, en la base', () => {
  const filas = [
    ...varias(['2026-10-20', '2026-11-10', '2026-12-01'], { nombre: 'Ana Prueba', telefono: ANA, monto: 7000 }),
    ...varias(['2026-11-10', '2026-11-20', '2026-12-01'], { nombre: 'Almacén', telefono: '56922222222', cantidad: 10, monto: 12500 }),
    ...varias(['2026-11-04', '2026-11-11', '2026-11-18', '2026-11-25', '2026-12-02', '2026-12-09'], {
      nombre: 'Oficina Prueba',
      telefono: '56933333333',
      tipo: 'Empresa',
      cantidad: 10,
      monto: 27500,
    }),
  ];
  const ACCIONES = [
    { que: 'precio especial', telefono: ANA, precio: 3500 },
    { que: 'minimarket', telefono: '56922222222' },
    { que: 'pedido fijo', telefono: '56933333333', tipo: '20L', cantidad: 10, cadaDias: 7, proxima: '2026-12-23' },
  ];
  const aplicar = (db: ReturnType<typeof crearBaseSqlite>, texto: string) => {
    for (const l of texto.split('\n').filter((x) => /^(INSERT|UPDATE)/.test(x))) db.sql(l);
  };

  it('el bot pasa a cobrar el precio propio y el mayorista, y la empresa queda con su pedido fijo', async () => {
    const db = crearBaseSqlite();
    const texto = sentencias(leer(filas), 1797430000) + sentenciasDeCondiciones(ACCIONES, 1797430000);
    aplicar(db, texto);
    aplicar(db, texto); // dos veces: no duplica ni cambia nada
    const clientes = new RepositorioClientes(db);
    expect(await clientes.paraBot(ANA)).toMatchObject({ precioEspecial20L: 3500, tipoCliente: 'hogar' });
    expect(await clientes.paraBot('56922222222')).toMatchObject({ precioEspecial20L: null, tipoCliente: 'minimarket' });
    const oficina = (await clientes.clienteDeTelefono('56933333333')) as number;
    expect(await new RepositorioFijos(db).deCliente(oficina)).toMatchObject({
      lineas: [{ tipo: '20L', cantidad: 10 }],
      cadaDias: 7,
      proximaFecha: '2026-12-23',
      activo: true,
    });
    expect(db.sql('SELECT COUNT(*) AS n FROM pedidos_fijos')).toEqual([{ n: 1 }]);
  });

  it('no pisa lo que una persona ya puso en el panel', async () => {
    const db = crearBaseSqlite();
    aplicar(db, sentencias(leer(filas), 1));
    db.sql('UPDATE clientes SET precio_especial_20l = 3000');
    aplicar(db, sentenciasDeCondiciones(ACCIONES, 2));
    expect(await new RepositorioClientes(db).paraBot(ANA)).toMatchObject({ precioEspecial20L: 3000 });
  });

  it('una ficha que ya existía sin tipo lo toma del Excel: sin tipo, el bot la trata como cliente nuevo (D159)', async () => {
    const db = crearBaseSqlite();
    db.sql("INSERT INTO clientes (id, nombre, creado_en, actualizado_en) VALUES (1, 'Ana', 1, 1)");
    db.sql(`INSERT INTO telefonos_cliente (telefono, cliente_id, agregado_en) VALUES ('${ANA}', 1, 1)`);
    aplicar(db, sentencias(leer(filas), 2));
    expect(await new RepositorioClientes(db).paraBot(ANA)).toMatchObject({ id: 1, tipoCliente: 'hogar' });
  });
});

describe('lo que el Excel contesta sin mostrar a nadie', () => {
  const filas = [
    ...varias(['2026-10-20', '2026-11-10', '2026-12-01'], { nombre: 'Ana Prueba', telefono: ANA, monto: 6600 }),
    ...varias(['2026-11-10', '2026-11-20'], {
      nombre: 'Beto',
      telefono: '56922222222',
      cantidad: 1,
      tamano: '10Lts',
      monto: 4000,
      nota: 'CARGA INICIAL',
    }),
    { fecha: '2026-12-02', nombre: 'Carla', telefono: '56933333333', monto: 6600, comuna: 'La Florida', pago: 'ABONO' },
    { fecha: '2026-12-03', nombre: 'Dora', telefono: '56944444444', monto: 6600, comuna: 'donde mi tía', pago: 'PLAN' },
  ];
  const texto: string = respuestasDelExcel(leer(filas).pedidos, HOY, { comunaDe: detectarComuna }).join('\n');

  it('responde la carga inicial, las comunas, los precios cobrados y las palabras del pago', () => {
    expect(texto).toMatch(/1 envase de 10 L: \$4\.000 \(2 veces\)/);
    expect(texto).toMatch(/2 a 3 bidones de 20 L: la lista dice \$3\.300; lo más cobrado fue \$3\.300/);
    expect(texto).toContain('La Florida 1');
    expect(texto).toMatch(/Sin reconocer: 1/);
    expect(texto).toMatch(/abono: 1 pedido/i);
    expect(texto).toMatch(/plan: 1 pedido/i);
  });

  it('no trae nombres, teléfonos, direcciones ni textos escritos a mano', () => {
    for (const dato of ['Ana', 'Beto', 'Carla', 'Dora', '5691', '5692', 'Calle', 'tía']) expect(texto).not.toContain(dato);
  });
});

describe('cuándo se puede cargar', () => {
  it('la primera vez, solo con la base limpia de pedidos de prueba', () => {
    expect(puedeCargar({ historicos: 0, otros: 0, hasta: null })).toBeNull();
    expect(puedeCargar({ historicos: 0, otros: 32, hasta: null })).toContain('limpiar-pruebas');
  });
  it('ya cargado y con el panel en uso, pide hasta qué día valía el Excel, para no duplicar pedidos', () => {
    expect(puedeCargar({ historicos: 6800, otros: 40, hasta: null })).toContain('--hasta');
    expect(puedeCargar({ historicos: 6800, otros: 40, hasta: '2026-12-19' })).toBeNull();
  });
  it('"hasta" deja fuera los pedidos de después y los clientes que solo tenían esos', () => {
    const todo = leer([
      { fecha: '2026-12-01', nombre: 'A', telefono: ANA, monto: 6600 },
      { fecha: '2026-12-15', nombre: 'B', telefono: '56922222222', monto: 6600 },
    ]);
    const corto = hastaElDia(todo, '2026-12-10');
    expect(corto.pedidos).toHaveLength(1);
    expect(corto.clientes.map((c: { telefono: string }) => c.telefono)).toEqual([ANA]);
  });
});
