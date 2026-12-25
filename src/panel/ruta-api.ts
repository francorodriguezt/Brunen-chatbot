/**
 * API de la ruta del administrador (fase C, D63). Solo para administradores: `index.ts` la atiende después de comprobar
 * la sesión. `url` ya viene sin el prefijo `/admin`.
 *
 * - GET  /api/ruta?fecha=YYYY-MM-DD[&modo=optima]  la ruta del día: la publicada si hay, o la que calcula el servidor.
 * - POST /api/ruta/evaluar   { fecha, orden }  kilómetros y cargas de un orden a mano, sin guardar nada.
 * - POST /api/ruta/publicar  { fecha, orden }  guarda el orden y sus viajes (D86): es lo que ve el repartidor.
 * - POST /api/puntos         { direccion, comuna, lat, lng }  un pin puesto a mano.
 * - GET  /api/ruta/tramos?fecha=YYYY-MM-DD  horas reales contra las calculadas, de una entrega a la siguiente (D212).
 *
 * El plan cubre las paradas que faltan por entregar y tienen ubicación (un punto exacto o el centro de su comuna). Las
 * ya entregadas salen de la ruta y se publican primero; las que no se pueden ubicar quedan al final, para que una
 * persona las revise. Nada de esto sale de Brunen (D32, D62).
 */

import { fechaHoraLocal } from '../despacho';
import type { RepositorioEntregas } from '../entregas';
import { horarioEnPalabras } from '../pedidos';
import { armarReparto, bidonesEnFurgon } from '../reparto';
import type { RepositorioSeguimiento } from '../seguimiento';
import { RepositorioPuntos, claveDePunto } from '../puntos';
import { MAXIMO_DE_PARADAS_PUBLICADAS, type RepositorioD1 } from '../repositorio';
import {
  ACTUM,
  CAPACIDAD_POR_VIAJE,
  PLANTA,
  SALIDA_MINUTO,
  enLineaRecta,
  evaluarOrden,
  optimizar,
  puntoDeParada,
  type ParadaParaRuta,
  type PlanDeRuta,
} from '../ruta';
import { compararTramos, resumenDeTramos, type EntregaConPunto } from '../tramos';
import { error, esperadoComoEscritura, json, leerCuerpo } from './api';

export interface ContextoRuta {
  repositorio: RepositorioD1;
  puntos: RepositorioPuntos;
  /** La última señal del repartidor (D80), para dibujarlo en el mapa de hoy. */
  seguimiento?: RepositorioSeguimiento;
  /** La hora de cada entrega, para comparar lo real con lo calculado (D212). */
  entregas?: RepositorioEntregas;
  ahoraSegundos: number;
}

const esFecha = (valor: unknown): valor is string =>
  typeof valor === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(valor) && !Number.isNaN(Date.parse(`${valor}T00:00:00Z`));

/** "09:30" → 570; '' → null. */
const enMinutos = (hora: string): number | null => (hora ? Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3)) : null);

const enHora = (minuto: number): string => `${Math.floor(minuto / 60)}:${String(minuto % 60).padStart(2, '0')}`;

/** A qué minuto del día se sale: las 10:00, o ahora si la ruta de hoy se calcula con el reparto ya empezado (D186). */
function salidaDe(fecha: string, ahoraSegundos: number): number {
  const ahora = fechaHoraLocal(new Date(ahoraSegundos * 1000));
  return ahora.fecha === fecha ? Math.max(SALIDA_MINUTO, ahora.hora * 60 + ahora.minuto) : SALIDA_MINUTO;
}

interface ParadaConUbicacion {
  idPedido: string;
  nombre: string;
  direccion: string;
  comuna: string;
  bidones: number;
  estado: string;
  lat: number | null;
  lng: number | null;
  aproximado: boolean;
  origenPunto: string | null;
}

/** Las paradas del día con su ubicación, separadas en las que faltan por entregar, las entregadas y las sin ubicar. */
async function cargarDelDia(ctx: ContextoRuta, fecha: string) {
  const pedidos = await ctx.repositorio.pedidosDelDia(fecha);
  const reparto = armarReparto(pedidos, fecha, await ctx.repositorio.viajesPublicados(fecha));
  const conocidos = await ctx.puntos.deDirecciones(reparto.paradas.map((p) => ({ direccion: p.direccion, comuna: p.comuna })));
  const paradas: ParadaConUbicacion[] = [];
  const paraRuta: ParadaParaRuta[] = [];
  const entregadas: string[] = [];
  const sinUbicar: string[] = [];
  for (const parada of reparto.paradas) {
    const exacto = parada.direccion.trim() ? (conocidos.get(claveDePunto(parada.direccion, parada.comuna)) ?? null) : null;
    const ubicacion = puntoDeParada(exacto, parada.comuna);
    paradas.push({
      idPedido: parada.idPedido,
      nombre: parada.nombre,
      direccion: parada.direccion,
      comuna: parada.comuna,
      bidones: parada.totalBidones,
      estado: parada.estado,
      lat: ubicacion?.punto.lat ?? null,
      lng: ubicacion?.punto.lng ?? null,
      aproximado: ubicacion?.aproximado ?? false,
      origenPunto: exacto?.origen ?? null,
    });
    if (parada.estado === 'Entregado') entregadas.push(parada.idPedido);
    else if (!ubicacion) sinUbicar.push(parada.idPedido);
    // La capacidad del furgón cuenta solo los de 20 L (D111).
    else
      paraRuta.push({
        id: parada.idPedido,
        punto: ubicacion.punto,
        bidones: bidonesEnFurgon(parada),
        ...(parada.recibe && { recibe: { desde: enMinutos(parada.recibe.desde), hasta: enMinutos(parada.recibe.hasta) } }),
      });
  }
  const sinOrden = new Set(pedidos.filter((p) => p.ordenRuta === null).map((p) => p.id));
  const medir = await ctx.puntos.medidorPara(paraRuta.map((p) => p.punto));
  return { reparto, paradas, paraRuta, entregadas, sinUbicar, sinOrden, medir };
}

/**
 * El orden publicado de las paradas que faltan. Null si no hay uno o si alguna parada no lo tiene (llegó un pedido
 * después de publicar, o se ubicó una que estaba sin ubicar): el repartidor la vería al final, sin que nadie lo decidiera.
 */
function ordenPublicado(datos: Awaited<ReturnType<typeof cargarDelDia>>): string[] | null {
  if (!datos.reparto.publicada || datos.paraRuta.some((p) => datos.sinOrden.has(p.id))) return null;
  const faltan = new Set(datos.paraRuta.map((p) => p.id));
  return datos.reparto.paradas.map((p) => p.idPedido).filter((id) => faltan.has(id));
}

/** `sigueLaPublicada`: el plan es justo el orden que ve el repartidor (no hay un pedido nuevo ni un cambio sin publicar). */
function respuesta(fecha: string, datos: Awaited<ReturnType<typeof cargarDelDia>>, plan: PlanDeRuta, sigueLaPublicada = false) {
  const cargaDe = new Map(plan.cargas.flatMap((c) => c.paradas.map((id) => [id, c.numero] as const)));
  return {
    fecha,
    publicada: datos.reparto.publicada,
    sigueLaPublicada,
    planta: PLANTA,
    actum: ACTUM,
    capacidad: CAPACIDAD_POR_VIAJE,
    plan,
    paradas: datos.paradas.map((p) => ({ ...p, carga: cargaDe.get(p.idPedido) ?? null })),
    // A quiénes se llegaría fuera del horario de su ficha con este orden (D186), para decirlo en la pantalla.
    fueraDeHorario: plan.fueraDeHorario.flatMap(({ id, llega }) => {
      const parada = datos.reparto.paradas.find((p) => p.idPedido === id);
      return parada?.recibe
        ? [{ nombre: parada.nombre || parada.direccion, llega: enHora(llega), recibe: horarioEnPalabras(parada.recibe).toLowerCase() }]
        : [];
    }),
    entregadas: datos.entregadas,
    sinUbicar: datos.sinUbicar,
    /** Con los tiempos de calle (D204) o en línea recta con un factor de rodeo. En los dos casos, sin el tráfico del momento. */
    porCalles: datos.medir !== enLineaRecta,
    referencial: true,
  };
}

/**
 * Horas reales contra las calculadas (D212). Solo las paradas entregadas con su punto exacto: el centro de la comuna no
 * sirve para medir un tramo. Lee la hora de cada entrega, no la posición del repartidor (que se borra a los 3 días).
 */
async function tramosDelDia(ctx: ContextoRuta, fecha: string) {
  const pedidos = await ctx.repositorio.pedidosDelDia(fecha);
  const reparto = armarReparto(pedidos, fecha, await ctx.repositorio.viajesPublicados(fecha));
  const delDia = ctx.entregas ? await ctx.entregas.deDia(fecha) : new Map();
  const entregadas = reparto.paradas.filter((p) => p.estado === 'Entregado' && delDia.get(p.idPedido)?.entregadoEn);
  const conocidos = await ctx.puntos.deDirecciones(entregadas.map((p) => ({ direccion: p.direccion, comuna: p.comuna })));
  const entregas: EntregaConPunto[] = entregadas.map((p) => {
    const exacto = p.direccion.trim() ? (conocidos.get(claveDePunto(p.direccion, p.comuna)) ?? null) : null;
    return {
      idPedido: p.idPedido,
      nombre: p.nombre || p.direccion,
      entregadoEn: delDia.get(p.idPedido)?.entregadoEn ?? 0,
      punto: exacto ? { lat: exacto.lat, lng: exacto.lng } : null,
      viaje: p.carga,
    };
  });
  const medir = await ctx.puntos.medidorPara(entregas.flatMap((e) => (e.punto ? [e.punto] : [])));
  const comparacion = compararTramos(entregas, medir);
  return { fecha, ...comparacion, resumen: resumenDeTramos(comparacion), porCalles: medir !== enLineaRecta };
}

/** Devuelve null si la ruta no es de la ruta ni de los puntos. */
export async function manejarRuta(request: Request, url: URL, ctx: ContextoRuta): Promise<Response | null> {
  const ruta = url.pathname;
  if (ruta !== '/api/ruta' && !ruta.startsWith('/api/ruta/') && ruta !== '/api/puntos') return null;

  if (ruta === '/api/ruta/tramos' && request.method === 'GET') {
    const fecha = url.searchParams.get('fecha');
    if (!esFecha(fecha)) return error(400, 'Fecha no válida.');
    return json(await tramosDelDia(ctx, fecha));
  }

  if (ruta === '/api/ruta' && request.method === 'GET') {
    const fecha = url.searchParams.get('fecha');
    if (!esFecha(fecha)) return error(400, 'Fecha no válida.');
    const datos = await cargarDelDia(ctx, fecha);
    const publicado = url.searchParams.get('modo') === 'optima' ? null : ordenPublicado(datos);
    let plan: PlanDeRuta | null = null;
    if (publicado && publicado.length === datos.paraRuta.length) {
      try {
        // El mapa dibuja los mismos viajes que ve el repartidor (D86).
        plan = evaluarOrden(
          datos.paraRuta,
          publicado,
          CAPACIDAD_POR_VIAJE,
          new Map(datos.reparto.paradas.map((p) => [p.idPedido, p.carga])),
          salidaDe(fecha, ctx.ahoraSegundos),
          datos.medir,
        );
      } catch {
        plan = null; // el orden publicado ya no calza con las paradas: se calcula de nuevo
      }
    }
    // Solo hoy y sin romper el mapa si falla: dónde se vio al repartidor por última vez (D80).
    let repartidor = null;
    if (ctx.seguimiento && fecha === fechaHoraLocal(new Date(ctx.ahoraSegundos * 1000)).fecha) {
      try {
        const r = await ctx.seguimiento.ultimaDeHoy(fecha);
        if (r)
          repartidor = {
            nombre: r.nombre,
            lat: r.lat,
            lng: r.lng,
            en: r.en,
            haceSegundos: Math.max(0, ctx.ahoraSegundos - r.en),
            jornadaAbierta: r.jornadaAbierta,
          };
      } catch (falla) {
        console.error('No se pudo leer la última posición del repartidor:', falla instanceof Error ? falla.message : falla);
      }
    }
    if (plan) return json({ ...respuesta(fecha, datos, plan, true), repartidor });
    return json({
      ...respuesta(fecha, datos, optimizar(datos.paraRuta, CAPACIDAD_POR_VIAJE, salidaDe(fecha, ctx.ahoraSegundos), datos.medir)),
      repartidor,
    });
  }

  if (request.method !== 'POST') return error(404, 'No encontrado.');
  const rechazo = esperadoComoEscritura(request, url);
  if (rechazo) return rechazo;
  const cuerpo = await leerCuerpo(request);
  if (!cuerpo) return error(400, 'Solicitud no válida.');

  if (ruta === '/api/puntos') {
    const { direccion, comuna, lat, lng } = cuerpo;
    if (typeof direccion !== 'string' || typeof comuna !== 'string' || typeof lat !== 'number' || typeof lng !== 'number')
      return error(400, 'Solicitud no válida.');
    const resultado = await ctx.puntos.guardar(direccion, comuna, { lat, lng, origen: 'manual' }, ctx.ahoraSegundos);
    return resultado === 'guardado'
      ? json({ ok: true })
      : error(422, 'Ese punto no está en la Región Metropolitana o la dirección está vacía.');
  }

  if (
    (ruta === '/api/ruta/evaluar' || ruta === '/api/ruta/publicar') &&
    esFecha(cuerpo.fecha) &&
    Array.isArray(cuerpo.orden) &&
    cuerpo.orden.every((id) => typeof id === 'string')
  ) {
    const fecha = cuerpo.fecha;
    const datos = await cargarDelDia(ctx, fecha);
    let plan: PlanDeRuta;
    try {
      const salida = salidaDe(fecha, ctx.ahoraSegundos);
      plan = evaluarOrden(datos.paraRuta, cuerpo.orden as string[], CAPACIDAD_POR_VIAJE, undefined, salida, datos.medir);
    } catch {
      return error(422, 'El orden no coincide con las paradas de ese día: actualiza la ruta y vuelve a intentar.');
    }
    if (ruta === '/api/ruta/evaluar') return json(respuesta(fecha, datos, plan));
    // Primero las ya entregadas, después la ruta, y al final las que no se pudieron ubicar.
    const ids = [...datos.entregadas, ...plan.orden, ...datos.sinUbicar];
    if (ids.length > MAXIMO_DE_PARADAS_PUBLICADAS)
      return error(422, `La ruta tiene más de ${MAXIMO_DE_PARADAS_PUBLICADAS} paradas: el repartidor las verá por comuna.`);
    await ctx.repositorio.publicarOrdenDeRuta(fecha, ids);
    // Se guardan los viajes tal como los verá el repartidor ahora (D86). Si falla (sin la migración 0016), la ruta queda
    // publicada igual y los viajes se arman por capacidad, como antes.
    try {
      const publicado = armarReparto(await ctx.repositorio.pedidosDelDia(fecha), fecha);
      await ctx.repositorio.guardarViajesPublicados(fecha, new Map(publicado.paradas.map((p) => [p.idPedido, p.carga])));
    } catch (falla) {
      console.error('No se pudieron guardar los viajes publicados:', falla instanceof Error ? falla.message : falla);
    }
    // La versión (D94): si falla (sin la migración 0017), la ruta queda publicada igual, sin el aviso al repartidor.
    let version: number | null = null;
    try {
      version = await ctx.repositorio.registrarPublicacion(fecha, ctx.ahoraSegundos);
    } catch (falla) {
      console.error('No se pudo anotar la versión de la ruta:', falla instanceof Error ? falla.message : falla);
    }
    return json({ ok: true, paradas: datos.entregadas.length + plan.orden.length + datos.sinUbicar.length, version });
  }
  return error(400, 'Solicitud no válida.');
}
