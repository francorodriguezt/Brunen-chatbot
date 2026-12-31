/**
 * API del panel (D32): lo que la pantalla pide y manda. Todo pasa por `RepositorioD1`, que ya impone las reglas del
 * negocio (no confirmar sin precio, no saltar de estado, historial de quién hizo qué).
 *
 * Además de la bandeja (pedidos y avisos): el reparto del día con sus textos para copiar y su archivo CSV, anotar un
 * pedido a mano, buscar, y reconocer a un cliente por su teléfono.
 *
 * Seguridad de las escrituras (POST): solo con `Content-Type: application/json`, con la cabecera `X-Panel: 1` y, si el
 * navegador manda `Origin`, desde el mismo sitio. Un formulario o un script de otra página no puede cumplir esas
 * condiciones sin permiso (no se habilita CORS), así que no puede mover pedidos con la sesión de la operadora.
 */

import { cierreDelDia } from '../caja';
import type { BaseDatos } from '../almacen';
import { MENSAJES_GRATIS_AL_MES, MENSAJES_PARA_AVISAR, mensajesDelMes, mesDe } from '../mensajesSalientes';
import { desdeParaEstadisticas, resumirEntregas } from '../estadisticas';
import { ENCABEZADO_PEDIDOS, filaDePedido, type RepositorioRespaldo } from '../respaldo';

/** Pedidos por página en la descarga del respaldo. */
const PAGINA_DE_RESPALDO = 300;
import { MOTIVOS_NO_ENTREGA, type RepositorioEntregas } from '../entregas';
import { COMUNAS_ATENDIDAS } from '../comunas';
import { calcularFechaEntrega, fechaHoraLocal } from '../despacho';
import {
  armarReparto,
  cambiosDesdeLaPublicacion,
  csvDeReparto,
  mensajeDeParada,
  nombrarCambios,
  textoDeReparto,
  tsvDeReparto,
  type RepartoDelDia,
} from '../reparto';
import {
  ESTADOS_DE_PEDIDO,
  OPCIONES_DE_PEDIDO,
  type CambiosDePedido,
  type DatosDePago,
  type EstadoDePedido,
  type ErrorDeRepositorio,
  type LineaEditable,
  type PedidoManual,
  type RepositorioD1,
} from '../repositorio';
import type { RepositorioClientes } from '../fichas';
import type { RepositorioCobros } from '../cobros';
import {
  cargarDiasCerrados,
  feriadosCopiados,
  fechaValida as fechaValidaSinReparto,
  limpiarMotivo,
  motivoSinReparto,
  type RepositorioDiasSinReparto,
} from '../diasSinReparto';
import { textoDelResumen } from '../resumenDelDia';
import { leerPedidoPegado } from '../pegado';
import { POSICION_EN_VIVO_S, estimarElDia, type RepositorioSeguimiento } from '../seguimiento';
import { datosDeTransferenciaCopiados } from '../configuracion';
import { cargaInicialEnPalabras, preciosFijosDelCliente, TABLA_PRECIOS, type TipoBidon } from '../precios';
import { condicionesDePrecio } from '../clientes';
import { MAX_SOBRANTES, aBidones, cuantosSacar, deberianQuedar, type Bidones, type RepositorioSobrantes } from '../sobrantes';
import { normalizarTelefono } from '../whatsapp';

export interface ContextoApi {
  repositorio: RepositorioD1;
  /** Correo de quien está conectado: queda en el historial de cada cambio. */
  correo: string;
  ahoraSegundos: number;
  /** Fichas de clientes (D53): si viene, un cambio de dirección queda también en el historial del cliente. */
  clientes?: RepositorioClientes;
  /** Cobros (D107): si viene, marcar "pagado" o "pendiente" a mano en el editor deja sus pagos al día. */
  cobros?: RepositorioCobros;
  /** Lo que anota el repartidor (fase D, D61): si viene, el reparto lo muestra para seguir el avance. */
  entregas?: RepositorioEntregas;
  /** Respaldo de la base (D66): la descarga en Excel y el estado de la copia en Google Sheets. */
  respaldo?: RepositorioRespaldo;
  /** Días sin reparto (D74): los marca una persona y el bot los salta. */
  dias?: RepositorioDiasSinReparto;
  /** Bidones llenos que quedan en el furgón al terminar el día (D160). */
  sobrantes?: RepositorioSobrantes;
  /** Seguimiento del repartidor (fase E, D80): su última señal y la hora de llegada a cada parada de hoy. */
  seguimiento?: RepositorioSeguimiento;
  /** Base para leer el contador de mensajes salientes del mes (D113). */
  baseDeMensajes?: BaseDatos;
}

const MAX_CUERPO_BYTES = 20_000;

const GRUPOS: Readonly<Record<string, readonly EstadoDePedido[] | undefined>> = {
  por_confirmar: ['Pendiente_Confirmacion', 'Fuera_de_zona'],
  confirmados: ['Confirmado', 'En_Ruta'],
  cerrados: ['Entregado', 'Cancelado'],
  // Confirmados de un día que ya pasó (D165): no se pudo entregar o el repartidor no lo marcó.
  atrasados: ['Confirmado', 'En_Ruta'],
  todos: undefined,
};

/**
 * "Cerrados" y "Todos" sin un día elegido muestran solo lo cambiado en estos días (D135): con años de historial la
 * lista no crece sin fin y la consulta usa un índice. Lo más viejo se ve eligiendo el día o con el buscador.
 */
export const DIAS_RECIENTES = 30;
const GRUPOS_ACOTADOS = new Set(['cerrados', 'todos']);

const MENSAJES_DE_ERROR: Readonly<Record<ErrorDeRepositorio, { estado: number; mensaje: string }>> = {
  no_existe: { estado: 404, mensaje: 'Ese pedido ya no existe.' },
  transicion_invalida: { estado: 409, mensaje: 'Ese cambio de estado no es posible desde el estado actual del pedido.' },
  falta_precio: { estado: 422, mensaje: 'Falta el precio de alguna línea: complétalo con "Cambiar" antes de confirmar.' },
  conflicto: { estado: 409, mensaje: 'Otra persona cambió este pedido hace un momento. Se recargó con lo último.' },
  fecha_invalida: { estado: 422, mensaje: 'La fecha no es válida.' },
  datos_invalidos: { estado: 422, mensaje: 'Revisa las cantidades y los precios.' },
  pedido_cerrado: { estado: 409, mensaje: 'Un pedido entregado o cancelado ya no se puede editar.' },
};

export function json(datos: unknown, estado = 200): Response {
  return new Response(JSON.stringify(datos), {
    status: estado,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
  });
}

export const error = (estado: number, mensaje: string): Response => json({ error: mensaje }, estado);

/** `tipo`: lo que se espera en el cuerpo. Casi todo es JSON; la foto de una entrega es un JPEG (D199). */
export function esperadoComoEscritura(request: Request, url: URL, tipo = 'application/json'): Response | null {
  if (!(request.headers.get('content-type') ?? '').toLowerCase().startsWith(tipo) || request.headers.get('x-panel') !== '1') {
    return error(400, 'Solicitud no válida.');
  }
  const origen = request.headers.get('origin');
  if (origen !== null && origen !== url.origin) return error(403, 'Solicitud no permitida desde otro sitio.');
  return null;
}

export async function leerCuerpo(request: Request): Promise<Record<string, unknown> | null> {
  const texto = await request.text();
  if (texto.length > MAX_CUERPO_BYTES) return null;
  try {
    const valor = JSON.parse(texto) as unknown;
    return typeof valor === 'object' && valor !== null && !Array.isArray(valor) ? (valor as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const esTexto = (valor: unknown): valor is string => typeof valor === 'string';
const esFecha = (valor: string | null): valor is string => valor !== null && /^\d{4}-\d{2}-\d{2}$/.test(valor);

/**
 * La versión del pedido que la pantalla mostraba (`actualizadoEn`). Si viene, el repositorio rechaza el cambio cuando
 * alguien lo modificó después. `undefined` = la pantalla no la mandó; `null` = vino, pero no es un número entero.
 */
function versionVista(cuerpo: Record<string, unknown>): number | undefined | null {
  if (!('actualizadoEn' in cuerpo)) return undefined;
  return Number.isInteger(cuerpo.actualizadoEn) ? (cuerpo.actualizadoEn as number) : null;
}

/**
 * Lo que manda el formulario "Nuevo pedido". Devuelve null si algún dato no es del tipo esperado y 'telefono' si el
 * teléfono no se entiende; las reglas del negocio (cantidades, fecha real) las revisa el repositorio.
 */
function aPedidoManual(cuerpo: Record<string, unknown>): PedidoManual | 'telefono' | null {
  const textos: Record<'telefono' | 'nombre' | 'comuna' | 'direccion' | 'notasRepartidor', string> = {
    telefono: '',
    nombre: '',
    comuna: '',
    direccion: '',
    notasRepartidor: '',
  };
  for (const campo of Object.keys(textos) as Array<keyof typeof textos>) {
    if (cuerpo[campo] === undefined) continue;
    if (!esTexto(cuerpo[campo])) return null;
    textos[campo] = cuerpo[campo];
  }
  const envases = cuerpo.envasesARetirar ?? 0;
  const confirmar = cuerpo.confirmar ?? false;
  if (!esTexto(cuerpo.fecha) || !Array.isArray(cuerpo.lineas) || typeof envases !== 'number' || typeof confirmar !== 'boolean') return null;

  let telefono = '';
  if (textos.telefono.trim() !== '') {
    const normalizado = normalizarTelefono(textos.telefono);
    if (!normalizado) return 'telefono';
    telefono = normalizado;
  }
  const pago = aDatosDePago(cuerpo);
  if (!pago) return null;
  return {
    ...textos,
    ...pago,
    telefono,
    fecha: cuerpo.fecha,
    lineas: cuerpo.lineas as LineaEditable[],
    envasesARetirar: envases,
    confirmar,
  };
}

/** Los datos de pago y documento que vengan en el cuerpo. Su valor lo valida el repositorio; aquí solo el tipo. */
function aDatosDePago(cuerpo: Record<string, unknown>): DatosDePago | null {
  const datos: Record<string, string> = {};
  for (const campo of ['formaPago', 'estadoPago', 'documento', 'numeroDocumento', 'tipoCliente'] as const) {
    if (!(campo in cuerpo)) continue;
    if (!esTexto(cuerpo[campo])) return null;
    datos[campo] = cuerpo[campo];
  }
  return datos as DatosDePago;
}

/** Convierte lo que manda la pantalla en cambios del repositorio. Lo que no viene, no se toca. */
function aCambios(cuerpo: Record<string, unknown>): CambiosDePedido | null {
  const pago = aDatosDePago(cuerpo);
  if (!pago) return null;
  const cambios: CambiosDePedido = { ...pago };
  if ('fechaConfirmada' in cuerpo) {
    if (cuerpo.fechaConfirmada !== null && !esTexto(cuerpo.fechaConfirmada)) return null;
    cambios.fechaConfirmada = cuerpo.fechaConfirmada as string | null;
  }
  for (const campo of ['comuna', 'direccion', 'notasRepartidor'] as const) {
    if (campo in cuerpo) {
      if (!esTexto(cuerpo[campo])) return null;
      cambios[campo] = cuerpo[campo];
    }
  }
  if ('envasesARetirar' in cuerpo) {
    if (typeof cuerpo.envasesARetirar !== 'number') return null;
    cambios.envasesARetirar = cuerpo.envasesARetirar;
  }
  if ('lineas' in cuerpo) {
    if (!Array.isArray(cuerpo.lineas)) return null;
    cambios.lineas = cuerpo.lineas as LineaEditable[];
  }
  return cambios;
}

function respuestaDeRepositorio<T>(resultado: { ok: true; valor: T } | { ok: false; error: ErrorDeRepositorio }, clave: string): Response {
  if (resultado.ok) return json({ [clave]: resultado.valor });
  const { estado, mensaje } = MENSAJES_DE_ERROR[resultado.error];
  return error(estado, mensaje);
}

/**
 * Solo para hoy (D80): dónde se vio al repartidor por última vez y a qué hora llegaría a cada parada que falta (con la
 * ruta publicada). Es una ayuda: si falla, el reparto se muestra igual, sin esto.
 */
async function seguimientoDelDia(ctx: ContextoApi, fecha: string) {
  if (!ctx.seguimiento || fecha !== fechaHoraLocal(new Date(ctx.ahoraSegundos * 1000)).fecha) return null;
  try {
    const e = await estimarElDia(ctx.seguimiento.db, fecha, ctx.ahoraSegundos);
    const r = e.repartidor;
    return {
      repartidor: r
        ? {
            nombre: r.nombre,
            lat: r.lat,
            lng: r.lng,
            precisionM: r.precisionM,
            en: r.en,
            enVivo: r.jornadaAbierta && ctx.ahoraSegundos - r.en <= POSICION_EN_VIVO_S,
          }
        : null,
      siguiente: e.siguiente,
      enCurso: e.enCurso,
      horas: Object.fromEntries([...e.llegadas].map(([id, v]) => [id, { desde: v.desde, hasta: v.hasta }])),
    };
  } catch (falla) {
    console.error('No se pudo estimar el reparto de hoy:', falla instanceof Error ? falla.message : falla);
    return null;
  }
}

/**
 * El furgón y los sobrantes (D160): lo que quedó del reparto anterior, cuántos sacar hoy y lo que se anotó al terminar.
 * Es una ayuda: si falla (o falta la migración 0028), el reparto se muestra igual, sin esta parte.
 */
async function furgonDelDia(ctx: ContextoApi, reparto: RepartoDelDia) {
  if (!ctx.sobrantes) return null;
  try {
    const [anterior, delDia] = await Promise.all([ctx.sobrantes.anteriorA(reparto.fecha), ctx.sobrantes.deDia(reparto.fecha)]);
    const entregados: Bidones = { '20L': 0, '12L': 0, '10L': 0 };
    for (const parada of reparto.paradas) {
      if (parada.estado !== 'Entregado') continue;
      for (const tipo of Object.keys(entregados) as TipoBidon[]) entregados[tipo] += parada.bidones[tipo];
    }
    const habia = anterior?.bidones ?? null;
    return {
      anterior,
      delDia,
      sacar: habia ? cuantosSacar(reparto.carga, habia) : null,
      deberian: deberianQuedar(reparto.carga, habia, entregados),
    };
  } catch (falla) {
    console.error('No se pudieron leer los sobrantes:', falla instanceof Error ? falla.message : falla);
    return null;
  }
}

export async function manejarApi(request: Request, url: URL, ctx: ContextoApi): Promise<Response> {
  const { repositorio, correo, ahoraSegundos } = ctx;
  const ruta = url.pathname;
  const metodo = request.method;

  try {
    if (ruta === '/api/estado' && metodo === 'GET') {
      return json({ correo, ahora: ahoraSegundos, resumen: await repositorio.resumen() });
    }

    if (ruta === '/api/opciones' && metodo === 'GET') {
      // La fecha sugerida aplica el corte de las 9:00 y salta los domingos, los días marcados sin reparto (D74) y los feriados
      // de la copia que deja el bot (D166): el panel no tiene acceso a Google.
      // Lecturas que nunca lanzan: si la tabla falla (o falta la migración 0014), el panel carga igual, sin días cerrados.
      const hoy = fechaHoraLocal(new Date(ahoraSegundos * 1000)).fecha;
      const [proximos, feriados, transferencia] = await Promise.all([
        cargarDiasCerrados(ctx.dias?.db, hoy),
        feriadosCopiados(ctx.dias?.db),
        datosDeTransferenciaCopiados(ctx.dias?.db),
      ]);
      const cerrados = new Set(proximos.keys());
      const sugerida = calcularFechaEntrega(new Date(ahoraSegundos * 1000), { feriados: cerrados });
      // `precios`: la lista por tramos para sugerir el precio de un pedido (D71). La persona lo acepta o lo cambia.
      // `diasSinReparto`: para avisar al elegir uno de esos días al anotar o cambiar un pedido (D101).
      return json({
        comunas: COMUNAS_ATENDIDAS,
        fechaSugerida: sugerida.fecha,
        precios: TABLA_PRECIOS,
        diasSinReparto: Object.fromEntries(proximos),
        feriados: feriados.fechas.filter((f) => f >= hoy),
        // Para los mensajes listos (D183).
        transferencia,
        cargaInicial: cargaInicialEnPalabras(),
        ...OPCIONES_DE_PEDIDO,
      });
    }

    // Respaldo (D66): todos los pedidos por páginas, para que la pantalla arme el Excel (así ninguna solicitud se pasa
    // del tiempo de CPU del plan gratis), y cómo va la copia en Google Sheets.
    if (ruta === '/api/respaldo' && metodo === 'GET') {
      const despues = url.searchParams.get('despues') ?? '';
      if (despues.length > 20) return error(400, 'Solicitud no válida.');
      const ahora = ahoraSegundos;
      if (!ctx.respaldo) return error(503, 'El respaldo no está disponible.');
      const filas = await ctx.respaldo.pagina(despues, PAGINA_DE_RESPALDO);
      return json({
        encabezado: ENCABEZADO_PEDIDOS,
        filas: filas.map((p) => filaDePedido(p, ahora)),
        siguiente: filas.length === PAGINA_DE_RESPALDO ? String(filas[filas.length - 1]?.id ?? '') : null,
      });
    }
    if (ruta === '/api/respaldo/estado' && metodo === 'GET') {
      if (!ctx.respaldo) return error(503, 'El respaldo no está disponible.');
      return json({ hojas: await ctx.respaldo.estado() });
    }

    // Bidones entregados por día, semana y mes, y vacíos por retirar (D65): lo que el dueño pidió ver.
    if (ruta === '/api/estadisticas' && metodo === 'GET') {
      const hasta = url.searchParams.get('hasta') ?? fechaHoraLocal(new Date(ahoraSegundos * 1000)).fecha;
      if (!esFecha(hasta) || Number.isNaN(Date.parse(`${hasta}T00:00:00Z`))) return error(400, 'Fecha no válida.');
      const estadisticas = resumirEntregas(await repositorio.entregadosEntre(desdeParaEstadisticas(hasta), hasta), hasta);
      // Los vacíos que faltan salen de las fichas (D108): bajan solos cuando el cliente los devuelve.
      const deudores = ctx.clientes ? await ctx.clientes.conVaciosPendientes() : null;
      if (deudores) estadisticas.vacios = deudores;
      // Mensajes de WhatsApp que envió el bot este mes, contra los 1.000 gratis (D113).
      const mensajes = ctx.baseDeMensajes
        ? {
            mes: mesDe(ahoraSegundos),
            enviados: await mensajesDelMes(ctx.baseDeMensajes, ahoraSegundos),
            gratis: MENSAJES_GRATIS_AL_MES,
            aviso: MENSAJES_PARA_AVISAR,
          }
        : undefined;
      return json({ ...estadisticas, ...(mensajes && { mensajes }) });
    }

    if ((ruta === '/api/reparto' || ruta === '/api/reparto.csv') && metodo === 'GET') {
      const fecha = url.searchParams.get('fecha');
      if (!esFecha(fecha) || Number.isNaN(Date.parse(`${fecha}T00:00:00Z`))) return error(400, 'Fecha no válida.');
      const pedidos = await repositorio.pedidosDelDia(fecha);
      const viajes = await repositorio.viajesPublicados(fecha);
      const reparto = armarReparto(pedidos, fecha, viajes);
      if (ruta === '/api/reparto') {
        // D102: lo que cambió desde que se publicó la ruta, para recordar volver a publicarla.
        const cambiosSinPublicar = await nombrarCambios(repositorio, cambiosDesdeLaPublicacion(reparto, viajes)).catch(() => null);
        const delDia = ctx.entregas ? await ctx.entregas.deDia(fecha) : new Map();
        // El cierre del día (D64): efectivo, vacíos y paradas, con lo que marcó el repartidor.
        const caja = cierreDelDia(reparto, pedidos, delDia);
        // Un mensaje por parada, como los que hoy se escriben a mano para el repartidor (D64).
        const mensajes = Object.fromEntries(reparto.paradas.map((p) => [p.idPedido, mensajeDeParada(p)]));
        // Si ese día se marcó sin reparto (D74), el panel lo dice arriba de la lista: los pedidos que tenga hay que moverlos.
        const sinReparto = await motivoSinReparto(ctx.dias?.db, fecha);
        const seguimiento = await seguimientoDelDia(ctx, fecha);
        const furgon = await furgonDelDia(ctx, reparto);
        return json({
          reparto,
          texto: textoDeReparto(reparto, furgon?.sacar ?? null),
          tsv: tsvDeReparto(reparto),
          entregas: Object.fromEntries(delDia),
          motivos: MOTIVOS_NO_ENTREGA,
          caja,
          mensajes,
          sinReparto,
          seguimiento,
          furgon,
          publicacion: await repositorio.publicacionDe(fecha),
          cambiosSinPublicar,
        });
      }
      return new Response(csvDeReparto(reparto), {
        status: 200,
        headers: {
          'content-type': 'text/csv; charset=utf-8',
          'content-disposition': `attachment; filename="reparto-${fecha}.csv"`,
          'cache-control': 'no-store',
          'x-content-type-options': 'nosniff',
        },
      });
    }

    // El resumen del día para mandarle al dueño (D161). Se pide al tocar el botón: no suma lecturas a cada carga.
    if (ruta === '/api/reparto/resumen' && metodo === 'GET') {
      const fecha = url.searchParams.get('fecha');
      if (!fechaValidaSinReparto(fecha)) return error(400, 'Fecha no válida.');
      const pedidos = await repositorio.pedidosDelDia(fecha);
      const siguiente = await repositorio.proximoDiaConPedidos(fecha);
      const quedaron = await ctx.sobrantes?.deDia(fecha).catch(() => null);
      const texto = textoDelResumen({
        fecha,
        caja: cierreDelDia(armarReparto(pedidos, fecha), pedidos, ctx.entregas ? await ctx.entregas.deDia(fecha) : new Map()),
        quedaron: quedaron?.bidones ?? null,
        proximo: siguiente === null ? null : armarReparto(await repositorio.pedidosDelDia(siguiente), siguiente),
      });
      return json({ texto });
    }

    // Cuántos llenos quedaron en el furgón al terminar el día (D160).
    if (ruta === '/api/reparto/sobrantes' && metodo === 'POST') {
      const rechazo = esperadoComoEscritura(request, url);
      if (rechazo) return rechazo;
      if (!ctx.sobrantes) return error(404, 'No encontrado.');
      const cuerpo = await leerCuerpo(request);
      const hoy = fechaHoraLocal(new Date(ahoraSegundos * 1000)).fecha;
      if (!cuerpo || !fechaValidaSinReparto(cuerpo.fecha)) return error(400, 'Fecha no válida.');
      if (cuerpo.fecha > hoy) return error(400, 'Ese día todavía no llega.');
      const bidones = aBidones(cuerpo.bidones);
      if (!bidones) return error(400, `Escribe cuántos sobraron, de 0 a ${MAX_SOBRANTES}.`);
      await ctx.sobrantes.guardar(cuerpo.fecha, bidones, correo, ahoraSegundos);
      return json({ ok: true });
    }

    // Estas dos solo leen, pero van por POST: lo que se busca (un nombre, un teléfono) viaja en el cuerpo y no en la
    // dirección, que queda escrita en los registros de Cloudflare.
    if ((ruta === '/api/clientes/anterior' || ruta === '/api/pedidos/buscar') && metodo === 'POST') {
      const rechazo = esperadoComoEscritura(request, url);
      if (rechazo) return rechazo;
      const cuerpo = await leerCuerpo(request);
      if (!cuerpo) return error(400, 'Solicitud no válida.');
      if (ruta === '/api/clientes/anterior') {
        // Para no volver a escribir los datos de alguien que ya pidió: los de su último pedido con dirección (D40).
        const telefono = esTexto(cuerpo.telefono) ? normalizarTelefono(cuerpo.telefono) : null;
        // También cuántos vacíos debe de antes (D108): el pedido nuevo los retira en esta entrega.
        const ficha = telefono && ctx.clientes ? await ctx.clientes.paraBot(telefono) : null;
        return json({
          datos: telefono ? await repositorio.datosDelUltimoPedido(telefono) : null,
          vaciosPendientes: ficha?.vaciosPendientes ?? 0,
          // Su tipo y su precio por bidón, calculados con las reglas del bot (D215): el panel los sugiere y la persona decide.
          condiciones: ficha ? { tipoCliente: ficha.tipoCliente, precios: preciosFijosDelCliente(condicionesDePrecio(ficha)) } : null,
        });
      }
      if (!esTexto(cuerpo.texto) || cuerpo.texto.trim().length < 2) return error(400, 'Escribe al menos 2 letras o números para buscar.');
      return json({ pedidos: await repositorio.buscarPedidos(cuerpo.texto) });
    }

    // Pedido rápido (D64): el mensaje pegado se lee aquí, con el intérprete del bot, y no sale del panel.
    if (ruta === '/api/pedidos/interpretar' && metodo === 'POST') {
      const rechazo = esperadoComoEscritura(request, url);
      if (rechazo) return rechazo;
      const cuerpo = await leerCuerpo(request);
      if (!cuerpo || !esTexto(cuerpo.texto) || cuerpo.texto.trim() === '') return error(400, 'Pega el mensaje del cliente.');
      const ahora = new Date(ahoraSegundos * 1000);
      const cerrados = await cargarDiasCerrados(ctx.dias?.db, fechaHoraLocal(ahora).fecha);
      return json(await leerPedidoPegado(cuerpo.texto, ahora, cerrados));
    }

    if (ruta === '/api/pedidos' && metodo === 'POST') {
      const rechazo = esperadoComoEscritura(request, url);
      if (rechazo) return rechazo;
      const cuerpo = await leerCuerpo(request);
      const manual = cuerpo ? aPedidoManual(cuerpo) : null;
      if (!manual) return error(400, 'Solicitud no válida.');
      if (manual === 'telefono')
        return error(422, 'Revisa el teléfono: escríbelo con sus 9 dígitos (por ejemplo 9 1234 5678) o déjalo vacío.');
      const creado = await repositorio.crearPedido(manual, correo, ahoraSegundos, fechaHoraLocal(new Date(ahoraSegundos * 1000)).fecha);
      if (!creado.ok) return respuestaDeRepositorio(creado, 'pedido');
      return json({ pedido: creado.valor }, 201);
    }

    if (ruta === '/api/pedidos' && metodo === 'GET') {
      if (url.searchParams.has('buscar')) return error(400, 'La búsqueda se hace con el buscador del panel.');
      const grupo = url.searchParams.get('grupo') ?? 'por_confirmar';
      if (!Object.hasOwn(GRUPOS, grupo)) return error(400, 'Grupo de pedidos no válido.'); // `in` también acepta "constructor" y "__proto__"
      const fecha = url.searchParams.get('fecha') ?? undefined;
      if (fecha !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return error(400, 'Fecha no válida.');
      if (grupo === 'atrasados') {
        const hoy = fechaHoraLocal(new Date(ahoraSegundos * 1000)).fecha;
        return json({ pedidos: await repositorio.listarPedidos({ estados: GRUPOS[grupo], antesDe: hoy }) });
      }
      const acotar = fecha === undefined && GRUPOS_ACOTADOS.has(grupo);
      const cambiadosDesde = acotar ? ahoraSegundos - DIAS_RECIENTES * 86400 : undefined;
      const pedidos = await repositorio.listarPedidos({ estados: GRUPOS[grupo], fecha, cambiadosDesde });
      return json(acotar ? { pedidos, diasRecientes: DIAS_RECIENTES } : { pedidos });
    }

    // P = anotado por el bot o a mano, H = cargado del historial (D54), F = creado por un pedido fijo (D59).
    const pedido = /^\/api\/pedidos\/([PHF]\d{6}-[0-9A-Z]{5})(?:\/(estado|editar))?$/.exec(ruta);
    if (pedido) {
      const id = pedido[1] as string;
      if (pedido[2] === undefined && metodo === 'GET') {
        const encontrado = await repositorio.obtenerPedido(id);
        return encontrado
          ? json({ pedido: encontrado, historial: await repositorio.historialDe(id) })
          : error(404, MENSAJES_DE_ERROR.no_existe.mensaje);
      }
      if (metodo === 'POST' && (pedido[2] === 'estado' || pedido[2] === 'editar')) {
        const rechazo = esperadoComoEscritura(request, url);
        if (rechazo) return rechazo;
        const cuerpo = await leerCuerpo(request);
        if (!cuerpo) return error(400, 'Solicitud no válida.');
        const version = versionVista(cuerpo);
        if (version === null) return error(400, 'Solicitud no válida.');

        if (pedido[2] === 'estado') {
          const nuevo = cuerpo.estado;
          if (!esTexto(nuevo) || !(ESTADOS_DE_PEDIDO as readonly string[]).includes(nuevo)) return error(400, 'Estado no válido.');
          if (cuerpo.fechaConfirmada !== undefined && !esTexto(cuerpo.fechaConfirmada)) return error(400, 'Fecha no válida.');
          const motivo = esTexto(cuerpo.motivo) ? cuerpo.motivo.slice(0, 300) : undefined;
          return respuestaDeRepositorio(
            await repositorio.cambiarEstado(id, nuevo as EstadoDePedido, correo, ahoraSegundos, {
              fechaConfirmada: cuerpo.fechaConfirmada as string | undefined,
              motivo,
              versionVista: version,
            }),
            'pedido',
          );
        }
        const cambios = aCambios(cuerpo);
        if (!cambios) return error(400, 'Solicitud no válida.');
        const editado = await repositorio.editarPedido(id, cambios, correo, ahoraSegundos, version);
        if (editado.ok && ctx.cobros && (cambios.estadoPago === 'pagado' || cambios.estadoPago === 'pendiente')) {
          // El estado de pago se cambió a mano (D107): los pagos anotados se alinean con lo que dijo la persona.
          try {
            await ctx.cobros.alinearConEstadoManual(id, cambios.estadoPago, editado.valor.formaPago, correo, ahoraSegundos);
          } catch (falla) {
            console.error('No se pudieron alinear los pagos con el estado de pago:', falla instanceof Error ? falla.message : falla);
          }
        }
        if (editado.ok && ctx.clientes && (cambios.direccion !== undefined || cambios.comuna !== undefined)) {
          // El pedido ya quedó guardado: si falla anotar la dirección en la ficha, no se le dice a la persona que falló.
          try {
            await ctx.clientes.registrarDireccionDePedido(id, ahoraSegundos);
          } catch (falla) {
            console.error('No se pudo anotar la dirección en la ficha del cliente:', falla instanceof Error ? falla.message : falla);
          }
        }
        if (editado.ok && ctx.clientes && cambios.tipoCliente) {
          // Igual que la dirección: el pedido ya está guardado, y la ficha se completa si se puede (D159).
          try {
            await ctx.clientes.completarTipoDePedido(id, ahoraSegundos);
          } catch (falla) {
            console.error('No se pudo anotar el tipo en la ficha del cliente:', falla instanceof Error ? falla.message : falla);
          }
        }
        // Cambió el total: el estado de pago sale otra vez de sus pagos (D107). Sin esto, un pedido pagado al que se le
        // agrega un bidón seguiría "pagado" y la diferencia no se cobraría.
        if (editado.ok && ctx.cobros && cambios.lineas !== undefined) {
          try {
            await ctx.cobros.recalcular(id);
            const fresco = await repositorio.obtenerPedido(id);
            if (fresco) return respuestaDeRepositorio({ ok: true, valor: fresco }, 'pedido');
          } catch (falla) {
            console.error('No se pudo recalcular el estado de pago:', falla instanceof Error ? falla.message : falla);
          }
        }
        return respuestaDeRepositorio(editado, 'pedido');
      }
    }

    // Días sin reparto (D74): ver los próximos, marcar uno (o cambiar su motivo) y quitarlo.
    if (ruta.startsWith('/api/dias-sin-reparto')) {
      if (!ctx.dias) return error(404, 'No encontrado.');
      const hoy = fechaHoraLocal(new Date(ahoraSegundos * 1000)).fecha;
      if (ruta === '/api/dias-sin-reparto' && metodo === 'GET') return json({ dias: await ctx.dias.listar(hoy) });
      if (metodo === 'POST' && (ruta === '/api/dias-sin-reparto' || ruta === '/api/dias-sin-reparto/quitar')) {
        const rechazo = esperadoComoEscritura(request, url);
        if (rechazo) return rechazo;
        const cuerpo = await leerCuerpo(request);
        if (!cuerpo || !fechaValidaSinReparto(cuerpo.fecha)) return error(400, 'Elige una fecha válida.');
        const fecha = cuerpo.fecha;
        if (ruta === '/api/dias-sin-reparto/quitar') {
          return (await ctx.dias.quitar(fecha)) ? json({ ok: true }) : error(404, 'Ese día no estaba marcado.');
        }
        if (fecha < hoy) return error(400, 'Ese día ya pasó.');
        await ctx.dias.marcar(fecha, limpiarMotivo(cuerpo.motivo), correo, ahoraSegundos);
        // Los pedidos que ya tenía ese día no se mueven solos: se avisa cuántos son para que una persona los cambie.
        return json({ ok: true, pedidos: await ctx.dias.pedidosDelDia(fecha) });
      }
    }

    if (ruta === '/api/avisos' && metodo === 'GET') {
      const estado = url.searchParams.get('estado') ?? 'abierto';
      if (estado !== 'abierto' && estado !== 'resuelto') return error(400, 'Estado de avisos no válido.');
      return json({ avisos: await repositorio.listarAvisos(estado) });
    }

    const aviso = /^\/api\/avisos\/(\d{1,12})\/(resolver|reabrir)$/.exec(ruta);
    if (aviso && metodo === 'POST') {
      const rechazo = esperadoComoEscritura(request, url);
      if (rechazo) return rechazo;
      if (aviso[2] === 'reabrir') {
        const reabierto = await repositorio.reabrirAviso(Number(aviso[1]));
        return reabierto ? json({ ok: true }) : error(409, 'Ese aviso ya estaba abierto o no existe.');
      }
      const resuelto = await repositorio.resolverAviso(Number(aviso[1]), correo, ahoraSegundos);
      return resuelto ? json({ ok: true }) : error(409, 'Ese aviso ya estaba resuelto o no existe.');
    }

    return error(404, 'No encontrado.');
  } catch (falla) {
    // Nunca se devuelve el detalle: podría traer datos de la base.
    console.error('Error en la API del panel:', falla instanceof Error ? falla.message : falla);
    return error(500, 'No se pudo completar. Intenta de nuevo.');
  }
}
