/**
 * Flujo de un mensaje de texto del cliente (Etapa 4), de punta a punta pero sin tocar nada de afuera:
 * recibe sus dependencias como "puertos" (leer la ficha, los precios, la entrega, la memoria) y devuelve la
 * decisión del motor. Quien lo conecte al Worker (index.ts) solo tiene que:
 *   1. juntar los mensajes seguidos del cliente (agrupador.ts) y pasar el texto,
 *   2. enviar `decision.respuesta` por WhatsApp (si no es null),
 *   3. anotar `decision.pedido` en PEDIDOS (pedidos.ts) y dejar `decision.alerta` en el panel para la operadora,
 *   4. registrar la intención en la hoja de mensajes.
 * La memoria de la conversación sí se actualiza aquí, porque es parte de entender al cliente.
 *
 * Pendiente al conectarlo: medir el CPU por mensaje en el plan gratis (10 ms) con las lecturas de hojas reales.
 *
 * Nunca lanza errores: si algo inesperado falla, el cliente igual recibe una respuesta y la operadora un
 * aviso de error (regla del proyecto: ningún error deja al cliente sin respuesta).
 */

import type { BusquedaCliente } from './clientes';
import { fusionarConEstado, responderEnContexto, soloUnTamano } from './contexto';
import type { EstadoConversacion } from './conversacion';
import { leerComplemento, nombrePropio } from './datos';
import { fechaHoraLocal } from './despacho';
import type { PropuestaEntrega } from './entrega';
import type { DireccionEnUso } from './fichas';
import {
  extraerItems,
  hablaDeLosVacios,
  indicacionSuelta,
  quiereAgregar,
  sinVaciosListos,
  tieneVerboDePedido,
  type Intencion,
  type Interpretacion,
  type ItemInterpretado,
} from './interprete';
import { preguntaPorLlegada, preguntaPorTotal, sinPreguntaDeLlegada, type EstadoDeMiPedido, type TotalDeMiPedido } from './llegada';

/**
 * "Mándame 2 de 20, ¿a qué hora llegan?" es un pedido nuevo; "¿a qué hora me traen los 2 de 20?" o "quiero saber a qué
 * hora llega mi pedido" preguntan por el que ya tiene. Es nuevo solo si, fuera de la pregunta, pide con un verbo y nombra
 * bidones (D95, D97).
 */
function pidePedidoNuevo(texto: string): boolean {
  const resto = sinPreguntaDeLlegada(texto);
  return tieneVerboDePedido(resto) && extraerItems(resto).length > 0;
}
import type { ResultadoInterpretacion } from './llm';
import {
  decidir,
  decidirDatos,
  decidirComplemento,
  decidirEdificio,
  decidirIndicacion,
  decidirMotivoDeCancelacion,
  decidirNombre,
  decidirSinEdificio,
  type Decision,
  type EntradaMotor,
} from './motor';
import type { DatosPrevios } from './pedidos';
import type { TipoBidon } from './precios';
import type { TablaPrecios } from './preciosHoja';
import * as textos from './textos';

/** Lo que el flujo necesita de la memoria de conversaciones (conversacion.ts). */
export interface Memoria {
  obtener(telefono: string, ahoraSegundos: number): Promise<EstadoConversacion | null>;
  guardar(telefono: string, estado: EstadoConversacion, ahoraSegundos: number): Promise<void>;
  borrar(telefono: string): Promise<void>;
  ultimoPedido(telefono: string): Promise<ItemInterpretado[] | null>;
  guardarUltimoPedido(telefono: string, items: readonly ItemInterpretado[], ahoraSegundos: number): Promise<void>;
}

export interface Puertos {
  /** null si no hay base D1: sin memoria, el bot vuelve a preguntar lo que falte. */
  memoria: Memoria | null;
  buscarCliente(telefono: string): Promise<BusquedaCliente>;
  /**
   * El último pedido con dirección de este teléfono (D40). Se consulta solo para un cliente sin ficha que va a anotar un
   * pedido; sin este puerto, o si falla, el cliente se trata como nuevo.
   */
  buscarPedidoAnterior?(telefono: string): Promise<DatosPrevios | null>;
  /**
   * Lo que pidió en su último pedido guardado en la base, para "lo de siempre" de un cliente que nunca pidió por el bot
   * (su historial viene del Excel, D54). Se consulta solo si la memoria del bot no lo tiene; si falla, se le pregunta.
   */
  buscarUltimoPedidoGuardado?(telefono: string): Promise<ItemInterpretado[] | null>;
  /** Las direcciones que usa este cliente (D178), para saber a cuál va un pedido. Se consulta solo al anotar uno. */
  direccionesEnUso?(telefono: string): Promise<DireccionEnUso[]>;
  /** El único tamaño de sus últimos pedidos, si tiene bastantes (D176). Se consulta solo si no dijo de qué tamaño los quiere. */
  tamanoDeSiempre?(telefono: string): Promise<TipoBidon | null>;
  cargarPrecios(): Promise<TablaPrecios>;
  proponerEntrega(solicitada: string | undefined): Promise<PropuestaEntrega>;
  servicio(): Promise<EntradaMotor['servicio']>;
  /** Reglas y, si no alcanzan, el respaldo con IA (llm.ts). */
  interpretar(texto: string): Promise<ResultadoInterpretacion>;
  /** En qué está el pedido más próximo de este teléfono, para "¿cuándo llega?" (D78). null si no tiene uno vivo. */
  estadoDeMiPedido?(telefono: string): Promise<EstadoDeMiPedido | null>;
  /** Lo que suma cada pedido de este teléfono, para "¿cuánto es?" (D174, D181). Vacío si no tiene uno con precio. */
  totalesDeMisPedidos?(telefono: string): Promise<TotalDeMiPedido[]>;
  /** Cuántos bidones de 20 L hay ya para ese día (D185). */
  bidonesDelDia?(fecha: string): Promise<number>;
  /** true si avisó que se cambió de casa y nadie lo ha resuelto (D181). */
  avisoQueSeMudo?(telefono: string): Promise<boolean>;
  /** El último pedido que hizo, si no ha salido a reparto: de él hablan "y agrégame uno de 12" y "el timbre está malo" (D181). */
  ultimoPedidoVivo?(telefono: string): Promise<{ id: string; fecha: string } | null>;
}

export interface EntradaFlujo {
  /** Lo que escribió el cliente (si mandó varios mensajes seguidos, ya juntos). */
  texto: string;
  telefono: string;
  /** Id del último mensaje: de ahí sale el ID del pedido. */
  wamid: string;
  ahora: Date;
}

export interface ResultadoFlujo {
  decision: Decision;
  /** true si la interpretación la dio la IA y no las reglas. */
  conIa: boolean;
}

const INTENCIONES_CON_PRECIOS: ReadonlySet<Intencion> = new Set<Intencion>(['pregunta', 'pedido', 'repetir_pedido']);
const INTENCIONES_CON_ENTREGA: ReadonlySet<Intencion> = new Set<Intencion>(['pedido', 'repetir_pedido']);

const SIN_PRECIOS: TablaPrecios = { tabla: [], origen: 'respaldo', problemas: [] };

/** Es una ayuda: si no se puede buscar, el cliente se trata como nuevo y la respuesta sale igual. */
async function pedidoAnteriorDe(p: Puertos, telefono: string): Promise<DatosPrevios | undefined> {
  try {
    return (await p.buscarPedidoAnterior?.(telefono)) ?? undefined;
  } catch (error) {
    console.error('No se pudo buscar el pedido anterior del cliente:', error instanceof Error ? error.message : error);
    return undefined;
  }
}

/**
 * El nombre de la ficha, solo para que un aviso diga de quién habla (46c). Es una ayuda: sin ficha o con la hoja caída
 * el aviso sale igual, sin nombre.
 */
async function nombreDeLaFicha(p: Puertos, telefono: string): Promise<string | undefined> {
  try {
    const busqueda = await p.buscarCliente(telefono);
    return busqueda.estado === 'encontrado' && busqueda.cliente.nombre ? busqueda.cliente.nombre : undefined;
  } catch (error) {
    console.error('No se pudo leer la ficha para el aviso de envases:', error instanceof Error ? error.message : error);
    return undefined;
  }
}

/** "Lo de siempre": primero lo que recuerda el bot y, si no, el último pedido guardado en la base. Nunca lanza errores. */
async function ultimoParaRepetir(p: Puertos, telefono: string): Promise<ItemInterpretado[] | null> {
  const recordado = p.memoria ? await p.memoria.ultimoPedido(telefono) : null;
  if (recordado && recordado.length > 0) return recordado;
  try {
    return (await p.buscarUltimoPedidoGuardado?.(telefono)) ?? null;
  } catch (error) {
    console.error('No se pudo buscar el último pedido guardado:', error instanceof Error ? error.message : error);
    return null;
  }
}

/** El tamaño de siempre (D176). Es una ayuda: si la consulta falla, el pedido lo revisa una persona como antes. */
async function tamanoSeguroDe(p: Puertos, telefono: string): Promise<TipoBidon | null> {
  try {
    return (await p.tamanoDeSiempre?.(telefono)) ?? null;
  } catch (error) {
    console.error('No se pudo buscar el tamaño de siempre:', error instanceof Error ? error.message : error);
    return null;
  }
}

/** Las direcciones que usa (D178). Es una ayuda: si la consulta falla, se sigue con la de la ficha, como antes. */
async function direccionesDe(p: Puertos, telefono: string): Promise<DireccionEnUso[]> {
  try {
    return (await p.direccionesEnUso?.(telefono)) ?? [];
  } catch (error) {
    console.error('No se pudieron buscar las direcciones del cliente:', error instanceof Error ? error.message : error);
    return [];
  }
}

/** Los bidones que ya tiene ese día, solo si hay un tope que mirar. Si la base falla, 0: el pedido sigue como siempre. */
async function bidonesDe(p: Puertos, fecha: string | undefined, tope: number | null | undefined): Promise<number> {
  if (!fecha || !tope) return 0;
  try {
    return (await p.bidonesDelDia?.(fecha)) ?? 0;
  } catch (error) {
    console.error('No se pudo contar los bidones del día:', error instanceof Error ? error.message : error);
    return 0;
  }
}

/** ¿Avisó que se mudó? Si la base falla no se sabe: sigue como siempre, y la respuesta le muestra la dirección. */
async function seMudoHacePoco(p: Puertos, telefono: string): Promise<boolean> {
  try {
    return (await p.avisoQueSeMudo?.(telefono)) ?? false;
  } catch (error) {
    console.error('No se pudo ver si avisó una mudanza:', error instanceof Error ? error.message : error);
    return false;
  }
}

/** La entrega del último pedido vivo del cliente, si todavía se puede para ese día. null si no, o si la base falla. */
async function entregaJuntoAlUltimo(p: Puertos, telefono: string): Promise<PropuestaEntrega | null> {
  try {
    const fecha = (await p.ultimoPedidoVivo?.(telefono))?.fecha;
    if (!fecha) return null;
    const { pedida: _pedida, ...entrega } = await p.proponerEntrega(fecha.split('-').reverse().join('/'));
    return entrega.motivoAjuste ? null : entrega;
  } catch (error) {
    console.error('No se pudo ver su último pedido:', error instanceof Error ? error.message : error);
    return null;
  }
}

/** Guarda o borra lo que el bot debe recordar de la conversación (conversacion.ts). */
async function recordar(p: Puertos, telefono: string, decision: Decision, ahoraSegundos: number): Promise<void> {
  if (!p.memoria) return;
  await Promise.all([
    decision.memoria.accion === 'guardar'
      ? p.memoria.guardar(telefono, decision.memoria.estado, ahoraSegundos)
      : decision.memoria.accion === 'borrar' && p.memoria.borrar(telefono),
    decision.ultimoPedido && p.memoria.guardarUltimoPedido(telefono, decision.ultimoPedido, ahoraSegundos),
  ]);
}

async function atender(entrada: EntradaFlujo, p: Puertos): Promise<ResultadoFlujo> {
  const ahoraSegundos = Math.floor(entrada.ahora.getTime() / 1000);
  const estado = p.memoria ? await p.memoria.obtener(entrada.telefono, ahoraSegundos) : null;

  // 1. Entender el mensaje, primero como respuesta a lo que el bot preguntó (sin gastar IA) y si no, desde cero.
  let interpretacion: Interpretacion;
  let cancelo = false;
  let conIa = false;
  const contextual = estado ? responderEnContexto(entrada.texto, estado) : null;

  // Quiso cancelar y el bot le preguntó por qué (D126): lo que conteste le llega a una persona. Si en cambio pide bidones,
  // es un pedido nuevo y sigue el camino de siempre.
  if (estado?.espera === 'motivo_cancelacion') {
    if (!pidePedidoNuevo(entrada.texto)) {
      const decision = decidirMotivoDeCancelacion({
        texto: entrada.texto,
        telefono: entrada.telefono,
        ahora: entrada.ahora,
        servicio: await p.servicio(),
      });
      await recordar(p, entrada.telefono, decision, ahoraSegundos);
      return { decision, conIa: false };
    }
    if (p.memoria) await p.memoria.borrar(entrada.telefono);
  }

  // El cliente contestó con su nombre y su dirección (o con su edificio): se completa el pedido que ya estaba anotado (D37).
  const completa =
    contextual?.tipo === 'datos' ||
    contextual?.tipo === 'complemento' ||
    contextual?.tipo === 'edificio' ||
    contextual?.tipo === 'sin_edificio';
  if (estado && completa) {
    const idPedido = estado.id_pedido as string; // `validarEstado` lo exige con estas esperas
    let decision: Decision;
    if (contextual.tipo === 'datos') {
      decision = decidirDatos({
        idPedido,
        datos: contextual.datos,
        texto: entrada.texto,
        telefono: entrada.telefono,
        ahora: entrada.ahora,
        servicio: await p.servicio(),
      });
    } else if (contextual.tipo === 'complemento') {
      decision = decidirComplemento({ idPedido, complemento: contextual.complemento });
    } else if (contextual.tipo === 'edificio') {
      decision = decidirEdificio({ idPedido, edificio: contextual.edificio });
    } else {
      decision = decidirSinEdificio({ idPedido, texto: entrada.texto });
    }
    await recordar(p, entrada.telefono, decision, ahoraSegundos);
    return { decision, conIa: false };
  }
  // El edificio se pregunta una sola vez: si lo que llega no es un edificio, se deja de esperarlo.
  if (estado?.espera === 'edificio' && p.memoria) await p.memoria.borrar(entrada.telefono);

  // "¿Cuándo llega?" de un cliente con pedido (D78): se le dice en qué está, sin pasar por el intérprete ni la IA.
  // Si además pide bidones ("mándame 2 de 20, ¿a qué hora llegan?") es un pedido nuevo: va por el camino de siempre (D95).
  if (!contextual && p.estadoDeMiPedido && preguntaPorLlegada(entrada.texto) && !pidePedidoNuevo(entrada.texto)) {
    let suPedido: EstadoDeMiPedido | null = null;
    try {
      suPedido = await p.estadoDeMiPedido(entrada.telefono);
    } catch (error) {
      console.error('No se pudo ver el estado del pedido:', error instanceof Error ? error.message : error);
    }
    if (suPedido) {
      const decision: Decision = { intencion: 'pregunta', respuesta: textos.estadoDeMiPedido(suPedido), memoria: { accion: 'mantener' } };
      // Se le dijo que una persona le escribe (D164): tiene que quedar el aviso para que alguien lo haga.
      if (suPedido.tipo === 'no_se_pudo') {
        const nombre = await nombreDeLaFicha(p, entrada.telefono);
        decision.alerta = {
          tipo: 'escalamiento',
          telefono: entrada.telefono,
          ...(nombre && { nombre }),
          resumen: 'Pregunta por su pedido de hoy, que no se pudo entregar: escríbele para coordinar otro día',
          motivos: [],
          texto: entrada.texto,
        };
        return { decision, conIa: false };
      }
      // "¿A qué hora pasan? No alcancé a dejar los vacíos" (chats reales, D128): no se promete el día; lo revisa una persona.
      if (sinVaciosListos(entrada.texto)) decision.respuesta = textos.sinVaciosNoPrometer();
      // Pregunta por la llegada y avisa algo de los vacíos (chats reales, P12): eso le sirve al repartidor.
      if (hablaDeLosVacios(entrada.texto)) {
        const nombre = await nombreDeLaFicha(p, entrada.telefono);
        decision.alerta = {
          tipo: 'envases',
          telefono: entrada.telefono,
          ...(nombre && { nombre }),
          resumen: 'Preguntó cuándo llega y habló de los vacíos: revisa si están listos',
          motivos: [],
          texto: entrada.texto,
        };
      }
      return { decision, conIa: false };
    }
  }

  // "¿Cuánto es?" de un cliente con pedido anotado y con precio (D174): su total, sin pasar por el intérprete. Solo a un
  // cliente con ficha que no sea empresa: al nuevo no se le promete precio (regla 4) y la empresa tiene su propia condición
  // (regla 7). Sin pedido, sin precio o si algo falla, sigue el camino de siempre (la tabla de precios).
  if (!contextual && p.totalesDeMisPedidos && preguntaPorTotal(entrada.texto)) {
    let susTotales: TotalDeMiPedido[] = [];
    try {
      const ficha = await p.buscarCliente(entrada.telefono);
      if (ficha.estado === 'encontrado' && ficha.cliente.tipo !== 'empresa') susTotales = await p.totalesDeMisPedidos(entrada.telefono);
    } catch (error) {
      console.error('No se pudo ver el total del pedido:', error instanceof Error ? error.message : error);
    }
    if (susTotales.length > 0) {
      const respuesta = textos.totalesDeMisPedidos(susTotales);
      const decision: Decision = { intencion: 'pregunta', respuesta, memoria: { accion: 'mantener' } };
      return { decision, conIa: false };
    }
  }

  if (contextual?.tipo === 'cancelar') {
    cancelo = true;
    interpretacion = { intencion: 'cierre', items: [] };
  } else if (contextual?.tipo === 'interpretacion') {
    interpretacion = contextual.interpretacion;
  } else {
    const resultado = await p.interpretar(entrada.texto);
    interpretacion = fusionarConEstado(resultado.interpretacion, estado);
    conIa = resultado.conIa;
  }
  // "Para el viernes" sin nada más, después de pedir (D192): habla del pedido que ya hizo, no es un mensaje que no se entiende.
  // Si el bot esperaba algo (la dirección, el tamaño), la fecha ya se juntó con eso y no se llega aquí como "desconocido".
  // Lo mismo con un tamaño solo ("de a 12", D200): corrige el tamaño de siempre que el bot anotó.
  // "Los de 12 litros" se lee como un pedido sin cantidad: igual es solo el tamaño.
  const fechaSola =
    interpretacion.intencion === 'desconocido' && interpretacion.items.length === 0 && interpretacion.fecha_texto !== undefined;
  const tamanoSolo = soloUnTamano(entrada.texto) && interpretacion.items.every((item) => item.cantidad === null);
  const suyoMovido = !contextual && !cancelo && (fechaSola || tamanoSolo) ? await p.ultimoPedidoVivo?.(entrada.telefono) : null;
  if (suyoMovido) interpretacion = { ...interpretacion, intencion: 'cambio', accion: 'escalar' };
  const intencion = interpretacion.intencion;

  // "El timbre está malo", "no voy a estar, déjalos en conserjería" (D181), después de pedir: se anota en ese pedido.
  const indicacion =
    contextual || interpretacion.items.length > 0
      ? null
      : (indicacionSuelta(entrada.texto, intencion) ?? (intencion === 'desconocido' ? leerComplemento(entrada.texto) : null));
  if (indicacion && p.ultimoPedidoVivo) {
    const suyo = await p.ultimoPedidoVivo(entrada.telefono);
    if (suyo) {
      const esHoy = suyo.fecha === fechaHoraLocal(entrada.ahora).fecha;
      const decision = decidirIndicacion({ idPedido: suyo.id, indicacion, esHoy, telefono: entrada.telefono, texto: entrada.texto });
      return { decision, conIa };
    }
  }

  // "Me llamo Pedro" después de pedir (D198): va a su pedido si el bot no lo conoce.
  const nombre = !contextual && intencion === 'desconocido' ? nombrePropio(entrada.texto) : null;
  if (nombre && p.ultimoPedidoVivo && (await p.buscarCliente(entrada.telefono)).estado === 'nuevo') {
    const suyo = await p.ultimoPedidoVivo(entrada.telefono);
    if (suyo) return { decision: decidirNombre({ idPedido: suyo.id, nombre }), conIa };
  }

  // 2. Reunir solo lo que esta intención necesita (cada lectura de hoja gasta tiempo y cupo de Google).
  // "Lo de siempre" (repetir) o un "quiero pedir" sin detalle: en los dos sirve el último pedido (para ofrecérselo, D69).
  const repite = (intencion === 'repetir_pedido' || (intencion === 'pedido' && interpretacion.items.length === 0)) && !cancelo;
  // Un pedido sin tamaño ("5 para Las Condes", D103): su último pedido dice de qué tamaño suele pedir.
  const sinTamano = intencion === 'pedido' && interpretacion.items.some((item) => item.tipo === 'no_especificado') && !cancelo;
  // "Y agrégame uno de 12" (D181): sin decir el día, es para el del pedido que ya hizo.
  const agrega = intencion === 'pedido' && interpretacion.items.length > 0 && !interpretacion.fecha_texto && !cancelo;
  const junto = agrega && quiereAgregar(entrada.texto) ? await entregaJuntoAlUltimo(p, entrada.telefono) : null;
  const preguntaPorEntrega = intencion === 'pregunta' && interpretacion.tipo_pregunta === 'entrega';
  // "¿Para hoy se puede?" de quien ya pidió (D198): se le recuerda para cuándo está el suyo.
  const suPedidoVivo = preguntaPorEntrega ? await p.ultimoPedidoVivo?.(entrada.telefono) : null;
  const [cliente, servicio, precios, entrega, ultimoPedido, tamanoDeSiempre, direcciones, seMudo] = await Promise.all([
    intencion === 'cierre' ? ({ estado: 'nuevo' } as BusquedaCliente) : p.buscarCliente(entrada.telefono),
    intencion === 'cierre' ? { reducido: false, mensajeExcepcion: '' } : p.servicio(),
    INTENCIONES_CON_PRECIOS.has(intencion) ? p.cargarPrecios() : SIN_PRECIOS,
    // También para "¿para hoy se puede?" (D127): se contesta con el corte de las 9:00 y los feriados de verdad.
    INTENCIONES_CON_ENTREGA.has(intencion) || preguntaPorEntrega || interpretacion.tipo_pregunta === 'dia_de_reparto'
      ? (junto ?? p.proponerEntrega(interpretacion.fecha_texto))
      : undefined,
    repite || sinTamano ? ultimoParaRepetir(p, entrada.telefono) : null,
    sinTamano ? tamanoSeguroDe(p, entrada.telefono) : null,
    INTENCIONES_CON_ENTREGA.has(intencion) && !cancelo ? direccionesDe(p, entrada.telefono) : [],
    INTENCIONES_CON_ENTREGA.has(intencion) && !cancelo ? seMudoHacePoco(p, entrada.telefono) : false,
  ]);

  // Un cliente sin ficha (o con la hoja CLIENTES caída, D57) que ya pidió no vuelve a recibir la pregunta de datos (D40): se busca solo cuando va a anotar un pedido.
  const pedidoAnterior =
    cliente.estado !== 'encontrado' && INTENCIONES_CON_ENTREGA.has(intencion) ? await pedidoAnteriorDe(p, entrada.telefono) : undefined;

  // 3. Decidir.
  const decision = decidir({
    interpretacion,
    cancelo,
    ...(conIa ? { leidoConIa: true } : {}),
    texto: entrada.texto,
    telefono: entrada.telefono,
    wamid: entrada.wamid,
    ahora: entrada.ahora,
    cliente,
    ultimoPedido,
    ...(tamanoDeSiempre && { tamanoDeSiempre }),
    ...(direcciones.length > 0 && { direcciones }),
    precios,
    entrega: entrega ?? { fecha: '', mismoDia: false, feriadosAlDia: true },
    ...(suPedidoVivo?.fecha && { fechaDeSuPedido: suPedidoVivo.fecha }),
    ...(junto && { juntoAOtro: true }),
    ...(seMudo && { seMudo }),
    bidonesDelDia:
      INTENCIONES_CON_ENTREGA.has(intencion) && !cancelo
        ? await bidonesDe(p, entrega?.fecha, (servicio as EntradaMotor['servicio']).topeDelDia)
        : 0,
    servicio,
    ...(pedidoAnterior ? { pedidoAnterior } : {}),
    ...(estado?.espera === 'datos' && estado.id_pedido
      ? { pendienteDeDatos: { idPedido: estado.id_pedido, intentos: estado.intentos ?? 0 } }
      : {}),
  });

  // Un cambio o una cancelación sobre el pedido que el bot acaba de confirmar solo (D192): ya no es seguro, así que vuelve a
  // "Por confirmar" y lo confirma una persona. El repositorio solo lo hace si lo confirmó el bot hace menos de 30 minutos.
  if (decision.intencion === 'cambio' && p.ultimoPedidoVivo) {
    const suyo = suyoMovido ?? (await p.ultimoPedidoVivo(entrada.telefono));
    if (suyo) {
      decision.aRevision = { idPedido: suyo.id };
      if (decision.alerta && !decision.alerta.idPedido) decision.alerta = { ...decision.alerta, idPedido: suyo.id };
    }
  }

  // 4. Recordar lo que corresponda.
  await recordar(p, entrada.telefono, decision, ahoraSegundos);
  return { decision, conIa };
}

export async function atenderTexto(entrada: EntradaFlujo, puertos: Puertos): Promise<ResultadoFlujo> {
  try {
    return await atender(entrada, puertos);
  } catch (error) {
    // Solo el mensaje del error: el log no lleva teléfonos ni lo que escribió el cliente.
    const detalle = error instanceof Error ? error.message : String(error);
    console.error('El flujo de pedido falló; se escala a una persona:', detalle);
    return {
      conIa: false,
      decision: {
        intencion: 'desconocido',
        respuesta: textos.recibidoEscalar(),
        memoria: { accion: 'mantener' },
        alerta: {
          tipo: 'error',
          telefono: entrada.telefono,
          resumen: `Falló el flujo de pedido: ${detalle}`,
          motivos: [],
          texto: entrada.texto,
        },
      },
    };
  }
}
