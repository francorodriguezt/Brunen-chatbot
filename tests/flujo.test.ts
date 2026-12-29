import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BusquedaCliente, Cliente } from '../src/clientes';
import { MemoriaConversaciones } from '../src/conversacion';
import { proponerEntrega } from '../src/entrega';
import { atenderTexto, type Puertos } from '../src/flujo';
import { interpretar } from '../src/interprete';
import type { DatosPrevios } from '../src/pedidos';
import { TABLA_PRECIOS } from '../src/precios';
import type { TablaPrecios } from '../src/preciosHoja';
import * as textos from '../src/textos';
import { FERIADOS_2026_2027, crearBaseSqlite } from './ayudas';

afterEach(() => vi.restoreAllMocks());

// Miércoles 28 de octubre de 2026, 10:00 (Chile, UTC-3): ya pasó el corte de las 9:00, lo más pronto es el jueves 29.
const MIERCOLES_10 = new Date('2026-10-28T10:00:00-03:00');
const MIERCOLES_8 = new Date('2026-10-28T08:30:00-03:00');
const MIERCOLES_22 = new Date('2026-10-28T22:00:00-03:00');

// Todo ficticio: ningún dato real de clientes.
const ANA: Cliente = {
  telefono: '56911111111',
  nombre: 'Ana Prueba',
  direccion: 'Calle Falsa 123',
  comuna: 'Ñuñoa',
  tipo: 'normal',
  precioEspecial20L: null,
  envasesPendientes: 0,
  avisoHora: false,
  credito: '',
  notas: '',
  estado: 'activo',
  avisos: [],
};
const conocido = (cambios: Partial<Cliente> = {}): BusquedaCliente => ({ estado: 'encontrado', cliente: { ...ANA, ...cambios } });
const PRECIOS_HOJA: TablaPrecios = { tabla: TABLA_PRECIOS, origen: 'hoja', problemas: [] };

interface Opciones {
  cliente?: BusquedaCliente;
  ahora?: Date;
  precios?: TablaPrecios;
  feriados?: Set<string>;
  servicio?: {
    reducido: boolean;
    mensajeExcepcion: string;
    datosDeTransferencia?: string;
    confirmarSolo?: boolean;
    topeDelDia?: number | null;
  };
  sinMemoria?: boolean;
  puertos?: Partial<Puertos>;
}

/** Un cliente conversando con el bot: lo que hará index.ts, con la memoria en una base SQLite real. */
function conversacion(opciones: Opciones = {}) {
  const ahora = opciones.ahora ?? MIERCOLES_10;
  const db = crearBaseSqlite();
  const memoria = new MemoriaConversaciones(db);
  let n = 0;
  const puertos: Puertos = {
    memoria: opciones.sinMemoria ? null : memoria,
    buscarCliente: async () => opciones.cliente ?? conocido(),
    cargarPrecios: async () => opciones.precios ?? PRECIOS_HOJA,
    proponerEntrega: (solicitada) =>
      proponerEntrega({}, ahora, { cargar: async () => opciones.feriados ?? FERIADOS_2026_2027, solicitada }),
    servicio: async () => opciones.servicio ?? { reducido: false, mensajeExcepcion: '' },
    interpretar: async (texto) => ({ interpretacion: interpretar(texto), conIa: false }),
    ...opciones.puertos,
  };
  return {
    db,
    memoria,
    async decir(texto: string) {
      const { decision } = await atenderTexto({ texto, telefono: ANA.telefono, wamid: `wamid.T${++n}`, ahora }, puertos);
      return decision;
    },
  };
}

describe('pide para otro de sus lugares (D137)', () => {
  it('se anota para revisión y la respuesta no promete la dirección de su ficha', async () => {
    const d = await conversacion().decir('quiero 2 de 20 para la oficina por favor');
    expect(d.pedido).toMatchObject({ lineas: [{ tipo: '20L', cantidad: 2 }], direccion: 'Calle Falsa 123' });
    expect(d.respuesta).not.toContain('Entrega en');
    expect(d.respuesta).toContain('El valor te lo confirmamos');
    expect(d.alerta).toMatchObject({ tipo: 'pedido_revision', motivos: expect.arrayContaining([expect.stringContaining('"oficina"')]) });
  });

  it('si nombra el lugar antes de la cantidad, también se anota para revisión', async () => {
    const d = await conversacion().decir('para la oficina 2 de 20');
    expect(d.pedido).toMatchObject({ lineas: [{ tipo: '20L', cantidad: 2 }] });
    expect(d.respuesta).not.toContain('Entrega en');
    expect(d.alerta?.motivos).toEqual(expect.arrayContaining([expect.stringContaining('"oficina"')]));
  });

  it('para su casa sigue como siempre', async () => {
    const d = await conversacion().decir('quiero 2 de 20 para mi casa');
    expect(d.respuesta).toContain('Entrega en: Calle Falsa 123, Ñuñoa.');
  });

  it('con otra comuna tampoco promete la dirección de siempre', async () => {
    const d = await conversacion().decir('quiero 2 de 20 para Macul');
    expect(d.respuesta).not.toContain('Entrega en');
    expect(d.alerta?.motivos).toEqual(expect.arrayContaining([expect.stringContaining('Macul')]));
  });
});

describe('el bot confirma solo lo que es seguro (D126)', () => {
  const SERVICIO = { reducido: false, mensajeExcepcion: '', confirmarSolo: true, datosDeTransferencia: 'Banco Prueba\nCuenta 000000' };
  const confirmando = (cambios: Opciones = {}) => conversacion({ servicio: SERVICIO, ...cambios });

  it('cliente conocido con todo seguro: queda confirmado, con el día, el horario de despacho, el pago y los emojis', async () => {
    const d = await confirmando().decir('quiero 2 de 20 para el viernes');
    expect(d.pedido).toMatchObject({ estado: 'Pendiente_Confirmacion', confirmarSolo: true });
    expect(d.respuesta).toBe(
      '¡Listo Ana! ✅ Tu pedido quedó confirmado:\n- 2 bidones de 20 L: $6.600\n📅 Lo recibes viernes 30 de octubre.\n🕙 Despachamos entre las 10:00 y las 18:00 (no podemos dar una hora exacta).\n📍 Entrega en: Calle Falsa 123, Ñuñoa. Si cambiaste de dirección, escríbenos la nueva.\n♻️ Deja tus bidones vacíos listos para retirarlos al entregar (en conserjería si no vas a estar).\n¿Cómo prefieres pagar? 💳 Puedes pagar en efectivo al recibir o por transferencia, antes o después de la entrega. Si transfieres, los datos están abajo 👇 y nos mandas el comprobante por aquí. 🧾\nSi algo cambia, te avisamos por aquí. 🙌\n\n━━━━━━━━━━━━━━━\n*Datos para transferir*\nBanco Prueba\nCuenta 000000\nMonto: $6.600\n━━━━━━━━━━━━━━━',
    );
    // Si al guardar resulta que ya tenía otro pedido ese día, se le dice la versión "en revisión".
    expect(d.respuestaSiNoSeConfirma).toContain('📝 Anotamos tu pedido:');
    expect(d.respuestaSiNoSeConfirma).toContain('🔎 Lo estamos revisando');
    expect(d.respuestaSiNoSeConfirma).not.toContain('confirmado');
  });

  it('una indicación de entrega no es otro lugar: sigue confirmándose solo (D148)', async () => {
    // (Una hora pedida, como "a las 5", se revisa por su horario y no por el lugar: lo prueba `interprete.test.ts`.)
    for (const texto of ['2 de 20 en conserjería', '2 de 20 en mi casa', '2 de 20 a la entrada', '2 de 20 en el estacionamiento']) {
      const d = await confirmando().decir(texto);
      expect(d.pedido, texto).toMatchObject({ confirmarSolo: true });
      expect(d.respuesta, texto).toContain('📍 Entrega en: Calle Falsa 123, Ñuñoa.');
    }
  });

  it('el bot atiende y anota a cualquier hora: de noche, queda para el siguiente día de despacho y no habla de horario de atención', async () => {
    const d = await confirmando({ ahora: MIERCOLES_22 }).decir('quiero 2 de 20');
    expect(d.pedido).toMatchObject({ confirmarSolo: true, fechaEntrega: '2026-10-29' });
    expect(d.respuesta).toContain('📅 Lo recibes jueves 29 de octubre.');
    expect(d.respuesta).not.toContain('horario de atención');
    expect(d.respuesta).not.toContain('equipo atiende');
  });

  it('el mismo día si pide antes de las 9:00: se anota para hoy pero no se confirma solo (D128)', async () => {
    const d = await confirmando({ ahora: MIERCOLES_8 }).decir('quiero 2 de 20');
    expect(d.pedido).toMatchObject({ fechaEntrega: '2026-10-28' });
    expect(d.pedido?.confirmarSolo).toBeUndefined();
    expect(d.respuesta).toContain('📅 Entrega estimada: hoy, miércoles 28 de octubre.');
    expect(d.respuesta).toContain('🔎 Confirmamos si alcanzamos para hoy y te avisamos por aquí.');
    expect(d.respuesta).not.toContain('quedó confirmado');
    expect(d.alerta).toMatchObject({
      tipo: 'pedido_revision',
      motivos: expect.arrayContaining([expect.stringContaining('agenda alcanza')]),
    });
  });

  it('un sábado el despacho es hasta las 15:00', async () => {
    const viernes = new Date('2026-11-13T10:00:00-03:00');
    const d = await confirmando({ ahora: viernes }).decir('quiero 2 de 20');
    expect(d.pedido).toMatchObject({ fechaEntrega: '2026-11-14' });
    expect(d.respuesta).toContain('🕙 Despachamos entre las 10:00 y las 15:00');
  });

  it('si dijo cómo paga, se anota en vez de preguntarlo', async () => {
    const efectivo = await confirmando().decir('quiero 2 de 20, pago en efectivo');
    expect(efectivo.respuesta).toContain('💵 Anotamos que pagas en efectivo al recibir.');
    expect(efectivo.respuesta).not.toContain('¿Cómo prefieres pagar?');
    const transferencia = await confirmando().decir('quiero 2 de 20, pago por transferencia');
    expect(transferencia.respuesta).toContain('💳 Anotamos que pagas por transferencia. Los datos están abajo 👇');
    expect(transferencia.respuesta).toMatch(/\n\n━+\n\*Datos para transferir\*\nBanco Prueba\nCuenta 000000\nMonto: \$6\.600\n━+$/);
  });

  it('los datos para transferir van siempre al final, solos y entre dos líneas, para copiarlos (D182)', async () => {
    const BLOQUE = /\n\n━+\n\*Datos para transferir\*\nBanco Prueba\nCuenta 000000\n(?:Monto: [^\n]+\n)?━+$/;
    const reducido = {
      reducido: true,
      mensajeExcepcion: 'Hoy vamos con atraso.',
      confirmarSolo: true,
      datosDeTransferencia: 'Banco Prueba\nCuenta 000000',
    };
    for (const texto of ['quiero 2 de 20', 'quiero 2 de 20, como les pago?', 'como pago?', 'por transferencia']) {
      const d = await confirmando({ servicio: reducido }).decir(texto);
      expect(d.respuesta, texto).toMatch(BLOQUE);
      expect(d.respuesta, texto).toContain('Hoy vamos con atraso.');
      expect(d.respuesta?.match(/Banco Prueba/g), texto).toHaveLength(1);
    }
    // También en la versión que se manda si al guardar no se pudo confirmar.
    expect((await confirmando().decir('quiero 2 de 20')).respuestaSiNoSeConfirma).toMatch(BLOQUE);
    // Sin un precio seguro no se dice un monto.
    const enRevision = await confirmando({ servicio: reducido }).decir('quiero 2 de 20 para la oficina');
    expect(enRevision.respuesta).toMatch(BLOQUE);
    expect(enRevision.respuesta).not.toContain('Monto:');
  });

  it('si además pregunta cómo pagar, no se repite la pregunta del pago', async () => {
    const d = await confirmando().decir('quiero 2 de 20, como les pago?');
    expect(d.respuesta?.match(/Datos para transferir/g)).toHaveLength(1);
    expect(d.respuesta).not.toContain('¿Cómo prefieres pagar?');
  });

  it('sin datos de transferencia en la hoja, pregunta cómo paga pero no inventa datos', async () => {
    const d = await confirmando({ servicio: { reducido: false, mensajeExcepcion: '', confirmarSolo: true } }).decir('quiero 2 de 20');
    expect(d.respuesta).toContain('¿Cómo prefieres pagar? 💳 Puedes pagar en efectivo al recibir o por transferencia');
    expect(d.respuesta).toContain('Si quieres transferir, te enviamos los datos.');
    expect(d.respuesta).not.toContain('Datos para transferir');
  });

  describe('lo dudoso sigue a una persona: no se confirma solo ni se le dice "confirmado"', () => {
    const noConfirma = (d: Awaited<ReturnType<ReturnType<typeof conversacion>['decir']>>) => {
      expect(d.pedido?.confirmarSolo).toBeUndefined();
      expect(d.respuestaSiNoSeConfirma).toBeUndefined();
      expect(d.respuesta).not.toContain('quedó confirmado');
      expect(d.respuesta).toContain('🔎 Lo estamos revisando');
    };

    it('con CONFIRMAR_SOLO apagado (o sin leer la hoja)', async () => {
      noConfirma(await conversacion({ servicio: { reducido: false, mensajeExcepcion: '', confirmarSolo: false } }).decir('quiero 2 de 20'));
      noConfirma(await conversacion({ servicio: { reducido: false, mensajeExcepcion: '' } }).decir('quiero 2 de 20'));
    });

    it('un cliente con precio especial o ficha con avisos', async () => {
      noConfirma(await confirmando({ cliente: conocido({ avisos: ['Precio especial sin definir'] }) }).decir('quiero 2 de 20'));
    });

    it('una empresa (siempre una persona)', async () => {
      noConfirma(await confirmando({ cliente: conocido({ tipo: 'empresa' }) }).decir('quiero 2 de 20'));
    });

    it('pidió para otro lugar', async () => {
      noConfirma(await confirmando().decir('quiero 2 de 20 para la oficina'));
      noConfirma(await confirmando().decir('para la oficina 2 de 20'));
      // La casa de otra persona y "a la oficina" o "en la bodega" también son otro lugar (D148).
      noConfirma(await confirmando().decir('2 de 20 para la casa de mi mamá'));
      noConfirma(await confirmando().decir('mándame 2 de 20 a la oficina'));
      noConfirma(await confirmando().decir('2 de 20 en la bodega'));
      noConfirma(await confirmando().decir('2 de 20 donde mi mamá'));
      // Aunque diga también la comuna de su ficha (Ñuñoa): la oficina de Ñuñoa no es su casa de Ñuñoa (D148, simulador).
      noConfirma(await confirmando().decir('2 de 20 a la oficina, Ñuñoa'));
      noConfirma(await confirmando().decir('2 de 20 para la oficina en Ñuñoa'));
      noConfirma(await confirmando().decir('2 de 20 a la casa de mi mamá en Ñuñoa'));
      noConfirma(await confirmando().decir('mándame 2 de 20 donde mi mamá, Ñuñoa'));
      noConfirma(await confirmando().decir('2 de 20 en la bodega de Ñuñoa'));
    });

    it('un minimarket que pide "al local" no pidió para otro lugar: su ficha es el local; un hogar sí (revisión de D148)', async () => {
      const minimarket = await conversacion({ cliente: conocido({ tipo: 'mayorista' }) }).decir('5 de 20 al local');
      expect((minimarket.alerta?.motivos ?? []).join(' ')).not.toContain('Pidió para');
      const hogar = await conversacion().decir('5 de 20 al local');
      expect((hogar.alerta?.motivos ?? []).join(' ')).toContain('Pidió para "local"');
      // El local de otra persona sigue siendo otro lugar, también para un minimarket.
      const ajeno = await conversacion({ cliente: conocido({ tipo: 'mayorista' }) }).decir('5 de 20 al local de mi hermano');
      expect((ajeno.alerta?.motivos ?? []).join(' ')).toContain('Pidió para');
    });

    it('avisó que se mudó dentro del pedido: no se le promete la dirección vieja de su ficha (D148)', async () => {
      for (const texto of [
        '2 de 20, me cambié a Calle Nueva 456, Ñuñoa',
        '2 de 20. Me mudé, la nueva es Los Aromos 77',
        'quiero 2 de 20, ahora vivo en Los Aromos 77',
        '2 de 20, mi dirección ahora es Los Aromos 77',
        'ya no vivo en Calle Falsa, mándame 2 de 20 a Los Aromos 77',
      ]) {
        const d = await confirmando().decir(texto);
        noConfirma(d);
        expect(d.respuesta, texto).not.toContain('Calle Falsa 123');
        expect(d.alerta, texto).toMatchObject({
          tipo: 'pedido_revision',
          motivos: expect.arrayContaining([expect.stringContaining('cambió de dirección')]),
        });
      }
    });

    it('dejó la cantidad por elegir ("2 o 3", "de 2 a 3", "entre 2 y 3", "2-3", "2/3"): el bot no elige por él (D148)', async () => {
      for (const texto of [
        '2 o 3 de 20',
        'dos o tres de 20',
        'de 2 a 3 bidones de 20',
        'entre 2 y 3 de 20',
        '2-3 de 20',
        '2/3 de 20',
        'unos 3 o 4 de 20',
        '2 de 20 o 3 de 12',
      ]) {
        const d = await confirmando().decir(texto);
        noConfirma(d);
        expect(d.alerta, texto).toMatchObject({
          tipo: 'pedido_revision',
          motivos: expect.arrayContaining([expect.stringContaining('confirma cuántos')]),
        });
      }
    });

    it('"si puedes 3" después de 2: el bot no elige cuántos (hueco de D148)', async () => {
      const d = await confirmando().decir('2 de 20, si puedes 3');
      noConfirma(d);
      expect(d.alerta).toMatchObject({
        tipo: 'pedido_revision',
        motivos: expect.arrayContaining([expect.stringContaining('confirma cuántos')]),
      });
    });

    it('dejó el día por elegir ("viernes o sábado"): el bot no elige por él (hueco de D148)', async () => {
      for (const texto of ['2 de 20 para el viernes o sábado', 'mándame 2 de 20 el lunes o martes']) {
        const d = await confirmando().decir(texto);
        noConfirma(d);
        expect(d.alerta, texto).toMatchObject({
          tipo: 'pedido_revision',
          motivos: expect.arrayContaining([expect.stringContaining('Dejó el día por elegir')]),
        });
      }
      // Un solo día sigue confirmándose solo.
      expect((await confirmando().decir('2 de 20 para el viernes')).pedido).toMatchObject({ confirmarSolo: true });
    });

    it('pidió dos fechas distintas con "para": el bot no se queda con la primera sin avisar (exploración, D149)', async () => {
      for (const texto of ['quiero 2 de 20 para mañana para el 15 de enero', 'necesito 3 de 20 para el viernes para hoy']) {
        const d = await confirmando().decir(texto);
        noConfirma(d);
        expect(d.alerta, texto).toMatchObject({
          tipo: 'pedido_revision',
          motivos: expect.arrayContaining([expect.stringContaining('más de una fecha')]),
        });
      }
      // El mismo día dicho con dos palabras ("viernes 11 de diciembre", "hoy lunes") no son dos fechas.
      for (const texto of [
        'quiero 2 de 20 para el viernes 11 de diciembre',
        'quiero 2 de 20 para el viernes 11/12',
        'necesito 2 de 20 para mañana jueves',
      ]) {
        const d = await confirmando().decir(texto);
        expect(d.alerta?.motivos?.join(' ') ?? '', texto).not.toContain('más de una fecha');
      }
    });

    it('dice que es una empresa o que tiene plan mensual: aunque su ficha sea de hogar, lo ve una persona (exploración, D149)', async () => {
      for (const texto of ['quiero 3 de 20, somos una empresa', 'necesito 2 de 20 es para el plan mensual']) {
        const d = await confirmando().decir(texto);
        noConfirma(d);
        expect(d.alerta?.motivos?.join(' '), texto).toContain('empresa');
      }
    });

    it('un número después del tamaño («bidón de 20: 3») no se lee como un bidón: se anota y lo ve una persona (exploración, D151)', async () => {
      for (const texto of ['quiero bidón de 20: 3', 'quiero botellón de 12 lts: 2']) {
        const d = await confirmando().decir(texto);
        noConfirma(d);
        expect(d.alerta?.motivos?.join(' '), texto).toContain('número después del tamaño');
      }
    });

    it('un cliente conocido que escribe otra calle con número, o «otra dirección», no se confirma solo con la dirección de su ficha (revisión, D151)', async () => {
      for (const texto of [
        'necesito 3 de 20 pero en otra dirección, Av Apoquindo 1234',
        'mándame 3 de 20 a Av Apoquindo 1234',
        'quiero 3 de 20 para Pasaje Los Olmos 55',
        'quiero 3 de 20 pero a otra dirección',
      ]) {
        const d = await confirmando().decir(texto);
        noConfirma(d);
        expect(d.alerta?.motivos?.join(' '), texto).toMatch(/otra dirección|Pidió para/);
        expect(d.respuesta, texto).not.toContain('Entrega en');
      }
    });

    it('si escribe la misma calle de su ficha, o solo un departamento, el pedido sigue confirmándose solo (revisión, D151)', async () => {
      for (const texto of ['mándame 3 de 20 a Calle Falsa 123', 'quiero 3 de 20 para el depto 502']) {
        const d = await confirmando().decir(texto);
        expect(d.pedido?.confirmarSolo, texto).toBe(true);
      }
    });
    it('una alternativa condicional («y si no tienen 2 de 12») no se cobra como firme: se anota y lo ve una persona (revisión, D151)', async () => {
      for (const texto of [
        '3 de 20 y si no tienen 2 de 12',
        'quiero 3 de 20, si no hay 2 de 12',
        'mándame 3 de 20 o en su defecto 2 de 12',
      ]) {
        const d = await confirmando().decir(texto);
        noConfirma(d);
        expect(d.alerta?.motivos?.join(' '), texto).toContain('alternativa');
      }
    });

    it('«igual que el pedido del lunes» nombra un pedido anterior, no la fecha de entrega: se anota y lo ve una persona (revisión, D151)', async () => {
      for (const texto of [
        '3 de 20 igual que el pedido del lunes',
        '3 de 20 como el del viernes',
        'mándame lo mismo del martes, 3 de 20',
      ]) {
        const d = await confirmando().decir(texto);
        noConfirma(d);
        expect(d.alerta?.motivos?.join(' '), texto).toContain('pedido anterior');
      }
      // Con «para» sí es la fecha pedida.
      expect((await confirmando().decir('3 de 20 como siempre para el lunes')).pedido?.confirmarSolo).toBe(true);
    });
    it('una cantidad aproximada o con límite («unos 3», «máximo 3», «aunque sea 2») o un deseo («ojalá 2 de 12») no se confirma sola (revisión, D151)', async () => {
      for (const texto of [
        'unos 3 de 20',
        'más o menos 3 de 20',
        'hasta 3 de 20',
        'por lo menos 3 de 20',
        '3 de 20 aunque sea 2',
        '3 de 20 como máximo',
      ]) {
        const d = await confirmando().decir(texto);
        noConfirma(d);
        expect(d.alerta?.motivos?.join(' '), texto).toContain('aproximada');
      }
      const deseo = await confirmando().decir('3 de 20 y ojalá 2 de 12');
      noConfirma(deseo);
      expect(deseo.alerta?.motivos?.join(' ')).toContain('alternativa');
      // Un pedido firme con «como siempre» o con una fecha no se toca.
      for (const texto of ['3 de 20 como siempre', 'quiero 3 de 20 para el viernes']) {
        expect((await confirmando().decir(texto)).pedido?.confirmarSolo, texto).toBe(true);
      }
    });
    it('un pedido urgente («ahora mismo», «de inmediato», «lo antes posible») se anota y lo ve una persona, que sabe si alcanza antes (revisión, D151)', async () => {
      for (const texto of [
        '3 de 20 ahora mismo',
        '3 de 20 de inmediato',
        'necesito urgente 3 de 20',
        '3 de 20 lo antes posible',
        'me urge 3 de 20',
      ]) {
        const d = await confirmando().decir(texto);
        noConfirma(d);
        expect(d.alerta?.motivos?.join(' '), texto).toContain('urgente');
      }
      expect((await confirmando().decir('3 de 20 para el viernes')).pedido?.confirmarSolo).toBe(true);
    });
    it('cantidades en dos días distintos («3 el lunes y 2 el jueves») no se juntan con precio de tramo: se anota sin precio y lo ve una persona (revisión, D151)', async () => {
      for (const texto of ['3 de 20 el lunes y 2 de 20 el jueves', 'mándame 3 de 20 mañana y otros 2 de 20 el viernes']) {
        const d = await confirmando().decir(texto);
        noConfirma(d);
        expect(d.respuesta, texto).not.toContain('$');
        expect(d.alerta?.motivos?.join(' '), texto).toContain('más de una fecha');
      }
    });
    it('«pago el viernes» sin otra fecha no se confirma para ese viernes: se anota y lo ve una persona (revisión, D151)', async () => {
      for (const texto of ['3 de 20, pago el viernes', '3 de 20 y te pago el lunes', '3 de 20, transfiero el lunes']) {
        const d = await confirmando().decir(texto);
        noConfirma(d);
        expect(d.alerta?.motivos?.join(' '), texto).toContain('día de pago');
      }
      // Con la fecha de entrega dicha, el día de pago no molesta.
      expect((await confirmando().decir('3 de 20 para el viernes, pago el lunes')).pedido?.confirmarSolo).toBe(true);
    });
    it('un pedido que pide otro precio o un descuento («a 3000 cada uno», «con descuento») no se confirma al precio de lista: lo ve una persona (revisión, D151)', async () => {
      for (const texto of [
        '3 de 20 a 3000 cada uno',
        '3 de 20 con descuento',
        'mándame 3 de 20 a $3.000 c/u',
        '3 de 20 pero más barato',
        '3 de 20, ¿me hacen un descuento?',
      ]) {
        const d = await confirmando().decir(texto);
        noConfirma(d);
        expect(d.respuesta, texto).not.toContain('$');
        expect(d.alerta?.motivos?.join(' '), texto).toContain('precio');
      }
      // Un pedido normal, o que habla de cuánto es, no se toca.
      expect((await confirmando().decir('3 de 20 para el viernes')).pedido?.confirmarSolo).toBe(true);
    });
    it('«lo de siempre» con un cambio («pero 4», «agrega 2», «sin los vacíos») no repite el pedido anterior: lo ve una persona (revisión, D151)', async () => {
      for (const texto of [
        'lo de siempre pero 4',
        'lo de siempre pero de 12',
        'lo de siempre, agrega 2',
        'lo de siempre pero sin los vacíos',
      ]) {
        const c = confirmando();
        await c.decir('quiero 3 de 20');
        const d = await c.decir(texto);
        expect(d.pedido, texto).toBeUndefined();
        expect(d.respuesta, texto).not.toContain('confirmado');
        expect(d.respuesta, texto).toContain('Una persona del equipo');
        expect(d.alerta, texto).toBeDefined();
      }
      // Un repetir sin cambios, con o sin fecha, sigue confirmándose.
      for (const texto of [
        'lo de siempre',
        'lo de siempre para el viernes',
        'lo de siempre para el 30',
        'lo de siempre por favor',
        'lo de siempre pero mañana',
      ]) {
        const c = confirmando();
        await c.decir('quiero 3 de 20');
        expect((await c.decir(texto)).pedido?.confirmarSolo, texto).toBe(true);
      }
    });

    it('«lo de siempre y 2 de 12 más» anota solo lo nuevo y lo ve una persona, que le suma lo habitual (revisión, D151)', async () => {
      const c = confirmando();
      await c.decir('quiero 3 de 20');
      for (const texto of ['lo de siempre y 2 de 12 más', 'mándame lo habitual más 2 de 12']) {
        const d = await c.decir(texto);
        noConfirma(d);
        expect(d.alerta?.motivos?.join(' '), texto).toContain('lo habitual');
      }
      // «Como siempre» con la cantidad dicha es un pedido normal.
      expect((await c.decir('3 de 20 como siempre')).pedido?.confirmarSolo).toBe(true);
    });
    it('un pedido que las reglas no entendieron y leyó la IA de respaldo no se confirma solo: lo ve una persona (revisión, D151)', async () => {
      const conIa = confirmando({ puertos: { interpretar: async (texto) => ({ interpretacion: interpretar(texto), conIa: true }) } });
      const d = await conIa.decir('quiero 2 de 20 para el viernes');
      noConfirma(d);
      expect(d.alerta?.motivos?.join(' ')).toContain('IA');
      // Sin la IA, el mismo mensaje sigue confirmándose solo.
      expect((await confirmando().decir('quiero 2 de 20 para el viernes')).pedido?.confirmarSolo).toBe(true);
    });
    it('habla con duda ("no sé si", "tal vez", "estoy pensando"): no se confirma solo algo que ni él sabe si quiere (exploración, D149)', async () => {
      for (const texto of ['no sé si pedir 3 de 20', 'estoy pensando en pedir 3 de 20', 'creo que voy a necesitar 3 de 20 más adelante']) {
        const d = await confirmando().decir(texto);
        noConfirma(d);
        expect(d.alerta?.motivos?.join(' '), texto).toContain('Habló con duda');
      }
    });

    it('un lugar después de la fecha ("para el viernes para la oficina") también es otro lugar (exploración, D149)', async () => {
      for (const texto of [
        'quiero 6 de 20 para el viernes para la casa de mi mamá',
        'quiero 6 bidones de 12 para mañana y para la oficina',
      ]) {
        const d = await confirmando().decir(texto);
        noConfirma(d);
        expect(d.alerta?.motivos?.join(' '), texto).toContain('Pidió para');
      }
    });

    it('corrigió la cantidad en el mismo mensaje ("no quiero 2, quiero 3"): no se adivina cuál vale (D148)', async () => {
      // ("me equivoqué, son 3 de 20" ni se lee como pedido: ya lo ve una persona.)
      for (const texto of ['no quiero 2 de 20, quiero 3', 'no, 3 de 20', 'quise decir 3 de 20', '2 de 20, no 3']) {
        const d = await confirmando().decir(texto);
        noConfirma(d);
        expect(d.alerta, texto).toMatchObject({
          tipo: 'pedido_revision',
          motivos: expect.arrayContaining([expect.stringContaining('confirma cuántos')]),
        });
      }
    });

    it('pidió además algo que no es un bidón (dispensador, tapas, vasos...): se anotan los bidones y una persona ve lo otro (D148)', async () => {
      for (const texto of ['2 de 20 y un dispensador', '2 de 20 y 2 tapas', '2 de 20 y vasos', '2 de 20 y una bomba', '2 de 20 y hielo']) {
        const d = await confirmando().decir(texto);
        noConfirma(d);
        expect(d.pedido, texto).toMatchObject({ lineas: [{ tipo: '20L', cantidad: 2 }] });
        expect(d.alerta, texto).toMatchObject({
          tipo: 'pedido_revision',
          motivos: expect.arrayContaining([expect.stringContaining('no es un bidón')]),
        });
      }
    });

    it('una entrega para dentro de más de tres semanas no se confirma sola: puede ser una fecha mal escrita (D148)', async () => {
      // El 5 de octubre ya pasó este año: el bot la lleva al año siguiente y no debe prometer una entrega para dentro de un año.
      const pasada = await confirmando().decir('2 de 20 para el 5 de octubre');
      noConfirma(pasada);
      expect(pasada.pedido?.fechaEntrega).toBe('2027-10-05');
      expect(pasada.alerta?.motivos).toEqual(expect.arrayContaining([expect.stringContaining('fecha lejana')]));
      // Cuatro semanas adelante también la mira una persona; dos semanas adelante, no.
      noConfirma(await confirmando().decir('2 de 20 para el 20 de noviembre'));
      const cerca = await confirmando().decir('2 de 20 para el 13 de noviembre');
      expect(cerca.pedido).toMatchObject({ confirmarSolo: true, fechaEntrega: '2026-11-13' });
    });

    it('lo parecido que sí se confirma solo: dos pedidos de tamaños distintos, una llave o un número de departamento (D148)', async () => {
      for (const texto of [
        '2 de 20 y 2 de 12',
        'dos de 20 y uno de 12',
        '2 de 20, dejo la llave en conserjería',
        '2 de 20 al depto 502',
        '2 de 20, mi dirección es Calle Falsa 123',
        '2 de 20, no tengo efectivo',
        // Su propia comuna sola no es otro lugar; "la quincena" de un pago no es una fecha de entrega.
        '2 de 20 en Ñuñoa',
        '2 de 20 para Ñuñoa',
        '2 de 20, pago a la quincena',
      ]) {
        const d = await confirmando().decir(texto);
        expect(d.pedido, texto).toMatchObject({ confirmarSolo: true });
      }
    });

    it('con la hoja CLIENTES caída (se anota igual, sin ficha, y una persona lo revisa)', async () => {
      const d = await confirmando({ cliente: { estado: 'no_disponible' } }).decir('quiero 2 de 20');
      expect(d.pedido?.confirmarSolo).toBeUndefined();
      expect(d.respuestaSiNoSeConfirma).toBeUndefined();
      expect(d.respuesta).not.toContain('quedó confirmado');
    });

    it('con la hoja CLIENTES caída pero un pedido anterior que lo identifica', async () => {
      const previo: DatosPrevios = {
        idPedido: 'P261001-ABCDE',
        nombre: 'Ana Torres',
        direccion: 'Av. Irarrázaval 2345',
        comuna: 'Ñuñoa',
        notasRepartidor: '',
      };
      const d = await confirmando({
        cliente: { estado: 'no_disponible' },
        puertos: { buscarPedidoAnterior: async () => previo },
      }).decir('quiero 2 de 20');
      noConfirma(d);
    });

    it('con la hoja de precios de respaldo', async () => {
      noConfirma(
        await confirmando({ precios: { tabla: TABLA_PRECIOS, origen: 'respaldo', problemas: ['hoja dañada'] } }).decir('quiero 2 de 20'),
      );
    });

    it('sin feriados del año cargados', async () => {
      const d = await confirmando({ feriados: new Set<string>() }).decir('quiero 2 de 20');
      expect(d.pedido?.confirmarSolo).toBeUndefined();
      expect(d.respuesta).not.toContain('quedó confirmado');
    });

    it('una cantidad inusual, envases nuevos o un tamaño supuesto', async () => {
      noConfirma(await confirmando().decir('quiero 30 de 20'));
      noConfirma(await confirmando().decir('quiero 2 de 20 y 2 envases nuevos'));
    });

    it('habla de vacíos en el pedido', async () => {
      noConfirma(await confirmando().decir('quiero 2 de 20 y te dejo 2 vacíos'));
    });

    it('un cliente nuevo o sin ficha no se confirma solo: pide sus datos', async () => {
      const d = await confirmando({ cliente: { estado: 'nuevo' } }).decir('quiero 2 de 20');
      expect(d.pedido?.confirmarSolo).toBeUndefined();
      expect(d.respuesta).toContain('¿me dices tu nombre y tu dirección con comuna 📍?');
    });

    it('un cliente bloqueado no anota nada', async () => {
      const d = await confirmando({ cliente: conocido({ estado: 'bloqueado' }) }).decir('quiero 2 de 20');
      expect(d.pedido).toBeUndefined();
    });
  });
});

describe('lo que el bot ya no deja pasar (D127)', () => {
  const SERVICIO = { reducido: false, mensajeExcepcion: '', confirmarSolo: true, datosDeTransferencia: 'Banco Prueba\nCuenta 000000' };
  const confirmando = (cambios: Opciones = {}) => conversacion({ servicio: SERVICIO, ...cambios });

  describe('una fecha que no entiende no se confirma ni se promete', () => {
    it.each([
      'para la semana que viene 4 de 20',
      '2 de 20 pal finde',
      'necesito 2 de 20 para el fin de semana',
      '2 de 20 para fin de mes',
      '3 de 20 en dos semanas',
      '2 de 20 después del 20',
      '2 de 20 a principios de enero',
      '4 de 20 para el mes que viene',
      '2 de 20 para navidad',
      // Otras formas de decir una fecha que el bot no calcula (D148).
      '2 de 20 para la semana del 14',
      '2 de 20 la semana del lunes 16',
      '2 de 20 para la última semana de noviembre',
      '2 de 20 a fines de año',
    ])('"%s"', async (texto) => {
      const d = await confirmando().decir(texto);
      expect(d.pedido).toBeDefined();
      expect(d.pedido?.confirmarSolo).toBeUndefined();
      expect(d.pedido?.observaciones).toContain('No se entendió la fecha');
      expect(d.respuesta).toContain('📅 La fecha de entrega te la confirmamos a la brevedad.');
      expect(d.respuesta).not.toContain('quedó confirmado');
      expect(d.alerta?.tipo).toBe('pedido_revision');
    });

    it('una fecha clara sigue confirmándose sola', async () => {
      const d = await confirmando().decir('2 de 20 para el 9 de noviembre');
      expect(d.pedido?.confirmarSolo).toBe(true);
    });
  });

  describe('la hora que pide', () => {
    it('no se confirma sola: se anota para el repartidor y se le dice que se revisa', async () => {
      const d = await confirmando().decir('pueden venir después de las 5, 2 de 20');
      expect(d.pedido?.confirmarSolo).toBeUndefined();
      expect(d.pedido?.notasRepartidor).toContain('Pidió horario: «después de las 5»');
      expect(d.respuesta).toContain('Anotamos tu preferencia de horario («después de las 5»)');
      expect(d.respuesta).not.toContain('quedó confirmado');
      expect(d.alerta?.tipo).toBe('pedido_revision');
    });

    it('"mañana en la mañana": el día es mañana y la hora la revisa una persona', async () => {
      const d = await confirmando().decir('mañana en la mañana 2 de 20');
      expect(d.pedido).toMatchObject({ fechaEntrega: '2026-10-29' });
      expect(d.pedido?.confirmarSolo).toBeUndefined();
      expect(d.pedido?.notasRepartidor).toContain('«en la mañana»');
    });

    it('"después del 20" es un día, no una hora', async () => {
      const d = await confirmando().decir('2 de 20 después del 20');
      expect(d.pedido?.notasRepartidor).not.toContain('Pidió horario');
    });
  });

  it('una indicación para el repartidor queda en sus notas y no impide confirmar', async () => {
    const d = await confirmando().decir('2 de 20, toquen el timbre del depto 4');
    expect(d.pedido?.confirmarSolo).toBe(true);
    // Solo la frase de la indicación, no el pedido entero (D145).
    expect(d.pedido?.notasRepartidor).toContain('Cliente dice: «toquen el timbre del depto 4»');
    expect(d.pedido?.notasRepartidor).not.toContain('2 de 20');
    expect(d.respuesta).toContain('🗒️ Anotamos tu indicación para el repartidor.');
  });

  describe('"¿para hoy se puede?" se contesta con el corte de las 9:00 y no crea un pedido', () => {
    it.each(['para hoy se puede?', 'alcanzo para hoy?', 'cuanto se demoran?', 'aún se puede pedir para hoy?'])('"%s"', async (texto) => {
      const d = await confirmando().decir(texto);
      expect(d.pedido).toBeUndefined();
      expect(d.alerta).toBeUndefined();
      expect(d.respuesta).toContain('hasta las 9:00 salen el mismo día');
      expect(d.respuesta).toContain('la entrega más cercana es el jueves 29 de octubre');
      expect(d.respuesta).toContain('🕙 Despachamos entre las 10:00 y las 18:00');
    });

    it('antes de las 9:00 lo anota para hoy pero no lo promete: confirma si la agenda alcanza (D145)', async () => {
      const d = await confirmando({ ahora: MIERCOLES_8 }).decir('alcanzo para hoy?');
      expect(d.respuesta).toContain(
        'Si lo pides ahora, lo anotamos para hoy, miércoles 28 de octubre, y confirmamos si la agenda alcanza.',
      );
      expect(d.respuesta).not.toContain('te lo llevamos hoy');
    });

    it('con bidones nombrados es un pedido', async () => {
      const d = await confirmando().decir('mándame 2 de 20, llegan hoy?');
      expect(d.pedido).toBeDefined();
    });
  });

  it.each(['me llegó 1 bidón menos', 'el pedido llegó incompleto', 'me faltaron 2 bidones'])(
    'un faltante ("%s") es un reclamo',
    async (texto) => {
      const d = await confirmando().decir(texto);
      expect(d.pedido).toBeUndefined();
      expect(d.alerta?.tipo).toBe('reclamo');
    },
  );

  describe('cómo paga', () => {
    it('tarjeta u otro medio lo confirma una persona', async () => {
      for (const texto of ['puedo pagar con tarjeta?', 'aceptan redcompra?', 'se puede pagar con débito?']) {
        const d = await confirmando().decir(texto);
        expect(d.respuesta, texto).toBe(textos.pagoConOtroMedio());
        expect(d.alerta, texto).toMatchObject({ tipo: 'pago' });
      }
    });

    it('"efectivo" y "transfiero" se anotan en su pedido sin molestar a una persona', async () => {
      const efectivo = await confirmando().decir('efectivo');
      expect(efectivo.formaDePago).toEqual({ forma: 'efectivo' });
      expect(efectivo.respuesta).toBe('💵 ¡Anotado! Pagas en efectivo al recibir. ¡Gracias!');
      expect(efectivo.alerta).toBeUndefined();
      const transferencia = await confirmando().decir('transfiero');
      expect(transferencia.formaDePago).toEqual({ forma: 'transferencia' });
      expect(transferencia.respuesta).toContain('Banco Prueba\nCuenta 000000');
      expect(transferencia.alerta).toBeUndefined();
    });

    it('transferencia sin datos en la hoja, tarjeta o un mensaje largo los ve una persona', async () => {
      const sinDatos = await conversacion({ servicio: { reducido: false, mensajeExcepcion: '', confirmarSolo: true } }).decir('transfiero');
      expect(sinDatos.formaDePago).toBeUndefined();
      expect(sinDatos.alerta).toMatchObject({ tipo: 'pago' });
      const tarjeta = await confirmando().decir('pago con redcompra');
      expect(tarjeta.formaDePago).toBeUndefined();
      expect(tarjeta.alerta).toMatchObject({ tipo: 'pago' });
    });
  });

  it('"el repartidor no vino" es un reclamo', async () => {
    const d = await confirmando().decir('el repartidor no vino');
    expect(d.pedido).toBeUndefined();
    expect(d.alerta?.tipo).toBe('reclamo');
  });

  it('un agradecimiento por el servicio no se responde', async () => {
    for (const texto of ['gracias por el servicio', 'muchas gracias por la atención']) {
      const d = await confirmando().decir(texto);
      expect(d.respuesta, texto).toBeNull();
    }
  });

  it('"¿me confirman el pedido?" con un pedido confirmado dice cómo está', async () => {
    const charla = confirmando({
      puertos: { estadoDeMiPedido: async () => ({ tipo: 'agendado', fecha: '2026-10-29' }) },
    });
    const d = await charla.decir('me confirman el pedido?');
    expect(d.respuesta).toContain('✅ Tu pedido está confirmado para el jueves 29 de octubre.');
  });

  it('"mejor no" mientras el bot espera su dirección no borra el pedido: se le pregunta por qué y lo ve una persona', async () => {
    const c = confirmando({ cliente: { estado: 'nuevo' } });
    await c.decir('quiero 2 de 20');
    const d = await c.decir('mejor no');
    expect(d.respuesta).toBe(textos.preguntarMotivoDeCancelacion());
    expect(d.alerta?.tipo).toBe('escalamiento');
    expect(d.memoria).toEqual({ accion: 'guardar', estado: { espera: 'motivo_cancelacion', items: [] } });
  });

  it('avisa que cambió de dirección: se le agradece y lo ve una persona', async () => {
    const d = await confirmando().decir('cambié de dirección, ahora vivo en Av. Grecia 1234 Peñalolén');
    expect(d.pedido).toBeUndefined();
    expect(d.respuesta).toBe(textos.cambioDeDireccion());
    expect(d.alerta?.resumen).toContain('cambió de dirección');
  });

  it('si no le alcanza para el día que pidió, se lo dice y le deja salida', async () => {
    const d = await confirmando().decir('2 de 20 para hoy');
    expect(d.respuesta).toContain(
      '📅 Para ese día ya no alcanzamos; la entrega más cercana es jueves 29 de octubre. Si no te sirve ese día, avísanos por aquí.',
    );
  });
});

describe('lo que dejó la medición con los chats reales (D128)', () => {
  const SERVICIO = { reducido: false, mensajeExcepcion: '', confirmarSolo: true };
  const confirmando = (cambios: Opciones = {}) => conversacion({ servicio: SERVICIO, ...cambios });

  describe('un cliente nuevo que ya escribió su dirección en el pedido no la repite', () => {
    it('se anota con esa dirección, se le confirma dónde se entrega y lo confirma una persona', async () => {
      const d = await confirmando({ cliente: { estado: 'nuevo' } }).decir(
        'necesito 7 bidones de 20, empresa Prueba, Calle Falsa 277, las condes',
      );
      expect(d.pedido).toMatchObject({ direccion: 'Calle Falsa 277, Las Condes', comuna: 'Las Condes', estado: 'Pendiente_Confirmacion' });
      expect(d.pedido?.confirmarSolo).toBeUndefined();
      expect(d.pedido?.observaciones).toContain('dio su dirección en el primer mensaje; falta su nombre');
      expect(d.respuesta).toContain('📍 Entrega en: Calle Falsa 277, Las Condes.');
      expect(d.respuesta).not.toContain('¿me dices tu nombre y tu dirección');
      expect(d.alerta?.tipo).toBe('cliente_nuevo');
      expect(d.memoria).toEqual({ accion: 'borrar' });
    });

    it('sin el "vivo en" que la precede: la respuesta y el pedido llevan solo la calle (D148)', async () => {
      const d = await confirmando({ cliente: { estado: 'nuevo' } }).decir(
        'hola quiero 2 de 20, soy Pedro, vivo en Calle Los Olmos 123, Ñuñoa',
      );
      expect(d.pedido).toMatchObject({ direccion: 'Calle Los Olmos 123, Ñuñoa', comuna: 'Ñuñoa' });
      expect(d.respuesta).toContain('📍 Entrega en: Calle Los Olmos 123, Ñuñoa.');
      expect(d.respuesta).not.toContain('vivo en');
    });

    it('sin dirección con calle y número, o con la cantidad antes de la comuna, sigue pidiéndola', async () => {
      for (const texto of [
        'quiero 2 de 20, empresa Prueba, las condes',
        'necesito 7 de 20 para Las Condes',
        'quiero 2 de 20, Calle Falsa 277',
      ]) {
        const d = await confirmando({ cliente: { estado: 'nuevo' } }).decir(texto);
        expect(d.respuesta, texto).toContain('¿me dices tu nombre y tu dirección con comuna 📍?');
      }
    });
  });

  it('"¿a qué hora pasarían? no alcancé a dejar los vacíos" no promete el día', async () => {
    const charla = confirmando({ puertos: { estadoDeMiPedido: async () => ({ tipo: 'agendado', fecha: '2026-10-28' }) } });
    const d = await charla.decir('a que hora pasarian? salí temprano y no alcancé a dejar los vacíos');
    expect(d.respuesta).toBe(textos.sinVaciosNoPrometer());
    expect(d.alerta).toMatchObject({ tipo: 'envases' });
  });

  it('"no dejé los vacíos" suelto tampoco promete el día y avisa a una persona', async () => {
    const d = await confirmando().decir('no alcancé a dejar los vacíos');
    expect(d.respuesta).toBe(textos.sinVaciosNoPrometer());
    expect(d.alerta).toMatchObject({ tipo: 'envases' });
  });

  it('"pequeños" pregunta solo por 12 o 10', async () => {
    const d = await confirmando().decir('quiero 3 bidones pequeños');
    expect(d.respuesta).toBe('💧 ¿De 12 o de 10 litros son los bidones?');
    const sinPista = await confirmando().decir('quiero 3 bidones');
    expect(sinPista.respuesta).toBe('💧 ¿De cuántos litros son los bidones: 20, 12 o 10?');
  });
});

describe('hallazgos al documentar con el Proyecto (P17, D145)', () => {
  const SERVICIO = { reducido: false, mensajeExcepcion: '', confirmarSolo: true };
  const confirmando = (cambios: Opciones = {}) => conversacion({ servicio: SERVICIO, ...cambios });

  it('"pedí 3 y me llegaron 2" es un reclamo; con la cantidad completa no lo es', async () => {
    const menos = await confirmando().decir('pedí 3 y me llegaron 2');
    expect(menos.alerta?.tipo).toBe('reclamo');
    expect(menos.pedido).toBeUndefined();
    const completo = await confirmando().decir('pedí 3 y me llegaron 3, gracias');
    expect(completo.alerta?.tipo).not.toBe('reclamo');
  });

  it('un día que el cliente pidió y no se puede no se confirma solo: él no aceptó el otro', async () => {
    const d = await confirmando().decir('2 de 20 para hoy');
    expect(d.pedido?.confirmarSolo).toBeUndefined();
    expect(d.respuesta).not.toContain('quedó confirmado');
    expect(d.respuesta).toContain('Para ese día ya no alcanzamos');
    expect(d.respuesta).toContain('🔎 Lo estamos revisando');
    expect(d.alerta?.tipo).toBe('pedido_revision');
  });

  it('sin pedir ningún día, el siguiente día de despacho sigue confirmándose solo', async () => {
    const d = await confirmando().decir('quiero 2 de 20');
    expect(d.pedido?.confirmarSolo).toBe(true);
  });

  it('un pedido que habla de vacíos sale como "para revisar", no como un pedido normal', async () => {
    const d = await confirmando().decir('2 de 20, tengo los vacíos listos');
    expect(d.pedido?.confirmarSolo).toBeUndefined();
    expect(d.alerta?.tipo).toBe('pedido_revision');
    expect(d.alerta?.motivos.join(' ')).toContain('vacíos');
  });

  it('un pedido con los vacíos en la misma frase y sin coma se anota, no se contesta como un aviso de envases (D148)', async () => {
    for (const texto of [
      'hola 2 de 20 los vacios los deje en conserjeria',
      '2 de 20 dejo los vacíos afuera',
      '2 de 20 cambio por 2 vacios',
    ]) {
      const d = await confirmando().decir(texto);
      expect(d.pedido, texto).toMatchObject({ lineas: [{ tipo: '20L', cantidad: 2 }] });
      expect(d.pedido?.confirmarSolo, texto).toBeUndefined();
      expect(d.alerta?.tipo, texto).toBe('pedido_revision');
      expect(d.respuesta, texto).not.toContain('retiramos');
    }
  });

  it('de varias indicaciones se guardan solo las frases que lo son', async () => {
    const d = await confirmando().decir('quiero 2 de 20 para el viernes, toquen el timbre. Hay un perro en la reja');
    expect(d.pedido?.notasRepartidor).toContain('Cliente dice: «toquen el timbre. Hay un perro en la reja»');
    expect(d.pedido?.notasRepartidor).not.toContain('viernes');
  });
});

describe('un pedido completo de un cliente conocido', () => {
  it('se anota, se cotiza, se propone la entrega y se responde una vez', async () => {
    const d = await conversacion().decir('quiero 2 de 20 para el viernes');
    expect(d.respuesta).toBe(
      '📝 Anotamos tu pedido:\n- 2 bidones de 20 L: $6.600\n📅 Entrega estimada: viernes 30 de octubre.\n📍 Entrega en: Calle Falsa 123, Ñuñoa. Si cambiaste de dirección, escríbenos la nueva.\n♻️ Deja tus bidones vacíos listos para retirarlos al entregar (en conserjería si no vas a estar).\n¿Cómo prefieres pagar? 💳 Puedes pagar en efectivo al recibir o por transferencia, antes o después de la entrega. Si quieres transferir, te enviamos los datos.\n🔎 Lo estamos revisando y te confirmamos por aquí.\nSi algo cambia, te avisamos por aquí. 🙌',
    );
    expect(d.intencion).toBe('pedido');
    expect(d.pedido).toMatchObject({
      telefono: '56911111111',
      nombre: 'Ana Prueba',
      lineas: [{ tipo: '20L', cantidad: 2, precioUnitario: 3300, subtotal: 6600 }],
      fechaEntrega: '2026-10-30',
      estado: 'Pendiente_Confirmacion',
      comuna: 'Ñuñoa',
      direccion: 'Calle Falsa 123',
    });
    expect(d.alerta).toMatchObject({ tipo: 'pedido', motivos: [], nombre: 'Ana Prueba' });
    expect(d.memoria).toEqual({ accion: 'borrar' });
    expect(d.ultimoPedido).toEqual([{ tipo: '20L', cantidad: 2 }]);
  });

  it('sin día pedido propone lo más pronto', async () => {
    const d = await conversacion().decir('necesito 1 bidon de 12');
    expect(d.respuesta).toContain('- 1 bidón de 12 L: $2.500');
    expect(d.respuesta).toContain('Entrega estimada: jueves 29 de octubre.');
  });

  it('un pedido mezclado suma las líneas y muestra el total', async () => {
    const d = await conversacion().decir('3 de 20 y 1 de 12 porfa');
    expect(d.respuesta).toContain('- 3 bidones de 20 L: $9.900');
    expect(d.respuesta).toContain('- 1 bidón de 12 L: $2.500');
    expect(d.respuesta).toContain('Total: $12.400');
    expect(d.pedido?.lineas).toHaveLength(2);
    // El supuesto de los pedidos mezclados es informativo: no frena el precio ni pide revisión.
    expect(d.alerta?.tipo).toBe('pedido');
    expect(d.pedido?.observaciones).toContain('Pedido mezclado');
  });

  it('el ID del pedido sale del mensaje: el mismo mensaje da el mismo ID y es legible', async () => {
    const a = await atenderTexto(
      { texto: 'quiero 2 de 20', telefono: ANA.telefono, wamid: 'wamid.IGUAL', ahora: MIERCOLES_10 },
      puertosFijos(),
    );
    const b = await atenderTexto(
      { texto: 'quiero 2 de 20', telefono: ANA.telefono, wamid: 'wamid.IGUAL', ahora: MIERCOLES_10 },
      puertosFijos(),
    );
    expect(a.decision.pedido?.idPedido).toBe(b.decision.pedido?.idPedido);
    expect(a.decision.pedido?.idPedido).toMatch(/^P261028-[0-9A-Z]{5}$/);
  });

  it('las notas de la ficha, el aviso de hora y los envases por retirar van para el repartidor', async () => {
    const d = await conversacion({ cliente: conocido({ notas: 'Tocar el timbre', avisoHora: true, envasesPendientes: 2 }) }).decir(
      'quiero 2 de 20',
    );
    expect(d.pedido).toMatchObject({ notasRepartidor: 'Tocar el timbre. Avisar hora aproximada de entrega', envasesARetirar: 2 });
  });

  function puertosFijos(): Puertos {
    return {
      memoria: null,
      buscarCliente: async () => conocido(),
      cargarPrecios: async () => PRECIOS_HOJA,
      proponerEntrega: (solicitada) => proponerEntrega({}, MIERCOLES_10, { cargar: async () => FERIADOS_2026_2027, solicitada }),
      servicio: async () => ({ reducido: false, mensajeExcepcion: '' }),
      interpretar: async (texto) => ({ interpretacion: interpretar(texto), conIa: false }),
    };
  }
});

describe('el precio según el tipo de cliente', () => {
  it('el mayorista paga $1.250 por bidón de 20 L', async () => {
    const d = await conversacion({ cliente: conocido({ tipo: 'mayorista' }) }).decir('quiero 3 de 20');
    expect(d.respuesta).toContain('- 3 bidones de 20 L: $3.750');
    expect(d.alerta?.tipo).toBe('pedido');
  });

  it('el cliente con precio especial paga su precio en 20 L', async () => {
    const d = await conversacion({ cliente: conocido({ tipo: 'especial', precioEspecial20L: 3500 }) }).decir('quiero 2 de 20');
    expect(d.respuesta).toContain('- 2 bidones de 20 L: $7.000');
  });

  it('el cliente de hogar con precio especial paga el precio de lista en 12 L (dueño, D214)', async () => {
    const d = await conversacion({
      cliente: conocido({ tipo: 'especial', tipoBase: 'normal', precioEspecial20L: 3500 }),
    }).decir('quiero 2 de 12');
    expect(d.respuesta).toContain('- 2 bidones de 12 L: $4.800');
    expect(d.alerta?.motivos.join(' ') ?? '').not.toContain('Precio especial definido solo para 20 L');
  });

  it('un precio que depende de una decisión pendiente del dueño no se le promete: va a revisión', async () => {
    // Sin saber si el cliente con precio especial es un hogar, un minimarket o una empresa, el 12 L no se promete.
    const d = await conversacion({ cliente: conocido({ tipo: 'especial', precioEspecial20L: 3500 }) }).decir('quiero 2 de 12');
    expect(d.respuesta).toContain('El valor te lo confirmamos a la brevedad.');
    expect(d.respuesta).not.toContain('$');
    expect(d.alerta?.tipo).toBe('pedido_revision');
    expect(d.alerta?.motivos.join(' ')).toContain('Precio especial definido solo para 20 L');
    expect(d.pedido?.observaciones).toContain('Precio especial definido solo para 20 L');
    // La operadora igual ve el precio calculado en la fila.
    expect(d.pedido?.lineas[0]).toMatchObject({ precioUnitario: 2400, subtotal: 4800 });
  });

  it('una empresa con plan mensual va a revisión', async () => {
    const d = await conversacion({ cliente: conocido({ tipo: 'empresa' }) }).decir('quiero 5 de 20');
    expect(d.alerta?.tipo).toBe('pedido_revision');
    expect(d.respuesta).not.toContain('$');
  });

  it('una cantidad inusual puede ser un error de tipeo: va a revisión sin precio', async () => {
    const d = await conversacion().decir('quiero 25 de 20');
    expect(d.alerta?.tipo).toBe('pedido_revision');
    expect(d.alerta?.motivos.join(' ')).toContain('Cantidad inusual');
    expect(d.respuesta).not.toContain('$');
  });

  it('una ficha con datos que no se entienden va a revisión', async () => {
    const d = await conversacion({
      cliente: conocido({ avisos: ['Tipo de cliente "mayorsita" no reconocido; se trató como normal.'] }),
    }).decir('quiero 2 de 20');
    expect(d.alerta?.tipo).toBe('pedido_revision');
    expect(d.alerta?.motivos.join(' ')).toContain('mayorsita');
    expect(d.respuesta).not.toContain('$');
  });

  it('con la hoja PRECIOS dañada se usan los precios de respaldo pero no se le promete ninguno al cliente', async () => {
    const precios: TablaPrecios = {
      tabla: TABLA_PRECIOS,
      origen: 'respaldo',
      problemas: ['20L: el tramo que empieza en 3 debería empezar en 2'],
    };
    const d = await conversacion({ precios }).decir('quiero 2 de 20');
    expect(d.respuesta).not.toContain('$');
    expect(d.alerta?.tipo).toBe('pedido_revision');
    expect(d.alerta?.motivos.join(' ')).toContain('La hoja PRECIOS no es confiable');
  });
});

describe('la fecha de entrega', () => {
  it('un domingo no se despacha: se propone el siguiente día y se explica', async () => {
    const d = await conversacion().decir('quiero 2 de 20 para el domingo');
    expect(d.respuesta).toContain('Los domingos no despachamos; la entrega más cercana es el lunes 2 de noviembre.');
    expect(d.pedido?.fechaEntrega).toBe('2026-11-02');
    expect(d.pedido?.observaciones).toContain(
      'Pidió "domingo" (ese día no se despacha): se propuso otra fecha; confirma con el cliente que le sirve.',
    );
    // Pidió un día que no se puede: el cliente no aceptó el otro, así que no se confirma solo (D145).
    expect(d.pedido?.confirmarSolo).toBeUndefined();
    expect(d.alerta?.tipo).toBe('pedido_revision');
  });

  it('un sábado que es feriado se explica como feriado, porque los sábados sí se despacha', async () => {
    // El sábado 31 de octubre de 2026 es el Día de las Iglesias Evangélicas.
    const d = await conversacion().decir('quiero 2 de 20 para el sábado');
    expect(d.respuesta).toContain(
      'El sábado 31 de octubre es feriado y no despachamos; la entrega más cercana es el lunes 2 de noviembre.',
    );
  });

  it('"hoy" después del corte de las 9:00 no alcanza', async () => {
    const d = await conversacion().decir('quiero 2 de 20 para hoy');
    expect(d.respuesta).toContain('Para ese día ya no alcanzamos; la entrega más cercana es jueves 29 de octubre.');
  });

  it('"hoy" antes de las 9:00 sale hoy', async () => {
    const d = await conversacion({ ahora: MIERCOLES_8 }).decir('quiero 2 de 20 para hoy');
    expect(d.respuesta).toContain('Entrega estimada: hoy, miércoles 28 de octubre.');
  });

  it('una fecha que no se entiende no se promete: la confirma una persona', async () => {
    const d = await conversacion().decir('quiero 2 de 20 para el 31 de abril');
    expect(d.respuesta).toContain('La fecha de entrega te la confirmamos a la brevedad.');
    expect(d.respuesta).toContain('$6.600'); // el precio sí es seguro
    expect(d.alerta?.tipo).toBe('pedido_revision');
    expect(d.alerta?.motivos.join(' ')).toContain('No se entendió la fecha que pidió');
  });

  it('con la hoja FERIADOS sin feriados del año no se promete la fecha', async () => {
    const d = await conversacion({ feriados: new Set() }).decir('quiero 2 de 20');
    expect(d.respuesta).toContain('La fecha de entrega te la confirmamos a la brevedad.');
    expect(d.alerta?.motivos.join(' ')).toContain('FERIADOS');
  });
});

describe('un pedido que se completa en varios mensajes', () => {
  it('"4 bidones" y después "20": pregunta el tamaño y entiende la respuesta', async () => {
    const c = await conversacion();
    const pregunta = await c.decir('quiero 4 bidones');
    expect(pregunta.respuesta).toBe('💧 ¿De cuántos litros son los bidones: 20, 12 o 10?');
    expect(pregunta.pedido).toBeUndefined();
    expect(pregunta.memoria).toEqual({ accion: 'guardar', estado: { espera: 'tipo', items: [{ tipo: 'no_especificado', cantidad: 4 }] } });

    const final = await c.decir('20');
    expect(final.respuesta).toContain('- 4 bidones de 20 L: $11.000');
    expect(final.pedido?.lineas).toEqual([{ tipo: '20L', cantidad: 4, precioUnitario: 2750, subtotal: 11000 }]);
    expect(await c.memoria.obtener(ANA.telefono, Math.floor(MIERCOLES_10.getTime() / 1000))).toBeNull(); // ya no hay nada pendiente
  });

  it('"bidones de 20" y después "3": pregunta la cantidad', async () => {
    const c = await conversacion();
    const pregunta = await c.decir('necesito bidones de 20');
    expect(pregunta.respuesta).toBe('💧 ¿Cuántos bidones de 20 L necesitas?');
    const final = await c.decir('tres');
    expect(final.respuesta).toContain('- 3 bidones de 20 L: $9.900');
  });

  it('conserva el día pedido en el primer mensaje', async () => {
    const c = await conversacion();
    await c.decir('quiero 4 bidones para el viernes');
    const final = await c.decir('de 20');
    expect(final.respuesta).toContain('Entrega estimada: viernes 30 de octubre.');
  });

  it('"quiero pedir" a secas pregunta qué necesita', async () => {
    const c = await conversacion();
    expect((await c.decir('quiero hacer un pedido')).respuesta).toBe(
      '💧 ¿Qué necesitas? Dime cuántos bidones y de cuántos litros (20, 12 o 10).',
    );
    expect((await c.decir('2 de 20')).respuesta).toContain('- 2 bidones de 20 L');
  });

  it('si desiste, no queda nada anotado ni pendiente', async () => {
    const c = await conversacion();
    await c.decir('quiero 4 bidones');
    const d = await c.decir('no gracias');
    expect(d.respuesta).toBe('Listo, no anoté nada 👍. Cuando quieras, escríbeme.');
    expect(d.intencion).toBe('cancelar');
    expect(d.pedido).toBeUndefined();
    expect(await c.memoria.obtener(ANA.telefono, Math.floor(MIERCOLES_10.getTime() / 1000))).toBeNull();
  });

  it('si en medio pregunta otra cosa, se le responde y el pedido a medias sigue esperando', async () => {
    const c = await conversacion();
    await c.decir('quiero 4 bidones');
    const precios = await c.decir('cuanto sale el bidon de 20?');
    expect(precios.respuesta).toContain('💰 Estos son nuestros valores:');
    expect(precios.memoria).toEqual({ accion: 'mantener' });
    expect((await c.decir('20')).respuesta).toContain('- 4 bidones de 20 L: $11.000');
  });

  it('si manda un pedido completo, reemplaza al que estaba a medias', async () => {
    const c = await conversacion();
    await c.decir('quiero 4 bidones');
    const d = await c.decir('mejor 2 de 12');
    expect(d.respuesta).toContain('- 2 bidones de 12 L: $4.800');
  });

  it('un tamaño dado sin que haya nada pendiente no se interpreta como pedido', async () => {
    const d = await conversacion().decir('20');
    expect(d.alerta?.tipo).toBe('no_entendido');
    expect(d.pedido).toBeUndefined();
  });

  it('sin base de datos el bot no recuerda lo pendiente: la respuesta corta se escala a una persona', async () => {
    const c = await conversacion({ sinMemoria: true });
    await c.decir('quiero 4 bidones');
    expect((await c.decir('20')).alerta?.tipo).toBe('no_entendido');
  });
});

describe('"5 para Las Condes": cantidad sin tamaño (D103)', () => {
  it('si siempre pide del mismo tamaño, se anota de ese, sin precio prometido y para revisar', async () => {
    const c = await conversacion();
    await c.decir('quiero 4 de 20');
    const d = await c.decir('Hola, 5 para Las Condes');
    expect(d.pedido?.lineas).toMatchObject([{ tipo: '20L', cantidad: 5 }]);
    expect(d.respuesta).toContain('- 5 bidones de 20 L');
    expect(d.respuesta).toContain('El valor te lo confirmamos a la brevedad.');
    expect(d.alerta?.tipo).toBe('pedido_revision');
    expect(d.alerta?.motivos.join(' ')).toContain('No dijo el tamaño: se anotó de 20 L');
    expect(d.alerta?.motivos.join(' ')).toContain('Pidió entrega en Las Condes'); // su ficha es de Ñuñoa
  });

  it('si pide tamaños distintos, o es la primera vez, pregunta el tamaño', async () => {
    const c = await conversacion();
    await c.decir('quiero 3 de 20 y 1 de 12');
    expect((await c.decir('5 para Las Condes')).respuesta).toBe(textos.preguntarTipo());
    expect((await conversacion().decir('5 para Las Condes')).respuesta).toBe(textos.preguntarTipo());
  });
});

describe('el tamaño supuesto no contradice lo que dijo (probado por WhatsApp, D157)', () => {
  it('"2 de las grandes" de quien pidió 12 L la última vez: se pregunta el tamaño', async () => {
    const c = await conversacion();
    await c.decir('quiero 4 de 12');
    const d = await c.decir('necesito 2 de las grandes');
    expect(d.pedido).toBeUndefined();
    expect(d.respuesta).toBe(textos.preguntarTipo());
  });

  it('"2 de los chicos" de quien siempre pide 20 L: se pregunta entre 12 y 10', async () => {
    const c = await conversacion();
    await c.decir('quiero 4 de 20');
    const d = await c.decir('quiero 2 bidones de los chicos');
    expect(d.pedido).toBeUndefined();
    expect(d.respuesta).toBe(textos.preguntarTipo(true));
  });

  it('si coincide ("las grandes" de quien pide 20 L), se anota como siempre', async () => {
    const c = await conversacion();
    await c.decir('quiero 4 de 20');
    expect((await c.decir('necesito 2 de las grandes')).pedido?.lineas).toMatchObject([{ tipo: '20L', cantidad: 2 }]);
  });
});

describe('"lo de siempre"', () => {
  it('repite el último pedido', async () => {
    const c = await conversacion();
    await c.decir('quiero 3 de 20 y 1 de 12');
    const d = await c.decir('lo de siempre');
    expect(d.respuesta).toContain('- 3 bidones de 20 L: $9.900');
    expect(d.respuesta).toContain('- 1 bidón de 12 L: $2.500');
    expect(d.pedido?.observaciones).toContain('Pidió repetir su último pedido.');
    expect(d.intencion).toBe('repetir_pedido');
  });

  it('acepta un día: "lo de siempre para el viernes"', async () => {
    const c = await conversacion();
    await c.decir('quiero 2 de 20');
    expect((await c.decir('lo de siempre para el viernes')).respuesta).toContain('Entrega estimada: viernes 30 de octubre.');
  });

  it('sin pedido anterior pregunta qué necesita, y entiende la respuesta', async () => {
    const c = await conversacion();
    const d = await c.decir('lo de siempre');
    expect(d.respuesta).toBe('No tengo anotado tu último pedido 🤔. ¿Cuántos bidones necesitas y de cuántos litros (20, 12 o 10)?');
    expect((await c.decir('2 de 20')).respuesta).toContain('- 2 bidones de 20 L: $6.600');
  });

  it('un cliente antiguo (su último pedido está en la base, no en la memoria del bot) repite ese pedido', async () => {
    const c = await conversacion({ puertos: { buscarUltimoPedidoGuardado: async () => [{ tipo: '20L', cantidad: 4 }] } });
    const d = await c.decir('lo mismo de siempre');
    expect(d.respuesta).toContain('- 4 bidones de 20 L');
    expect(d.intencion).toBe('repetir_pedido');
  });

  it('si la base no responde, "lo de siempre" vuelve a preguntar en vez de fallar', async () => {
    const c = await conversacion({
      puertos: {
        buscarUltimoPedidoGuardado: async () => {
          throw new Error('D1 no responde');
        },
      },
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await c.decir('lo de siempre')).respuesta).toBe(
      'No tengo anotado tu último pedido 🤔. ¿Cuántos bidones necesitas y de cuántos litros (20, 12 o 10)?',
    );
  });

  it('un pedido fuera de zona no se recuerda como "lo de siempre"', async () => {
    const c = await conversacion({ cliente: conocido({ comuna: 'Maipú' }) });
    await c.decir('quiero 2 de 20');
    expect(await c.memoria.ultimoPedido(ANA.telefono)).toBeNull();
  });
});

describe('quién escribe y dónde vive', () => {
  it('un cliente nuevo: se anota el pedido, sin precio ni fecha, y se le piden sus datos', async () => {
    const d = await conversacion({ cliente: { estado: 'nuevo' } }).decir('quiero 2 de 20');
    expect(d.respuesta).toBe(
      '¡Hola! 👋 Anotamos tu pedido de 2 bidones de 20 L. Para coordinar la entrega, ¿me dices tu nombre y tu dirección con comuna 📍? Si es departamento, también el edificio y el número.',
    );
    expect(d.pedido).toMatchObject({ nombre: '', direccion: '', estado: 'Pendiente_Confirmacion' });
    expect(d.pedido?.observaciones).toContain('Cliente nuevo, sin ficha');
    expect(d.alerta?.tipo).toBe('cliente_nuevo');
  });

  it('un cliente nuevo que pide desde una comuna fuera de zona queda como Fuera_de_zona', async () => {
    const d = await conversacion({ cliente: { estado: 'nuevo' } }).decir('quiero 2 de 20 en Maipú');
    expect(d.respuesta).toContain('Por ahora no despachamos a Maipú.');
    expect(d.pedido?.estado).toBe('Fuera_de_zona');
  });

  it('un cliente nuevo fuera de zona no recibe la pregunta de datos, y la nota no dice que se le pidieron', async () => {
    const d = await conversacion({ cliente: { estado: 'nuevo' } }).decir('quiero 2 de 20 en Maipú');
    expect(d.pedido?.observaciones).toContain('Cliente nuevo, sin ficha');
    expect(d.pedido?.observaciones).not.toContain('le pidió el nombre');
    expect(d.memoria).toEqual({ accion: 'borrar' });
  });

  describe('un cliente sin ficha que ya hizo pedidos (D40)', () => {
    const previo: DatosPrevios = {
      idPedido: 'P261020-AAAAA',
      nombre: 'Ana Torres',
      direccion: 'Av. Irarrázaval 2345 depto 502, Ñuñoa',
      comuna: 'Ñuñoa',
      notasRepartidor: 'Edificio: Torre Norte',
    };
    const conPrevio = (cambios: Partial<DatosPrevios> = {}) =>
      conversacion({ cliente: { estado: 'nuevo' }, puertos: { buscarPedidoAnterior: async () => ({ ...previo, ...cambios }) } });

    it('se anota con los datos del pedido anterior, sin volver a pedirlos y sin prometer el precio', async () => {
      const d = await conPrevio().decir('quiero 2 de 20');
      expect(d.respuesta).toBe(
        '📝 Anotamos tu pedido:\n- 2 bidones de 20 L\nEl valor te lo confirmamos a la brevedad.\n📅 Entrega estimada: jueves 29 de octubre.\n📍 Entrega en: Av. Irarrázaval 2345 depto 502, Ñuñoa. Si cambiaste de dirección, escríbenos la nueva.\n♻️ Deja tus bidones vacíos listos para retirarlos al entregar (en conserjería si no vas a estar).\n¿Cómo prefieres pagar? 💳 Puedes pagar en efectivo al recibir o por transferencia, antes o después de la entrega. Si quieres transferir, te enviamos los datos.\n🔎 Lo estamos revisando y te confirmamos por aquí.\nSi algo cambia, te avisamos por aquí. 🙌',
      );
      expect(d.pedido).toMatchObject({
        nombre: 'Ana Torres',
        direccion: 'Av. Irarrázaval 2345 depto 502, Ñuñoa',
        comuna: 'Ñuñoa',
        notasRepartidor: 'Edificio: Torre Norte',
        estado: 'Pendiente_Confirmacion',
        lineas: [{ tipo: '20L', cantidad: 2, precioUnitario: 3300, subtotal: 6600 }], // el precio sugerido queda para que la operadora lo confirme
      });
      expect(d.pedido?.observaciones).toContain('P261020-AAAAA');
      expect(d.alerta?.tipo).toBe('pedido_revision');
      expect(d.alerta?.motivos.join(' ')).toContain('Sin ficha en CLIENTES');
      expect(d.memoria).toEqual({ accion: 'borrar' });
      expect(d.ultimoPedido).toEqual([{ tipo: '20L', cantidad: 2 }]);
    });

    it('si el pedido anterior era de una comuna fuera de zona, este también queda fuera de zona', async () => {
      const d = await conPrevio({ comuna: 'Maipú' }).decir('quiero 2 de 20');
      expect(d.respuesta).toContain('Por ahora no despachamos a Maipú.');
      expect(d.pedido?.estado).toBe('Fuera_de_zona');
    });

    it('si pide entrega en otra comuna, queda para revisar', async () => {
      const d = await conPrevio().decir('quiero 2 de 20 para Macul');
      expect(d.alerta?.motivos.join(' ')).toContain('distinta de la comuna de su pedido anterior (Ñuñoa)');
    });

    it('la ficha de la hoja manda sobre los pedidos anteriores, y ni se buscan', async () => {
      const buscar = vi.fn(async () => previo);
      const d = await conversacion({ cliente: conocido(), puertos: { buscarPedidoAnterior: buscar } }).decir('quiero 2 de 20');
      expect(d.pedido).toMatchObject({ nombre: 'Ana Prueba', direccion: 'Calle Falsa 123' });
      expect(buscar).not.toHaveBeenCalled();
    });

    it('solo se buscan cuando va a anotar un pedido', async () => {
      const buscar = vi.fn(async () => previo);
      await conversacion({ cliente: { estado: 'nuevo' }, puertos: { buscarPedidoAnterior: buscar } }).decir('cuánto sale el bidón');
      expect(buscar).not.toHaveBeenCalled();
    });

    it('si no se pueden buscar, se trata como cliente nuevo y se le piden los datos', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const d = await conversacion({
        cliente: { estado: 'nuevo' },
        puertos: {
          buscarPedidoAnterior: async () => {
            throw new Error('D1 no responde');
          },
        },
      }).decir('quiero 2 de 20');
      expect(d.respuesta).toContain('¿me dices tu nombre y tu dirección con comuna 📍?');
      expect(d.pedido).toMatchObject({ nombre: '', direccion: '' });
    });
  });

  it('un cliente bloqueado no hace pedidos: lo ve una persona', async () => {
    const d = await conversacion({ cliente: conocido({ estado: 'bloqueado' }) }).decir('quiero 2 de 20');
    expect(d.respuesta).toBe('Recibimos tu mensaje 🙌. Una persona del equipo te responderá en breve.');
    expect(d.pedido).toBeUndefined();
    expect(d.alerta?.tipo).toBe('escalamiento');
  });

  it('si no se pudo leer la hoja de clientes, el pedido se anota igual sin prometer precio y lo revisa una persona', async () => {
    const d = await conversacion({ cliente: { estado: 'no_disponible' } }).decir('quiero 2 de 20');
    expect(d.pedido).toMatchObject({ estado: 'Pendiente_Confirmacion' });
    expect(d.alerta?.tipo).toBe('cliente_nuevo'); // sin datos previos se le piden nombre y dirección (D37)
    expect(d.alerta?.motivos.join(' ')).toContain('No se pudo leer la hoja CLIENTES');
    expect(d.respuesta).not.toContain('$'); // sin precio prometido
  });

  it('si no se pudo leer la hoja de clientes pero ya pidió antes, usa los datos de su pedido anterior', async () => {
    const d = await conversacion({
      cliente: { estado: 'no_disponible' },
      puertos: {
        buscarPedidoAnterior: async () => ({
          idPedido: 'P261020-AAAAA',
          nombre: 'Ana',
          direccion: 'Calle Uno 1',
          comuna: 'Macul',
          notasRepartidor: '',
        }),
      },
    }).decir('quiero 2 de 20');
    expect(d.pedido).toMatchObject({ direccion: 'Calle Uno 1', comuna: 'Macul' });
    expect(d.respuesta).toContain('Entrega en: Calle Uno 1, Macul');
    expect(d.alerta?.motivos.join(' ')).toContain('No se pudo leer la hoja CLIENTES');
  });

  it('un cliente de una comuna que no se atiende queda como Fuera_de_zona y se le informa', async () => {
    const d = await conversacion({ cliente: conocido({ comuna: 'Maipú' }) }).decir('quiero 2 de 20');
    expect(d.respuesta).toContain('Por ahora no despachamos a Maipú. Atendemos: Ñuñoa, Macul');
    expect(d.pedido?.estado).toBe('Fuera_de_zona');
    expect(d.alerta?.tipo).toBe('fuera_de_zona');
    expect(d.ultimoPedido).toBeUndefined();
  });

  it('la comuna de la ficha se reconoce aunque esté mal escrita', async () => {
    const d = await conversacion({ cliente: conocido({ comuna: 'nunoa' }) }).decir('quiero 2 de 20');
    expect(d.pedido).toMatchObject({ estado: 'Pendiente_Confirmacion', comuna: 'Ñuñoa' });
  });

  it('si pide en otra comuna distinta de la ficha, una persona confirma la dirección', async () => {
    const d = await conversacion().decir('quiero 2 de 20 en Las Condes');
    expect(d.alerta?.tipo).toBe('pedido_revision');
    expect(d.alerta?.motivos.join(' ')).toContain('distinta de la comuna de su ficha');
  });

  it('una ficha sin comuna reconocible va a revisión', async () => {
    const d = await conversacion({ cliente: conocido({ comuna: '' }) }).decir('quiero 2 de 20');
    expect(d.alerta?.tipo).toBe('pedido_revision');
    expect(d.alerta?.motivos.join(' ')).toContain('comuna reconocible');
  });
});

describe('preguntas', () => {
  it('precios: los valores salen de la hoja', async () => {
    const d = await conversacion().decir('cuanto sale el bidon?');
    expect(d.respuesta).toBe(
      '💰 Estos son nuestros valores:\n- Bidón 20 L: 1: $4.500 · 2 a 3: $3.300 c/u · 4 o más: $2.750 c/u\n- Bidón 12 L: 1: $2.500 · 2 o más: $2.400 c/u\n- Bidón 10 L: $2.200 c/u\n🚚 El despacho es gratis.',
    );
    expect(d.alerta).toBeUndefined();
    expect(d.pedido).toBeUndefined();
  });

  it('precios con la hoja dañada: no se dice un valor dudoso, responde una persona', async () => {
    const precios: TablaPrecios = { tabla: TABLA_PRECIOS, origen: 'respaldo', problemas: ['La hoja PRECIOS está vacía.'] };
    const d = await conversacion({ precios }).decir('cuanto sale el bidon?');
    expect(d.respuesta).toBe('Recibimos tu mensaje 🙌. Una persona del equipo te responderá en breve.');
    expect(d.alerta?.tipo).toBe('error');
  });

  it('horario', async () => {
    const d = await conversacion().decir('reparten los domingos?');
    expect(d.respuesta).toContain('Despachamos de lunes a viernes de 10:00 a 18:00 y los sábados de 10:00 a 15:00.');
    expect(d.respuesta).toContain('hasta las 9:00 salen el mismo día');
    expect(d.alerta).toBeUndefined();
  });

  it('zona: dice si llegan a la comuna', async () => {
    expect((await conversacion().decir('llegan a Maipú?')).respuesta).toContain('Por ahora no despachamos a Maipú.');
    expect((await conversacion().decir('llegan a Vitacura?')).respuesta).toContain('Sí, despachamos a Vitacura.');
  });

  it('cómo pagar: sin DATOS_TRANSFERENCIA en la hoja, responde una persona (los datos de pago no están en el código)', async () => {
    const d = await conversacion().decir('como se paga?');
    expect(d.alerta?.tipo).toBe('pago');
    expect(d.respuesta).toBe('Recibimos tu mensaje 🙌. Una persona del equipo te responderá en breve.');
  });

  // Datos ficticios: los reales viven solo en la hoja CONFIGURACION.
  const DATOS = 'Banco Prueba\nCuenta corriente 000000\nTitular: Brunen de Prueba';

  it('cómo pagar: con DATOS_TRANSFERENCIA en la hoja, el bot los da y no avisa a nadie (respuesta 42)', async () => {
    const d = await conversacion({ servicio: { reducido: false, mensajeExcepcion: '', datosDeTransferencia: DATOS } }).decir(
      'a que cuenta les transfiero?',
    );
    expect(d.respuesta).toContain('*Datos para transferir*\nBanco Prueba\nCuenta corriente 000000\nTitular: Brunen de Prueba');
    expect(d.respuesta).toContain('nos mandas el comprobante');
    expect(d.alerta).toBeUndefined();
  });

  it('"¿cuánto debo?" sigue yendo a una persona aunque haya datos: el monto no es un dato de la cuenta', async () => {
    const d = await conversacion({ servicio: { reducido: false, mensajeExcepcion: '', datosDeTransferencia: DATOS } }).decir(
      'cuanto debo?',
    );
    expect(d.alerta?.tipo).toBe('pago');
    expect(d.respuesta).not.toContain('Banco Prueba');
  });

  it('un pedido que además pregunta cómo pagar recibe los datos en la misma respuesta, sin aviso extra de pago', async () => {
    const d = await conversacion({ servicio: { reducido: false, mensajeExcepcion: '', datosDeTransferencia: DATOS } }).decir(
      'quiero 2 de 20, como puedo pagar?',
    );
    expect(d.pedido?.lineas.map((l) => [l.tipo, l.cantidad])).toEqual([['20L', 2]]);
    expect(d.respuesta).toContain('Banco Prueba');
    expect(d.alerta?.motivos.join(' ')).not.toContain('También preguntó cómo pagar');
  });

  it('envases: explica que son retornables y cómo funciona la carga inicial, sin inventar precios (D110)', async () => {
    for (const texto of [
      'son retornables los bidones?',
      'tengo que tener bidones?',
      'y si no tengo bidones?',
      'que es la carga inicial?',
      // Preguntar cuánto cuesta la carga inicial no es preguntar por la tabla de recarga, que no la incluye.
      'cuanto cuesta la carga inicial?',
      'cuanto sale la carga inicial?',
      'cuanto es la carga inicial?',
      'cual es el precio de la carga inicial?',
      'hola, cual es el valor de la carga inicial?',
    ]) {
      const d = await conversacion().decir(texto);
      expect(d.respuesta, texto).toContain('Los bidones son retornables');
      expect(d.respuesta, texto).not.toMatch(/\$\d/);
      expect(d.alerta, texto).toBeUndefined();
    }
  });

  it('mínimo de pedido: no hay (respuesta 43)', async () => {
    for (const texto of ['hay minimo de pedido?', 'cual es el minimo?', 'puedo pedir solo uno?']) {
      const d = await conversacion().decir(texto);
      expect(d.respuesta, texto).toContain('No hay mínimo de pedido');
      expect(d.alerta, texto).toBeUndefined();
    }
  });
});

describe('recordatorio de los vacíos en la respuesta del pedido (chats reales, D110)', () => {
  it('a un cliente conocido se le recuerda dejar los vacíos listos, y si debe algunos, cuántos', async () => {
    const normal = await conversacion().decir('quiero 2 de 20');
    expect(normal.respuesta).toContain('Deja tus bidones vacíos listos para retirarlos al entregar (en conserjería si no vas a estar).');
    const debe = await conversacion({ cliente: conocido({ envasesPendientes: 2 }) }).decir('quiero 2 de 20');
    expect(debe.respuesta).toContain('Te quedan 2 vacíos por devolver: déjalos listos junto con los del cambio');
    expect(debe.respuesta?.split('\n').filter((l) => l.includes('vacío')).length).toBe(1);
    // Con uno solo, en singular.
    const debeUno = await conversacion({ cliente: conocido({ envasesPendientes: 1 }) }).decir('quiero 2 de 20');
    expect(debeUno.respuesta).toContain('Te queda 1 vacío por devolver: déjalo listo junto con los del cambio');
  });

  it('si ya dijo dónde dejó los vacíos, no se le pide otra vez (probado por WhatsApp, D157)', async () => {
    const d = await conversacion().decir('2 de 20, los vacíos los dejé en conserjería');
    expect(d.respuesta).toContain('- 2 bidones de 20 L');
    expect(d.respuesta).not.toContain('Deja tus bidones vacíos listos');
    // Los que debe de antes sí se le recuerdan: no dijo nada de esos.
    const debe = await conversacion({ cliente: conocido({ envasesPendientes: 2 }) }).decir('2 de 20, los vacíos los dejé en conserjería');
    expect(debe.respuesta).toContain('Te quedan 2 vacíos por devolver');
  });

  it('no se le recuerda a quien pide envases nuevos (carga inicial) ni sigue siendo un solo mensaje', async () => {
    const d = await conversacion().decir('quiero 2 de 20 con envase nuevo');
    expect(d.respuesta).not.toContain('vacíos');
  });
});

describe('lo que siempre atiende una persona', () => {
  it('un reclamo: respuesta inmediata y aviso con lo que escribió el cliente', async () => {
    const d = await conversacion().decir('el bidón de ayer venía con el sello roto');
    expect(d.respuesta).toBe(
      'Lamentamos el inconveniente 🙏. Ya avisamos al equipo: te contactarán a la brevedad y lo resolvemos a más tardar mañana.',
    );
    expect(d.alerta).toMatchObject({ tipo: 'reclamo', texto: 'el bidón de ayer venía con el sello roto', telefono: '56911111111' });
    expect(d.pedido).toBeUndefined();
  });

  it('un reclamo aunque pida bidones en el mismo mensaje no crea un pedido', async () => {
    const d = await conversacion().decir('el bidón llegó roto, mándeme 2 de 20 de nuevo');
    expect(d.alerta?.tipo).toBe('reclamo');
    expect(d.pedido).toBeUndefined();
  });

  it('una factura', async () => {
    const d = await conversacion().decir('necesito factura del mes pasado');
    expect(d.alerta?.tipo).toBe('factura');
  });

  it('un mensaje de proveedor o cobranza', async () => {
    expect((await conversacion().decir('soy proveedor, tengo un pago pendiente')).alerta?.tipo).toBe('proveedor');
  });

  it('el aviso de que pagó', async () => {
    const d = await conversacion().decir('ya transferí');
    expect(d.respuesta).toContain('Recibimos tu aviso de pago');
    expect(d.alerta?.tipo).toBe('pago');
  });

  it('envases para devolver: se anota para el repartidor', async () => {
    const d = await conversacion().decir('tengo 3 bidones vacios para devolver');
    expect(d.respuesta).toBe('♻️ Anotado: retiramos 3 envases vacíos en tu próxima entrega.');
    expect(d.alerta).toMatchObject({ tipo: 'envases', resumen: 'Tiene 3 envase(s) vacío(s) para retirar' });
    expect(d.pedido).toBeUndefined();
  });

  it('lo que no se entiende', async () => {
    const d = await conversacion().decir('xyz abc qwerty');
    expect(d.alerta).toMatchObject({ tipo: 'no_entendido', texto: 'xyz abc qwerty' });
  });
});

describe('saludos y cierres', () => {
  it('saluda por el nombre de la ficha', async () => {
    expect((await conversacion().decir('hola')).respuesta).toMatch(/^¡Hola Ana! 👋😊 Soy el asistente de Brunen/);
  });

  it('saluda sin nombre a quien no conoce', async () => {
    expect((await conversacion({ cliente: { estado: 'nuevo' } }).decir('buenas tardes')).respuesta).toMatch(
      /^¡Hola! 👋😊 Soy el asistente/,
    );
  });

  it('un "gracias" no se responde (cada respuesta gasta el cupo gratis de WhatsApp)', async () => {
    const d = await conversacion().decir('ok perfecto gracias');
    expect(d.respuesta).toBeNull();
    expect(d.intencion).toBe('cierre');
  });
});

describe('contingencia y horario de atención', () => {
  it('con el servicio reducido se agrega el aviso de la hoja CONFIGURACION a cada respuesta', async () => {
    const servicio = { reducido: true, mensajeExcepcion: 'Hoy tenemos retrasos en el reparto.' };
    const d = await conversacion({ servicio }).decir('quiero 2 de 20');
    expect(d.respuesta?.endsWith('\n\nHoy tenemos retrasos en el reparto.')).toBe(true);
    expect((await conversacion({ servicio }).decir('hola')).respuesta).toContain('Hoy tenemos retrasos');
  });

  it('con el servicio reducido pero sin texto de aviso no agrega nada', async () => {
    const d = await conversacion({ servicio: { reducido: true, mensajeExcepcion: '  ' } }).decir('quiero 2 de 20');
    expect(d.respuesta?.endsWith('Si algo cambia, te avisamos por aquí. 🙌')).toBe(true);
  });

  it('un "gracias" sigue sin respuesta aunque haya aviso de contingencia', async () => {
    const servicio = { reducido: true, mensajeExcepcion: 'Hoy tenemos retrasos en el reparto.' };
    expect((await conversacion({ servicio }).decir('gracias')).respuesta).toBeNull();
  });

  it('fuera del horario de la operadora, lo que necesita a una persona avisa cuándo responderá', async () => {
    const d = await conversacion({ ahora: MIERCOLES_22 }).decir('el bidón llegó roto');
    expect(d.respuesta?.endsWith('🕗 Nuestro equipo atiende de 8:00 a 21:00: te respondemos apenas abramos.')).toBe(true);
  });

  it('un pedido normal no lleva ese aviso: queda anotado y no necesita a nadie ahora', async () => {
    const d = await conversacion({ ahora: MIERCOLES_22 }).decir('quiero 2 de 20');
    expect(d.respuesta).not.toContain('Nuestro equipo atiende de 8:00 a 21:00');
  });

  it('un pedido que sí necesita revisión, fuera de horario, lo avisa', async () => {
    const d = await conversacion({ ahora: MIERCOLES_22, cliente: conocido({ tipo: 'empresa' }) }).decir('quiero 2 de 20');
    expect(d.respuesta).toContain('Nuestro equipo atiende de 8:00 a 21:00');
  });
});

describe('si algo falla por dentro', () => {
  it('el cliente igual recibe una respuesta, la operadora un aviso de error y el log no lleva datos del cliente', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const c = conversacion({
      puertos: {
        buscarCliente: async () => {
          throw new Error('Google caído');
        },
      },
    });
    const d = await c.decir('quiero 2 de 20 para el viernes');
    expect(d.respuesta).toBe('Recibimos tu mensaje 🙌. Una persona del equipo te responderá en breve.');
    expect(d.alerta).toMatchObject({ tipo: 'error', telefono: '56911111111', texto: 'quiero 2 de 20 para el viernes' });
    expect(d.alerta?.resumen).toContain('Google caído');
    expect(d.memoria).toEqual({ accion: 'mantener' });
    expect(JSON.stringify(error.mock.calls)).not.toContain('56911111111');
    expect(JSON.stringify(error.mock.calls)).not.toContain('viernes');
  });

  it('un error al calcular la entrega tampoco deja al cliente sin respuesta', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const c = conversacion({
      puertos: {
        proponerEntrega: async () => {
          throw new Error('No hay día de despacho en los próximos 31 días');
        },
      },
    });
    expect((await c.decir('quiero 2 de 20')).alerta?.tipo).toBe('error');
  });
});

describe('qué lee el flujo para cada mensaje (cada lectura gasta tiempo y cupo de Google)', () => {
  it('un "gracias" no lee nada de las hojas', async () => {
    const llamadas = { cliente: 0, precios: 0, entrega: 0, servicio: 0 };
    const c = conversacion({
      puertos: {
        buscarCliente: async () => (llamadas.cliente++, conocido()),
        cargarPrecios: async () => (llamadas.precios++, PRECIOS_HOJA),
        proponerEntrega: async () => (llamadas.entrega++, { fecha: '2026-10-29', mismoDia: false, feriadosAlDia: true }),
        servicio: async () => (llamadas.servicio++, { reducido: false, mensajeExcepcion: '' }),
      },
    });
    await c.decir('gracias');
    expect(llamadas).toEqual({ cliente: 0, precios: 0, entrega: 0, servicio: 0 });
  });

  it('un saludo solo necesita la ficha y el estado del servicio', async () => {
    const llamadas = { cliente: 0, precios: 0, entrega: 0, servicio: 0 };
    const c = conversacion({
      puertos: {
        buscarCliente: async () => (llamadas.cliente++, conocido()),
        cargarPrecios: async () => (llamadas.precios++, PRECIOS_HOJA),
        proponerEntrega: async () => (llamadas.entrega++, { fecha: '2026-10-29', mismoDia: false, feriadosAlDia: true }),
        servicio: async () => (llamadas.servicio++, { reducido: false, mensajeExcepcion: '' }),
      },
    });
    await c.decir('hola');
    expect(llamadas).toEqual({ cliente: 1, precios: 0, entrega: 0, servicio: 1 });
  });

  it('una respuesta corta a una pregunta del bot no gasta IA', async () => {
    const interpretarConIa = vi.fn(async (texto: string) => ({ interpretacion: interpretar(texto), conIa: true }));
    const c = conversacion({ puertos: { interpretar: interpretarConIa } });
    await c.decir('quiero 4 bidones');
    expect(interpretarConIa).toHaveBeenCalledTimes(1);
    await c.decir('20');
    expect(interpretarConIa).toHaveBeenCalledTimes(1); // "20" se entendió con el contexto, sin llamar a la IA
  });
});

describe('el aviso de horario según quién tiene que contestar', () => {
  it('los envases anotados y lo fuera de zona no esperan a la operadora: sin aviso de horario', async () => {
    const envases = await conversacion({ ahora: MIERCOLES_22 }).decir('tengo 3 bidones vacios para devolver');
    expect(envases.respuesta).not.toContain('Nuestro equipo atiende de 8:00 a 21:00');
    const fuera = await conversacion({ ahora: MIERCOLES_22, cliente: conocido({ comuna: 'Maipú' }) }).decir('quiero 2 de 20');
    expect(fuera.respuesta).not.toContain('Nuestro equipo atiende de 8:00 a 21:00');
  });

  it('un cliente nuevo o un reclamo, que sí esperan a una persona, lo llevan', async () => {
    const nuevo = await conversacion({ ahora: MIERCOLES_22, cliente: { estado: 'nuevo' } }).decir('quiero 2 de 20');
    expect(nuevo.respuesta).toContain('Nuestro equipo atiende de 8:00 a 21:00');
  });
});

describe('un cliente nuevo da su nombre y su dirección (D37)', () => {
  const NUEVO: BusquedaCliente = { estado: 'nuevo' };
  const PREGUNTA =
    '¡Hola! 👋 Anotamos tu pedido de 2 bidones de 20 L. Para coordinar la entrega, ¿me dices tu nombre y tu dirección con comuna 📍? Si es departamento, también el edificio y el número.';
  const CONFIRMA = 'Gracias, anotamos tu dirección 📍. Una persona del equipo confirmará tu pedido.';

  /** El cliente nuevo pide y el bot le pregunta; devuelve la conversación para seguir. */
  async function yaPregunto(opciones: Opciones = {}) {
    const c = conversacion({ cliente: NUEVO, ...opciones });
    const pregunta = await c.decir('quiero 2 de 20');
    return { c, pregunta, idPedido: pregunta.pedido?.idPedido as string };
  }

  it('anota el pedido y hace una sola pregunta, que queda esperando los datos', async () => {
    const { pregunta, idPedido } = await yaPregunto();
    expect(pregunta.respuesta).toBe(PREGUNTA);
    expect(pregunta.pedido).toMatchObject({ nombre: '', direccion: '', estado: 'Pendiente_Confirmacion' });
    expect(pregunta.alerta?.tipo).toBe('cliente_nuevo');
    expect(pregunta.memoria).toEqual({ accion: 'guardar', estado: { espera: 'datos', items: [], id_pedido: idPedido, intentos: 0 } });
  });

  it('con nombre, dirección y comuna completa el pedido y confirma con un solo mensaje', async () => {
    const { c, idPedido } = await yaPregunto();
    const d = await c.decir('Juan Pérez, Los Leones 123, Providencia');
    expect(d.respuesta).toBe(CONFIRMA);
    expect(d.completarPedido).toEqual({
      idPedido,
      nombre: 'Juan Pérez',
      direccion: 'Los Leones 123, Providencia',
      comuna: 'Providencia',
      observacion: 'Datos que escribió el cliente: «Juan Pérez, Los Leones 123, Providencia»',
    });
    expect(d.alerta).toMatchObject({ tipo: 'cliente_nuevo', idPedido });
    expect(d.memoria).toEqual({ accion: 'borrar' });
    expect(d.pedido).toBeUndefined();
  });

  it('esa respuesta no pasa por el intérprete ni por la IA: son justo el nombre y la dirección', async () => {
    const interpretarEspia = vi.fn(async (texto: string) => ({ interpretacion: interpretar(texto), conIa: false }));
    const { c } = await yaPregunto({ puertos: { interpretar: interpretarEspia } });
    await c.decir('Juan Pérez, Los Leones 123, Providencia');
    expect(interpretarEspia).toHaveBeenCalledTimes(1); // solo el primer mensaje, el pedido
  });

  it('si es departamento y no dice el edificio, lo pregunta una vez y lo anota sin volver a responder', async () => {
    const { c, idPedido } = await yaPregunto();
    const d = await c.decir('Ana Torres, Av. Irarrázaval 2345 depto 502, Ñuñoa');
    expect(d.respuesta).toBe('Gracias, anotamos tu dirección 📍. ¿Cómo se llama el edificio? Una persona del equipo confirmará tu pedido.');
    expect(d.completarPedido?.observacion).toContain('Es departamento y no dijo el edificio: se le preguntó.');
    expect(d.memoria).toEqual({ accion: 'guardar', estado: { espera: 'edificio', items: [], id_pedido: idPedido } });

    const e = await c.decir('Torre Norte');
    expect(e.respuesta).toBeNull();
    expect(e.completarPedido).toEqual({ idPedido, notasRepartidor: 'Edificio: Torre Norte' });
    expect(e.memoria).toEqual({ accion: 'borrar' });
  });

  it('sin la comuna, la pregunta una vez: puede estar fuera de zona (D181)', async () => {
    const { c, idPedido } = await yaPregunto();
    const d = await c.decir('av prueba 1000');
    expect(d.respuesta).toBe('Gracias, anotamos tu dirección 📍. ¿En qué comuna es? Una persona del equipo confirmará tu pedido.');
    expect(d.completarPedido).toMatchObject({ idPedido, direccion: 'av prueba 1000' });
    expect(d.memoria).toEqual({ accion: 'guardar', estado: { espera: 'comuna', items: [], id_pedido: idPedido } });

    // El departamento llega aparte: se anota sin contestar y se sigue esperando la comuna.
    const depto = await c.decir('depto 45');
    expect(depto.respuesta).toBeNull();
    expect(depto.completarPedido).toEqual({ idPedido, notasRepartidor: 'depto 45' });
    expect(depto.alerta).toBeUndefined();

    const comuna = await c.decir('providencia');
    expect(comuna.respuesta).toBe(CONFIRMA);
    expect(comuna.completarPedido).toMatchObject({ idPedido, comuna: 'Providencia' });
    expect(comuna.memoria).toEqual({ accion: 'borrar' });
  });

  it('sin comuna ni edificio, pregunta los dos en el mismo mensaje; fuera de zona, se lo dice', async () => {
    const { c } = await yaPregunto();
    const d = await c.decir('Ana Torres, Av. Prueba 2345 depto 502');
    expect(d.respuesta).toBe(
      'Gracias, anotamos tu dirección 📍. ¿En qué comuna es y cómo se llama el edificio? Una persona del equipo confirmará tu pedido.',
    );
    const fuera = await c.decir('Maipú');
    expect(fuera.respuesta).toContain('no despachamos a Maipú');
    expect(fuera.completarPedido).toMatchObject({ estado: 'Fuera_de_zona', comuna: 'Maipú' });
  });

  it('si en vez de la comuna dice otra cosa, sigue el camino de siempre', async () => {
    const { c } = await yaPregunto();
    await c.decir('av prueba 1000');
    expect((await c.decir('cuánto cuesta el de 20?')).respuesta).toContain('Estos son nuestros valores');
    expect((await c.decir('el agua llegó con mal olor')).alerta?.tipo).toBe('reclamo');
  });

  it('la dirección y el nombre dentro del pedido no se vuelven a preguntar, aunque vayan sin comas (D181)', async () => {
    const d = await conversacion({ cliente: NUEVO }).decir('ya, 3 de 20 para calle prueba 456 macul, soy Pedro Prueba');
    expect(d.pedido).toMatchObject({ nombre: 'Pedro Prueba', direccion: 'calle prueba 456, Macul', comuna: 'Macul' });
    expect(d.respuesta).not.toContain('¿me dices tu nombre');
    expect(d.alerta?.tipo).toBe('cliente_nuevo');
  });

  it('"no tengo envases": le explica la carga inicial y deja el aviso (D181)', async () => {
    const { c } = await yaPregunto();
    await c.decir('Juan Pérez, Los Leones 123, Providencia');
    const d = await c.decir('no tengo envases');
    expect(d.respuesta).toContain('Si aún no tienes bidones');
    expect(d.alerta).toMatchObject({ tipo: 'envases', resumen: expect.stringContaining('carga inicial') });
  });

  it('si dice que el edificio no tiene nombre, se anota para la operadora: sin responderle y sin avisar "no entendido"', async () => {
    const { c, idPedido } = await yaPregunto();
    await c.decir('Ana Torres, Av. Irarrázaval 2345 depto 502, Ñuñoa');
    const d = await c.decir('No tiene nombre, gracias');
    expect(d.respuesta).toBeNull();
    expect(d.alerta).toBeUndefined();
    expect(d.completarPedido).toEqual({ idPedido, observacion: 'Sobre el edificio dijo: «No tiene nombre, gracias»' });
    expect(d.memoria).toEqual({ accion: 'borrar' });
  });

  it('un "gracias" a la pregunta del edificio no se toma por el nombre del edificio', async () => {
    const { c } = await yaPregunto();
    await c.decir('Ana Torres, Av. Irarrázaval 2345 depto 502, Ñuñoa');
    const d = await c.decir('gracias');
    expect(d.respuesta).toBeNull();
    expect(d.completarPedido).toBeUndefined();
  });

  it('si dice el departamento con su edificio, no pregunta nada más', async () => {
    const { c } = await yaPregunto();
    const d = await c.decir('Ana Torres, Av. Irarrázaval 2345, Edificio Mirador depto 502, Ñuñoa');
    expect(d.respuesta).toBe(CONFIRMA);
    expect(d.memoria).toEqual({ accion: 'borrar' });
  });

  it('una comuna fuera de zona deja el pedido como Fuera_de_zona y se le informa', async () => {
    const { c, idPedido } = await yaPregunto();
    const d = await c.decir('Sofía Rojas, Camino Real 456, Maipú');
    expect(d.respuesta).toContain('Por ahora no despachamos a Maipú.');
    expect(d.completarPedido).toMatchObject({ idPedido, comuna: 'Maipú', estado: 'Fuera_de_zona' });
    expect(d.alerta?.tipo).toBe('fuera_de_zona');
    expect(d.memoria).toEqual({ accion: 'borrar' });
  });

  it('si lo que contesta no parece una dirección, repite la pregunta una vez', async () => {
    const { c, idPedido } = await yaPregunto();
    const d = await c.decir('asdf qwer');
    expect(d.respuesta).toBe('No alcancé a entender tu dirección 🤔. ¿Me la escribes con calle, número y comuna?');
    expect(d.memoria).toEqual({ accion: 'guardar', estado: { espera: 'datos', items: [], id_pedido: idPedido, intentos: 1 } });
    expect(d.completarPedido).toBeUndefined();
  });

  it('si tampoco entonces, lo deja a una persona y deja de preguntar', async () => {
    const { c } = await yaPregunto();
    await c.decir('asdf qwer');
    const d = await c.decir('asdf qwer');
    expect(d.alerta?.tipo).toBe('no_entendido');
    expect(d.respuesta).toBe('Recibimos tu mensaje 🙌. Una persona del equipo te responderá en breve.');
    expect(d.memoria).toEqual({ accion: 'borrar' });
  });

  it('un "no" no cancela el pedido que ya quedó anotado: se le pregunta por qué y lo ve una persona (D127)', async () => {
    const { c, pregunta } = await yaPregunto();
    const d = await c.decir('no');
    expect(d.intencion).not.toBe('cancelar');
    expect(d.respuesta).toBe(textos.preguntarMotivoDeCancelacion());
    expect(d.alerta).toMatchObject({ tipo: 'escalamiento' });
    expect(d.memoria).toEqual({ accion: 'guardar', estado: { espera: 'motivo_cancelacion', items: [] } });
    expect(pregunta.pedido).toBeDefined(); // el pedido sigue anotado: nada se borra solo
  });

  it('una respuesta que no es una dirección ni un "no" repite la pregunta una vez', async () => {
    const { c, idPedido } = await yaPregunto();
    const d = await c.decir('mmm no sé');
    expect(d.respuesta).toBe('No alcancé a entender tu dirección 🤔. ¿Me la escribes con calle, número y comuna?');
    expect(d.memoria).toEqual({ accion: 'guardar', estado: { espera: 'datos', items: [], id_pedido: idPedido, intentos: 1 } });
  });

  it('un "gracias" no se responde y el bot sigue esperando los datos', async () => {
    const { c } = await yaPregunto();
    const d = await c.decir('gracias');
    expect(d.respuesta).toBeNull();
    expect(d.memoria).toEqual({ accion: 'mantener' });
  });

  it('fuera del horario de atención, la confirmación de los datos también lo avisa', async () => {
    const { c } = await yaPregunto({ ahora: MIERCOLES_22 });
    const d = await c.decir('Juan Pérez, Los Leones 123, Providencia');
    expect(d.respuesta).toContain('Nuestro equipo atiende de 8:00 a 21:00');
  });

  it('un cliente que ya tiene ficha no recibe la pregunta', async () => {
    const d = await conversacion().decir('quiero 2 de 20');
    expect(d.respuesta).not.toContain('tu nombre');
    expect(d.memoria).toEqual({ accion: 'borrar' });
  });
});

describe('lo de siempre sin que el cliente lo diga (D69)', () => {
  it('un cliente que ya pidió y escribe "quiero hacer un pedido" recibe su último pedido; con "sí" queda anotado', async () => {
    const charla = conversacion();
    await charla.decir('quiero 4 de 20 y 1 de 12');
    const oferta = await charla.decir('hola, quiero hacer un pedido');
    expect(oferta.pedido).toBeUndefined();
    expect(oferta.respuesta).toBe(
      '¿Te mandamos lo de siempre: 4 bidones de 20 L y 1 bidón de 12 L? 💧 Responde «sí», o dime qué necesitas.',
    );
    const si = await charla.decir('sí, gracias');
    expect(si.pedido?.lineas.map((l) => [l.tipo, l.cantidad])).toEqual([
      ['20L', 4],
      ['12L', 1],
    ]);
  });

  it('si en vez de "sí" pide otra cosa, se anota lo nuevo', async () => {
    const charla = conversacion();
    await charla.decir('quiero 4 de 20');
    await charla.decir('quiero pedir');
    const otro = await charla.decir('mejor 3 de 12');
    expect(otro.pedido?.lineas.map((l) => [l.tipo, l.cantidad])).toEqual([['12L', 3]]);
  });

  it('un cliente sin pedidos anteriores recibe la pregunta de siempre', async () => {
    const d = await conversacion().decir('hola, quiero hacer un pedido');
    expect(d.respuesta).toContain('¿Qué necesitas?');
  });
});

describe('cambios, envases nuevos y forma de pago (mensajes reales mal entendidos)', () => {
  it('cambiar o mover un pedido no anota otro encima: lo ve una persona', async () => {
    const charla = conversacion();
    for (const texto of ['cambiar el pedido a 3 de 20', 'no voy a estar, pueden venir otro dia']) {
      const d = await charla.decir(texto);
      expect(d.pedido).toBeUndefined();
      expect(d.alerta).toMatchObject({ tipo: 'escalamiento', resumen: expect.stringContaining('cambiar o mover') });
    }
  });

  describe('cancelar un pedido (D126): se pregunta por qué y lo gestiona una persona', () => {
    it('pregunta el motivo, avisa a una persona y espera la respuesta', async () => {
      const d = await conversacion().decir('cancelar pedido');
      expect(d.pedido).toBeUndefined();
      expect(d.respuesta).toBe(textos.preguntarMotivoDeCancelacion());
      expect(d.respuesta).toContain('¿Me cuentas por qué quieres cancelar tu pedido?');
      expect(d.alerta).toMatchObject({ tipo: 'escalamiento', resumen: expect.stringContaining('Quiere cancelar su pedido') });
      expect(d.memoria).toEqual({ accion: 'guardar', estado: { espera: 'motivo_cancelacion', items: [] } });
    });

    it('lo que conteste va a una persona, aunque nombre bidones, y no se anota como pedido', async () => {
      const c = conversacion();
      await c.decir('quiero cancelar mi pedido');
      const d = await c.decir('es que ya compré 3 bidones en el supermercado');
      expect(d.pedido).toBeUndefined();
      expect(d.respuesta).toBe(textos.cancelacionEnCurso());
      expect(d.alerta).toMatchObject({
        tipo: 'escalamiento',
        resumen: expect.stringContaining('ya compré 3 bidones en el supermercado'),
      });
      expect(d.memoria).toEqual({ accion: 'borrar' });
    });

    it('si ya dijo por qué, no se lo vuelve a preguntar', async () => {
      const d = await conversacion().decir('cancela mi pedido porque me voy de viaje');
      expect(d.respuesta).toBe(textos.cancelacionEnCurso());
      expect(d.alerta).toMatchObject({ tipo: 'escalamiento', resumen: expect.stringContaining('ya dijo por qué') });
      expect(d.memoria).toEqual({ accion: 'mantener' });
    });

    it('después de la pregunta, un pedido nuevo con verbo y bidones se anota normal', async () => {
      const c = conversacion();
      await c.decir('cancelar pedido');
      const d = await c.decir('mejor mándame 3 bidones de 20');
      expect(d.pedido).toMatchObject({ lineas: [{ tipo: '20L', cantidad: 3 }] });
    });

    it('"cancelo en efectivo" sigue siendo pagar y no pregunta por ninguna cancelación', async () => {
      const d = await conversacion().decir('2 de 20 para mañana, cancelo en efectivo');
      expect(d.respuesta).not.toContain('por qué quieres cancelar');
      expect(d.pedido).toMatchObject({ formaPago: 'efectivo' });
    });
  });

  it('"cancelo en efectivo" es pagar, no cancelar: se anota el pedido con su forma de pago', async () => {
    const d = await conversacion().decir('2 de 20 para mañana, cancelo en efectivo');
    expect(d.pedido).toMatchObject({ lineas: [{ tipo: '20L', cantidad: 2 }], formaPago: 'efectivo' });
  });

  it('con envases nuevos (carga inicial) se anota el pedido, sin prometer el precio de la recarga', async () => {
    const d = await conversacion().decir('2 bidones de 20 con envase nuevo');
    expect(d.pedido).toBeDefined();
    expect(d.respuesta).not.toContain('$');
    expect(d.alerta?.tipo).toBe('pedido_revision');
    expect(d.alerta?.motivos.join(' ')).toContain('carga inicial');
  });

  it('"pago en efectivo" suelto se anota en su pedido sin molestar a una persona (D127)', async () => {
    const d = await conversacion().decir('pago en efectivo');
    expect(d.pedido).toBeUndefined();
    expect(d.formaDePago).toEqual({ forma: 'efectivo' });
    expect(d.respuesta).toBe(textos.formaDePagoAnotada('efectivo'));
    expect(d.alerta).toBeUndefined();
  });
});

describe('"¿cuándo llega?" (D78)', () => {
  it('con un pedido vivo responde en qué está, sin pasar por el intérprete', async () => {
    let interpretados = 0;
    const charla = conversacion({
      puertos: {
        estadoDeMiPedido: async () => ({ tipo: 'en_reparto', antes: 3 }),
        interpretar: async (texto) => (interpretados++, { interpretacion: interpretar(texto), conIa: false }),
      },
    });
    const d = await charla.decir('hola, ¿a qué hora llega mi pedido?');
    expect(d.respuesta).toBe('🚚 Tu pedido va en el reparto de hoy: antes del tuyo quedan 3 entregas.');
    expect(d.pedido).toBeUndefined();
    expect(interpretados).toBe(0);
  });

  it('sin pedido vivo sigue la respuesta de siempre (los horarios)', async () => {
    const d = await conversacion({ puertos: { estadoDeMiPedido: async () => null } }).decir('¿cuándo llegan los pedidos?');
    expect(d.respuesta).toBe(textos.horarios());
  });

  it('"no me ha llegado" no pregunta por el estado: va por el camino de siempre', async () => {
    let consultas = 0;
    await conversacion({ puertos: { estadoDeMiPedido: async () => (consultas++, { tipo: 'entregado' }) } }).decir(
      'no me ha llegado el pedido',
    );
    expect(consultas).toBe(0);
  });

  it('si además habla de los vacíos, deja un aviso para el repartidor (P12)', async () => {
    const charla = conversacion({ puertos: { estadoDeMiPedido: async () => ({ tipo: 'agendado', fecha: '2026-10-29' }) } });
    const d = await charla.decir('¿ya vienen? los vacíos están en portería');
    expect(d.respuesta).toContain('confirmado');
    // El aviso lleva el nombre de la ficha (46c), para que quien lo lea sepa de quién habla sin abrir el chat.
    expect(d.alerta).toMatchObject({ tipo: 'envases', nombre: 'Ana Prueba', resumen: expect.stringContaining('vacíos') });
    const sinFicha = await conversacion({
      cliente: { estado: 'nuevo' },
      puertos: { estadoDeMiPedido: async () => ({ tipo: 'agendado', fecha: '2026-10-29' }) },
    }).decir('¿ya vienen? los vacíos están en portería');
    expect(sinFicha.alerta).toMatchObject({ tipo: 'envases' });
    expect(sinFicha.alerta?.nombre).toBeUndefined();
    // Si la hoja de clientes falla, el aviso sale igual, solo sin el nombre.
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const hojaCaida = await conversacion({
      puertos: {
        estadoDeMiPedido: async () => ({ tipo: 'agendado', fecha: '2026-10-29' }),
        buscarCliente: async () => {
          throw new Error('hoja caída');
        },
      },
    }).decir('¿ya vienen? los vacíos están en portería');
    expect(hojaCaida.alerta).toMatchObject({ tipo: 'envases' });
    expect(hojaCaida.alerta?.nombre).toBeUndefined();
    const solo = await conversacion({ puertos: { estadoDeMiPedido: async () => ({ tipo: 'en_reparto', antes: 1 }) } }).decir(
      '¿ya pasaron?',
    );
    expect(solo.alerta).toBeUndefined();
  });

  it('si consultar el estado falla, responde lo de siempre', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const d = await conversacion({
      puertos: {
        estadoDeMiPedido: async () => {
          throw new Error('D1 caída');
        },
      },
    }).decir('¿cuándo llega?');
    expect(d.respuesta).toBe(textos.horarios());
  });
});

describe('la hora en camino (D80)', () => {
  it('con una ventana dice la hora aproximada en hora de Santiago', async () => {
    const desde = Math.floor(new Date('2026-11-18T12:05:00-03:00').getTime() / 1000);
    const d = await conversacion({
      puertos: { estadoDeMiPedido: async () => ({ tipo: 'en_reparto', antes: 0, ventana: { desde, hasta: desde + 20 * 60 } }) },
    }).decir('¿a qué hora llega?');
    expect(d.respuesta).toBe('🚚 Tu pedido va en camino: eres la próxima entrega y llegaría entre las 12:05 y las 12:25, aprox.');
  });
});

describe('cotizar lo que preguntan y contestar dos cosas a la vez (D95)', () => {
  const lineas = (d: { pedido?: { lineas: ReadonlyArray<{ tipo: string; cantidad: number }> } }) =>
    d.pedido?.lineas.map((l) => [l.tipo, l.cantidad]);

  it('"¿cuánto salen 3 de 20?" recibe su total, sin anotar nada; con "sí" queda anotado', async () => {
    const charla = conversacion();
    const cotizacion = await charla.decir('cuanto salen 3 de 20?');
    expect(cotizacion.pedido).toBeUndefined();
    expect(cotizacion.alerta).toBeUndefined();
    expect(cotizacion.respuesta).toBe('3 bidones de 20 L: $9.900 ($3.300 c/u).\n🚚 El despacho es gratis. ¿Te los anoto? Responde «sí».');
    const si = await charla.decir('sí');
    expect(si.pedido?.lineas).toEqual([{ tipo: '20L', cantidad: 3, precioUnitario: 3300, subtotal: 9900 }]);
  });

  it('cada cliente ve su precio, y con dos tamaños va el total', async () => {
    const mayorista = await conversacion({ cliente: conocido({ tipo: 'mayorista' }) }).decir('a cuanto me salen 10 de 20?');
    expect(mayorista.respuesta).toContain('10 bidones de 20 L: $12.500 ($1.250 c/u).');
    const mezclado = await conversacion().decir('cuanto sale 1 de 20 y 1 de 12?');
    expect(mezclado.respuesta).toBe(
      '- 1 bidón de 20 L: $4.500\n- 1 bidón de 12 L: $2.500\nTotal: $7.000.\n🚚 El despacho es gratis. ¿Te los anoto? Responde «sí».',
    );
  });

  it('a un cliente sin ficha se le dice que es el precio de recarga', async () => {
    const d = await conversacion({ cliente: { estado: 'nuevo' } }).decir('cuanto salen 2 de 20?');
    expect(d.respuesta).toContain('2 bidones de 20 L: $6.600 ($3.300 c/u).');
    expect(d.respuesta).toContain(
      'Es el precio de recarga: si no tienes bidones para cambiar, se cobra la carga inicial y te confirmamos el valor.',
    );
  });

  it('sin un precio seguro (empresa, hoja CLIENTES caída) muestra la tabla como antes y ofrece anotarlo', async () => {
    for (const cliente of [conocido({ tipo: 'empresa' }), { estado: 'no_disponible' } as BusquedaCliente]) {
      const d = await conversacion({ cliente }).decir('cuanto salen 3 de 20?');
      expect(d.respuesta).toMatch(/^💰 Estos son nuestros valores:/);
      expect(d.respuesta).toContain('¿Te anoto 3 bidones de 20 L? Responde «sí».');
    }
  });

  it('"¿cuánto sale el de 12?" muestra solo ese tamaño', async () => {
    const d = await conversacion().decir('cuanto sale el bidon de 12?');
    expect(d.respuesta).toBe('💰 Estos son nuestros valores:\n- Bidón 12 L: 1: $2.500 · 2 o más: $2.400 c/u\n🚚 El despacho es gratis.');
  });

  it('pedido y pregunta en el mismo mensaje: se anota y se contesta en la misma respuesta; la pregunta queda en el aviso', async () => {
    const d = await conversacion().decir('mandame 2 de 20, a que hora llegan?');
    expect(lineas(d)).toEqual([['20L', 2]]);
    expect(d.respuesta).toContain('Anotamos tu pedido:');
    expect(d.respuesta).toContain(
      'Repartimos entre las 10:00 y las 18:00 (los sábados hasta las 15:00); no podemos darte una hora exacta.',
    );
    expect(d.respuesta?.split('\n').at(-1)).toBe('Si algo cambia, te avisamos por aquí. 🙌');
    expect(d.alerta?.tipo).toBe('pedido_revision');
    expect(d.alerta?.motivos.join(' ')).toContain('También preguntó por el horario');
    const pago = await conversacion().decir('quiero 2 de 20, como puedo pagar?');
    expect(lineas(pago)).toEqual([['20L', 2]]);
    expect(pago.respuesta).toContain(
      'Puedes pagar en efectivo al recibir o por transferencia, antes o después de la entrega. Si quieres transferir, te enviamos los datos.',
    );
    expect(pago.alerta?.motivos.join(' ')).toContain('También preguntó cómo pagar');
  });

  it('un cliente con un pedido en curso que pide otro y pregunta la hora: se anota el nuevo, no se pierde', async () => {
    const d = await conversacion({ puertos: { estadoDeMiPedido: async () => ({ tipo: 'agendado', fecha: '2026-10-29' }) } }).decir(
      'mandame 2 de 20, a que hora llegan?',
    );
    expect(lineas(d)).toEqual([['20L', 2]]);
  });

  it('"¿a qué hora llega mi pedido de 2 de 20?" sigue recibiendo el estado de su pedido', async () => {
    const d = await conversacion({ puertos: { estadoDeMiPedido: async () => ({ tipo: 'en_reparto', antes: 2 }) } }).decir(
      'a que hora llega mi pedido de 2 de 20?',
    );
    expect(d.respuesta).toBe('🚚 Tu pedido va en el reparto de hoy: antes del tuyo quedan 2 entregas.');
  });

  it('a una comuna donde no llegamos no se le ofrece anotar nada', async () => {
    const d = await conversacion().decir('2 de 20, llegan a Maipú?');
    expect(d.respuesta).toContain('Por ahora no despachamos a Maipú.');
    expect(d.respuesta).not.toContain('Responde «sí»');
  });

  it('un pedido que dice el día de entrega no queda para revisión por eso', async () => {
    const d = await conversacion().decir('quiero 2 de 20 con entrega el viernes');
    expect(d.alerta?.tipo).toBe('pedido');
    expect(d.respuesta).not.toContain('Repartimos entre');
  });

  it('después de una cotización, "ok gracias" o "perfecto" es un cierre: no anota nada; "dale" y "sí" sí (D97)', async () => {
    for (const cierre of ['ok gracias', 'perfecto, muchas gracias', 'ya', 'bueno', 'Ok 👍']) {
      const charla = conversacion();
      await charla.decir('cuanto salen 3 de 20?');
      expect((await charla.decir(cierre)).pedido, cierre).toBeUndefined();
    }
    for (const si of ['dale', 'sí, por favor', 'si anótalo']) {
      const charla = conversacion();
      await charla.decir('cuanto salen 3 de 20?');
      expect(lineas(await charla.decir(si)), si).toEqual([['20L', 3]]);
    }
  });

  it('"¿a qué hora me traen los 2 de 20?" de un cliente con pedido en curso recibe su estado, no otro pedido (D97)', async () => {
    for (const texto of [
      'a que hora me traen los 2 de 20?',
      'cuando me traen mis 4 de 20?',
      '¿a qué hora me traen los 3 bidones?',
      'quiero saber a qué hora llega mi pedido',
    ]) {
      const d = await conversacion({ puertos: { estadoDeMiPedido: async () => ({ tipo: 'en_reparto', antes: 1 }) } }).decir(texto);
      expect(d.respuesta, texto).toBe('🚚 Tu pedido va en el reparto de hoy: antes del tuyo queda 1 entrega.');
      expect(d.pedido, texto).toBeUndefined();
    }
  });

  it('con un solo bidón la oferta dice "¿Te lo anoto?" (D97)', async () => {
    expect((await conversacion().decir('cuanto sale 1 de 20?')).respuesta).toBe(
      '1 bidón de 20 L: $4.500.\n🚚 El despacho es gratis. ¿Te lo anoto? Responde «sí».',
    );
  });

  it('bidones y una pregunta, sin decir que los quiere: contesta y ofrece anotarlos', async () => {
    const charla = conversacion();
    const d = await charla.decir('2 de 20, llegan a Vitacura?');
    expect(d.pedido).toBeUndefined();
    expect(d.respuesta).toContain('Sí, despachamos a Vitacura.');
    expect(d.respuesta).toContain('¿Te anoto 2 bidones de 20 L? Responde «sí».');
    expect(lineas(await charla.decir('si'))).toEqual([['20L', 2]]);
  });

  it('un cliente bloqueado recibe la tabla, sin oferta', async () => {
    const d = await conversacion({ cliente: conocido({ estado: 'bloqueado' }) }).decir('cuanto salen 3 de 20?');
    expect(d.respuesta).toMatch(/^💰 Estos son nuestros valores:/);
    expect(d.respuesta).not.toContain('Responde «sí»');
  });
});

describe('mensajes reales de los 6 chats (P16)', () => {
  it('un "6" suelto de un cliente nuevo pregunta el tamaño y no anota nada todavía', async () => {
    const d = await conversacion({ cliente: { estado: 'nuevo' } }).decir('6');
    expect(d.intencion).toBe('pedido');
    expect(d.pedido).toBeUndefined();
    expect(d.respuesta).toContain('20, 12 o 10');
  });

  it('un "6" suelto de un cliente que siempre pide de 20 se anota para revisión, sin confirmarlo solo', async () => {
    const d = await conversacion({
      puertos: { buscarUltimoPedidoGuardado: async () => [{ tipo: '20L', cantidad: 2 }] },
    }).decir('Hola ya le aviso\n6');
    expect(d.pedido).toMatchObject({ lineas: [{ tipo: '20L', cantidad: 6 }], estado: 'Pendiente_Confirmacion' });
    expect(d.pedido?.confirmarSolo).toBeFalsy();
  });

  it('"4 Los Aromos" de un cliente con ficha se anota para revisión: puede ser otro lugar de entrega', async () => {
    const d = await conversacion({
      puertos: { buscarUltimoPedidoGuardado: async () => [{ tipo: '20L', cantidad: 2 }] },
    }).decir('Hola\n4 Los Aromos');
    expect(d.pedido).toMatchObject({ lineas: [{ tipo: '20L', cantidad: 4 }] });
    expect(d.pedido?.confirmarSolo).toBeFalsy();
    expect(d.alerta).toMatchObject({ motivos: expect.arrayContaining([expect.stringContaining('los aromos')]) });
  });

  it('"me faltó el total" al transferir es un aviso de pago, no un reclamo', async () => {
    const d = await conversacion().decir('Hola\nOk\nYa le transfiero\nSi me faltó eso no le envié el total');
    expect(d.intencion).toBe('pago');
    expect(d.respuesta).not.toContain('inconveniente');
  });

  it('"el que me trae el agua" dice quién reparte: no es un pedido', async () => {
    const d = await conversacion({ cliente: { estado: 'nuevo' } }).decir('El que me trae el agua\nEl sabe\nEl me lo mostró');
    expect(d.pedido).toBeUndefined();
    expect(d.intencion).not.toBe('pedido');
  });
});

describe('un día que ya va lleno (D185)', () => {
  const conAgenda = (yaHay: number, topeDelDia: number | null = 130) =>
    conversacion({
      servicio: { reducido: false, mensajeExcepcion: '', confirmarSolo: true, topeDelDia },
      puertos: { bidonesDelDia: async () => yaHay },
    });

  it('pasado el tope se anota, pero lo confirma una persona', async () => {
    const d = await conAgenda(128).decir('3 de 20 para el viernes');
    expect(d.pedido?.confirmarSolo).toBeUndefined();
    expect(d.alerta?.motivos).toEqual(['Ese día ya tiene 128 bidones de 20 L anotados (tope 130): confirma si alcanza.']);
    expect(d.respuesta).toContain('Lo estamos revisando');
  });

  it('justo en el tope, sin tope o sin bidones de 20 L, se confirma como siempre', async () => {
    expect((await conAgenda(127).decir('3 de 20 para el viernes')).pedido?.confirmarSolo).toBe(true);
    expect((await conAgenda(500, null).decir('3 de 20 para el viernes')).pedido?.confirmarSolo).toBe(true);
    expect((await conAgenda(500).decir('3 de 12 para el viernes')).pedido?.confirmarSolo).toBe(true);
  });
});

describe('avisó que se cambió de casa y después pide (D181)', () => {
  const seCambio = (avisado: boolean) =>
    conversacion({
      servicio: { reducido: false, mensajeExcepcion: '', confirmarSolo: true },
      puertos: { avisoQueSeMudo: async () => avisado },
    });

  it('no se confirma solo ni se le promete la dirección anterior, mientras el aviso siga abierto', async () => {
    const d = await seCambio(true).decir('2 de 20 para el viernes');
    expect(d.pedido?.confirmarSolo).toBeUndefined();
    expect(d.respuesta).not.toContain('Entrega en');
    expect(d.alerta?.motivos).toEqual(expect.arrayContaining([expect.stringContaining('cambió de dirección')]));
  });

  it('sin ese aviso, o ya resuelto, todo sigue igual', async () => {
    const d = await seCambio(false).decir('2 de 20 para el viernes');
    expect(d.pedido?.confirmarSolo).toBe(true);
    expect(d.respuesta).toContain('Entrega en: Calle Falsa 123');
  });
});

describe('cuando pide hablar con alguien (D181)', () => {
  it('el aviso lo dice, en vez de "no entendió"', async () => {
    for (const texto of ['quiero hablar con una persona', 'me pueden llamar?', 'necesito hablar con alguien'])
      expect((await conversacion().decir(texto)).alerta, texto).toMatchObject({ resumen: 'Pide hablar con una persona' });
  });
});

describe('información general (D181)', () => {
  it('a "¿cómo funciona?" le cuenta los precios, los envases y qué contestar, en un solo mensaje', async () => {
    const d = await conversacion({ cliente: { estado: 'nuevo' } }).decir('hola, cómo funciona?');
    expect(d.respuesta).toContain('Estos son nuestros valores');
    expect(d.respuesta).toContain('Los bidones son retornables');
    expect(d.respuesta).toContain('¿Cuántos bidones necesitas y para qué comuna?');
    expect(d.alerta).toBeUndefined();
  });
});

describe('agregar a un pedido ya hecho (D181)', () => {
  const conPedido = (fecha: string | null) =>
    conversacion({ puertos: { ultimoPedidoVivo: async () => (fecha ? { id: 'P261028-ABCDE', fecha } : null) } });

  it('una indicación para el repartidor se anota en ese pedido y se le confirma', async () => {
    for (const texto of [
      'el timbre está malo',
      'no voy a estar, déjalos en conserjería',
      'que me llamen al llegar porfa',
      'dejar en portería, gracias',
    ]) {
      const d = await conPedido('2026-11-03').decir(texto);
      expect(d.respuesta, texto).toBe('📝 Anotado para el repartidor.');
      expect(d.completarPedido, texto).toEqual({ idPedido: 'P261028-ABCDE', notasRepartidor: expect.any(String) });
      expect(d.pedido, texto).toBeUndefined();
      expect(d.alerta, texto).toBeUndefined();
    }
  });

  it('si la entrega es hoy, además queda el aviso: la ruta puede haber salido', async () => {
    const d = await conPedido('2026-10-28').decir('el timbre está malo');
    expect(d.alerta).toMatchObject({ tipo: 'escalamiento', resumen: expect.stringContaining('entrega de hoy') });
  });

  it('sin un pedido por entregar, o si pide otra cosa, sigue el camino de siempre', async () => {
    expect((await conPedido(null).decir('el timbre está malo')).completarPedido).toBeUndefined();
    for (const texto of [
      'que me llamen por favor',
      'no voy a estar mañana',
      'no, déjalo en 2',
      'déjalos en 3 mejor',
      'puedo dejar los vacíos en conserjería?',
      'el portero me dijo que no vinieron',
    ])
      expect((await conPedido('2026-11-03').decir(texto)).completarPedido, texto).toBeUndefined();
  });

  it('"y agrégame uno de 12" va para el día del pedido que ya tiene, no para el próximo despacho', async () => {
    for (const texto of ['y agrégame uno de 12 porfa', 'también 1 de 12', 'súmale 1 de 12', 'además quiero 1 de 12']) {
      const d = await conPedido('2026-11-03').decir(texto);
      expect(d.pedido, texto).toMatchObject({ fechaEntrega: '2026-11-03', lineas: [{ tipo: '12L', cantidad: 1 }] });
      expect(d.pedido?.observaciones, texto).toContain('Lo pidió junto a otro pedido suyo');
      expect(d.pedido?.observaciones, texto).not.toContain('Pidió "');
    }
  });

  it('con un día dicho manda ese día; sin otro pedido o si no agrega, el próximo despacho', async () => {
    expect((await conPedido('2026-11-03').decir('agrégame 1 de 12 para el viernes')).pedido?.fechaEntrega).toBe('2026-10-30');
    expect((await conPedido(null).decir('y agrégame uno de 12')).pedido?.fechaEntrega).toBe('2026-10-29');
    expect((await conPedido('2026-11-03').decir('quiero 1 de 12')).pedido?.fechaEntrega).toBe('2026-10-29');
  });
});

describe('"¿cuánto es?" con un pedido anotado (D174)', () => {
  const suPedido = { fecha: '2026-10-28', lineas: [{ tipo: '20L' as const, cantidad: 3 }], total: 9900 };

  it('le dice el total de su pedido, sin pasar por el intérprete', async () => {
    let interpretados = 0;
    const d = await conversacion({
      puertos: {
        totalesDeMisPedidos: async () => [suPedido],
        interpretar: async (texto) => (interpretados++, { interpretacion: interpretar(texto), conIa: false }),
      },
    }).decir('cuánto es?');
    expect(d.respuesta).toBe('💰 Tu pedido de 3 bidones de 20 L para el miércoles 28 de octubre suma $9.900.');
    expect(d.alerta).toBeUndefined();
    expect(d.pedido).toBeUndefined();
    expect(interpretados).toBe(0);
  });

  it('con varios pedidos los dice todos en un mensaje: no adivina por cuál pregunta (D181)', async () => {
    const otro = { fecha: '2026-10-30', lineas: [{ tipo: '20L' as const, cantidad: 5 }], total: 13750 };
    const sinPrecio = { fecha: '2026-10-31', lineas: [{ tipo: '12L' as const, cantidad: 1 }], total: null };
    const d = await conversacion({ puertos: { totalesDeMisPedidos: async () => [suPedido, otro, sinPrecio] } }).decir('cuánto es?');
    expect(d.respuesta).toBe(
      [
        '💰 Tienes 3 pedidos anotados:',
        '- 3 bidones de 20 L para el miércoles 28 de octubre: $9.900',
        '- 5 bidones de 20 L para el viernes 30 de octubre: $13.750',
        '- 1 bidón de 12 L para el sábado 31 de octubre: el valor te lo confirmamos',
      ].join('\n'),
    );
  });

  it('a un cliente nuevo o a una empresa no se le dice un total: eso lo confirma una persona (reglas 4 y 7)', async () => {
    for (const cliente of [{ estado: 'nuevo' } as const, conocido({ tipo: 'empresa' })]) {
      let consultas = 0;
      const d = await conversacion({ cliente, puertos: { totalesDeMisPedidos: async () => (consultas++, [suPedido]) } }).decir(
        'cuánto es?',
      );
      expect(d.respuesta).not.toContain('Tu pedido de');
      expect(consultas).toBe(0);
    }
  });

  it('sin pedido con precio, sigue la respuesta de siempre (la tabla)', async () => {
    const d = await conversacion({ puertos: { totalesDeMisPedidos: async () => [] } }).decir('cuánto es?');
    expect(d.respuesta).toContain('Estos son nuestros valores');
  });

  it('con cantidades es una cotización y con deudas lo ve una persona: no se busca el pedido', async () => {
    let consultas = 0;
    const charla = conversacion({ puertos: { totalesDeMisPedidos: async () => (consultas++, [suPedido]) } });
    await charla.decir('cuánto salen 3 de 20?');
    await charla.decir('cuanto le debo');
    expect(consultas).toBe(0);
  });

  it('si la búsqueda falla, contesta lo de siempre', async () => {
    const d = await conversacion({
      puertos: {
        totalesDeMisPedidos: async () => {
          throw new Error('base caída');
        },
      },
    }).decir('cuánto es?');
    expect(d.respuesta).toContain('Estos son nuestros valores');
  });
});

describe('cantidad sin tamaño de quien pide siempre el mismo (D176)', () => {
  const SERVICIO_QUE_CONFIRMA = { reducido: false, mensajeExcepcion: '', confirmarSolo: true };
  const conHistoria = (tamano: '20L' | '12L' | null, cambios: Opciones = {}) =>
    conversacion({ servicio: SERVICIO_QUE_CONFIRMA, ...cambios, puertos: { tamanoDeSiempre: async () => tamano, ...cambios.puertos } });

  it('se anota de su tamaño, con precio, se confirma solo y le dice el tamaño por si quiere otro', async () => {
    const d = await conHistoria('20L').decir('hola, me traes 3 para el viernes porfa');
    expect(d.pedido).toMatchObject({ lineas: [{ tipo: '20L', cantidad: 3, subtotal: 9900 }], confirmarSolo: true });
    expect(d.respuesta).toContain('quedó confirmado');
    expect(d.respuesta).toContain('- 3 bidones de 20 L: $9.900');
    expect(d.respuesta).toContain('Los anotamos de 20 L, como siempre. Si necesitas otro tamaño, escríbenos.');
    expect(d.alerta).toMatchObject({ tipo: 'pedido', motivos: [] });
    expect(d.pedido?.observaciones).toContain('No dijo el tamaño: se anotó de 20 L, el de sus últimos pedidos.');
  });

  it('uno solo, en singular', async () => {
    const d = await conHistoria('12L').decir('me traes 1 para el viernes');
    expect(d.pedido?.lineas).toMatchObject([{ tipo: '12L', cantidad: 1 }]);
    expect(d.respuesta).toContain('Lo anotamos de 12 L, como siempre.');
  });

  it('sin historia suficiente, o si la consulta falla, sigue como antes: lo revisa una persona', async () => {
    for (const tamanoDeSiempre of [async () => null, async () => Promise.reject(new Error('base caída'))]) {
      const d = await conversacion({
        servicio: SERVICIO_QUE_CONFIRMA,
        puertos: { tamanoDeSiempre, buscarUltimoPedidoGuardado: async () => [{ tipo: '20L', cantidad: 4 }] },
      }).decir('me traes 3 para el viernes');
      expect(d.pedido).toMatchObject({ lineas: [{ tipo: '20L', cantidad: 3 }] });
      expect(d.pedido?.confirmarSolo).toBeUndefined();
      expect(d.respuesta).not.toContain('como siempre');
      expect(d.alerta?.tipo).toBe('pedido_revision');
    }
  });

  it('si lo que dice contradice su tamaño ("de los chicos"), se pregunta', async () => {
    const d = await conHistoria('20L').decir('quiero 2 bidones de los chicos');
    expect(d.pedido).toBeUndefined();
    expect(d.respuesta).toBe(textos.preguntarTipo(true));
  });

  it('si dijo el tamaño no se consulta su historia', async () => {
    let consultas = 0;
    const d = await conHistoria('12L', { puertos: { tamanoDeSiempre: async () => (consultas++, '12L') } }).decir(
      'quiero 2 de 20 para el viernes',
    );
    expect(d.pedido?.lineas).toMatchObject([{ tipo: '20L', cantidad: 2 }]);
    expect(d.respuesta).not.toContain('como siempre');
    expect(consultas).toBe(0);
  });

  it('otra duda del mensaje lo sigue mandando a una persona', async () => {
    const d = await conHistoria('20L').decir('5 para Las Condes');
    expect(d.pedido?.confirmarSolo).toBeUndefined();
    expect(d.alerta?.tipo).toBe('pedido_revision');
  });
});

describe('un cliente con varias direcciones (D178)', () => {
  const QUE_CONFIRMA = { reducido: false, mensajeExcepcion: '', confirmarSolo: true };
  const DE_LA_FICHA = { direccion: 'Calle Falsa 123', comuna: 'Ñuñoa', notas: '', reciente: true };
  const SUCURSAL = { direccion: 'Av. Inventada 900, local 4', comuna: 'Las Condes', notas: 'Por el estacionamiento', reciente: true };
  const con = (direcciones: Array<typeof SUCURSAL>, cambios: Opciones = {}) =>
    conversacion({ servicio: QUE_CONFIRMA, ...cambios, puertos: { direccionesEnUso: async () => direcciones, ...cambios.puertos } });

  it('si nombra una comuna donde tiene una sola dirección, se usa esa, se la muestra y se confirma solo', async () => {
    const d = await con([DE_LA_FICHA, SUCURSAL]).decir('quiero 2 de 20 para Las Condes el viernes');
    expect(d.pedido).toMatchObject({
      direccion: 'Av. Inventada 900, local 4',
      comuna: 'Las Condes',
      notasRepartidor: 'Por el estacionamiento',
      confirmarSolo: true,
    });
    expect(d.respuesta).toContain('📍 Entrega en: Av. Inventada 900, local 4, Las Condes.');
    expect(d.pedido?.observaciones).toContain('Pidió para Las Condes: se usó su dirección de esa comuna.');
    expect(d.alerta?.motivos).toEqual([]);
  });

  it('con dos direcciones en esa comuna, o ninguna, la elige una persona', async () => {
    const otra = { ...SUCURSAL, direccion: 'Pasaje Inventado 15' };
    for (const direcciones of [[DE_LA_FICHA, SUCURSAL, otra], [DE_LA_FICHA], []]) {
      const d = await con(direcciones).decir('quiero 2 de 20 para Las Condes el viernes');
      expect(d.pedido?.confirmarSolo).toBeUndefined();
      expect(d.respuesta).not.toContain('Entrega en');
      expect(d.alerta?.motivos.join(' ')).toContain('Pidió entrega en Las Condes');
    }
  });

  it('si viene usando dos lugares distintos y no dice cuál, no se confirma solo', async () => {
    const d = await con([DE_LA_FICHA, SUCURSAL]).decir('quiero 2 de 20 para el viernes');
    expect(d.pedido?.confirmarSolo).toBeUndefined();
    expect(d.pedido?.direccion).toBe('Calle Falsa 123');
    expect(d.alerta?.motivos).toEqual([expect.stringContaining('Recibe en 2 direcciones y no dijo en cuál')]);
  });

  it('una dirección que ya no usa, o la misma escrita distinto, no cuenta como otro lugar', async () => {
    for (const direcciones of [
      [DE_LA_FICHA, { ...SUCURSAL, reciente: false }],
      [DE_LA_FICHA, { ...DE_LA_FICHA, direccion: 'Calle Falsa 123 depto 4' }],
      [DE_LA_FICHA],
    ]) {
      const d = await con(direcciones).decir('quiero 2 de 20 para el viernes');
      expect(d.pedido?.confirmarSolo, JSON.stringify(direcciones)).toBe(true);
    }
  });

  it('si la consulta falla, sigue como antes', async () => {
    const d = await conversacion({
      servicio: QUE_CONFIRMA,
      puertos: { direccionesEnUso: async () => Promise.reject(new Error('base caída')) },
    }).decir('quiero 2 de 20 para el viernes');
    expect(d.pedido?.confirmarSolo).toBe(true);
  });
});

describe('la dirección por su número de calle (D178)', () => {
  const direcciones = [
    { direccion: 'Calle Falsa 123', comuna: 'Ñuñoa', notas: '', reciente: true },
    { direccion: 'Av. Inventada 900', comuna: 'Las Condes', notas: '', reciente: true },
  ];
  const charla = () =>
    conversacion({
      servicio: { reducido: false, mensajeExcepcion: '', confirmarSolo: true },
      puertos: { direccionesEnUso: async () => direcciones },
    });

  it('si escribe el número de otra dirección que ya usa, es esa', async () => {
    const d = await charla().decir('quiero 2 de 20 a Av. Inventada 900 el viernes');
    expect(d.pedido).toMatchObject({ direccion: 'Av. Inventada 900', comuna: 'Las Condes' });
    expect(d.respuesta).toContain('Entrega en: Av. Inventada 900, Las Condes.');
  });

  it('un número que no conoce lo ve una persona, como antes', async () => {
    const d = await charla().decir('quiero 2 de 20 a Av. Otra 555 el viernes');
    expect(d.pedido?.confirmarSolo).toBeUndefined();
    expect(d.alerta?.motivos.join(' ')).toContain('Escribió otra calle');
  });
});
