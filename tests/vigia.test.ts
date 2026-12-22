import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AlmacenD1 } from '../src/almacen';
import { olvidarFallas } from '../src/atencion';
import { copiarFeriados } from '../src/diasSinReparto';
import { olvidarTokens } from '../src/google';
import { olvidarHojas } from '../src/hojas';
import worker, { type Contexto, type Env } from '../src/index';
import { RepositorioD1 } from '../src/repositorio';
import { RepositorioSeguimiento } from '../src/seguimiento';
import { pausarBot } from '../src/pausa';
import { mensajesSinAtender, revisionDiaria, tareaProgramada, vigilar } from '../src/vigia';
import { avisosUrgentesAlTelefono, crearBaseSqlite, entornoGoogle, lecturasDe, stubGoogle, stubMundo, telefonoConAvisos } from './ayudas';

// Martes 10 de noviembre de 2026, 10:00 en Chile. Los teléfonos son ficticios.
const AHORA = new Date('2026-11-10T10:00:00-03:00');
const T = Math.floor(AHORA.getTime() / 1000);
const ANA = '56911111111';
const PEDRO = '56922222222';
const HOJAS = { CONFIGURACION: [['BOT_ACTIVO', 'SI']] };

type Base = ReturnType<typeof crearBaseSqlite>;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(AHORA);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  olvidarHojas();
  olvidarTokens();
  olvidarFallas();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function entorno(cambios: Partial<Env> = {}): Promise<Env & { DB: Base }> {
  return {
    WHATSAPP_VERIFY_TOKEN: 'v',
    WHATSAPP_APP_SECRET: 's',
    WHATSAPP_TOKEN: 't',
    WHATSAPP_PHONE_NUMBER_ID: '000000000000000',
    GRAPH_API_VERSION: 'v99.0',
    FLUJO_PEDIDO: 'SI',
    DB: crearBaseSqlite(),
    ...(await entornoGoogle()),
    ...cambios,
  } as Env & { DB: Base };
}

/** Un mensaje que llegó hace `haceSegundos` y cuya atención nunca terminó (el Worker se interrumpió). */
const recibido = (db: Base, wamid: string, telefono: string, haceSegundos: number) =>
  new AlmacenD1(db).registrarSiEsNuevo(wamid, T - haceSegundos, telefono);
const avisosEn = (db: Base) =>
  db.sql('SELECT tipo, telefono, resumen, estado FROM avisos ORDER BY id') as Array<{
    tipo: string;
    telefono: string;
    resumen: string;
    estado: string;
  }>;

describe('la tarea programada y la hoja CONFIGURACION (D119)', () => {
  const lecturas = (llamadas: string[]) => lecturasDe(llamadas, 'CONFIGURACION');
  const correr = (env: Env, hora: string) => {
    const ahora = new Date(`2026-11-10T${hora}:00-03:00`);
    vi.setSystemTime(ahora);
    olvidarHojas(); // en producción la caché de un minuto ya venció cuando llega la vuelta siguiente
    return tareaProgramada(env, ahora);
  };

  it('sin nada que mirar en el reparto, no la lee', async () => {
    const llamadas = stubGoogle(HOJAS);
    const env = await entorno();
    for (const hora of ['10:00', '10:05', '14:35']) await correr(env, hora);
    expect(lecturas(llamadas)).toBe(0);
  });

  it('con la ruta sin iniciar la lee, respeta la hora escrita en la hoja y deja de leerla una vez avisado', async () => {
    const llamadas = stubGoogle({
      CONFIGURACION: [
        ['BOT_ACTIVO', 'SI'],
        ['ALERTA_RUTA_NO_INICIADA', '11:00'],
      ],
    });
    const env = await entorno();
    env.DB.sql(
      "INSERT INTO usuarios (id, rut, nombre, rol, clave_sal, clave_hash, creado_en, actualizado_en) VALUES (7, '222222222', 'Repartidor Prueba', 'repartidor', 's', 'h', 1, 1) RETURNING id",
    );
    env.DB.sql(
      "INSERT INTO jornadas (usuario_id, fecha, iniciada_en, terminada_en) VALUES (7, '2026-11-09', ?1, ?2) RETURNING id",
      T - 86400,
      T - 60000,
    );
    const repo = new RepositorioD1(env.DB);
    await repo.guardarPedido(
      {
        idPedido: 'P261110-AAAAA',
        telefono: ANA,
        nombre: 'Ana Prueba',
        lineas: [{ tipo: '20L', cantidad: 2, precioUnitario: 3300, subtotal: 6600 }],
        fechaEntrega: '2026-11-10',
        estado: 'Pendiente_Confirmacion',
        comuna: 'Ñuñoa',
        direccion: 'Calle Uno 1',
        notasRepartidor: '',
        envasesARetirar: 0,
        observaciones: '',
      },
      T - 7200,
    );
    await repo.cambiarEstado('P261110-AAAAA', 'Confirmado', 'prueba', T - 7000);

    await correr(env, '10:35');
    expect(lecturas(llamadas)).toBe(1);
    expect(avisosEn(env.DB)).toEqual([]); // la hoja dice 11:00

    await correr(env, '11:00');
    expect(avisosEn(env.DB).map((a) => a.resumen)).toEqual([expect.stringContaining('nadie tocó "Iniciar ruta"')]);

    await correr(env, '11:05');
    expect(lecturas(llamadas)).toBe(2);
  });
});

describe('la copia de los feriados para el panel (D166)', () => {
  const correr = (env: Env, instante: string) => {
    const ahora = new Date(instante);
    vi.setSystemTime(ahora);
    olvidarHojas();
    return tareaProgramada(env, ahora);
  };
  const copia = (db: Base) =>
    db.sql("SELECT valor FROM estado_sistema WHERE clave = 'feriados'").map((f) => JSON.parse((f as { valor: string }).valor) as string[]);

  it('la deja en la base una vez al día, fuera de las copias de la madrugada', async () => {
    const env = await entorno();
    const { llamadas } = stubMundo({
      hojas: {
        ...HOJAS,
        FERIADOS: [
          ['2026-12-25', 'Navidad'],
          ['2027-01-01', 'Año Nuevo'],
        ],
      },
    });
    await correr(env, '2026-11-10T04:10:00-03:00');
    expect(copia(env.DB)).toEqual([]);
    await correr(env, '2026-11-10T10:10:00-03:00');
    expect(copia(env.DB)).toEqual([['2026-12-25', '2027-01-01']]);
    const antes = lecturasDe(llamadas, 'FERIADOS');
    await correr(env, '2026-11-10T10:40:00-03:00');
    expect(lecturasDe(llamadas, 'FERIADOS')).toBe(antes);
    await correr(env, '2026-11-11T10:10:00-03:00');
    expect(lecturasDe(llamadas, 'FERIADOS')).toBeGreaterThan(antes);
  });

  it('si la hoja no se puede leer o viene vacía, conserva la copia anterior', async () => {
    const env = await entorno();
    await copiarFeriados(env.DB, new Set(['2026-12-25']), T - 3 * 86400);
    stubMundo({ hojas: { ...HOJAS, FERIADOS: [] } });
    await correr(env, '2026-11-10T10:10:00-03:00');
    expect(copia(env.DB)).toEqual([['2026-12-25']]);
  });
});

describe('la copia de los datos de transferencia para el panel (D183)', () => {
  const guardado = (db: Base) =>
    db.sql("SELECT valor FROM estado_sistema WHERE clave = 'datos_transferencia'").map((f) => (f as { valor: string }).valor);
  const conDatos = (datos: string) => ({
    hojas: {
      CONFIGURACION: [
        ['BOT_ACTIVO', 'SI'],
        ['DATOS_TRANSFERENCIA', datos],
      ],
    },
  });
  const correr = async (env: Env, instante: string) => {
    olvidarHojas();
    vi.setSystemTime(new Date(instante));
    await tareaProgramada(env, new Date(instante));
  };

  it('sigue a la hoja: la copia, la cambia y la borra; si la hoja no se puede leer, no toca nada', async () => {
    const env = await entorno();
    stubMundo(conDatos('Banco Prueba\nCuenta 000000'));
    await correr(env, '2026-11-10T10:10:00-03:00');
    expect(guardado(env.DB)).toEqual(['Banco Prueba\nCuenta 000000']);
    stubMundo({ hojas: { CONFIGURACION: 'falla' } });
    await correr(env, '2026-11-10T10:40:00-03:00');
    expect(guardado(env.DB)).toEqual(['Banco Prueba\nCuenta 000000']);
    stubMundo(conDatos('Banco Nuevo\nCuenta 111111'));
    await correr(env, '2026-11-10T11:10:00-03:00');
    expect(guardado(env.DB)).toEqual(['Banco Nuevo\nCuenta 111111']);
    stubMundo(conDatos(''));
    await correr(env, '2026-11-10T11:40:00-03:00');
    expect(guardado(env.DB)).toEqual(['']);
  });
});

describe('los pedidos fijos que se crean avisan al teléfono (D152)', () => {
  it('un solo aviso por corrida, aunque se creen varios; si no se crea ninguno, nada', async () => {
    stubMundo({ hojas: HOJAS });
    const env = await entorno();
    const telefono = await telefonoConAvisos(env.DB);
    Object.assign(env, telefono.variables);
    telefono.escuchar();
    for (const [n, fono] of [ANA, PEDRO].entries()) {
      env.DB.sql("INSERT INTO clientes (id, nombre, creado_en, actualizado_en) VALUES (?1, 'Prueba', 1, 1)", n + 1);
      env.DB.sql(
        'INSERT INTO pedidos_fijos (cliente_id, telefono, lineas, cada_dias, proxima_fecha, activo, notas, creado_en, actualizado_en) VALUES (?1, ?2, \'[{"tipo":"20L","cantidad":2}]\', 7, \'2026-11-12\', 1, \'\', 1, 1)',
        n + 1,
        fono,
      );
    }
    await tareaProgramada(env, AHORA);
    expect(env.DB.sql('SELECT estado FROM pedidos')).toEqual([{ estado: 'Pendiente_Confirmacion' }, { estado: 'Pendiente_Confirmacion' }]);
    expect(telefono.avisos).toHaveLength(1);
    await tareaProgramada(env, AHORA);
    expect(telefono.avisos).toHaveLength(1);
  });
});

describe('los avisos del reparto llegan al teléfono (D154)', () => {
  it('«ruta no iniciada» suena una vez, aunque la tarea pase de nuevo', async () => {
    stubMundo({ hojas: HOJAS });
    const env = await entorno();
    const telefono = await telefonoConAvisos(env.DB);
    Object.assign(env, telefono.variables);
    telefono.escuchar();
    env.DB.sql(
      "INSERT INTO usuarios (id, rut, nombre, rol, clave_sal, clave_hash, creado_en, actualizado_en) VALUES (7, '222222222', 'Repartidor Prueba', 'repartidor', 's', 'h', 1, 1)",
    );
    const seguimiento = new RepositorioSeguimiento(env.DB, () => 1);
    const ayer = await seguimiento.iniciar(7, '2026-11-09', T - 86400); // la app se usó esta semana
    await seguimiento.terminar(7, ayer.fecha, T - 80000);
    const pedidos = new RepositorioD1(env.DB);
    await pedidos.guardarPedido(
      {
        idPedido: 'P261110-AAAAA',
        telefono: ANA,
        nombre: 'Cliente Prueba',
        lineas: [{ tipo: '20L', cantidad: 2, precioUnitario: 3300, subtotal: 6600 }],
        fechaEntrega: '2026-11-10',
        estado: 'Pendiente_Confirmacion',
        comuna: 'Ñuñoa',
        direccion: 'Calle Uno 1',
        notasRepartidor: '',
        envasesARetirar: 0,
        observaciones: '',
      },
      T - 3600,
    );
    await pedidos.cambiarEstado('P261110-AAAAA', 'Confirmado', 'prueba', T - 3000);

    await tareaProgramada(env, new Date('2026-11-10T10:35:00-03:00'));
    expect(telefono.avisos).toHaveLength(1);
    await tareaProgramada(env, new Date('2026-11-10T10:40:00-03:00'));
    expect(telefono.avisos).toHaveLength(1);
  });
});

describe('mensajesSinAtender', () => {
  it('trae solo los que llevan más de dos minutos sin terminar, de las últimas 24 horas y con teléfono', async () => {
    const db = crearBaseSqlite();
    await recibido(db, 'w.colgado', ANA, 300);
    await recibido(db, 'w.reciente', ANA, 30); // todavía puede estar en proceso
    await recibido(db, 'w.atendido', PEDRO, 300);
    await new AlmacenD1(db).marcarAtendidos(['w.atendido'], T - 290);
    await recibido(db, 'w.antiguo', PEDRO, 2 * 24 * 3600); // demasiado viejo para avisar
    await recibido(db, 'w.sin-telefono', '', 300); // anotado por una versión anterior del bot
    expect(await mensajesSinAtender(db, T)).toEqual([{ wamid: 'w.colgado', telefono: ANA, recibidoEn: T - 300 }]);
  });
});

describe('vigilar: ningún mensaje se pierde en silencio', () => {
  it('deja un aviso con el teléfono del cliente y la hora, y lo manda al teléfono como urgente', async () => {
    stubMundo();
    const env = await entorno();
    const urgentes = await avisosUrgentesAlTelefono(env);
    await recibido(env.DB, 'w.1', ANA, 300);
    expect(await vigilar(env, AHORA)).toBe(1);
    const avisos = avisosEn(env.DB);
    expect(avisos).toHaveLength(1);
    expect(avisos[0]).toMatchObject({ tipo: 'error', telefono: ANA, estado: 'abierto' });
    expect(avisos[0]?.resumen).toBe(
      'El bot no terminó de atender un mensaje de este cliente (recibido a las 09:55). Revisa su chat y respóndele si hace falta.',
    );
    expect(urgentes).toHaveLength(1);
  });

  it('varios mensajes del mismo cliente dan un solo aviso, que dice cuántos fueron', async () => {
    stubMundo();
    const env = await entorno();
    await recibido(env.DB, 'w.1', ANA, 400);
    await recibido(env.DB, 'w.2', ANA, 300);
    expect(await vigilar(env, AHORA)).toBe(1);
    expect(avisosEn(env.DB).map((a) => a.resumen)).toEqual([
      'El bot no terminó de atender 2 mensajes de este cliente (el primero, recibido a las 09:53). Revisa su chat y respóndele si hace falta.',
    ]);
  });

  it('no repite el aviso en la pasada siguiente: los mensajes quedan marcados', async () => {
    stubMundo();
    const env = await entorno();
    const urgentes = await avisosUrgentesAlTelefono(env);
    await recibido(env.DB, 'w.1', ANA, 300);
    await vigilar(env, AHORA);
    expect(await vigilar(env, new Date(AHORA.getTime() + 5 * 60_000))).toBe(0);
    expect(avisosEn(env.DB)).toHaveLength(1);
    expect(urgentes).toHaveLength(1);
    expect(await mensajesSinAtender(env.DB, T + 300)).toEqual([]);
  });

  it('si no hay nada colgado, no hace nada', async () => {
    stubMundo();
    const env = await entorno();
    const urgentes = await avisosUrgentesAlTelefono(env);
    await recibido(env.DB, 'w.1', ANA, 300);
    await new AlmacenD1(env.DB).marcarAtendidos(['w.1'], T - 295);
    expect(await vigilar(env, AHORA)).toBe(0);
    expect([avisosEn(env.DB), urgentes]).toEqual([[], []]);
  });

  it('con muchos clientes afectados, todos quedan en el panel y el teléfono recibe los tres primeros más un resumen', async () => {
    stubMundo();
    const env = await entorno();
    const urgentes = await avisosUrgentesAlTelefono(env);
    for (let i = 1; i <= 5; i++) await recibido(env.DB, `w.${i}`, `5690000000${i}`, 300 + i);
    expect(await vigilar(env, AHORA)).toBe(5);
    expect(avisosEn(env.DB)).toHaveLength(5);
    expect(urgentes).toHaveLength(4); // el cuarto es el resumen: "a 2 clientes más" no queda como aviso aparte
  });

  it('sin notificaciones configuradas, el aviso queda igual en el panel', async () => {
    stubMundo();
    const env = await entorno();
    await recibido(env.DB, 'w.1', ANA, 300);
    expect(await vigilar(env, AHORA)).toBe(1);
    expect(avisosEn(env.DB)).toHaveLength(1);
  });

  it('sin base de datos no hace nada', async () => {
    stubMundo();
    expect(await vigilar({ ...(await entorno()), DB: undefined }, AHORA)).toBe(0);
  });

  it('si la base falla, no lanza errores', async () => {
    stubMundo();
    const rota = {
      prepare: () => ({
        bind: () => ({
          run: async () => {
            throw new Error('D1 caída');
          },
        }),
      }),
    };
    expect(await vigilar({ ...(await entorno()), DB: rota }, AHORA)).toBe(0);
  });
});

describe('revisionDiaria: enterarse antes que el cliente', () => {
  it('si el token de WhatsApp dejó de servir, deja un aviso de falla', async () => {
    const mundo = stubMundo({ hojas: HOJAS, whatsapp: 401 });
    const env = await entorno();
    await revisionDiaria(env, AHORA);
    expect(avisosEn(env.DB).map((a) => [a.tipo, a.telefono])).toEqual([['error', '']]);
    expect(avisosEn(env.DB)[0]?.resumen).toContain('token de WhatsApp');
    expect(mundo.enviados).toEqual([]); // revisar el token no le escribe a nadie
  });

  it('si la planilla no se puede leer, deja un aviso de falla', async () => {
    stubMundo({ hojas: { CONFIGURACION: 'falla' } });
    const env = await entorno();
    await revisionDiaria(env, AHORA);
    expect(avisosEn(env.DB).map((a) => a.resumen)).toEqual([expect.stringContaining('planilla')]);
  });

  it('si alguien dejó el bot en pausa, lo recuerda cada mañana (D206)', async () => {
    stubMundo({ hojas: HOJAS });
    const env = await entorno();
    await pausarBot(env.DB, 'operadora@brunen.test', Math.floor(AHORA.getTime() / 1000) - 50_000);
    await revisionDiaria(env, AHORA);
    expect(avisosEn(env.DB).map((a) => a.resumen)).toEqual([expect.stringContaining('sigue en pausa')]);
  });

  it('si todo funciona, no deja ningún aviso', async () => {
    stubMundo({ hojas: HOJAS });
    const env = await entorno();
    const urgentes = await avisosUrgentesAlTelefono(env);
    await revisionDiaria(env, AHORA);
    expect([avisosEn(env.DB), urgentes]).toEqual([[], []]);
  });

  it('si la hoja PRECIOS cambió, avisa que el precio sugerido del panel quedó viejo (D71)', async () => {
    const precios = [
      ['Tipo', 'Desde', 'Hasta', 'Precio'],
      ['20', '1', '1', '4800'],
      ['20', '2', '3', '3300'],
      ['20', '4', '', '2750'],
      ['12', '1', '1', '2500'],
      ['12', '2', '', '2400'],
      ['10', '1', '', '2200'],
    ];
    stubMundo({ hojas: { ...HOJAS, PRECIOS: precios } });
    const env = await entorno();
    await revisionDiaria(env, AHORA);
    expect(avisosEn(env.DB).map((a) => a.resumen)).toEqual([expect.stringContaining('hoja PRECIOS tiene precios distintos')]);
    // Al día siguiente, con el aviso todavía abierto, no se repite.
    olvidarFallas();
    await revisionDiaria(env, new Date(AHORA.getTime() + 24 * 3600 * 1000));
    expect(avisosEn(env.DB)).toHaveLength(1);
  });

  it('con la hoja PRECIOS igual a la lista (en otro orden), no avisa nada', async () => {
    const precios = [
      ['Tipo', 'Desde', 'Hasta', 'Precio'],
      ['10', '1', '', '2200'],
      ['20', '1', '1', '4500'],
      ['20', '2', '3', '3300'],
      ['20', '4', '', '2750'],
      ['12', '1', '1', '2500'],
      ['12', '2', '', '2400'],
    ];
    stubMundo({ hojas: { ...HOJAS, PRECIOS: precios } });
    const env = await entorno();
    await revisionDiaria(env, AHORA);
    expect(avisosEn(env.DB)).toEqual([]);
  });

  it('un tropiezo de Meta que no es del token (un error 500) no levanta una falsa alarma', async () => {
    stubMundo({ hojas: HOJAS, whatsapp: 500 });
    const env = await entorno();
    await revisionDiaria(env, AHORA);
    expect(avisosEn(env.DB)).toEqual([]);
  });
});

describe('las copias nocturnas en la tarea programada (D120)', () => {
  const correr = (env: Env, instante: string) => {
    vi.setSystemTime(new Date(instante));
    return tareaProgramada(env, new Date(instante));
  };
  const copias = (db: Base) =>
    db.sql(
      "SELECT hoja, ultimo_id, ultimo_ok IS NOT NULL AS hecha FROM respaldos WHERE hoja != 'RESPALDO_PEDIDOS' ORDER BY hoja",
    ) as Array<{ hoja: string; ultimo_id: string; hecha: number }>;

  it('de madrugada hace una tanda en cada vuelta hasta completarlas; de día no copia', async () => {
    stubMundo({ hojas: HOJAS });
    const env = await entorno();
    await correr(env, '2026-11-10T14:05:00-03:00');
    expect(copias(env.DB)).toEqual([]);
    await correr(env, '2026-11-11T03:05:00-03:00');
    expect(copias(env.DB)).toEqual([{ hoja: 'RESPALDO_CLIENTES', ultimo_id: 'fin', hecha: 1 }]);
    await correr(env, '2026-11-11T03:10:00-03:00');
    await correr(env, '2026-11-11T03:15:00-03:00');
    expect(copias(env.DB).map((c) => [c.hoja, c.hecha])).toEqual([
      ['RESPALDO_CLIENTES', 1],
      ['RESPALDO_PAGOS', 1],
      ['RESPALDO_RENDICIONES', 1],
    ]);
  });

  it('si una copia lleva más de un día sin completarse, la revisión diaria deja un aviso', async () => {
    stubMundo({ hojas: HOJAS });
    const env = await entorno();
    env.DB.sql(
      `INSERT INTO respaldos (hoja, hasta, ultimo_id, filas, ultimo_ok, ultimo_error) VALUES ('RESPALDO_PAGOS', 20261108, 'fin', 3, ${T - 30 * 3600}, 'Google Sheets respondió 503') RETURNING hoja`,
    );
    await revisionDiaria(env, AHORA);
    expect(avisosEn(env.DB).map((a) => a.resumen)).toEqual([
      expect.stringContaining('copia nocturna de pagos en Google Sheets no se completa hace más de un día (Google Sheets respondió 503)'),
    ]);
  });
});

describe('la tarea programada del Worker (cada 5 minutos)', () => {
  async function correr(env: Env, instante: Date) {
    const pendientes: Promise<unknown>[] = [];
    const ctx: Contexto = { waitUntil: (p) => pendientes.push(p) };
    await worker.scheduled({ scheduledTime: instante.getTime(), cron: '*/5 * * * *' }, env, ctx);
    await Promise.all(pendientes);
  }

  it('pasa el vigía en cada corrida', async () => {
    stubMundo({ hojas: HOJAS });
    const env = await entorno();
    await recibido(env.DB, 'w.1', ANA, 300);
    await correr(env, AHORA);
    expect(avisosEn(env.DB)).toHaveLength(1);
  });

  it('la revisión diaria corre una sola vez al día, a las 7:30 de Santiago', async () => {
    stubMundo({ hojas: HOJAS, whatsapp: 401 });
    const env = await entorno();
    await correr(env, new Date('2026-11-10T07:25:00-03:00'));
    await correr(env, new Date('2026-11-10T07:35:00-03:00'));
    await correr(env, AHORA);
    expect(avisosEn(env.DB)).toEqual([]);
    await correr(env, new Date('2026-11-10T07:30:00-03:00'));
    expect(avisosEn(env.DB)).toHaveLength(1);
  });

  it('crea los pedidos fijos que tocan (D59)', async () => {
    stubMundo({ hojas: HOJAS });
    const env = await entorno();
    env.DB.sql(`INSERT INTO clientes (id, nombre, creado_en, actualizado_en) VALUES (1, 'Empresa Prueba', ${T}, ${T})`);
    env.DB.sql(`INSERT INTO telefonos_cliente (telefono, cliente_id, agregado_en) VALUES ('${ANA}', 1, ${T})`);
    env.DB.sql(`INSERT INTO pedidos_fijos (cliente_id, telefono, lineas, cada_dias, proxima_fecha, activo, creado_en, actualizado_en)
                VALUES (1, '${ANA}', '[{"tipo":"20L","cantidad":10}]', 7, '2026-11-11', 1, ${T}, ${T})`);
    await correr(env, AHORA);
    expect(env.DB.sql("SELECT fecha_entrega, estado FROM pedidos WHERE id LIKE 'F%'")).toEqual([
      { fecha_entrega: '2026-11-11', estado: 'Pendiente_Confirmacion' },
    ]);
  });

  it('una falla dentro de la tarea no la deja caída', async () => {
    stubMundo({ hojas: HOJAS });
    const rota = {
      prepare: () => ({
        bind: () => ({
          run: async () => {
            throw new Error('D1 caída');
          },
        }),
      }),
    };
    await expect(correr({ ...(await entorno()), DB: rota }, AHORA)).resolves.toBeUndefined();
  });
});
