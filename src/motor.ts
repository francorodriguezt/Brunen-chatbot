/**
 * Motor de decisión del flujo de pedido (Etapa 4). Recibe lo que el bot ya sabe (qué entendió, quién es
 * el cliente, precios, entrega propuesta, memoria) y decide qué hacer: qué responderle al cliente, qué
 * anotar en PEDIDOS, qué avisarle a la operadora y qué recordar. NO hace entrada ni salida: leer hojas,
 * escribir en la planilla, enviar mensajes y guardar la memoria son pasos de afuera (Etapa 4 al conectarlo).
 * Así cada regla del negocio se prueba con una sola llamada y sin red.
 *
 * Principios del proyecto, tal como se aplican aquí:
 *  - El LLM extrae, el código calcula: los precios salen de `precios.ts` y la fecha de `entrega.ts`.
 *  - El bot registra y propone; confirma solo lo que es seguro (D126) y la operadora confirma lo dudoso: al cliente nunca
 *    se le dice "confirmado" de un pedido que quedó por revisar.
 *  - Reclamos, facturas y pagos a proveedores van siempre a una persona.
 *  - Ante la duda, escalar: precio dudoso, ficha rara, comuna que no calza, cliente nuevo, hoja que no se
 *    pudo leer... el pedido se anota igual y una persona lo revisa; al cliente no se le promete lo que no es seguro.
 *  - Una sola respuesta por mensaje.
 *
 * Los supuestos pendientes del dueño están en `POLITICAS` y en docs/PENDIENTES.md.
 */

import { SIN_ESPERA_HUMANA, type Alerta, type TipoAlerta } from './alertas';
import type { BusquedaCliente } from './clientes';
import type { DireccionEnUso } from './fichas';
import { detectarComuna, esComunaAtendida } from './comunas';
import type { EstadoConversacion } from './conversacion';
import { direccionEnElPedido, nombreEnElPedido, soloUnNombre, type DatosDelCliente } from './datos';
import { fechaHoraLocal, sumarDias } from './despacho';
import type { PropuestaEntrega } from './entrega';
import {
  accionDePedido,
  diceCuantos,
  dioElMotivo,
  indicacionDeEntrega,
  alternativaCondicional,
  cantidadAproximada,
  cantidadDespuesDelTamano,
  diaDePago,
  cantidadSinDecidir,
  diaPorElegir,
  diceSerEmpresa,
  fechasPedidasDistintas,
  habloConDuda,
  nombraLoHabitual,
  otroProductoPedido,
  pideOtroPrecio,
  pideUrgencia,
  refiereAOtroPedido,
  repiteConCambios,
  hablaDeLosVacios,
  pideBidonChico,
  pideBidonGrande,
  preferenciaDeHorario,
  quiereCancelar,
  sinVaciosListos,
  diceQueNoTieneEnvases,
  pideBorrarSusDatos,
  pideQueSeRepita,
  pideUnaPersona,
  preguntaSinEnvase,
  seArrepintioDeCancelar,
  type AccionSugerida,
  type Intencion,
  type Interpretacion,
  type ItemInterpretado,
} from './interprete';
import {
  AVISO_DE_MUDANZA,
  generarIdPedido,
  type CompletarPedido,
  type DatosPrevios,
  type LineaPedido,
  type PedidoARegistrar,
} from './pedidos';
import { cotizarPedido, ErrorPrecio, type Cotizacion, type TipoBidon } from './precios';
import type { TablaPrecios } from './preciosHoja';
import { normalizar } from './texto';
import * as textos from './textos';

export const POLITICAS = {
  /** PENDIENTE (dueño): un pedido con más bidones de un tipo que esto se manda a revisar (puede ser un error de tipeo). */
  cantidadInusual: 20,
  /**
   * PENDIENTE (dueño): una entrega para más de estos días adelante no se confirma sola. Casi siempre es una fecha mal escrita
   * ("3/12" cuando ya pasó, que el bot lleva al año siguiente) y prometerla le haría esperar meses (D148).
   */
  diasMaximosAdelante: 21,
  /** Horario de atención de la operadora (docs/conocimiento_brunen.md, sección 8). */
  horaApertura: 8,
  horaCierre: 21,
} as const;

export interface EntradaMotor {
  /** Lo que se entendió del mensaje (ya con el contexto de la conversación, si lo había). */
  interpretacion: Interpretacion;
  /** El cliente desistió del pedido a medias. */
  cancelo?: boolean;
  /** Las reglas no entendieron el mensaje y lo leyó la IA de respaldo: lo que sacó no se confirma solo. */
  leidoConIa?: boolean;
  /** Lo que escribió el cliente, para dar contexto a la operadora en las alertas. */
  texto: string;
  /** Teléfono en el formato de WhatsApp. */
  telefono: string;
  /** Id del último mensaje del grupo: de ahí sale el ID del pedido, así un reintento de Meta da el mismo. */
  wamid: string;
  ahora: Date;
  cliente: BusquedaCliente;
  /** Último pedido completo del cliente, para "lo de siempre". */
  ultimoPedido: ItemInterpretado[] | null;
  /** El único tamaño de sus últimos pedidos (tres o más): con él, un pedido sin tamaño es seguro (D176). */
  tamanoDeSiempre?: TipoBidon;
  /** Bidones de 20 L que ya hay para el día propuesto (D185), para no confirmar solo un día lleno. */
  bidonesDelDia?: number;
  /** Avisó hace poco que se cambió de casa y nadie lo ha resuelto (D181): su dirección de siempre no vale. */
  seMudo?: boolean;
  /** Lo sumó a un pedido que ya tenía ("y agrégame uno de 12", D181): `entrega` es la de ese pedido. */
  juntoAOtro?: boolean;
  /** Preguntó si le alcanzan a entregar y ya tiene un pedido sin entregar (D198): para qué día está. */
  fechaDeSuPedido?: string;
  /** Las direcciones que usa (D178): para elegir la de la comuna que nombra, o preguntar si no dice cuál. */
  direcciones?: readonly DireccionEnUso[];
  precios: TablaPrecios;
  /** Entrega propuesta (entrega.ts), calculada para el día que pidió el cliente. */
  entrega: PropuestaEntrega;
  servicio: {
    reducido: boolean;
    mensajeExcepcion: string;
    datosDeTransferencia?: string;
    /** Desde cuántos bidones de 20 L al día confirma una persona (D185). */
    topeDelDia?: number | null;
    confirmarSolo?: boolean;
    paginaDePrivacidad?: string;
  };
  /** El bot le pidió al cliente su nombre y su dirección y espera la respuesta (D37). */
  pendienteDeDatos?: { idPedido: string; intentos: number };
  /** Un cliente sin ficha en CLIENTES que ya pidió por el bot: sus datos salen de ese pedido y no se le vuelven a preguntar (D40). */
  pedidoAnterior?: DatosPrevios;
}

export type AccionMemoria = { accion: 'guardar'; estado: EstadoConversacion } | { accion: 'borrar' } | { accion: 'mantener' };

export interface Decision {
  /** Para la columna Intencion de la hoja de mensajes. */
  intencion: Intencion | 'cancelar' | 'datos_cliente' | 'edificio';
  /** Lo que se le responde al cliente. null = no responder (por ejemplo, ante un "gracias"). */
  respuesta: string | null;
  /**
   * Solo con `pedido.confirmarSolo` (D126): la respuesta si al guardar el pedido no se pudo confirmar solo (ya tenía otro ese
   * día). Así al cliente nunca se le dice "confirmado" de lo que quedó por revisar.
   */
  respuestaSiNoSeConfirma?: string;
  memoria: AccionMemoria;
  /** Pedido para anotar en PEDIDOS. */
  pedido?: PedidoARegistrar;
  /** Datos que completan un pedido ya anotado (D37). */
  completarPedido?: CompletarPedido;
  /** Contestó cómo paga (D127): se anota en su pedido sin entregar más reciente; si no tiene ninguno, lo ve una persona. */
  formaDePago?: { forma: 'efectivo' | 'transferencia' };
  /** Aviso para la operadora. */
  alerta?: Alerta;
  /** Cambia o cancela el pedido que el bot acaba de confirmar solo (D192): vuelve a "Por confirmar". */
  aRevision?: { idPedido: string };
  /** Pedido completo para recordar como "lo de siempre". */
  ultimoPedido?: ItemInterpretado[];
}

/** Avisos informativos: el cliente ya tiene su respuesta y la operadora no tiene que contestarle. */

/** Desistir del pedido con pocas palabras ("mejor no", "ya no", "no gracias"). */
const DESISTE = /^(?:no|ya no|mejor no|no gracias|no quiero|no necesito|olvidalo|olvida|dejalo|dejalo asi|no importa)$/;

/** Frases de quien avisa que se mudó ("me cambié", "la nueva es…", "ahora vivo en…", "ya no vivo en…", "mi dirección ahora es…"). */
const CAMBIO_DE_DIRECCION =
  /me cambi[eé]|cambi[eé] de (casa|direcci[oó]n|depto|departamento)|(?:cambiar (?:(?:la|mi|de) )?|cambio de )direcci[oó]n|nueva direcci[oó]n|direcci[oó]n nueva|direcci[oó]n (?:ahora|actual) es|la nueva es|ahora vivo|vivo ahora|ya no vivo|ahora estoy en|me mud[eé]|nos mudamos|nos cambiamos|me fui a vivir|nos fuimos a vivir/i;

// Un cliente conocido que escribe una calle con número ("Av Apoquindo 1234", "pasaje Los Olmos 55") o dice "otra dirección" dentro del
// pedido: la dirección de su ficha puede no ser la de este pedido (revisión de D151). Con la misma calle de su ficha no cuenta.
const CALLE_CON_NUMERO = /\b(?:av|avda|avenida|calle|pasaje|pje|psje|camino|diagonal)\.? [a-zñ ]{1,30}?(\d{1,5})\b/;
const OTRA_DIRECCION = /\b(?:otra|nueva|distinta|diferente) (?:direccion|dir|domicilio)\b/;

function otraDireccionQueLaDeLaFicha(texto: string, guardada: string | undefined): boolean {
  const t = normalizar(texto);
  if (OTRA_DIRECCION.test(t)) return true;
  const numero = CALLE_CON_NUMERO.exec(t)?.[1];
  if (numero === undefined) return false;
  return !new RegExp(String.raw`\b${numero}\b`).test(normalizar(guardada ?? ''));
}

const numeroDeCalle = (texto: string): string | undefined => CALLE_CON_NUMERO.exec(normalizar(texto))?.[1];
/** Las que son lugares distintos: la misma calle y número en la misma comuna, escrita de dos formas, cuenta una vez (D178). */
function lugaresDistintos(direcciones: readonly DireccionEnUso[]): DireccionEnUso[] {
  const vistos = new Map<string, DireccionEnUso>();
  for (const d of direcciones) {
    const clave = `${normalizar(d.comuna)}|${/\d+/.exec(d.direccion)?.[0] ?? normalizar(d.direccion)}`;
    if (!vistos.has(clave)) vistos.set(clave, d);
  }
  return [...vistos.values()];
}
/**
 * La dirección de este pedido cuando no es la de la ficha pero el cliente ya la usa (D178): la única que tiene en la comuna
 * que nombró, o la única con el número de calle que escribió. undefined si no hay una sola: la elige una persona.
 */
function direccionQueYaUsa(e: EntradaMotor, guardada: { direccion: string; comuna: string }): DireccionEnUso | undefined {
  const { comuna_mencionada: comuna } = e.interpretacion;
  const deEsaComuna = (e.direcciones ?? []).filter((d) => !comuna || detectarComuna(d.comuna)?.nombre === comuna);
  const numero = numeroDeCalle(e.texto);
  const otroNumero = numero !== undefined && !new RegExp(String.raw`\b${numero}\b`).test(normalizar(guardada.direccion));
  if (otroNumero) {
    const conEseNumero = lugaresDistintos(deEsaComuna.filter((d) => new RegExp(String.raw`\b${numero}\b`).test(normalizar(d.direccion))));
    return conEseNumero.length === 1 ? conEseNumero[0] : undefined;
  }
  if (!comuna || comuna === detectarComuna(guardada.comuna)?.nombre || !esComunaAtendida(comuna)) return undefined;
  const lugares = lugaresDistintos(deEsaComuna);
  return lugares.length === 1 ? lugares[0] : undefined;
}

const MANTENER: AccionMemoria = { accion: 'mantener' };
const BORRAR: AccionMemoria = { accion: 'borrar' };

type ItemCompleto = { tipo: TipoBidon; cantidad: number };

export function fueraDelHorarioDeAtencion(ahora: Date): boolean {
  const { hora } = fechaHoraLocal(ahora);
  return hora < POLITICAS.horaApertura || hora >= POLITICAS.horaCierre;
}

function nombreDelCliente(e: EntradaMotor): string | undefined {
  return e.cliente.estado === 'encontrado' && e.cliente.cliente.nombre ? e.cliente.cliente.nombre : undefined;
}

function alerta(e: EntradaMotor, tipo: TipoAlerta, resumen: string, extra: Partial<Alerta> = {}): Alerta {
  const nombre = nombreDelCliente(e);
  return { tipo, telefono: e.telefono, ...(nombre && { nombre }), resumen, motivos: [], texto: e.texto, ...extra };
}

function escalar(
  e: EntradaMotor,
  tipo: TipoAlerta,
  resumen: string,
  respuesta: string = textos.recibidoEscalar(),
  memoria: AccionMemoria = MANTENER,
): Decision {
  return { intencion: e.interpretacion.intencion, respuesta, memoria, alerta: alerta(e, tipo, resumen) };
}

/**
 * Lo que costaría lo que preguntó, solo si el precio es seguro (D95): la hoja PRECIOS al día, la ficha leída y sin
 * avisos, ningún caso que revise una persona (empresa, cantidad inusual). Si no, null y se muestra la tabla.
 */
function cotizarPregunta(e: EntradaMotor, items: readonly ItemCompleto[]): Cotizacion | null {
  if (e.precios.origen !== 'hoja' || e.cliente.estado === 'no_disponible') return null;
  const cliente = e.cliente.estado === 'encontrado' ? e.cliente.cliente : null;
  if (cliente && cliente.avisos.length > 0) return null;
  if (items.some((item) => item.cantidad > POLITICAS.cantidadInusual)) return null;
  try {
    const cotizacion = cotizarPedido(
      [...items],
      { tipo: cliente?.tipo ?? 'normal', precioEspecial20L: cliente?.precioEspecial20L ?? null, tipoBase: cliente?.tipoBase },
      e.precios.tabla,
    );
    return cotizacion.requiereRevision || cotizacion.lineas.some((l) => l.subtotal === null) ? null : cotizacion;
  } catch (error) {
    if (error instanceof ErrorPrecio) return null;
    throw error;
  }
}

/** Pagar con tarjeta, débito, crédito, Webpay, cheque... (D127): no está en el conocimiento, lo confirma una persona. */
const PAGO_CON_OTRO_MEDIO = /\b(?:tarjeta|redcompra|debito|credito|webpay|cheque|mercado ?pago|visa|mastercard|maquinita|pos)\b/;

/** Preguntas por un monto adeudado, que caen en "pago" pero no se contestan con los datos de la cuenta. */
const PREGUNTA_POR_SALDO = /\bcuanto (?:me cobraron|les debo|le debo|debo|les pague|pague)\b/;

function responderPregunta(e: EntradaMotor): Decision {
  const { tipo_pregunta: tipo, comuna_mencionada: comuna, fecha_texto: fecha, items } = e.interpretacion;
  const bloqueado = e.cliente.estado === 'encontrado' && e.cliente.cliente.estado === 'bloqueado';
  // Si nombró bidones con tamaño y cantidad, después de contestar se le ofrece anotarlos: un "sí" basta (D95).
  const completos = items.length > 0 && !accionDePedido(items) && !bloqueado && diceCuantos(e.texto) ? (items as ItemCompleto[]) : null;
  const informar = (respuesta: string, yaOfrece = false): Decision =>
    completos
      ? {
          intencion: 'pregunta',
          respuesta: yaOfrece ? respuesta : `${respuesta}\n${textos.ofrecerAnotar(completos)}`,
          memoria: {
            accion: 'guardar',
            estado: {
              espera: 'cotizacion',
              items: completos,
              ...(fecha && { fecha_texto: fecha }),
              ...(comuna && { comuna_mencionada: comuna }),
            },
          },
        }
      : { intencion: 'pregunta', respuesta, memoria: MANTENER };
  // "¿Cuánto vale el primero si no tengo envase?" (D198): lo que va a pagar es la carga inicial, y ese valor lo da una persona (D148).
  if (tipo === 'precio' && preguntaSinEnvase(e.texto)) {
    return {
      ...informar(textos.comoFuncionanLosEnvases()),
      alerta: alerta(e, 'envases', 'Pregunta cuánto cuesta si no tiene envase: confírmale el valor de la carga inicial'),
    };
  }
  if (tipo === 'informacion' && e.precios.origen === 'hoja') return informar(textos.informacion(e.precios.tabla), true);
  if (tipo === 'precio') {
    // Con la hoja de precios dañada no se le dice un valor que podría no ser el vigente.
    if (e.precios.origen !== 'hoja')
      return escalar(e, 'error', `Preguntó por precios y la hoja PRECIOS no es confiable: ${e.precios.problemas[0] ?? 'sin detalle'}`);
    const cotizacion = completos ? cotizarPregunta(e, completos) : null;
    if (cotizacion) return informar(textos.cotizacion(cotizacion.lineas, cotizacion.total, e.cliente.estado === 'nuevo'), true);
    // "¿Cuánto sale el de 12?": solo los tamaños que nombró.
    const tipos = new Set<string>(items.map((item) => item.tipo));
    const suyos = e.precios.tabla.filter((t) => tipos.has(t.tipo));
    return informar(textos.precios(suyos.length > 0 ? suyos : e.precios.tabla));
  }
  // A una comuna donde no llegamos no se le ofrece anotar nada.
  if (tipo === 'zona')
    return comuna && !esComunaAtendida(comuna)
      ? { intencion: 'pregunta', respuesta: textos.zona(comuna), memoria: MANTENER }
      : informar(textos.zona(comuna));
  if (tipo === 'horario') return informar(textos.horarios());
  // "¿Para hoy se puede?", "¿cuánto se demoran?" (D127): cuándo le entregan si pide ahora, con el corte de las 9:00.
  if (tipo === 'entrega')
    return { intencion: 'pregunta', respuesta: textos.cuandoPuedenEntregar(e.entrega, e.fechaDeSuPedido), memoria: MANTENER };
  if (tipo === 'dia_de_reparto') return { intencion: 'pregunta', respuesta: textos.diaDeReparto(e.entrega), memoria: MANTENER };
  // Sin mínimo de pedido (respuesta 43).
  if (tipo === 'minimo') return informar(textos.sinMinimo());
  if (tipo === 'envases') {
    const respuesta = informar(textos.comoFuncionanLosEnvases());
    if (!diceQueNoTieneEnvases(e.texto)) return respuesta;
    return { ...respuesta, alerta: alerta(e, 'envases', 'Dice que no tiene envases: ofrécele la carga inicial y confírmale el valor') };
  }
  // Los datos de transferencia están en la hoja CONFIGURACION (DATOS_TRANSFERENCIA) y el dueño aprobó darlos (respuesta 42).
  // Mientras la hoja no los tenga, los entrega una persona.
  if (tipo === 'pago') {
    const datos = e.servicio.datosDeTransferencia ?? '';
    // "¿Cuánto debo?" no es "¿cómo pago?": el monto lo dice una persona, no los datos de la cuenta.
    if (PREGUNTA_POR_SALDO.test(normalizar(e.texto))) return escalar(e, 'pago', 'Pregunta cuánto debe o cuánto le cobraron');
    // "¿Puedo pagar con tarjeta?" (D127): el conocimiento solo dice efectivo y transferencia, así que lo confirma una persona.
    if (PAGO_CON_OTRO_MEDIO.test(normalizar(e.texto))) {
      return escalar(
        e,
        'pago',
        'Pregunta si puede pagar con tarjeta u otro medio: confirma si el repartidor lo acepta',
        textos.pagoConOtroMedio(),
      );
    }
    return datos
      ? informar(textos.comoPagar(datos))
      : escalar(e, 'pago', 'Pregunta cómo pagar o por los datos de transferencia: la hoja CONFIGURACION no tiene DATOS_TRANSFERENCIA');
  }
  return escalar(e, 'no_entendido', 'Hizo una pregunta que el bot no supo clasificar');
}

function preguntar(e: EntradaMotor, items: ItemInterpretado[], falta: AccionSugerida, respuestaPropia?: string): Decision {
  const espera = falta === 'preguntar_tipo' ? 'tipo' : falta === 'preguntar_cantidad' ? 'cantidad' : 'pedido';
  const respuesta =
    respuestaPropia ??
    (espera === 'tipo'
      ? textos.preguntarTipo(pideBidonChico(e.texto))
      : espera === 'cantidad'
        ? textos.preguntarCantidad(items)
        : textos.preguntarPedido());
  const { fecha_texto: fecha, comuna_mencionada: comuna } = e.interpretacion;
  return {
    intencion: e.interpretacion.intencion,
    respuesta,
    memoria: {
      accion: 'guardar',
      estado: { espera, items, ...(fecha && { fecha_texto: fecha }), ...(comuna && { comuna_mencionada: comuna }) },
    },
  };
}

/** Suma por tipo, igual que la cotización (un mismo tipo repetido es una sola línea). */
function agrupar(items: readonly ItemCompleto[]): ItemCompleto[] {
  const porTipo = new Map<TipoBidon, number>();
  for (const { tipo, cantidad } of items) porTipo.set(tipo, (porTipo.get(tipo) ?? 0) + cantidad);
  return [...porTipo].map(([tipo, cantidad]) => ({ tipo, cantidad }));
}

function motivoDeAjuste(entrega: PropuestaEntrega): string {
  if (entrega.motivoAjuste === 'sin_despacho') return 'ese día no se despacha';
  if (entrega.motivoAjuste === 'muy_pronto') return 'no alcanza';
  return 'no se entendió';
}

function decidirPedido(e: EntradaMotor, itemsPedidos: ItemInterpretado[], repite: boolean): Decision {
  let items = itemsPedidos;
  let falta = accionDePedido(items);
  // "Hola, quiero pedir" sin detalle de un cliente que ya pidió (D69): se le ofrece lo de siempre; un "sí" lo anota.
  const usual = (e.ultimoPedido ?? []).flatMap((i) =>
    i.tipo !== 'no_especificado' && i.cantidad !== null ? [{ tipo: i.tipo, cantidad: i.cantidad }] : [],
  );
  if (falta === 'preguntar_pedido' && !repite && usual.length > 0) {
    const { fecha_texto: fecha, comuna_mencionada: comuna } = e.interpretacion;
    return {
      intencion: e.interpretacion.intencion,
      respuesta: textos.ofrecerLoDeSiempre(usual),
      memoria: {
        accion: 'guardar',
        estado: {
          espera: 'lo_de_siempre',
          items: usual,
          ...(fecha && { fecha_texto: fecha }),
          ...(comuna && { comuna_mencionada: comuna }),
        },
      },
    };
  }
  // "5 para Las Condes" sin tamaño (D103): si siempre pide del mismo tamaño, se anota de ese en vez de gastar un mensaje
  // preguntando. Lo revisa una persona y al cliente no se le promete el precio: ve el tamaño en la respuesta y puede corregirlo.
  let tamanoSupuesto: TipoBidon | null = null;
  const tamanosUsuales = new Set(e.tamanoDeSiempre ? [e.tamanoDeSiempre] : usual.map((i) => i.tipo));
  // "2 de las grandes" de quien pidió 12 L, o "los chicos" de quien pide 20 L: lo que dijo contradice lo usual, se pregunta (D157).
  const contradice = tamanosUsuales.has('20L') ? pideBidonChico(e.texto) : pideBidonGrande(e.texto);
  if (falta === 'preguntar_tipo' && !repite && !contradice && tamanosUsuales.size === 1 && items.every((i) => i.cantidad !== null)) {
    tamanoSupuesto = [...tamanosUsuales][0] as TipoBidon;
    items = items.map((i) => (i.tipo === 'no_especificado' ? { ...i, tipo: tamanoSupuesto as TipoBidon } : i));
    falta = accionDePedido(items);
  }
  if (falta) return preguntar(e, items, falta);
  const completos = items as ItemCompleto[];

  // Sin la hoja CLIENTES no se sabe si tiene condiciones especiales: el pedido se anota igual, como el de alguien sin
  // ficha (sin prometer precio), y una persona lo revisa. Una caída de Google no deja de tomar pedidos (D57).
  const sinHoja = e.cliente.estado === 'no_disponible';
  const cliente = e.cliente.estado === 'encontrado' ? e.cliente.cliente : null;
  if (cliente?.estado === 'bloqueado') {
    return escalar(e, 'escalamiento', 'Cliente bloqueado intenta hacer un pedido', textos.recibidoEscalar(), BORRAR);
  }

  // Todo lo que impide darle al cliente un precio o una fecha como seguros se junta en `motivos`: el pedido
  // se anota igual, se le avisa a la operadora y al cliente no se le promete lo dudoso.
  const motivos: string[] = [];
  const notas: string[] = [];
  let precioSeguro = cliente !== null;
  // Sin ficha pero con un pedido anterior: se usan sus datos en vez de volver a preguntarlos, y el precio lo confirma una persona.
  const previo = cliente === null ? e.pedidoAnterior : undefined;

  let cotizacion: Cotizacion | null = null;
  try {
    cotizacion = cotizarPedido(
      completos,
      { tipo: cliente?.tipo ?? 'normal', precioEspecial20L: cliente?.precioEspecial20L ?? null, tipoBase: cliente?.tipoBase },
      e.precios.tabla,
    );
  } catch (error) {
    if (!(error instanceof ErrorPrecio)) throw error;
    precioSeguro = false;
    motivos.push(error.message);
  }
  if (cotizacion) {
    for (const motivo of cotizacion.motivos) (motivo.startsWith('Pedido mezclado') ? notas : motivos).push(motivo);
    if (cotizacion.requiereRevision) precioSeguro = false;
  }
  if (e.precios.origen === 'respaldo') {
    precioSeguro = false;
    motivos.push(`La hoja PRECIOS no es confiable (${e.precios.problemas[0] ?? 'sin detalle'}): se usaron los precios de respaldo.`);
  }
  // La carga inicial (envase nuevo) cuesta más que la recarga: no se promete el precio de la recarga.
  if (e.interpretacion.pide_envase) {
    precioSeguro = false;
    motivos.push('Pide envases nuevos (carga inicial): confirmar cuántos y su precio.');
  }
  if (cliente && cliente.avisos.length > 0) {
    precioSeguro = false;
    motivos.push(...cliente.avisos.map((aviso) => `Ficha del cliente: ${aviso}`));
  }
  // Con tres pedidos o más, todos de ese tamaño, no hay duda que revisar (D176): se le dice el tamaño por si quiere otro.
  const tamanoSeguro = tamanoSupuesto !== null && tamanoSupuesto === e.tamanoDeSiempre;
  if (tamanoSeguro) {
    notas.push(`No dijo el tamaño: se anotó de ${tamanoSupuesto?.replace('L', ' L')}, el de sus últimos pedidos.`);
  } else if (tamanoSupuesto) {
    precioSeguro = false;
    motivos.push(`No dijo el tamaño: se anotó de ${tamanoSupuesto.replace('L', ' L')}, como su último pedido. Confírmalo.`);
  }
  if (sinHoja)
    motivos.push(
      'No se pudo leer la hoja CLIENTES: revisar si tiene precio especial, si es mayorista o empresa, o si está bloqueado, antes de confirmar.',
    );
  if (previo) motivos.push(`Sin ficha en CLIENTES (se conoce por su pedido ${previo.idPedido}): confirmar el precio y el tipo de cliente.`);
  const grandes = completos.filter((item) => item.cantidad > POLITICAS.cantidadInusual);
  if (grandes.length > 0) {
    precioSeguro = false;
    motivos.push(`Cantidad inusual (${textos.resumenLineas(grandes)}): confirmar que no es un error.`);
  }

  // Comuna: la de la ficha o la del pedido anterior; si es un cliente nuevo, la que mencionó.
  const mencionada = e.interpretacion.comuna_mencionada;
  // Un cliente con sucursales que dice para cuál (D178): se usa esa dirección, que él ya usa, y la respuesta se la muestra.
  const yaUsada = cliente && !e.interpretacion.lugar_mencionado ? direccionQueYaUsa(e, cliente) : undefined;
  if (yaUsada)
    notas.push(`Pidió para ${mencionada ?? yaUsada.direccion}: se usó su dirección${mencionada ? ' de esa comuna' : ' ya conocida'}.`);
  const conocido = yaUsada ?? cliente ?? previo;
  const detectada = conocido ? detectarComuna(conocido.comuna) : null;
  let fueraDeZona = false;
  if (conocido) {
    if (!detectada)
      motivos.push(`${cliente ? 'La ficha del cliente' : 'El pedido anterior'} no tiene una comuna reconocible: confirmar la dirección.`);
    else if (!detectada.atendida) fueraDeZona = true;
    else if (mencionada && mencionada !== detectada.nombre) {
      motivos.push(
        `Pidió entrega en ${mencionada}, distinta de la comuna de ${cliente ? 'su ficha' : 'su pedido anterior'} (${detectada.nombre}): confirmar la dirección.`,
      );
    }
  } else if (mencionada) {
    fueraDeZona = !esComunaAtendida(mencionada);
  }
  const comuna = detectada?.nombre ?? conocido?.comuna ?? mencionada ?? '';
  // Pidió para otro de sus lugares (D137, Franco 2026-12-01): se anota igual y una persona elige la dirección.
  // Un minimarket que pide "al local" pide para su propio negocio, que es lo que dice su ficha: no es otro lugar (revisión de D148).
  // "El local de mi hermano" sí lo es: no coincide con la palabra sola.
  const esSuPropioLocal =
    cliente?.tipo === 'mayorista' && /^(?:local|negocio|tienda|minimarket)$/.test(normalizar(e.interpretacion.lugar_mencionado ?? ''));
  const otroLugar = esSuPropioLocal ? undefined : e.interpretacion.lugar_mencionado;
  if (otroLugar) {
    if (conocido) {
      precioSeguro = false;
      motivos.push(
        `Pidió para "${otroLugar}", que puede no ser la dirección de ${cliente ? 'su ficha' : 'su pedido anterior'}: confirma dónde se entrega.`,
      );
    } else {
      notas.push(`Pidió para "${otroLugar}".`);
    }
  }
  // Avisó que se mudó dentro del pedido (D148): la dirección de su ficha ya no vale. Se anota igual y una persona la corrige.
  // También si lo dijo antes y nadie ha resuelto ese aviso (D181): "2 para el jueves" iba a la casa anterior.
  const loDijoAntes = Boolean(conocido) && e.seMudo === true;
  const seMudo = loDijoAntes || (Boolean(conocido) && CAMBIO_DE_DIRECCION.test(e.texto));
  if (loDijoAntes)
    motivos.push('Hace poco avisó que cambió de dirección y el aviso sigue abierto: corrígela en este pedido y en su ficha.');
  else if (seMudo) motivos.push(`${AVISO_DE_MUDANZA}: corrígela en este pedido y en su ficha de cliente antes de confirmarlo.`);
  const otraCalle = Boolean(conocido) && !seMudo && !otroLugar && otraDireccionQueLaDeLaFicha(e.texto, conocido?.direccion);
  if (otraCalle) {
    precioSeguro = false;
    motivos.push('Escribió otra calle o dijo "otra dirección": puede no ser la de su ficha; confirma dónde se entrega.');
  }
  // Viene recibiendo en dos lugares distintos y no dijo en cuál (D178): el último usado puede no ser el de este pedido.
  if (cliente && !yaUsada && !otroLugar && !otraCalle && !seMudo && numeroDeCalle(e.texto) === undefined) {
    const enUso = lugaresDistintos(
      (e.direcciones ?? []).filter((d) => d.reciente && (!mencionada || detectarComuna(d.comuna)?.nombre === mencionada)),
    );
    if (enUso.length > 1 && (!mencionada || mencionada === detectada?.nombre))
      motivos.push(`Recibe en ${enUso.length} direcciones y no dijo en cuál: se anotó la última que usó. Confirma dónde se entrega.`);
  }
  // Con otro lugar, otra calle, otra comuna o una mudanza, la respuesta no promete la dirección de siempre.
  const direccionDistinta =
    Boolean(otroLugar) || otraCalle || seMudo || Boolean(conocido && mencionada && detectada && mencionada !== detectada.nombre);
  // Un cliente nuevo que ya escribió su dirección dentro del pedido (D128) no tiene que repetirla: se anota y se le confirma.
  const direccionDada = !conocido && !fueraDeZona && mencionada && esComunaAtendida(mencionada) ? direccionEnElPedido(e.texto) : null;
  const direccionNueva = direccionDada
    ? normalizar(direccionDada).includes(normalizar(mencionada ?? ''))
      ? direccionDada
      : `${direccionDada}, ${mencionada}`
    : '';

  // Fecha de entrega.
  const fechaSegura = e.entrega.feriadosAlDia && e.entrega.motivoAjuste !== 'no_entendida';
  // Un pedido para hoy no se confirma solo (D128): el bot no sabe si la agenda del día ya está llena y, en los chats reales, el
  // equipo a veces lo pasó al día siguiente. Queda en revisión y al cliente se le dice que se confirma si alcanzan.
  if (e.entrega.mismoDia && !fueraDeZona) motivos.push('Entrega para hoy: confirma que la agenda alcanza.');
  if (!e.entrega.feriadosAlDia) motivos.push('La hoja FERIADOS no tiene feriados del año de la entrega: confirmar la fecha.');
  if (e.entrega.motivoAjuste === 'no_entendida') motivos.push(`No se entendió la fecha que pidió ("${e.entrega.pedida}"): confirmar.`);
  else if (e.entrega.pedida && e.entrega.motivoAjuste) {
    // Pidió un día que no se puede (D145, hallazgo de P17): se le propone otro, pero él no lo aceptó, así que no se confirma solo.
    motivos.push(
      `Pidió "${e.entrega.pedida}" (${motivoDeAjuste(e.entrega)}): se propuso otra fecha; confirma con el cliente que le sirve.`,
    );
  } else if (e.entrega.pedida) {
    notas.push(`Pidió "${e.entrega.pedida}".`);
  }
  if (e.juntoAOtro) notas.push('Lo pidió junto a otro pedido suyo: se anotó para el mismo día.');
  // Una entrega para dentro de más de tres semanas no se confirma sola (D148): casi siempre es una fecha mal escrita, como "3/12"
  // cuando ya pasó, que el bot lleva al año siguiente. La mira una persona.
  if (e.entrega.fecha > sumarDias(fechaHoraLocal(e.ahora).fecha, POLITICAS.diasMaximosAdelante)) {
    motivos.push(
      `Entrega para una fecha lejana (${e.entrega.fecha}${e.entrega.pedida ? `, pidió "${e.entrega.pedida}"` : ''}): confirma que es la que quiere.`,
    );
  }

  // Lo que además preguntó (D95): se le contesta en la misma respuesta y queda en el aviso por si hace falta más.
  const pregunta = e.interpretacion.intencion === 'pedido' ? e.interpretacion.tipo_pregunta : undefined;
  const datosDePago = e.servicio.datosDeTransferencia ?? '';
  const extra =
    pregunta === 'horario'
      ? textos.horarioDelReparto()
      : pregunta === 'pago'
        ? textos.comoPagar(datosDePago)
        : pregunta === 'minimo'
          ? textos.sinMinimo()
          : pregunta === 'envases'
            ? textos.comoFuncionanLosEnvases()
            : undefined;
  if (pregunta === 'horario') motivos.push('También preguntó por el horario: respóndele si hace falta.');
  if (pregunta === 'pago' && !datosDePago) motivos.push('También preguntó cómo pagar: envíale los datos de transferencia si los pide.');

  // Lo que dijo sobre la hora o para el repartidor (D127): el pedido lo recuerda, la respuesta se lo confirma y una hora pedida
  // la revisa una persona (el despacho es de 10:00 a 18:00 y no se promete una hora).
  const horarioPedido = preferenciaDeHorario(e.texto);
  const indicacion = indicacionDeEntrega(e.texto);
  if (horarioPedido) motivos.push(`Pidió horario «${horarioPedido}»: confirma si se puede (se despacha de 10:00 a 18:00).`);
  // Lo que dejó sin decidir o pidió fuera de los bidones (D148): se anota lo que se entendió y una persona confirma el resto.
  if (cantidadSinDecidir(e.texto)) {
    precioSeguro = false;
    motivos.push(
      'Dejó la cantidad por elegir o la corrigió ("2 o 3", "no quiero 2, quiero 3"): se anotó lo que se entendió; confirma cuántos quiere.',
    );
  }
  if (pideQueSeRepita(e.texto)) {
    precioSeguro = false;
    motivos.push('Quiere un pedido que se repita ("todos los miércoles"): se anotó solo el primero; crea el pedido fijo en su ficha.');
  }
  if (e.leidoConIa) {
    precioSeguro = false;
    motivos.push('Las reglas no entendieron el mensaje y lo leyó la IA: confirma que la cantidad y el tamaño son los que quiere.');
  }
  if (!repite && nombraLoHabitual(e.texto)) {
    precioSeguro = false;
    motivos.push('Dijo "lo habitual" y además pidió otros bidones: se anotó solo lo nuevo; súmale lo habitual o confirma qué quiere.');
  }
  if (pideOtroPrecio(e.texto)) {
    precioSeguro = false;
    motivos.push(
      'Pidió otro precio o un descuento ("a 3000 cada uno", "con descuento"): el bot no negocia precios; una persona le responde.',
    );
  }
  if (pideUrgencia(e.texto)) {
    precioSeguro = false;
    motivos.push(
      'Lo pidió urgente ("ahora mismo", "de inmediato", "lo antes posible"): una persona ve si se puede entregar antes del día propuesto.',
    );
  }
  if (cantidadAproximada(e.texto)) {
    precioSeguro = false;
    motivos.push(
      'La cantidad es aproximada o un límite ("unos 3", "máximo 3", "aunque sea 2"): se anotó el número que dijo; confirma cuántos quiere.',
    );
  }
  if (alternativaCondicional(e.texto)) {
    precioSeguro = false;
    motivos.push('Dejó una alternativa condicional ("y si no tienen 2 de 12"): se anotó todo como pedido; confirma qué quiere.');
  }
  if (refiereAOtroPedido(e.texto)) {
    precioSeguro = false;
    motivos.push('Nombra un pedido anterior ("igual que el del lunes"): ese día no es la fecha de entrega; confirma cuándo lo quiere.');
  }
  if (cantidadDespuesDelTamano(e.texto)) {
    precioSeguro = false;
    motivos.push('Puso un número después del tamaño ("bidón de 20: 3"): se anotó con la cantidad que se leyó; confirma cuántos quiere.');
  }
  const diaAElegir = diaPorElegir(e.texto);
  if (diaAElegir) {
    motivos.push(`Dejó el día por elegir ("${diaAElegir}"): se tomó el primero; confirma cuál quiere.`);
  } else {
    // "para mañana para el 15 de enero": dos fechas distintas sin "o"; el bot toma la primera y no puede saber cuál vale.
    const fechas = fechasPedidasDistintas(e.texto);
    if (fechas) {
      // Con cantidades en días distintos ("3 el lunes y 2 el jueves") el pedido se junta en un solo tramo y el precio sería menor al real: no se muestra.
      precioSeguro = false;
      motivos.push(`Mencionó más de una fecha (${fechas.map((f) => `"${f}"`).join(', ')}): se tomó la primera; confirma cuál quiere.`);
    }
  }
  // "Pago el viernes" sin otra fecha: ese día es de pago, no de entrega; se propone el siguiente día de despacho y lo ve una persona.
  const diaPago = diaDePago(e.texto);
  if (diaPago && !e.interpretacion.fecha_texto) {
    motivos.push(
      `Nombró un día de pago ("${diaPago}") y ninguna fecha de entrega: se propuso el siguiente día de despacho; confirma cuándo lo quiere.`,
    );
  }
  // Una ficha de hogar o minimarket puede estar desactualizada, o ser un negocio nuevo: si dice que es empresa, lo ve una persona.
  if (cliente?.tipo !== 'empresa' && diceSerEmpresa(e.texto)) {
    motivos.push('Dice que es una empresa o que tiene plan mensual: una persona confirma sus condiciones.');
  }
  if (habloConDuda(e.texto)) {
    motivos.push('Habló con duda ("no sé si", "tal vez", "estoy pensando"…): confirma si de verdad es un pedido.');
  }
  const otroProducto = otroProductoPedido(e.texto);
  if (otroProducto) {
    motivos.push(
      `También mencionó «${otroProducto}», que no es un bidón: se anotaron solo los bidones; revisa si lo tenemos y respóndele.`,
    );
  }

  if (repite) notas.push('Pidió repetir su último pedido.');
  // Habló de vacíos (D145): no se confirma solo y debe salir como "para revisar", no como un pedido normal.
  if (e.interpretacion.menciona_vacios) motivos.push('También habló de vacíos para retirar: revisa cuántos.');
  if (previo) {
    notas.push(`Cliente sin ficha en CLIENTES, conocido por su pedido ${previo.idPedido}: se usaron sus datos.`);
  } else if (!cliente) {
    // Fuera de zona no se le pide nada: la nota no debe decir que sí.
    notas.push(
      fueraDeZona
        ? 'Cliente nuevo, sin ficha.'
        : direccionDada
          ? 'Cliente nuevo, sin ficha: dio su dirección en el primer mensaje; falta su nombre. Ofrecer la carga inicial si no tiene envases.'
          : 'Cliente nuevo, sin ficha: el bot le pidió el nombre y la dirección; ofrecer la carga inicial si no tiene envases.',
    );
  }

  const lineas: LineaPedido[] = cotizacion
    ? cotizacion.lineas.map((l) => ({ tipo: l.tipo, cantidad: l.cantidad, precioUnitario: l.precioUnitario, subtotal: l.subtotal }))
    : agrupar(completos).map((l) => ({ ...l, precioUnitario: null, subtotal: null }));

  // Un día que ya va lleno (D185): se anota igual y una persona ve si alcanza o lo pasa a otro.
  const yaHay = e.bidonesDelDia ?? 0;
  const suyos = lineas.reduce((suma, l) => suma + (l.tipo === '20L' ? l.cantidad : 0), 0);
  if (e.servicio.topeDelDia && !fueraDeZona && suyos > 0 && yaHay + suyos > e.servicio.topeDelDia)
    motivos.push(`Ese día ya tiene ${yaHay} bidones de 20 L anotados (tope ${e.servicio.topeDelDia}): confirma si alcanza.`);

  // El bot confirma solo cuando TODO es seguro (D126, Franco 2026-12-01): un cliente conocido, con dirección en zona, precio y
  // fecha seguros y nada que revisar. Cualquier duda, un cliente nuevo o una dirección distinta siguen a una persona.
  const confirmaSolo =
    e.servicio.confirmarSolo === true &&
    cliente !== null &&
    !fueraDeZona &&
    motivos.length === 0 &&
    precioSeguro &&
    cotizacion !== null &&
    fechaSegura &&
    !direccionDistinta &&
    detectada?.atendida === true &&
    Boolean(conocido?.direccion) &&
    !e.interpretacion.menciona_vacios;

  const idPedido = generarIdPedido(e.wamid, fechaHoraLocal(e.ahora).fecha);
  const pedido: PedidoARegistrar = {
    idPedido,
    telefono: e.telefono,
    nombre: cliente?.nombre ?? previo?.nombre ?? nombreEnElPedido(e.texto) ?? '',
    lineas,
    fechaEntrega: e.entrega.fecha,
    estado: fueraDeZona ? 'Fuera_de_zona' : 'Pendiente_Confirmacion',
    comuna,
    direccion: conocido?.direccion ?? direccionNueva,
    notasRepartidor: [
      cliente
        ? [cliente.notas, yaUsada?.notas, cliente.avisoHora ? 'Avisar hora aproximada de entrega' : ''].filter(Boolean).join('. ')
        : (previo?.notasRepartidor ?? ''),
      horarioPedido ? `Pidió horario: «${horarioPedido}»` : '',
      indicacion ? `Cliente dice: «${indicacion}»` : '',
    ]
      .filter(Boolean)
      .join('. '),
    envasesARetirar: cliente?.envasesPendientes ?? 0,
    observaciones: [...notas, ...motivos].join(' | '),
    ...(e.interpretacion.forma_pago && { formaPago: e.interpretacion.forma_pago }),
    ...(confirmaSolo && { confirmarSolo: true }),
  };

  const resumen = `${textos.resumenLineas(lineas)}${comuna ? ` · ${comuna}` : ''}`;
  let avisoTipo: TipoAlerta = motivos.length > 0 ? 'pedido_revision' : 'pedido';
  let respuesta: string;
  let respuestaSiNoSeConfirma: string | undefined;
  let memoria: AccionMemoria = BORRAR;
  if (fueraDeZona) {
    avisoTipo = 'fuera_de_zona';
    respuesta = textos.fueraDeZona(comuna);
  } else if (!cliente && !previo) {
    avisoTipo = 'cliente_nuevo';
    if (direccionDada) {
      // Ya dio su dirección: no se le pide otra vez y una persona confirma el pedido (falta su nombre).
      respuesta = textos.pedidoNuevoConDireccion(lineas, pedido.direccion);
      if (extra) respuesta += `\n${extra}`;
    } else {
      respuesta = extra ? `${textos.pedirDatos(lineas)}\n${extra}` : textos.pedirDatos(lineas);
      // El pedido ya queda anotado; lo que conteste el cliente lo completa (D37).
      memoria = { accion: 'guardar', estado: { espera: 'datos', items: [], id_pedido: idPedido, intentos: 0 } };
    }
  } else {
    const datosDelTexto = {
      lineas,
      total: precioSeguro && cotizacion ? cotizacion.total : null,
      entrega: e.entrega,
      fechaSegura,
      direccion: direccionDistinta ? '' : pedido.direccion,
      comuna: direccionDistinta ? '' : pedido.comuna,
      extra,
      // Si ya habló de los vacíos ("los dejé en conserjería"), no se le pide que los deje listos; los que debe de antes, sí (D157).
      vaciosPendientes:
        e.interpretacion.pide_envase || (pedido.envasesARetirar === 0 && hablaDeLosVacios(e.texto)) ? null : pedido.envasesARetirar,
      nombre: pedido.nombre,
      ...(tamanoSeguro && tamanoSupuesto && { tamanoDeSiempre: tamanoSupuesto }),
      ...(horarioPedido && { horarioPedido }),
      ...(indicacion !== null && { indicacion: true }),
      // Cómo va a pagar (D126): se le pregunta en el mismo mensaje, salvo que ya haya preguntado por el pago (lo contesta `extra`).
      ...(pregunta !== 'pago' && { pago: { datos: datosDePago, ...(pedido.formaPago && { forma: pedido.formaPago }) } }),
    };
    respuesta = textos.pedidoAnotado({ ...datosDelTexto, confirmado: confirmaSolo });
    if (confirmaSolo) respuestaSiNoSeConfirma = textos.pedidoAnotado({ ...datosDelTexto, confirmado: false });
  }

  return {
    intencion: e.interpretacion.intencion,
    respuesta,
    ...(respuestaSiNoSeConfirma !== undefined && { respuestaSiNoSeConfirma }),
    memoria,
    pedido,
    alerta: alerta(e, avisoTipo, resumen, { motivos, idPedido }),
    ...(!fueraDeZona && { ultimoPedido: completos }),
  };
}

function decidirBase(e: EntradaMotor): Decision {
  const i = e.interpretacion;
  if (e.cancelo) return { intencion: 'cancelar', respuesta: textos.cancelado(), memoria: BORRAR };

  // "Borren mi número", "no me escriban más" (D198): lo hace una persona, diga lo que diga el resto del mensaje.
  if (pideBorrarSusDatos(e.texto)) {
    return escalar(
      e,
      'escalamiento',
      'Pide que borren sus datos o que no le escriban más: hazlo desde su ficha (Borrar sus datos) y confírmale',
      textos.borrarSusDatos(),
    );
  }

  switch (i.intencion) {
    case 'cierre':
      return { intencion: 'cierre', respuesta: null, memoria: MANTENER };
    case 'saludo':
      return { intencion: 'saludo', respuesta: textos.saludo(nombreDelCliente(e)), memoria: MANTENER };
    case 'reclamo':
      return escalar(e, 'reclamo', 'El cliente presenta un reclamo', textos.reclamo());
    case 'factura':
      return escalar(e, 'factura', 'Pide una factura o una boleta');
    case 'proveedor':
      return escalar(e, 'proveedor', 'Mensaje de cobranza o de un proveedor');
    case 'pago':
      return {
        intencion: 'pago',
        respuesta: textos.pagoRecibido(),
        memoria: MANTENER,
        alerta: alerta(e, 'pago', 'Avisa que pagó o transfirió'),
      };
    case 'envases': {
      // "No alcancé a dejar los vacíos" (D128): sin ellos el equipo suele pasar la entrega al día siguiente, así que no se promete.
      if (sinVaciosListos(e.texto)) {
        return {
          intencion: 'envases',
          respuesta: textos.sinVaciosNoPrometer(),
          memoria: MANTENER,
          alerta: alerta(e, 'envases', 'Dice que no dejó los vacíos: sin ellos suelen reagendar; revisa si se entrega'),
        };
      }
      const cantidad = i.envases_a_retirar;
      return {
        intencion: 'envases',
        respuesta: textos.envasesAnotados(cantidad),
        memoria: MANTENER,
        alerta: alerta(
          e,
          'envases',
          cantidad ? `Tiene ${cantidad} envase(s) vacío(s) para retirar` : 'Avisa que tiene envases vacíos para retirar',
        ),
      };
    }
    case 'cambio':
      // "No lo canceles", "mejor déjalo igual" (D198): ya no quiere cancelar.
      if (seArrepintioDeCancelar(e.texto)) return seArrepintio(e);
      // Quiere cancelar (D126): se le pregunta por qué y lo gestiona una persona. Si ya lo dijo, no se le vuelve a preguntar.
      if (quiereCancelar(e.texto)) {
        const conMotivo = dioElMotivo(e.texto);
        return escalar(
          e,
          'escalamiento',
          conMotivo
            ? 'Quiere cancelar su pedido y ya dijo por qué (está en el mensaje): gestiónalo y respóndele'
            : 'Quiere cancelar su pedido: el bot le preguntó por qué; su respuesta llega como otro aviso. Revísalo en el panel y respóndele',
          conMotivo ? textos.cancelacionEnCurso() : textos.preguntarMotivoDeCancelacion(),
          conMotivo ? MANTENER : { accion: 'guardar', estado: { espera: 'motivo_cancelacion', items: [] } },
        );
      }
      // No se anota otro pedido encima del que ya hizo: lo cambia o lo mueve una persona.
      return escalar(e, 'escalamiento', 'Quiere cambiar o mover un pedido: revísalo en el panel y respóndele');
    case 'pregunta':
      return responderPregunta(e);
    case 'repetir_pedido':
      // "Lo de siempre pero 4": repetirlo tal cual ignoraría el cambio; lo ve una persona.
      if (repiteConCambios(e.texto)) {
        return escalar(
          e,
          'no_entendido',
          'Pidió "lo de siempre" pero con un cambio ("pero 4", "agrega 2", "sin los vacíos"): confirma qué quiere antes de repetirle el pedido anterior',
        );
      }
      return e.ultimoPedido && e.ultimoPedido.length > 0
        ? decidirPedido(e, e.ultimoPedido, true)
        : preguntar(e, [], 'preguntar_pedido', textos.repetirSinHistorial());
    case 'pedido':
      return decidirPedido(e, i.items, false);
    case 'desconocido':
      // "Mejor no", "ya no" mientras espera su dirección (D127): el pedido ya está anotado y no se borra solo; se le pregunta por qué.
      if (
        e.pendienteDeDatos &&
        DESISTE.test(
          normalizar(e.texto)
            .replace(/[¿?¡!.,]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim(),
        )
      ) {
        return escalar(
          e,
          'escalamiento',
          'Desistió del pedido mientras se esperaba su dirección: el bot le preguntó por qué. Revísalo en el panel y respóndele',
          textos.preguntarMotivoDeCancelacion(),
          { accion: 'guardar', estado: { espera: 'motivo_cancelacion', items: [] } },
        );
      }
      if (e.pendienteDeDatos) return repreguntarDatos(e, e.pendienteDeDatos);
      // La respuesta del pedido invita a escribir la dirección nueva (D55): ese mensaje va a una persona, dicho claro.
      if (CAMBIO_DE_DIRECCION.test(e.texto))
        return escalar(
          e,
          'no_entendido',
          `${AVISO_DE_MUDANZA}: corrígela en su último pedido y en su ficha de cliente`,
          textos.cambioDeDireccion(),
        );
      if (i.forma_pago) {
        // Contestó cómo paga, casi seguro a la pregunta del pedido (D127): se anota en su pedido sin molestar a una persona.
        // Con tarjeta, o transferencia sin datos en la hoja, lo ve una persona.
        const datos = e.servicio.datosDeTransferencia ?? '';
        const corta = e.texto.trim().split(/\s+/).length <= 6;
        if (corta && (i.forma_pago === 'efectivo' || (i.forma_pago === 'transferencia' && datos !== ''))) {
          return {
            intencion: 'pago',
            respuesta: textos.formaDePagoAnotada(i.forma_pago, datos),
            memoria: MANTENER,
            formaDePago: { forma: i.forma_pago },
          };
        }
        // Con tarjeta no se promete nada: el conocimiento solo dice efectivo y transferencia.
        return escalar(
          e,
          'pago',
          `Dice que pagará con ${i.forma_pago}: anótalo en su pedido`,
          i.forma_pago === 'redcompra' ? textos.pagoConOtroMedio() : undefined,
        );
      }
      // "¿Aceptan redcompra?": una pregunta por otro medio de pago, aunque el intérprete no la reconozca como pregunta de pago.
      if (e.texto.includes('?') && PAGO_CON_OTRO_MEDIO.test(normalizar(e.texto))) {
        return escalar(
          e,
          'pago',
          'Pregunta si puede pagar con tarjeta u otro medio: confirma si el repartidor lo acepta',
          textos.pagoConOtroMedio(),
        );
      }
      if (pideQueSeRepita(e.texto))
        return escalar(e, 'escalamiento', 'Quiere un pedido que se repita: créalo como pedido fijo en su ficha y respóndele');
      return escalar(e, 'no_entendido', pideUnaPersona(e.texto) ? 'Pide hablar con una persona' : 'El bot no entendió el mensaje');
  }
}

/** Agrega lo que va al final de cualquier respuesta: el aviso de horario y la excepción de servicio. */
function adornar(decision: Decision, e: Pick<EntradaMotor, 'ahora' | 'servicio'>): Decision {
  if (decision.respuesta === null) return decision;
  let respuesta = decision.respuesta;
  // Lo que ya está resuelto (un pedido normal, envases anotados, fuera de zona) no espera nada de la operadora:
  // solo lo demás lleva el aviso de horario.
  if (decision.alerta && !SIN_ESPERA_HUMANA.has(decision.alerta.tipo) && fueraDelHorarioDeAtencion(e.ahora)) {
    respuesta += `\n\n${textos.fueraDeHorario()}`;
  }
  const excepcion = e.servicio.mensajeExcepcion.trim();
  if (e.servicio.reducido && excepcion !== '') respuesta += `\n\n${excepcion}`;
  // La primera vez que se le piden sus datos a un cliente nuevo se le dice para qué se usan, en el mismo mensaje (D171).
  const pideDatos =
    decision.memoria.accion === 'guardar' && decision.memoria.estado.espera === 'datos' && decision.memoria.estado.intentos === 0;
  if (pideDatos && e.servicio.paginaDePrivacidad) respuesta += `\n\n${textos.avisoDePrivacidad(e.servicio.paginaDePrivacidad)}`;
  return { ...decision, respuesta: textos.datosAlFinal(respuesta) };
}

export function decidir(entrada: EntradaMotor): Decision {
  return adornar(decidirBase(entrada), entrada);
}

/** Se repite la pregunta una sola vez; si tampoco, queda para una persona y el bot deja de preguntar (D37). */
function repreguntarDatos(e: EntradaMotor, pendiente: NonNullable<EntradaMotor['pendienteDeDatos']>): Decision {
  // Mandó solo su nombre antes de la dirección (D193): se anota en el pedido y se le pide la dirección, sin contarlo como un intento.
  const nombre = pendiente.intentos === 0 ? soloUnNombre(e.texto) : null;
  if (nombre !== null) {
    return {
      intencion: 'datos_cliente',
      respuesta: textos.pedirLaDireccion(nombre),
      memoria: { accion: 'guardar', estado: { espera: 'datos', items: [], id_pedido: pendiente.idPedido, intentos: pendiente.intentos } },
      completarPedido: { idPedido: pendiente.idPedido, nombre },
    };
  }
  if (pendiente.intentos >= 1) {
    return escalar(e, 'no_entendido', 'No entendió la dirección que se le pidió, dos veces', textos.recibidoEscalar(), BORRAR);
  }
  return {
    intencion: 'desconocido',
    respuesta: textos.pedirDatosDeNuevo(),
    memoria: { accion: 'guardar', estado: { espera: 'datos', items: [], id_pedido: pendiente.idPedido, intentos: pendiente.intentos + 1 } },
  };
}

export interface EntradaDatos {
  idPedido: string;
  datos: DatosDelCliente;
  /** Lo que escribió el cliente (si mandó varios mensajes seguidos, ya juntos). */
  texto: string;
  telefono: string;
  ahora: Date;
  servicio: { reducido: boolean; mensajeExcepcion: string };
}

/**
 * El cliente nuevo contestó con su nombre y su dirección (D37): se completa el pedido que ya estaba anotado y se
 * confirma en un solo mensaje. Si es departamento y no dijo el edificio, ese mismo mensaje se lo pregunta; si la comuna
 * no se atiende, el pedido pasa a Fuera_de_zona.
 */
export function decidirDatos(e: EntradaDatos): Decision {
  const { datos } = e;
  const comuna = datos.comuna;
  const fueraDeZona = comuna !== null && !comuna.atendida;
  const faltaEdificio = datos.esDepartamento && !datos.tieneEdificio && !fueraDeZona;
  const escrito = e.texto.replace(/\s+/g, ' ').trim().slice(0, 300);

  const completarPedido: CompletarPedido = {
    idPedido: e.idPedido,
    ...(datos.nombre && { nombre: datos.nombre }),
    ...(datos.direccion && { direccion: datos.direccion }),
    ...(comuna && { comuna: comuna.nombre }),
    observacion: [
      `Datos que escribió el cliente: «${escrito}»`,
      faltaEdificio ? 'Es departamento y no dijo el edificio: se le preguntó.' : '',
    ]
      .filter(Boolean)
      .join('. '),
    ...(fueraDeZona && { estado: 'Fuera_de_zona' as const }),
  };
  const aviso = (tipo: TipoAlerta, resumen: string): Alerta => ({
    tipo,
    telefono: e.telefono,
    resumen,
    motivos: [],
    texto: e.texto,
    idPedido: e.idPedido,
  });

  if (comuna && fueraDeZona) {
    const alertaFuera = aviso('fuera_de_zona', `Dio su dirección en ${comuna.nombre}, que está fuera de zona`);
    return adornar(
      { intencion: 'datos_cliente', respuesta: textos.fueraDeZona(comuna.nombre), memoria: BORRAR, completarPedido, alerta: alertaFuera },
      e,
    );
  }
  const alertaDatos = aviso('cliente_nuevo', `Dio su nombre y su dirección${comuna ? ` · ${comuna.nombre}` : ''}`);
  // Sin la comuna no se sabe si se atiende (D181). Se pregunta una sola vez: con `comuna` en espera, ya no se llega aquí sin ella.
  if (comuna === null) {
    const memoria: AccionMemoria = { accion: 'guardar', estado: { espera: 'comuna', items: [], id_pedido: e.idPedido } };
    const respuesta = textos.datosRecibidosPedirComuna(faltaEdificio);
    return adornar({ intencion: 'datos_cliente', respuesta, memoria, completarPedido, alerta: alertaDatos }, e);
  }
  if (faltaEdificio) {
    const memoria: AccionMemoria = { accion: 'guardar', estado: { espera: 'edificio', items: [], id_pedido: e.idPedido } };
    return adornar(
      { intencion: 'datos_cliente', respuesta: textos.datosRecibidosPedirEdificio(), memoria, completarPedido, alerta: alertaDatos },
      e,
    );
  }
  return adornar(
    { intencion: 'datos_cliente', respuesta: textos.datosRecibidos(), memoria: BORRAR, completarPedido, alerta: alertaDatos },
    e,
  );
}

/** "El timbre está malo", después de pedir (D181): va a las notas de ese pedido. Si es para hoy, además lo ve una persona. */
export function decidirIndicacion(e: { idPedido: string; indicacion: string; esHoy: boolean; telefono: string; texto: string }): Decision {
  return {
    intencion: 'datos_cliente',
    respuesta: textos.indicacionAnotada(),
    memoria: MANTENER,
    completarPedido: { idPedido: e.idPedido, notasRepartidor: e.indicacion },
    ...(e.esHoy && {
      alerta: {
        tipo: 'escalamiento' as const,
        telefono: e.telefono,
        resumen: 'Dejó una indicación para la entrega de hoy: avísale al repartidor si ya salió',
        motivos: [],
        texto: e.texto,
        idPedido: e.idPedido,
      },
    }),
  };
}

/** Se esperaba la comuna y llegó "depto 45" (D181): va a las notas del repartidor, sin contestar, y se sigue esperando. */
export function decidirComplemento(e: { idPedido: string; complemento: string }): Decision {
  return {
    intencion: 'datos_cliente',
    respuesta: null,
    memoria: MANTENER,
    completarPedido: { idPedido: e.idPedido, notasRepartidor: e.complemento },
  };
}

/** Se arrepintió de cancelar (D198): no se confirma solo, porque una persona ya pudo haberlo cancelado. */
const seArrepintio = (e: Pick<EntradaDatos, 'texto' | 'telefono'>): Decision => ({
  intencion: 'cambio',
  respuesta: textos.noCancelamos(),
  memoria: BORRAR,
  alerta: {
    tipo: 'escalamiento',
    telefono: e.telefono,
    resumen: 'Se arrepintió de cancelar: sí quiere su pedido. Confírmalo de nuevo y respóndele',
    motivos: [],
    texto: e.texto,
  },
});

/** Dio su nombre después de pedir (D198): se llena solo si el pedido no tiene uno. */
export const decidirNombre = (e: { idPedido: string; nombre: string }): Decision => ({
  intencion: 'datos_cliente',
  respuesta: textos.nombreAnotado(e.nombre),
  memoria: MANTENER,
  completarPedido: { idPedido: e.idPedido, nombre: e.nombre },
});

/**
 * El cliente contestó por qué quiere cancelar (D126): el motivo le llega a una persona, que gestiona la cancelación.
 * El bot no cancela nada solo: cancelar es una decisión de una persona (principio 2).
 */
export function decidirMotivoDeCancelacion(e: Pick<EntradaDatos, 'texto' | 'telefono' | 'ahora' | 'servicio'>): Decision {
  if (seArrepintioDeCancelar(e.texto)) return adornar(seArrepintio(e), e);
  const escrito = e.texto.replace(/\s+/g, ' ').trim().slice(0, 300);
  return adornar(
    {
      intencion: 'cambio',
      respuesta: textos.cancelacionEnCurso(),
      memoria: BORRAR,
      alerta: {
        tipo: 'escalamiento',
        telefono: e.telefono,
        resumen: `Dijo por qué quiere cancelar su pedido: «${escrito}». Gestiona la cancelación y respóndele`,
        motivos: [],
        texto: e.texto,
      },
    },
    e,
  );
}

/** El cliente contestó el nombre de su edificio: se anota para el repartidor, sin volver a responderle (D37). */
export function decidirEdificio(e: { idPedido: string; edificio: string }): Decision {
  return {
    intencion: 'edificio',
    respuesta: null,
    memoria: BORRAR,
    completarPedido: { idPedido: e.idPedido, notasRepartidor: `Edificio: ${e.edificio}` },
  };
}

/**
 * El cliente contestó que el edificio no tiene nombre (o que no sabe): se deja anotado para la operadora, sin responderle y
 * sin avisar "no entendido", porque era una respuesta válida (D37).
 */
export function decidirSinEdificio(e: { idPedido: string; texto: string }): Decision {
  const escrito = e.texto.replace(/\s+/g, ' ').trim().slice(0, 300);
  return {
    intencion: 'edificio',
    respuesta: null,
    memoria: BORRAR,
    completarPedido: { idPedido: e.idPedido, observacion: `Sobre el edificio dijo: «${escrito}»` },
  };
}
