/**
 * Worker de Cloudflare que recibe el webhook de WhatsApp.
 *
 *   - GET  /webhook  -> verificación de Meta (hub.challenge).
 *   - POST /webhook  -> valida la firma, responde 200 de inmediato y procesa en segundo plano.
 *   - GET  /salud    -> para el monitoreo (UptimeRobot).
 *   - Con el número compartido con la app WhatsApp Business, el mismo POST trae también los mensajes que una persona
 *     envía desde la app: mientras ella atiende a un cliente, el bot no le responde (relevo.ts).
 *   - Tarea programada (cada 5 minutos) -> el vigía: mensajes que quedaron sin atender y la revisión diaria (vigia.ts).
 *
 * Procesamiento de cada mensaje (solo de los números de `NUMEROS_PERMITIDOS`, o de todos con `TODOS`, D130):
 *   - Con `FLUJO_PEDIDO = "SI"` y D1: el flujo de pedido completo (atencion.ts): ficha del cliente, precio, entrega,
 *     respuesta única, pedido y aviso guardados en D1 para el panel.
 *   - Sin eso: modo prueba. Responde lo que entendió el intérprete, sin tomar pedidos.
 */

import {
  FALLA_DEL_TOKEN,
  anotarClienteSinRespuesta,
  atenderConFlujo,
  avisarFalla,
  avisarUrgente,
  esperaDeAgrupador,
  flujoActivo,
  limpiezasDelLote,
  responderAlCliente,
  type EntornoAtencion,
  type ResultadoMensaje,
} from './atencion';
import { anotarMensaje, esperarGrupo, reclamarGrupo } from './agrupador';
import { calentar } from './calentar';
import { adelantada, juntarConsultas } from './consultas';
import { leerBotActivo } from './configuracion';
import { fechaHoraLocal } from './despacho';
import { cargarDiasSinReparto } from './diasSinReparto';
import { proponerEntrega, type PropuestaEntrega } from './entrega';
import { almacenDe, esMensajeNuevo, liberarMensaje, limpiarAlmacen, marcarAtendidos } from './almacen';
import { igualesTiempoConstante, verificarFirma } from './firma';
import type { Intencion } from './interprete';
import { anotarLatido } from './latido';
import { interpretarConRespaldo } from './llm';
import { estaEnPausa } from './pausa';
import { RepositorioD1 } from './repositorio';
import { avisoDeCambioDeCuenta, extraerCambiosDeCuenta, type CambioDeCuenta } from './cuentaWhatsApp';
import { planillaDe, type RegistroMensaje } from './planilla';
import { anotarEsperaDelCliente, conversacionTomada, necesitaRespuesta, pausaPorPersona, registrarEcos } from './relevo';
import { describirInterpretacion } from './resumen';
import { conSuTelefono, pedirTelefono, recordarUsuario } from './sinTelefono';
import { tareaProgramada } from './vigia';
import {
  ErrorWhatsApp,
  enmascararTelefono,
  ocultarNumerosLargos,
  esErrorDeToken,
  esUsuario,
  extraerEcos,
  extraerEstados,
  extraerMensajes,
  type EcoDePersona,
  type EstadoMensaje,
  type MensajeEntrante,
} from './whatsapp';

export type { ResultadoMensaje } from './atencion';

export interface Env extends EntornoAtencion {
  WHATSAPP_VERIFY_TOKEN: string;
  WHATSAPP_APP_SECRET: string;
  /**
   * A quién atiende el bot. Teléfonos separados por coma (formato 569XXXXXXXX) mientras dura la prueba, o la palabra
   * TODOS (sola) para abrirlo a todos los clientes. Vacío = no responde a nadie: abrirlo nunca es un olvido (D130).
   */
  NUMEROS_PERMITIDOS?: string;
  /**
   * "SI" = modo copiloto (D157): a los números que no están en NUMEROS_PERMITIDOS el bot les lee los mensajes y deja sus
   * pedidos en el panel, sin escribirles nada. Con TODOS no hace nada: a todos se les contesta.
   */
  MODO_COPILOTO?: string;
  /** "NO" apaga el bot (regla 11). */
  BOT_ACTIVO?: string;
  /** "NO" deja de anotar cada lote en las hojas MENSAJES_PROCESADOS y ERRORES: ahorra una llamada a Google por mensaje (D31). */
  REGISTRO_PLANILLA?: string;
  /** Minutos que el bot calla con un cliente después de que una persona le escribe desde la app (por defecto 60; 0 = nunca). */
  PAUSA_POR_PERSONA_MINUTOS?: string;
  /** Si alguien pausó el bot desde el panel (D206). Lo pone `procesarLote`; no es una variable de Cloudflare. */
  enPausa?: Promise<boolean>;
}

/** Subconjunto de ExecutionContext que usamos; facilita las pruebas. */
export interface Contexto {
  waitUntil(promesa: Promise<unknown>): void;
}

/** Lo que Cloudflare entrega en cada disparo de la tarea programada (`[triggers]` en wrangler.toml). */
export interface EventoProgramado {
  /** Milisegundos Unix del momento en que debía correr. */
  scheduledTime: number;
  cron: string;
}

/** Palabra que abre el bot a todos los números (D130). Tiene que ir sola en `NUMEROS_PERMITIDOS`. */
export const ABRIR_A_TODOS = 'TODOS';

/** A quién atiende el bot: a todos, o solo a una lista (que puede estar vacía: a nadie). */
export type Permitidos = { todos: true } | { todos: false; numeros: Set<string> };

/**
 * Lee `NUMEROS_PERMITIDOS`. Solo la palabra TODOS, sola y sin importar mayúsculas, abre el bot a todos; una lista
 * vacía sigue siendo "a nadie". Si TODOS viene mezclada con números (un error al escribirla), no abre: atiende solo a
 * los números escritos, porque ante la duda es mejor no contestarle a un desconocido. `npm run verificar-config` lo avisa.
 */
export function numerosPermitidos(env: Pick<Env, 'NUMEROS_PERMITIDOS'>): Permitidos {
  const partes = (env.NUMEROS_PERMITIDOS ?? '')
    .split(',')
    .map((n) => n.trim())
    .filter(Boolean);
  if (partes.length === 1 && partes[0]?.toUpperCase() === ABRIR_A_TODOS) return { todos: true };
  return {
    todos: false,
    numeros: new Set(partes.filter((n) => n.toUpperCase() !== ABRIR_A_TODOS).map((n) => n.replace(/^\+/, ''))),
  };
}

/** true si el bot debe atender a este teléfono según `NUMEROS_PERMITIDOS`. */
export function estaPermitido(env: Pick<Env, 'NUMEROS_PERMITIDOS'>, telefono: string): boolean {
  const permitidos = numerosPermitidos(env);
  return permitidos.todos || permitidos.numeros.has(telefono);
}

/** true si a este teléfono el bot solo lo lee (modo copiloto, D157). Sin el flujo de pedido no hay nada que anotar. */
export function observa(env: Pick<Env, 'NUMEROS_PERMITIDOS' | 'MODO_COPILOTO' | 'FLUJO_PEDIDO' | 'DB'>, telefono: string): boolean {
  return env.MODO_COPILOTO?.trim().toUpperCase() === 'SI' && flujoActivo(env) && !estaPermitido(env, telefono);
}

/** Al terminar cada vuelta de la tarea programada: la administración avisa si esto deja de pasar (D158). */
async function latir(env: Env, ahora: Date): Promise<void> {
  if (!env.DB) return;
  const permitidos = numerosPermitidos(env);
  const copiloto = env.MODO_COPILOTO?.trim().toUpperCase() === 'SI' && flujoActivo(env);
  await anotarLatido(
    env.DB,
    {
      modo: permitidos.todos ? 'todos' : copiloto ? 'copiloto' : 'lista',
      numeros: permitidos.todos ? null : permitidos.numeros.size,
      encendido: (env.BOT_ACTIVO ?? 'SI').toUpperCase() !== 'NO',
    },
    ahora,
  );
}

/** La fecha es una ayuda: si no se puede calcular (por ejemplo, Google caído), el pedido se atiende igual sin ella. */
async function entregaPropuesta(env: Env, solicitada?: string): Promise<PropuestaEntrega | undefined> {
  try {
    // Igual que el flujo real (atencion.ts): los días marcados sin reparto en el panel (D74) se saltan.
    const ahora = new Date();
    const diasSinReparto = await cargarDiasSinReparto(env.DB, fechaHoraLocal(ahora).fecha);
    return await proponerEntrega(env, ahora, { solicitada, diasSinReparto });
  } catch (error) {
    console.error('No se pudo calcular la entrega:', error instanceof Error ? error.message : error);
    return undefined;
  }
}

/** Si el mensaje no se debe atender (bot apagado o número fuera de la prueba) dice por qué; si se atiende, devuelve null. */
async function motivoParaIgnorar(mensaje: MensajeEntrante, env: Env): Promise<ResultadoMensaje | null> {
  const botApagado = (): ResultadoMensaje => {
    console.log(`Bot apagado; mensaje de ${enmascararTelefono(mensaje.de)} ignorado`);
    return { resultado: 'ignorado_bot_apagado' };
  };
  if ((env.BOT_ACTIVO ?? 'SI').toUpperCase() === 'NO' || (await env.enPausa)) return botApagado();
  if (!estaPermitido(env, mensaje.de) && !observa(env, mensaje.de)) {
    console.log(`Modo prueba: ${enmascararTelefono(mensaje.de)} no está en NUMEROS_PERMITIDOS`);
    return { resultado: 'ignorado_modo_prueba' };
  }
  // Abierto a todos, el modo prueba (contestar lo que entendió el intérprete) no se le muestra a un cliente: sin el
  // flujo de pedido encendido el bot calla (D130). Con una lista de números de prueba sigue igual que antes.
  if (numerosPermitidos(env).todos && !flujoActivo(env)) {
    console.log(`Abierto a todos sin FLUJO_PEDIDO: ${enmascararTelefono(mensaje.de)} no recibe respuesta`);
    return { resultado: 'ignorado_modo_prueba' };
  }
  // También se apaga con NO en la hoja CONFIGURACION; se lee después de filtrar para no gastar Google en números ajenos.
  if ((await leerBotActivo(env)) === false) return botApagado();
  return null;
}

/**
 * Número compartido con la app (relevo.ts): true si una persona le escribió hace poco a este cliente y el bot debe
 * callar. Solo se revisa para los mensajes que el bot iba a atender. Si la base falla, el bot atiende: es mejor
 * responder de más que dejar a alguien sin respuesta.
 */
async function atiendeUnaPersona(mensaje: MensajeEntrante, env: Env, adelanto?: Promise<boolean>): Promise<boolean> {
  if (!env.DB || pausaPorPersona(env) === 0) return false;
  if ((env.BOT_ACTIVO ?? 'SI').toUpperCase() === 'NO' || !estaPermitido(env, mensaje.de)) return false;
  try {
    const ahoraSegundos = Math.floor(Date.now() / 1000);
    const tomada =
      (await (adelanto ?? conversacionTomada(env.DB, mensaje.de, ahoraSegundos))) ||
      // Con el teléfono oculto, lo que la persona escribió desde la app quedó anotado con su usuario (D169).
      (mensaje.arroba !== undefined && mensaje.usuario !== undefined && (await conversacionTomada(env.DB, mensaje.usuario, ahoraSegundos)));
    if (!tomada) return false;
    // Si lo que escribió necesita respuesta, queda anotado: el vigía avisa si la pausa termina y nadie le contestó.
    if (necesitaRespuesta(mensaje)) await anotarEsperaDelCliente(env.DB, mensaje.de, ahoraSegundos);
    console.log(`Una persona atiende a ${enmascararTelefono(mensaje.de)}: el bot no responde`);
    return true;
  } catch (error) {
    console.error(
      'No se pudo revisar si una persona atiende la conversación; el bot atiende:',
      error instanceof Error ? error.message : error,
    );
    return false;
  }
}

/** Si Meta desconecta el número de la API (D116), el bot queda mudo: se avisa como urgente. Nunca lanza errores. */
async function avisarCambiosDeCuenta(cambios: readonly CambioDeCuenta[], env: Env): Promise<void> {
  try {
    const ahora = new Date();
    for (const cambio of cambios) {
      const aviso = avisoDeCambioDeCuenta(cambio);
      console.log(`Cambio en la cuenta de WhatsApp: ${cambio.evento}${cambio.motivo ? ` (${cambio.motivo})` : ''}`);
      if (!aviso || !env.DB) continue;
      const nuevo = await new RepositorioD1(env.DB).guardarAviso(aviso.alerta, aviso.origen, Math.floor(ahora.getTime() / 1000));
      if (nuevo && aviso.urgente) await avisarUrgente(env, aviso.alerta, ahora);
    }
  } catch (error) {
    console.error('No se pudo avisar del cambio en la cuenta de WhatsApp:', error instanceof Error ? error.message : error);
  }
}

/** Anota que una persona escribió desde la app: el bot calla con esos clientes durante la pausa. */
async function anotarRelevo(todos: readonly EcoDePersona[], env: Env): Promise<void> {
  const pausa = pausaPorPersona(env);
  // En modo copiloto la persona siempre está en la conversación: el bot sigue leyendo y no olvida lo que faltaba (D157).
  const ecos = todos.filter((eco) => !observa(env, eco.para));
  if (!env.DB || pausa === 0 || ecos.length === 0) return;
  try {
    const clientes = await registrarEcos(env.DB, ecos, pausa, Math.floor(Date.now() / 1000));
    if (clientes > 0)
      console.log(`Una persona escribió desde la app a ${clientes} cliente(s): el bot no les responde durante ${pausa / 60} minutos`);
  } catch (error) {
    console.error('No se pudo anotar que una persona tomó la conversación:', error instanceof Error ? error.message : error);
  }
}

/**
 * Atiende un mensaje. `agrupado` solo lo usa el flujo de pedido: son los textos que el lote ya juntó para este cliente
 * (`null` = otro mensaje seguido se llevó el grupo; sin valor, el mensaje espera por su cuenta).
 */
export async function procesarMensaje(mensaje: MensajeEntrante, env: Env, agrupado?: readonly string[] | null): Promise<ResultadoMensaje> {
  const ignorado = await motivoParaIgnorar(mensaje, env);
  if (ignorado) return ignorado;
  if (flujoActivo(env)) return atenderConFlujo(mensaje, observa(env, mensaje.de) ? { ...env, observando: true } : env, agrupado);

  // Modo prueba: responde lo que entendió el intérprete (reglas y, si no alcanzan, la IA de respaldo).
  const entendido = mensaje.tipo === 'text' && mensaje.texto ? await interpretarConRespaldo(mensaje.texto, env) : null;
  const interpretacion = entendido?.interpretacion ?? null;
  const entrega = interpretacion?.intencion === 'pedido' ? await entregaPropuesta(env, interpretacion.fecha_texto) : undefined;
  const respuesta = interpretacion
    ? describirInterpretacion(interpretacion, entendido?.conIa, entrega)
    : `Recibí un mensaje de tipo "${mensaje.tipo}".`;
  await responderAlCliente(env, mensaje.de, respuesta);
  return { resultado: 'respondido', intencion: interpretacion?.intencion as Intencion | undefined };
}

/**
 * Clientes con nombre de usuario (D169): averigua de quién es un mensaje que llegó sin teléfono. Devuelve el mensaje listo
 * para atenderse, o el resultado si no se puede seguir (no se sabe quién es y se le pidió el número, o no corresponde
 * atenderlo). Los demás mensajes pasan sin consultar nada.
 */
async function identificar(mensaje: MensajeEntrante, env: Env): Promise<MensajeEntrante | ResultadoMensaje> {
  const ahora = new Date();
  const atendible = (telefono: string) => estaPermitido(env, telefono) || observa(env, telefono);
  // Compartir el número con el botón siempre pasa por aquí, aunque el aviso ya lo traiga: hay que atender lo que escribió.
  if (!esUsuario(mensaje.de) && !mensaje.contacto?.propio) {
    if (mensaje.arroba && mensaje.usuario && env.DB && atendible(mensaje.de))
      await recordarUsuario(env.DB, mensaje.usuario, mensaje.de, Math.floor(ahora.getTime() / 1000));
    return mensaje;
  }
  if (!env.DB || !flujoActivo(env)) return { resultado: 'ignorado_modo_prueba' };
  // Con la lista de prueba, un número que no está en ella no deja rastro en la base, aunque lo comparta.
  if (mensaje.contacto?.propio && !atendible(mensaje.contacto.telefono)) return { resultado: 'ignorado_modo_prueba' };
  const conocido = await conSuTelefono(mensaje, env.DB, ahora);
  if (conocido) return conocido;
  const ignorado = await motivoParaIgnorar(mensaje, env);
  if (ignorado) return ignorado;
  await pedirTelefono(mensaje, { ...env, DB: env.DB, ...(observa(env, mensaje.de) && { observando: true }) }, ahora);
  return { resultado: 'sin_telefono' };
}

async function procesarLote(mensajes: MensajeEntrante[], entorno: Env): Promise<void> {
  // Las consultas que se piden a la vez van en un solo viaje a la base, y lo que se anota después de responder se espera
  // junto con la marca de "atendido" (D206).
  const porCerrar: Promise<unknown>[] = [];
  const baseJunta = entorno.DB && juntarConsultas(entorno.DB);
  const env: Env = {
    ...entorno,
    ...(baseJunta && { DB: baseJunta, enPausa: estaEnPausa(baseJunta) }),
    alCerrar: (escritura) => porCerrar.push(escritura),
  };
  const almacen = almacenDe(env);
  const registros: RegistroMensaje[] = [];
  const base = (m: MensajeEntrante) => ({ wamid: m.id, telefonoEnmascarado: enmascararTelefono(m.de), tipo: m.tipo });

  // 1. Sin repetidos: Meta reintenta si tarda, y el mismo mensaje no se atiende dos veces. Y con su teléfono: si lo tiene
  //    oculto, se busca o se le pide (D169).
  const nuevos: MensajeEntrante[] = [];
  const tomadas = new Map<string, Promise<boolean>>();
  for (const mensaje of mensajes) {
    // Con el teléfono a la vista ya se sabe a quién mirar: si una persona lo atiende se pregunta en el mismo viaje.
    if (env.DB && !esUsuario(mensaje.de) && pausaPorPersona(env) > 0 && estaPermitido(env, mensaje.de))
      tomadas.set(mensaje.de, adelantada(conversacionTomada(env.DB, mensaje.de, Math.floor(Date.now() / 1000))));
    if (almacen && !(await esMensajeNuevo(almacen, mensaje.id, undefined, mensaje.de))) {
      console.log(`Mensaje repetido ignorado (${mensaje.id})`);
      continue;
    }
    try {
      const identificado = await identificar(mensaje, env);
      if ('id' in identificado) {
        nuevos.push(identificado);
        continue;
      }
      registros.push({ ...base(mensaje), ...identificado });
      if (almacen) await marcarAtendidos(almacen, [mensaje.id]);
    } catch (error) {
      const detalle = ocultarNumerosLargos(error instanceof Error ? error.message : String(error));
      console.error(`Error con un cliente sin teléfono a la vista (${mensaje.id}):`, detalle);
      await avisarFalla(
        env,
        esErrorDeToken(error) ? 'token-whatsapp' : 'sin-telefono',
        esErrorDeToken(error)
          ? FALLA_DEL_TOKEN
          : `Escribió ${mensaje.arroba ? `@${mensaje.arroba}` : 'un cliente'} con su teléfono oculto y el bot no pudo responderle. Búscalo en WhatsApp.`,
      );
      registros.push({ ...base(mensaje), resultado: 'error', error: detalle });
    }
  }

  // 1b. Número compartido con la app: si una persona está atendiendo a este cliente, el bot no participa.
  const conPersona = new Set<string>();
  for (const mensaje of nuevos) {
    if (await atiendeUnaPersona(mensaje, env, tomadas.get(mensaje.de))) conPersona.add(mensaje.id);
  }

  // 2. Con el flujo de pedido, los textos de este aviso se anotan todos primero y se espera UNA sola vez a que lleguen
  //    más mensajes seguidos del mismo cliente (D27): así "2 bidones" y "de 20" reciben una sola respuesta.
  const anotados = new Map<string, number>();
  if (flujoActivo(env) && env.DB) {
    for (const mensaje of nuevos) {
      if (conPersona.has(mensaje.id) || mensaje.tipo !== 'text' || !mensaje.texto || (await motivoParaIgnorar(mensaje, env))) continue;
      try {
        const id = await anotarMensaje(env.DB, { wamid: mensaje.id, telefono: mensaje.de, texto: mensaje.texto });
        if (id !== null) anotados.set(mensaje.id, id);
      } catch (error) {
        console.error('No se pudo anotar el mensaje para agruparlo; se atiende solo:', error instanceof Error ? error.message : error);
      }
    }
    if (anotados.size > 0) await esperarGrupo(esperaDeAgrupador(env));
  }

  // 3. Cada mensaje.
  for (const mensaje of nuevos) {
    if (conPersona.has(mensaje.id)) {
      registros.push({ ...base(mensaje), resultado: 'ignorado_atiende_persona' });
      if (almacen) await marcarAtendidos(almacen, [mensaje.id]);
      continue;
    }
    try {
      let agrupado: readonly string[] | null | undefined;
      const id = anotados.get(mensaje.id);
      if (id !== undefined && env.DB) {
        try {
          agrupado = await reclamarGrupo(env.DB, { wamid: mensaje.id, telefono: mensaje.de, texto: mensaje.texto ?? '' }, id);
        } catch (error) {
          console.error('No se pudo reclamar el grupo de mensajes; se atiende solo:', error instanceof Error ? error.message : error);
          agrupado = [mensaje.texto ?? ''];
        }
      }
      registros.push({ ...base(mensaje), ...(await procesarMensaje(mensaje, env, agrupado)) });
      // Terminó (respondido, ignorado o agrupado con otro): el vigía ya no tiene que avisar por este mensaje.
      await Promise.all([almacen && marcarAtendidos(almacen, [mensaje.id]), ...porCerrar.splice(0)]);
    } catch (error) {
      await Promise.all(porCerrar.splice(0));
      // Si falló, se suelta el mensaje para que un reintento de Meta sí lo procese.
      if (almacen) await liberarMensaje(almacen, mensaje.id);
      const detalle = error instanceof Error ? error.message : String(error);
      if (esErrorDeToken(error)) {
        console.error(
          'TOKEN DE WHATSAPP VENCIDO O INVÁLIDO: genera uno nuevo en API Setup y cárgalo con "npx wrangler secret put WHATSAPP_TOKEN".',
        );
        await avisarFalla(env, 'token-whatsapp', FALLA_DEL_TOKEN);
        await anotarClienteSinRespuesta(env, mensaje.de);
      } else {
        // Sin este aviso, un cliente a quien no se le pudo responder solo quedaría en el log y en la hoja ERRORES.
        const queFallo =
          error instanceof ErrorWhatsApp ? 'No se pudo responder al cliente por WhatsApp' : 'Falló la atención de un mensaje';
        await avisarFalla(
          env,
          `atencion-${mensaje.de}`,
          `${queFallo}: ${detalle.slice(0, 200)}. Revisa su pedido y escríbele desde la app.`,
          new Date(),
          mensaje.de,
        );
      }
      // Meta a veces repite el teléfono del cliente en su error: en el registro y en la hoja va enmascarado.
      const detalleSinNumeros = ocultarNumerosLargos(detalle);
      console.error(`Error procesando ${mensaje.id}:`, detalleSinNumeros);
      registros.push({ ...base(mensaje), resultado: 'error', error: detalleSinNumeros });
    }
  }
  await Promise.all(porCerrar.splice(0));
  await guardarEnPlanilla(env, registros);
  if (almacen) await limpiarAlmacen(almacen);
  await limpiezasDelLote(env);
}

/** La planilla es una vista para la operadora: si Google falla, solo se anota en el log. */
async function guardarEnPlanilla(env: Env, registros: readonly RegistroMensaje[]): Promise<void> {
  if ((env.REGISTRO_PLANILLA ?? 'SI').trim().toUpperCase() === 'NO') return;
  const planilla = planillaDe(env);
  if (!planilla || registros.length === 0) return;
  try {
    await planilla.guardar(registros);
  } catch (error) {
    console.error('No se pudo registrar en la planilla:', error instanceof Error ? error.message : error);
  }
}

/** Solo deja registro de los envíos que fallaron; enviado, entregado y leído no necesitan acción. */
export function registrarEstados(estados: EstadoMensaje[]): void {
  for (const estado of estados) {
    if (estado.estado !== 'failed') continue;
    console.error(
      `Entrega fallida a ${enmascararTelefono(estado.para)}: código ${estado.codigoError ?? '?'} ${estado.tituloError ?? ''}`.trim(),
    );
  }
}

function verificarSuscripcion(url: URL, env: Env): Response {
  const modo = url.searchParams.get('hub.mode');
  const token = url.searchParams.get('hub.verify_token');
  const desafio = url.searchParams.get('hub.challenge');
  if (modo === 'subscribe' && token && igualesTiempoConstante(token, env.WHATSAPP_VERIFY_TOKEN ?? '') && desafio) {
    return new Response(desafio, { status: 200 });
  }
  return new Response('Forbidden', { status: 403 });
}

/** Una consulta mínima a D1 (no lee filas). Sin base conectada no hay nada que revisar. */
async function baseResponde(env: Env): Promise<boolean> {
  if (!env.DB) return true;
  try {
    await env.DB.prepare('SELECT 1').bind().run();
    return true;
  } catch (falla) {
    console.error('Salud: la base no responde:', falla instanceof Error ? falla.message : falla);
    return false;
  }
}

/** Los webhooks de Meta pesan pocos KB; un tope generoso corta el tráfico basura. */
const MAX_CUERPO_BYTES = 256 * 1024;

// Al cargar el programa, no en cada mensaje (D202): compila las reglas dentro del límite de arranque.
calentar();

export default {
  async fetch(request: Request, env: Env, ctx: Contexto): Promise<Response> {
    const url = new URL(request.url);

    // HEAD también: los monitores gratuitos (UptimeRobot) suelen consultar con HEAD. Revisa que la base responda
    // (D84): sin ella el bot no anota pedidos. No dice qué falló, solo "error".
    if (url.pathname === '/salud' && (request.method === 'GET' || request.method === 'HEAD')) {
      const sano = await baseResponde(env);
      return new Response(request.method === 'HEAD' ? null : sano ? 'ok' : 'error', { status: sano ? 200 : 503 });
    }

    if (url.pathname !== '/webhook') {
      return new Response('Not found', { status: 404 });
    }

    if (request.method === 'GET') {
      return verificarSuscripcion(url, env);
    }

    if (request.method === 'POST') {
      // Descartar lo evidentemente inválido antes de gastar CPU leyendo el cuerpo y calculando el HMAC.
      if (!request.headers.get('x-hub-signature-256')) {
        return new Response('Invalid signature', { status: 401 });
      }
      if (Number(request.headers.get('content-length') ?? 0) > MAX_CUERPO_BYTES) {
        return new Response('Payload too large', { status: 413 });
      }
      const cuerpo = await request.text();
      if (cuerpo.length > MAX_CUERPO_BYTES) {
        return new Response('Payload too large', { status: 413 });
      }
      const firmaValida = await verificarFirma(cuerpo, request.headers.get('x-hub-signature-256'), env.WHATSAPP_APP_SECRET);
      if (!firmaValida) {
        return new Response('Invalid signature', { status: 401 });
      }
      let payload: unknown;
      try {
        payload = JSON.parse(cuerpo);
      } catch {
        return new Response('Bad request', { status: 400 });
      }
      // Responder rápido: Meta reintenta si no recibe 200 a tiempo, y eso genera duplicados.
      try {
        registrarEstados(extraerEstados(payload));
      } catch (error) {
        // Un aviso de estado raro nunca debe romper el 200 a Meta.
        console.error('No se pudieron registrar los estados:', error instanceof Error ? error.message : error);
      }
      try {
        const ecos = extraerEcos(payload);
        if (ecos.length > 0) ctx.waitUntil(anotarRelevo(ecos, env));
      } catch (error) {
        console.error('No se pudieron leer los ecos:', error instanceof Error ? error.message : error);
      }
      try {
        const avisos = extraerCambiosDeCuenta(payload);
        if (avisos.length > 0) ctx.waitUntil(avisarCambiosDeCuenta(avisos, env));
      } catch (error) {
        console.error('No se pudieron leer los cambios de la cuenta:', error instanceof Error ? error.message : error);
      }
      let mensajes: MensajeEntrante[] = [];
      try {
        mensajes = extraerMensajes(payload);
      } catch (error) {
        // Firmado por Meta pero con una forma que no se entiende: se responde 200 igual, o Meta lo reintentaría en bucle.
        console.error('No se pudieron leer los mensajes del aviso:', error instanceof Error ? error.message : error);
      }
      if (mensajes.length > 0) ctx.waitUntil(procesarLote(mensajes, env));
      return new Response('OK', { status: 200 });
    }

    return new Response('Method not allowed', { status: 405 });
  },

  /** Tarea programada: corre aparte de los mensajes, así que nunca le quita tiempo a la respuesta de un cliente. */
  async scheduled(evento: EventoProgramado, env: Env, ctx: Contexto): Promise<void> {
    const ahora = new Date(evento.scheduledTime);
    ctx.waitUntil(tareaProgramada(env, ahora).then(() => latir(env, ahora)));
  },
};
