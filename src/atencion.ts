/**
 * Conecta el flujo de pedido (`flujo.ts`) con el mundo real: la planilla, D1, WhatsApp, Groq y las notificaciones del panel.
 * Se activa con `FLUJO_PEDIDO = "SI"` (y D1 disponible); sin eso el bot sigue en modo prueba (index.ts).
 *
 * Orden de lo que pasa con cada mensaje de un cliente, pensado para que nunca quede sin respuesta ni se le
 * prometa lo que no quedó anotado:
 *   1. el flujo decide (respuesta, pedido, aviso);
 *   2. se guarda el pedido y el aviso en D1 (fuente de verdad que ve el panel, D32). Si D1 falla, al cliente NO se le
 *      dice "anotamos tu pedido": se le avisa que una persona lo atenderá y la falla sale como aviso urgente;
 *   3. si el aviso es urgente (reclamo o falla del sistema), sale además como notificación al teléfono (D187);
 *   4. recién entonces se responde por WhatsApp.
 * Un reintento de Meta no duplica nada: el ID del pedido sale del mensaje y el aviso se guarda una vez por mensaje.
 */

import { ESPERA_POR_DEFECTO_MS, agruparMensaje, limpiarPendientes } from './agrupador';
import { esUrgente, type Alerta } from './alertas';
import type { BaseDatos } from './almacen';
import { RepositorioBitacora } from './bitacora';
import { buscarClienteConFicha } from './clientes';
import { adelantada } from './consultas';
import { RepositorioClientes } from './fichas';
import { leerServicio } from './configuracion';
import { registrarMensajeEnviado } from './mensajesSalientes';
import { avisarPorPush, type EntornoPush } from './push';
import { MemoriaConversaciones } from './conversacion';
import { fechaHoraLocal } from './despacho';
import { cargarDiasSinReparto } from './diasSinReparto';
import { proponerEntrega } from './entrega';
import { enlaceDeSeguimiento } from './enlaces';
import { estadoDeMiPedido, totalesDeMisPedidos, ultimoPedidoVivo } from './llegada';
import { atenderTexto, type Memoria, type Puertos } from './flujo';
import type { EntornoHojas } from './hojas';
import { normalizarTelefono } from './identidad';
import { interpretarConRespaldo, type EntornoLlm } from './llm';
import { fueraDelHorarioDeAtencion, type Decision } from './motor';
import type { CompletarPedido, PedidoARegistrar } from './pedidos';
import type { Resultado } from './planilla';
import { cargarTablaPrecios } from './preciosHoja';
import { RepositorioPuntos } from './puntos';
import { RepositorioD1 } from './repositorio';
import { guardarComprobante, type EntornoComprobantes } from './comprobantes';
import * as textos from './textos';
import { MAXIMO_AUDIO_BYTES, pistaDePedido, transcribir, type IA } from './medios';
import {
  descargarMedio,
  enviarBotonDeTelefono,
  enviarTexto,
  esErrorDeToken,
  ocultarNumerosLargos,
  type ConfigWhatsApp,
  type MensajeEntrante,
} from './whatsapp';

export interface EntornoAtencion extends EntornoHojas, EntornoLlm, EntornoPush, EntornoComprobantes {
  WHATSAPP_TOKEN: string;
  WHATSAPP_PHONE_NUMBER_ID: string;
  GRAPH_API_VERSION: string;
  DB?: BaseDatos;
  /** "SI" conecta el flujo de pedido; cualquier otro valor deja el modo prueba. */
  FLUJO_PEDIDO?: string;
  /** Milisegundos que se espera a que llegue otro mensaje seguido del mismo cliente. */
  ESPERA_AGRUPADOR_MS?: string;
  /** Workers AI (D68): transcribe los audios. Sin él, el aviso dice solo que llegó un audio. */
  AI?: IA;
  /** La página donde el cliente sigue su pedido (D163), sin "#". Sin ella, "¿cuándo llega?" se contesta sin enlace. */
  PAGINA_SEGUIMIENTO?: string;
  /** El aviso de privacidad publicado (D171): con él, la primera respuesta a un cliente nuevo termina con una línea y el enlace. */
  PAGINA_PRIVACIDAD?: string;
  /**
   * Modo copiloto (D157): el bot lee y anota, pero no le escribe al cliente. Lo pone index.ts para los números que no están
   * en NUMEROS_PERMITIDOS; no es una variable de Cloudflare.
   */
  observando?: boolean;
  /**
   * Lo que se escribe después de responder y no puede fallar hacia afuera (el contador, la bitácora). Lo pone index.ts para
   * que viaje junto con la marca de "atendido" (D206); sin él, se espera en el momento.
   */
  alCerrar?: (escritura: Promise<unknown>) => void;
}

const cerrar = async (env: EntornoAtencion, escritura: Promise<unknown>): Promise<void> => {
  if (env.alCerrar) env.alCerrar(escritura);
  else await escritura;
};

export interface ResultadoMensaje {
  resultado: Resultado;
  /** Qué entendió el bot (pedido, pregunta, reclamo...), para la columna Intencion de la hoja de mensajes. */
  intencion?: string;
}

export function flujoActivo(env: Pick<EntornoAtencion, 'FLUJO_PEDIDO' | 'DB'>): boolean {
  return env.FLUJO_PEDIDO?.trim().toUpperCase() === 'SI' && Boolean(env.DB);
}

/** Tope de 20 s: `waitUntil` da 30 s en total y después hay que leer hojas y responder. */
export function esperaDeAgrupador(env: Pick<EntornoAtencion, 'ESPERA_AGRUPADOR_MS'>): number {
  const ms = Number(env.ESPERA_AGRUPADOR_MS);
  return env.ESPERA_AGRUPADOR_MS !== undefined && Number.isFinite(ms) && ms >= 0 && ms <= 20_000 ? ms : ESPERA_POR_DEFECTO_MS;
}

/**
 * Un aviso urgente le llega a la operadora y al dueño como notificación en el teléfono con el panel instalado (D115). Telegram
 * se descartó (D187): el aviso ya quedó en el panel. Si las notificaciones no están configuradas, no hace nada; nunca lanza.
 */
export async function avisarUrgente(env: EntornoAtencion, alerta: Alerta, ahora: Date = new Date()): Promise<void> {
  await avisarPorPush(env, alerta, Math.floor(ahora.getTime() / 1000));
}

/**
 * Envía la respuesta al cliente y la cuenta en el contador del mes (D113). Si el envío falla, lanza el error y no cuenta;
 * si contar falla, el cliente igual recibe su respuesta. Al cruzar el 800 deja además un aviso urgente.
 */
export async function responderAlCliente(env: EntornoAtencion, para: string, cuerpo: string, ahora: Date = new Date()): Promise<void> {
  // La única salida hacia un cliente: en modo copiloto nada pasa de aquí (D157).
  if (env.observando) return;
  await enviarTexto(configWhatsApp(env), para, cuerpo);
  await cerrar(env, contarSalida(env, ahora));
}

/** Le pide a un cliente con el teléfono oculto que lo comparta (D169). Si Meta no acepta el botón, se lo dice con un texto. */
export async function pedirTelefonoAlCliente(env: EntornoAtencion, usuario: string, ahora: Date = new Date()): Promise<void> {
  if (env.observando) return;
  try {
    await enviarBotonDeTelefono(configWhatsApp(env), usuario, textos.pedirTelefono());
  } catch (error) {
    if (esErrorDeToken(error)) throw error;
    console.error(
      'No se pudo mandar el botón para compartir el teléfono:',
      error instanceof Error ? ocultarNumerosLargos(error.message) : error,
    );
    return responderAlCliente(env, usuario, textos.telefonoOculto(), ahora);
  }
  await contarSalida(env, ahora);
}

async function contarSalida(env: EntornoAtencion, ahora: Date): Promise<void> {
  if (!env.DB) return;
  const alerta = await registrarMensajeEnviado(env.DB, Math.floor(ahora.getTime() / 1000));
  if (alerta) await avisarUrgente(env, alerta, ahora);
}

const configWhatsApp = (env: EntornoAtencion): ConfigWhatsApp => ({
  token: env.WHATSAPP_TOKEN,
  phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID,
  graphApiVersion: env.GRAPH_API_VERSION,
});

/**
 * La memoria de la conversación, sin esperar cada escritura: así viaja con lo que se guarda enseguida (D206). Las de una
 * misma tabla van en orden, y `guardada` se espera antes de responderle al cliente.
 */
function memoriaQueNoEspera(memoria: MemoriaConversaciones): { memoria: Memoria; guardada: () => Promise<unknown> } {
  let conversacion = Promise.resolve();
  let pedido = Promise.resolve();
  return {
    memoria: {
      obtener: (telefono, ahora) => memoria.obtener(telefono, ahora),
      ultimoPedido: (telefono) => memoria.ultimoPedido(telefono),
      guardar: async (telefono, estado, ahora) => void (conversacion = conversacion.then(() => memoria.guardar(telefono, estado, ahora))),
      borrar: async (telefono) => void (conversacion = conversacion.then(() => memoria.borrar(telefono))),
      guardarUltimoPedido: async (telefono, items, ahora) =>
        void (pedido = pedido.then(() => memoria.guardarUltimoPedido(telefono, items, ahora))),
    },
    guardada: () => Promise.all([conversacion, pedido]),
  };
}

/**
 * Lo que el flujo necesita del mundo real, para un mensaje de `telefono`. Lo que casi todo pedido lee de la base se pide de
 * una vez, junto con la memoria de la conversación (D206); lo demás, cuando haga falta.
 */
function puertosReales(env: EntornoAtencion, telefono: string, ahora: Date, memoria: Memoria | null): Puertos {
  const db = env.DB;
  const segundos = Math.floor(ahora.getTime() / 1000);
  const hoy = fechaHoraLocal(ahora).fecha;
  const clientes = db && new RepositorioClientes(db);
  const suFicha = clientes && adelantada(clientes.paraBot(normalizarTelefono(telefono) ?? telefono));
  const susDirecciones = clientes && adelantada(clientes.direccionesEnUso(telefono, segundos));
  const seMudo = db && adelantada(new RepositorioD1(db).avisoQueSeMudo(telefono, segundos - VIGENCIA_DE_LA_MUDANZA_SEGUNDOS));
  const diasSinReparto = cargarDiasSinReparto(db, hoy);
  return {
    memoria,
    // La ficha de la base y la hoja CLIENTES juntas (D104): la ficha manda si tiene condiciones.
    buscarCliente: () => buscarClienteConFicha(env, suFicha ? () => suFicha : null, telefono),
    ...(db && {
      buscarPedidoAnterior: (telefono: string) => new RepositorioD1(db).datosDelUltimoPedido(telefono),
      buscarUltimoPedidoGuardado: (telefono: string) => new RepositorioD1(db).itemsDelUltimoPedido(telefono),
      direccionesEnUso: async () => susDirecciones ?? [],
      bidonesDelDia: (fecha: string) => new RepositorioD1(db).bidonesDelDia(fecha),
      avisoQueSeMudo: async () => seMudo ?? false,
      tamanoDeSiempre: (telefono: string) => new RepositorioD1(db).tamanoDeSiempre(telefono, segundos),
    }),
    cargarPrecios: () => cargarTablaPrecios(env),
    // Los días que se marcaron sin reparto en el panel (D74) se saltan como un feriado. Si D1 falla, no se salta ninguno.
    proponerEntrega: async (solicitada) => proponerEntrega(env, ahora, { solicitada, diasSinReparto: await diasSinReparto }),
    // En modo copiloto no confirma nada solo: el cliente no se enteraría, y quien atiende puede haber acordado otra cosa.
    servicio: async () => ({
      ...(await leerServicio(env)),
      ...(env.observando && { confirmarSolo: false }),
      ...(env.PAGINA_PRIVACIDAD?.startsWith('https://') && { paginaDePrivacidad: env.PAGINA_PRIVACIDAD }),
    }),
    interpretar: (texto) => interpretarConRespaldo(texto, env),
    ...(db && {
      estadoDeMiPedido: async (telefono: string) => {
        const estado = await estadoDeMiPedido(db, telefono, hoy, segundos);
        if (estado?.tipo !== 'en_reparto' || !env.PAGINA_SEGUIMIENTO || env.observando) return estado;
        const enlace = await enlaceDeSeguimiento(db, env.PAGINA_SEGUIMIENTO, telefono, hoy, segundos);
        return { ...estado, ...(enlace && { enlace }) };
      },
      totalesDeMisPedidos: async (telefono: string) => totalesDeMisPedidos(db, telefono, hoy),
      ultimoPedidoVivo: async (telefono: string) => ultimoPedidoVivo(db, telefono, hoy),
    }),
  };
}

interface Efectos {
  respuesta: string | null;
  /** La respuesta si el pedido no pudo confirmarse solo al guardarlo (D126). */
  respuestaSiNoSeConfirma?: string;
  /** Contestó cómo paga (D127): se anota en su pedido sin entregar más reciente. */
  formaDePago?: { forma: 'efectivo' | 'transferencia' };
  pedido?: PedidoARegistrar;
  /** Los datos del cliente que completan un pedido ya anotado (D37). */
  completarPedido?: CompletarPedido;
  /** El pedido que el bot confirmó solo y el cliente cambió enseguida: vuelve a "Por confirmar" (D192). */
  aRevision?: { idPedido: string };
  alerta?: Alerta;
  /** Lo que escribió el cliente: contexto para el aviso de error si D1 falla. */
  textoDelCliente: string;
  /** Un comprobante: el aviso se asocia a su pedido más antiguo sin pagar (D100). */
  esComprobante?: boolean;
}

/**
 * Comprobante de un cliente con pedidos sin pagar (D100, pregunta 6): se asocia al más antiguo, que es el que casi
 * siempre se paga primero. Si tiene otros, el aviso los nombra para que la persona marque pagado el que corresponde.
 * Si la consulta falla, el aviso queda igual, sin pedido: nunca se pierde por esto.
 */
async function asociarComprobante(repositorio: RepositorioD1, alerta: Alerta, ahoraSegundos: number): Promise<Alerta> {
  try {
    const [primero, ...otros] = await repositorio.idsSinPagar(alerta.telefono, ahoraSegundos);
    if (!primero) return alerta;
    const motivos = [
      otros.length === 0
        ? `Es su único pedido sin pagar: si el comprobante está bien, márcalo pagado.`
        : `Lo asocié a su pedido sin pagar más antiguo. También tiene sin pagar: ${otros.join(', ')}. Marca pagado el que corresponda.`,
    ];
    return { ...alerta, idPedido: primero, motivos: [...alerta.motivos, ...motivos] };
  } catch (error) {
    console.error('No se pudo buscar el pedido del comprobante:', error instanceof Error ? error.message : error);
    return alerta;
  }
}

/** Lo que conviene ver en el panel aunque una persona ya esté en el chat: los cambios y las cancelaciones de un pedido. */
const INTENCIONES_QUE_SE_AVISAN: ReadonlySet<string> = new Set(['cambio', 'pedido', 'repetir_pedido', 'system']);
const PREGUNTA_PARA_COMPLETAR: ReadonlySet<string> = new Set(['tipo', 'cantidad', 'pedido']);
const SOLO_LEYO = 'El bot solo leyó el chat (no le respondió al cliente): revisa que coincida con lo que conversaron.';

/**
 * Modo copiloto (D157): la conversación la lleva una persona, así que el panel recibe los pedidos y lo importante, no un
 * aviso por cada mensaje que el bot habría derivado. Todo queda igual en la bitácora.
 */
function avisoAlObservar(alerta: Alerta | undefined, intencion: string | undefined): Alerta | undefined {
  if (!alerta || alerta.tipo === 'no_entendido') return undefined;
  if (alerta.tipo !== 'escalamiento') return alerta;
  // Un audio solo se avisa si parece un pedido (`pistaDePedido` deja su motivo).
  return (intencion !== undefined && INTENCIONES_QUE_SE_AVISAN.has(intencion)) || alerta.motivos.length > 0 ? alerta : undefined;
}

interface Aplicado {
  /** Lo que finalmente se le debe responder al cliente (null = nada). */
  respuesta: string | null;
  /** Aviso que no es urgente y va al teléfono después de responder (D152), para no demorar al cliente. */
  paraElTelefono?: Alerta;
}

/** Guarda y avisa lo urgente; devuelve la respuesta y lo que falta avisar. */
async function aplicarEfectos(env: EntornoAtencion, mensaje: MensajeEntrante, efectos: Efectos, ahora: Date): Promise<Aplicado> {
  const ahoraSegundos = Math.floor(ahora.getTime() / 1000);
  let { respuesta, alerta } = efectos;
  // Un pedido que no quedó confirmado solo (por ejemplo, con CONFIRMAR_SOLO apagado) lo tiene que mirar una persona.
  let porConfirmar = false;
  let avisoNuevo = false;
  if (env.DB) {
    const repositorio = new RepositorioD1(env.DB);
    try {
      if (efectos.pedido) {
        const pedido = env.observando
          ? { ...efectos.pedido, observaciones: [SOLO_LEYO, efectos.pedido.observaciones].filter(Boolean).join(' | ') }
          : efectos.pedido;
        const guardado = await repositorio.guardarPedidoDelBot(pedido, ahoraSegundos);
        if (env.observando) await repositorio.cerrarPedidoAMedias(mensaje.de, ahoraSegundos);
        porConfirmar = guardado.nuevo && !guardado.confirmado;
        // El motor ya le dijo "confirmado", pero al guardar resultó que tiene otro pedido ese día (D76): queda por revisar y
        // al cliente se le dice la verdad (D126).
        if (guardado.nuevo && efectos.pedido.confirmarSolo && !guardado.confirmado) {
          if (efectos.respuestaSiNoSeConfirma !== undefined && respuesta !== null) respuesta = efectos.respuestaSiNoSeConfirma;
          if (alerta && guardado.repetido) {
            alerta = {
              ...alerta,
              tipo: 'pedido_revision',
              motivos: [...alerta.motivos, 'Ya tenía otro pedido para ese día: revisa si es el mismo o se suma.'],
            };
          }
        }
      }
      if (efectos.formaDePago && (await repositorio.anotarFormaDePago(mensaje.de, efectos.formaDePago.forma, ahoraSegundos)) === null) {
        // Dijo cómo paga, pero no tiene un pedido sin entregar donde anotarlo: no se le dice "anotado" y lo ve una persona.
        respuesta = textos.recibidoEscalar();
        // En modo copiloto no hace falta el aviso: quien atiende lo leyó en el chat.
        if (!env.observando) {
          alerta = {
            tipo: 'pago',
            telefono: mensaje.de,
            resumen: `Dice que pagará con ${efectos.formaDePago.forma}, pero no tiene un pedido sin entregar: anótalo donde corresponda`,
            motivos: [],
            texto: efectos.textoDelCliente,
          };
        }
      }
      if (efectos.completarPedido && !(await repositorio.completarDatos(efectos.completarPedido, ahoraSegundos))) {
        throw new Error('El pedido que se estaba completando ya no existe o está cerrado');
      }
      if (efectos.aRevision) await repositorio.aRevisionSiLoConfirmoElBot(efectos.aRevision.idPedido, ahoraSegundos);
      if (alerta && efectos.esComprobante && !alerta.idPedido) alerta = await asociarComprobante(repositorio, alerta, ahoraSegundos);
      if (alerta) avisoNuevo = await repositorio.guardarAviso(alerta, mensaje.id, ahoraSegundos);
    } catch (error) {
      const detalle = error instanceof Error ? error.message : String(error);
      console.error('No se pudo guardar el pedido o el aviso en D1:', detalle);
      // No se le promete al cliente lo que no quedó anotado: una persona lo atiende.
      if (respuesta !== null) respuesta = textos.recibidoEscalar();
      alerta = {
        tipo: 'error',
        telefono: mensaje.de,
        resumen: `No se pudo guardar en D1: ${detalle}`,
        motivos: [],
        texto: efectos.textoDelCliente,
      };
    }
    try {
      await repositorio.limpiar(ahoraSegundos);
    } catch (error) {
      console.error('No se pudo limpiar los avisos viejos:', error instanceof Error ? error.message : error);
    }
  }
  if (!alerta) return { respuesta };
  if (esUrgente(alerta)) {
    await avisarUrgente(env, alerta, ahora);
    return { respuesta };
  }
  if (!avisoNuevo) return { respuesta };
  return { respuesta, paraElTelefono: porConfirmar && alerta.tipo === 'pedido' ? { ...alerta, tipo: 'pedido_revision' } : alerta };
}

/** Responde al cliente (si hay qué) y después avisa al teléfono, aunque el envío falle. */
async function responderYAvisar(env: EntornoAtencion, para: string, aplicado: Aplicado, ahora: Date): Promise<void> {
  try {
    if (aplicado.respuesta !== null) await responderAlCliente(env, para, aplicado.respuesta, ahora);
  } finally {
    if (aplicado.paraElTelefono) await avisarPorPush(env, aplicado.paraElTelefono, Math.floor(ahora.getTime() / 1000));
  }
}

const resultadoDe = (env: EntornoAtencion, aplicado: Aplicado): Resultado =>
  env.observando ? 'observado' : aplicado.respuesta === null ? 'sin_respuesta' : 'respondido';

/** Después de responder: la bitácora y, en modo copiloto, el pedido que quedó a medias. Nunca lanza errores. */
async function anotarLoQuePaso(
  env: EntornoAtencion,
  db: BaseDatos,
  mensaje: MensajeEntrante,
  texto: string,
  decision: Decision,
  conIa: boolean,
  respuesta: string | null,
  ahoraSegundos: number,
): Promise<void> {
  // Un "gracias" o un "ok" no dicen nada de cómo atiende el bot: no se guardan.
  if (decision.intencion === 'cierre') return;
  await new RepositorioBitacora(db).anotar(
    {
      wamid: mensaje.id,
      telefono: mensaje.de,
      texto,
      intencion: decision.intencion,
      respuesta,
      enviada: !env.observando,
      conIa,
      ...(decision.pedido && { idPedido: decision.pedido.idPedido }),
    },
    ahoraSegundos,
  );
  // Pidió sin decir el tamaño o la cantidad: en modo copiloto el bot no se lo pregunta, así que queda a la vista.
  const pregunto = decision.memoria.accion === 'guardar' && PREGUNTA_PARA_COMPLETAR.has(decision.memoria.estado.espera);
  if (!env.observando || decision.intencion !== 'pedido' || decision.pedido || !pregunto) return;
  try {
    await new RepositorioD1(db).avisarPedidoAMedias(mensaje.de, mensaje.id, texto, ahoraSegundos);
  } catch (error) {
    console.error('No se pudo avisar de un pedido a medias:', error instanceof Error ? error.message : error);
  }
}

/** Pasados 30 días, el aviso de una mudanza que nadie cerró ya no detiene los pedidos (D181). */
const VIGENCIA_DE_LA_MUDANZA_SEGUNDOS = 30 * 86_400;

/** El mismo mensaje largo, contestado tantas veces en un día, es una respuesta automática y no una persona. */
const VECES_EL_MISMO_MENSAJE = 3;
/** Más corto que esto ("hola", "sí", "lo de siempre") lo repite cualquiera. */
const LARGO_DE_UNA_AUTOMATICA = 25;
/** Un cliente no necesita tantas respuestas en un día: a ese ritmo un solo chat se llevaría los 1.000 mensajes del mes. */
const MAXIMO_DE_RESPUESTAS_AL_DIA = 60;

/**
 * Freno contra bucles (D180): si el cliente tiene una respuesta automática en su WhatsApp, ella y el bot se contestarían
 * sin parar. El pedido y los avisos se guardan igual; solo se deja de escribirle, y una persona lo ve (un aviso al día).
 * Devuelve el aviso recién creado, null si ya estaba, o undefined si no hay que frenar. Ante la duda, se responde.
 */
async function frenarBucle(
  env: EntornoAtencion,
  mensaje: MensajeEntrante,
  texto: string,
  yaContestado: Promise<{ total: number; iguales: number }> | undefined,
  ahoraSegundos: number,
): Promise<Alerta | null | undefined> {
  if (!env.DB || !yaContestado) return undefined;
  try {
    const { total, iguales } = await yaContestado;
    const esAutomatica = texto.length >= LARGO_DE_UNA_AUTOMATICA && iguales >= VECES_EL_MISMO_MENSAJE;
    if (!esAutomatica && total < MAXIMO_DE_RESPUESTAS_AL_DIA) return undefined;
    const alerta: Alerta = {
      tipo: 'escalamiento',
      telefono: mensaje.de,
      resumen: esAutomatica
        ? 'El bot dejó de contestarle este mensaje: llegó igual varias veces y parece una respuesta automática. Mira su chat.'
        : `El bot dejó de contestarle por hoy: ya le mandó ${total} respuestas en un día. Mira su chat.`,
      motivos: [],
      texto,
    };
    const dia = Math.floor(ahoraSegundos / 86_400);
    return (await new RepositorioD1(env.DB).guardarAviso(alerta, `freno:${mensaje.de}:${dia}`, ahoraSegundos)) ? alerta : null;
  } catch (error) {
    console.error('No se pudo revisar si es una respuesta automática:', error instanceof Error ? error.message : error);
    return undefined;
  }
}

/** Texto del cliente (si mandó varios mensajes seguidos, ya juntos): decide, guarda, avisa y responde. */
export async function atenderTextoConFlujo(
  mensaje: MensajeEntrante,
  textosDelGrupo: readonly string[],
  env: EntornoAtencion,
  ahora: Date = new Date(),
): Promise<ResultadoMensaje> {
  // Un mensaje por renglón: así el nombre y la dirección que llegan en mensajes seguidos se pueden separar (D37).
  const texto = textosDelGrupo.join('\n');
  const ahoraSegundos = Math.floor(ahora.getTime() / 1000);
  const yaContestado =
    env.DB && !env.observando
      ? adelantada(new RepositorioBitacora(env.DB).respuestasDesde(mensaje.de, texto, ahoraSegundos - 86_400))
      : undefined;
  const recuerdo = env.DB ? memoriaQueNoEspera(new MemoriaConversaciones(env.DB)) : null;
  const { decision, conIa } = await atenderTexto(
    { texto, telefono: mensaje.de, wamid: mensaje.id, ahora },
    puertosReales(env, mensaje.de, ahora, recuerdo?.memoria ?? null),
  );
  const guardada = recuerdo?.guardada();
  const aplicado = await aplicarEfectos(
    env,
    mensaje,
    {
      respuesta: decision.respuesta,
      ...(decision.respuestaSiNoSeConfirma !== undefined && { respuestaSiNoSeConfirma: decision.respuestaSiNoSeConfirma }),
      ...(decision.formaDePago && { formaDePago: decision.formaDePago }),
      pedido: decision.pedido,
      completarPedido: decision.completarPedido,
      ...(decision.aRevision && { aRevision: decision.aRevision }),
      alerta: env.observando ? avisoAlObservar(decision.alerta, decision.intencion) : decision.alerta,
      textoDelCliente: texto,
    },
    ahora,
  );
  await guardada;
  const freno = aplicado.respuesta === null ? undefined : await frenarBucle(env, mensaje, texto, yaContestado, ahoraSegundos);
  if (freno !== undefined) {
    aplicado.respuesta = null;
    if (freno) aplicado.paraElTelefono ??= freno;
  }
  await responderYAvisar(env, mensaje.de, aplicado, ahora);
  if (env.DB) await cerrar(env, anotarLoQuePaso(env, env.DB, mensaje, texto, decision, conIa, aplicado.respuesta, ahoraSegundos));
  return { resultado: resultadoDe(env, aplicado), intencion: decision.intencion };
}

/**
 * Baja una sola vez la foto o el PDF y lo guarda para verlo en el panel (D132). Devuelve hasta cuándo se guarda, o null
 * si no se guardó. Nunca lanza errores.
 */
async function guardarParaElPanel(env: EntornoAtencion, mensaje: MensajeEntrante, ahoraSegundos: number): Promise<number | null> {
  if (!env.COMPROBANTES || !mensaje.medio) return null;
  try {
    const archivo = await descargarMedio(configWhatsApp(env), mensaje.medio.id);
    if (!archivo) return null;
    return await guardarComprobante(env, mensaje.id, archivo, ahoraSegundos);
  } catch (error) {
    console.error('No se pudo guardar el comprobante:', error instanceof Error ? error.message : error);
    return null;
  }
}

/** Dónde se puede ver el comprobante, para el aviso del panel. */
function dondeVerlo(hasta: number | null): string {
  return hasta !== null ? ' Toca "Ver comprobante" y revisa que sea real.' : ' Míralo en su chat.';
}

/**
 * Guarda la ubicación que mandó el cliente como el punto de su dirección vigente (D77). Nunca lanza: si algo falla, una
 * persona la ve en el aviso.
 */
async function guardarUbicacionDelCliente(
  env: EntornoAtencion,
  telefono: string,
  punto: { lat: number; lng: number },
  ahora: Date,
): Promise<'guardado' | 'ignorado' | 'sin_direccion'> {
  if (!env.DB) return 'sin_direccion';
  try {
    const datos = await new RepositorioD1(env.DB).datosDelUltimoPedido(telefono);
    if (!datos?.direccion) return 'sin_direccion';
    const resultado = await new RepositorioPuntos(env.DB).guardar(
      datos.direccion,
      datos.comuna,
      { ...punto, origen: 'cliente' },
      Math.floor(ahora.getTime() / 1000),
    );
    return resultado === 'guardado' ? 'guardado' : 'ignorado';
  } catch (falla) {
    console.error('No se pudo guardar la ubicación del cliente:', falla instanceof Error ? falla.message : falla);
    return 'ignorado';
  }
}

/** Dentro de cuánto rato otra foto o archivo del mismo cliente es parte de la misma ráfaga (D177). */
const RAFAGA_DE_ARCHIVOS_SEGUNDOS = 10 * 60;
async function yaMandoOtroArchivo(env: EntornoAtencion, mensaje: MensajeEntrante, ahoraSegundos: number): Promise<boolean> {
  if (!env.DB) return false;
  try {
    return await new RepositorioD1(env.DB).mandoArchivoDesde(mensaje.de, ahoraSegundos - RAFAGA_DE_ARCHIVOS_SEGUNDOS, mensaje.id);
  } catch (falla) {
    // Ante la duda se responde: es peor dejar al cliente sin respuesta que gastar un mensaje.
    console.error('No se pudo ver si ya había mandado otro archivo:', falla instanceof Error ? falla.message : falla);
    return false;
  }
}

/** Las reacciones y los stickers se tratan como un "ok": ni respuesta ni aviso. */
const SIN_RESPUESTA_NI_AVISO: ReadonlySet<string> = new Set(['reaction', 'sticker']);

/** Audios (regla 8: los responde la operadora, el bot no contesta), imágenes (posible comprobante) y el resto (los ve una persona). */
export async function atenderNoTexto(mensaje: MensajeEntrante, env: EntornoAtencion, ahora: Date = new Date()): Promise<ResultadoMensaje> {
  if (SIN_RESPUESTA_NI_AVISO.has(mensaje.tipo)) return { resultado: 'sin_respuesta', intencion: mensaje.tipo };
  const aviso = (tipo: Alerta['tipo'], resumen: string): Alerta => ({ tipo, telefono: mensaje.de, resumen, motivos: [] });
  let efectos: Efectos;
  if (mensaje.tipo === 'audio') {
    // El dueño pidió que los audios los responda siempre la operadora (D36): el bot no contesta, solo deja el aviso.
    // Con Workers AI el aviso trae lo que dijo (D68), para que la operadora no tenga que escucharlo para saber de qué se trata.
    const audio = mensaje.medio && env.AI ? await descargarMedio(configWhatsApp(env), mensaje.medio.id, MAXIMO_AUDIO_BYTES) : null;
    const transcripcion = audio ? await transcribir(env.AI, audio.datos) : null;
    const pista = transcripcion ? pistaDePedido(transcripcion) : null;
    const alerta = aviso(
      'escalamiento',
      transcripcion
        ? 'Envió un audio (transcrito abajo): lo responde la operadora.'
        : 'Envió un audio: lo responde la operadora (el bot no responde audios).',
    );
    efectos = {
      respuesta: null,
      alerta: { ...alerta, ...(pista && { motivos: [pista] }), ...(transcripcion && { texto: transcripcion }) },
      textoDelCliente: transcripcion ?? '',
    };
  } else if (mensaje.tipo === 'location' && mensaje.ubicacion) {
    // Ubicación compartida (D77): queda como el punto de su dirección, para el mapa y el "Navegar" del repartidor.
    const guardada = await guardarUbicacionDelCliente(env, mensaje.de, mensaje.ubicacion, ahora);
    const enMapa = `https://www.google.com/maps?q=${mensaje.ubicacion.lat},${mensaje.ubicacion.lng}`;
    efectos = {
      respuesta: textos.ubicacionRecibida(),
      // Sin dirección conocida (o con un punto mejor ya guardado) una persona decide a qué dirección corresponde.
      alerta:
        guardada === 'guardado'
          ? undefined
          : aviso(
              'escalamiento',
              guardada === 'sin_direccion'
                ? 'Mandó su ubicación, pero no tiene una dirección anotada: revísala.'
                : 'Mandó su ubicación; su dirección ya tenía un punto, no se cambió.',
            ),
      textoDelCliente: enMapa,
    };
    if (efectos.alerta) efectos.alerta = { ...efectos.alerta, texto: enMapa };
  } else if (mensaje.tipo === 'system') {
    // Aviso de WhatsApp, no del cliente (por ejemplo, que cambió de número): no se le responde; una persona revisa la ficha.
    efectos = {
      respuesta: null,
      alerta: aviso(
        'escalamiento',
        'WhatsApp avisa un cambio en este contacto (por ejemplo, que cambió de número): revisa su chat y agrega el número nuevo a su ficha.',
      ),
      textoDelCliente: '',
    };
  } else if (mensaje.tipo === 'document' || mensaje.tipo === 'image') {
    // Posible comprobante (los bancos chilenos lo mandan como foto o PDF): queda para verlo en el panel (D132).
    const hasta = await guardarParaElPanel(env, mensaje, Math.floor(ahora.getTime() / 1000));
    const queEs = mensaje.tipo === 'image' ? 'una imagen' : 'un archivo';
    // Varias fotos seguidas se contestan una vez (D177): cada respuesta gasta un mensaje. El aviso de cada una queda igual.
    const yaContestada = await yaMandoOtroArchivo(env, mensaje, Math.floor(ahora.getTime() / 1000));
    efectos = {
      respuesta: yaContestada ? null : mensaje.tipo === 'image' ? textos.imagenRecibida() : textos.archivoRecibido(),
      alerta: {
        ...aviso('pago', `Envió ${queEs} (posible comprobante de pago).${dondeVerlo(hasta)}`),
        ...(mensaje.pie && { texto: mensaje.pie }),
        ...(hasta !== null && { comprobanteHasta: hasta }),
      },
      textoDelCliente: mensaje.pie ?? '',
      esComprobante: true,
    };
  } else if (mensaje.tipo === 'unsupported') {
    // Meta lo entregó sin contenido (pasa, por ejemplo, con WhatsApp Web recién abierto): lo más rápido es que lo repita.
    // El aviso queda por si no lo hace (46h, visto el 2026-12-17).
    efectos = {
      respuesta: textos.mensajeSinContenido(),
      alerta: aviso('escalamiento', 'WhatsApp no dejó ver su mensaje: se le pidió escribirlo de nuevo'),
      textoDelCliente: '',
    };
  } else {
    // Lo ve una persona: fuera de su horario se le dice cuándo, como en los textos (regla 10).
    efectos = {
      respuesta: fueraDelHorarioDeAtencion(ahora) ? `${textos.recibidoEscalar()}\n\n${textos.fueraDeHorario()}` : textos.recibidoEscalar(),
      alerta: aviso('escalamiento', `Envió un mensaje de tipo "${mensaje.tipo}"`),
      textoDelCliente: '',
    };
  }
  if (env.observando) efectos = { ...efectos, alerta: avisoAlObservar(efectos.alerta, mensaje.tipo) };
  const aplicado = await aplicarEfectos(env, mensaje, efectos, ahora);
  await responderYAvisar(env, mensaje.de, aplicado, ahora);
  return { resultado: resultadoDe(env, aplicado), intencion: mensaje.tipo };
}

/**
 * Atiende un mensaje con el flujo de pedido. `agrupado` son los textos ya juntos (los reclama el lote); sin él, el
 * mensaje espera por su cuenta a ver si llega otro seguido. `null` = otro mensaje del mismo cliente se llevó el grupo.
 */
export async function atenderConFlujo(
  mensaje: MensajeEntrante,
  env: EntornoAtencion,
  agrupado?: readonly string[] | null,
  ahora: Date = new Date(),
): Promise<ResultadoMensaje> {
  if (mensaje.tipo !== 'text' || !mensaje.texto) return atenderNoTexto(mensaje, env, ahora);
  let textosDelGrupo = agrupado;
  if (textosDelGrupo === undefined) {
    textosDelGrupo = env.DB
      ? await agruparMensaje(
          env.DB,
          { wamid: mensaje.id, telefono: mensaje.de, texto: mensaje.texto },
          { esperaMs: esperaDeAgrupador(env) },
        )
      : [mensaje.texto];
  }
  if (textosDelGrupo === null) return { resultado: 'agrupado' };
  return atenderTextoConFlujo(mensaje, textosDelGrupo, env, ahora);
}

/**
 * Casi nunca limpia: los mensajes pendientes que quedaron huérfanos duran, como mucho, una hora, y la memoria de
 * conversaciones vencida (12 horas) y los últimos pedidos de más de 180 días se borran con su propia probabilidad.
 */
export async function limpiezasDelLote(env: Pick<EntornoAtencion, 'DB'>, azar: () => number = Math.random): Promise<void> {
  if (!env.DB) return;
  if (azar() < 0.02) await limpiarPendientes(env.DB);
  await new MemoriaConversaciones(env.DB, azar).limpiar(Math.floor(Date.now() / 1000));
}

export const FALLA_DEL_TOKEN =
  'El token de WhatsApp venció o no es válido: el bot no puede responder. Genera uno nuevo y cárgalo con "npx wrangler secret put WHATSAPP_TOKEN".';

/**
 * Con el token vencido el aviso general sale una vez por hora, pero no dice a quién no se le respondió. Esto anota a
 * cada cliente afectado (una vez por hora y por cliente, sin notificación) para que, cuando el token esté arreglado, una
 * persona sepa a quién escribirle.
 */
export async function anotarClienteSinRespuesta(env: EntornoAtencion, telefono: string, ahora: Date = new Date()): Promise<void> {
  if (!flujoActivo(env) || !env.DB) return;
  const ahoraSegundos = Math.floor(ahora.getTime() / 1000);
  try {
    await new RepositorioD1(env.DB).guardarAviso(
      {
        tipo: 'error',
        telefono,
        resumen: 'El bot no pudo responderle porque el token de WhatsApp no sirve. Cuando esté arreglado, revisa su chat y escríbele.',
        motivos: [],
      },
      `sin-respuesta:${telefono}:${Math.floor(ahoraSegundos / 3600)}`,
      ahoraSegundos,
    );
  } catch (error) {
    console.error('No se pudo anotar al cliente sin respuesta:', error instanceof Error ? error.message : error);
  }
}

const ultimosAvisos = new Map<string, number>();
const UNA_HORA_MS = 3_600_000;

/** Solo para pruebas. */
export function olvidarFallas(): void {
  ultimosAvisos.clear();
}

/**
 * Falla del sistema (el token de WhatsApp venció, por ejemplo): se guarda como aviso y sale como notificación, pero no
 * más de una vez por hora por tipo de falla, para no llenar el teléfono si cada mensaje falla igual. `telefono` es el del cliente
 * afectado, si lo hay, para que una persona le escriba.
 */
export async function avisarFalla(
  env: EntornoAtencion,
  clave: string,
  resumen: string,
  ahora: Date = new Date(),
  telefono = '',
): Promise<void> {
  const t = ahora.getTime();
  if (t - (ultimosAvisos.get(clave) ?? Number.NEGATIVE_INFINITY) < UNA_HORA_MS) return;
  ultimosAvisos.set(clave, t);
  const alerta: Alerta = { tipo: 'error', telefono, resumen, motivos: [] };
  if (flujoActivo(env) && env.DB) {
    try {
      await new RepositorioD1(env.DB).guardarAviso(alerta, null, Math.floor(t / 1000));
    } catch (error) {
      console.error('No se pudo guardar el aviso de falla:', error instanceof Error ? error.message : error);
    }
  }
  await avisarUrgente(env, alerta, ahora);
}
