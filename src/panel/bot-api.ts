/**
 * La pantalla "Bot" del panel (D157): cómo está el bot y qué contestó en cada mensaje, para marcarlo bien o mal. Solo
 * administración: `index.ts` la atiende después de comprobar Access y la sesión. `url` ya viene sin el prefijo `/admin`.
 *
 *  GET  /api/bot?ver=sin_revisar|mal|todos&antesDe=ID   { latido, pausa, resumen, dias, mensajes, hayMas }
 *  GET  /api/bot/malos                                  { texto, cuantos }  los marcados mal, sin teléfonos, para corregirlos
 *  POST /api/bot/pausa { pausado }                      { pausa }  lo detiene o lo vuelve a encender, al instante (D206)
 *  POST /api/bot/:id/calificar { veredicto, nota? }     veredicto: 'bien', 'mal' o '' (deshacer)
 */

import type { BaseDatos } from '../almacen';
import { DIAS_DE_BITACORA, FILTROS_DE_BITACORA, RepositorioBitacora, type FilaDeBitacora, type FiltroDeBitacora } from '../bitacora';
import { leerLatido } from '../latido';
import { NOMBRE_DEL_NEGOCIO } from '../negocio';
import { pausaDelBot, pausarBot, reanudarBot } from '../pausa';
import { error, esperadoComoEscritura, json, leerCuerpo } from './api';

export interface ContextoBot {
  db: BaseDatos;
  correo: string;
  ahoraSegundos: number;
}

/** Un teléfono escrito de cualquier forma ("9 1234 5678") o el código de un link de seguimiento: fuera del texto que se copia. */
const sinNumeros = (texto: string): string =>
  texto.replace(/#[\w-]{22}(?![\w-])/g, '#(código)').replace(/\+?\d(?:[\s.-]?\d){7,}/g, '(número)');

function comoTexto(m: FilaDeBitacora, i: number): string {
  return [
    `${i + 1}. Cliente: «${sinNumeros(m.texto)}»`,
    `   El bot entendió: ${m.intencion}${m.conIa ? ' (con la IA)' : ''}`,
    m.respuesta === null
      ? '   No respondió nada.'
      : `   ${m.enviada ? 'Respondió' : 'Habría respondido'}: «${sinNumeros(m.respuesta).replace(/\s*\n\s*/g, ' / ')}»`,
    ...(m.nota ? [`   Qué debió pasar: ${sinNumeros(m.nota)}`] : []),
  ].join('\n');
}

export async function manejarBot(request: Request, url: URL, ctx: ContextoBot): Promise<Response | null> {
  const ruta = url.pathname;
  if (ruta !== '/api/bot' && !ruta.startsWith('/api/bot/')) return null;
  const bitacora = new RepositorioBitacora(ctx.db);

  try {
    if (request.method === 'GET' && ruta === '/api/bot') {
      const ver = (url.searchParams.get('ver') ?? 'sin_revisar') as FiltroDeBitacora;
      const antesDe = url.searchParams.get('antesDe');
      if (!FILTROS_DE_BITACORA.includes(ver) || (antesDe !== null && !/^\d{1,12}$/.test(antesDe))) return error(400, 'Filtro no válido.');
      const [latido, pausa, resumen, pagina] = await Promise.all([
        leerLatido(ctx.db),
        pausaDelBot(ctx.db),
        bitacora.resumen(ctx.ahoraSegundos - DIAS_DE_BITACORA * 86_400),
        bitacora.listar(ver, antesDe === null ? undefined : Number(antesDe)),
      ]);
      return json({ latido, pausa, resumen, dias: DIAS_DE_BITACORA, ...pagina });
    }

    if (request.method === 'GET' && ruta === '/api/bot/malos') {
      const { mensajes } = await bitacora.listar('mal');
      const texto = [
        `Mensajes que el bot atendió mal (copiados del panel de ${NOMBRE_DEL_NEGOCIO}, sin teléfonos):`,
        ...mensajes.map(comoTexto),
      ].join('\n');
      return json({ texto, cuantos: mensajes.length });
    }

    if (request.method === 'POST' && ruta === '/api/bot/pausa') {
      const rechazo = esperadoComoEscritura(request, url);
      if (rechazo) return rechazo;
      const pausado = (await leerCuerpo(request))?.pausado;
      if (typeof pausado !== 'boolean') return error(400, 'Di si el bot queda en pausa o no.');
      await (pausado ? pausarBot(ctx.db, ctx.correo, ctx.ahoraSegundos) : reanudarBot(ctx.db));
      return json({ pausa: await pausaDelBot(ctx.db) });
    }

    const calificar = /^\/api\/bot\/(\d{1,12})\/calificar$/.exec(ruta);
    if (request.method === 'POST' && calificar) {
      const rechazo = esperadoComoEscritura(request, url);
      if (rechazo) return rechazo;
      const cuerpo = await leerCuerpo(request);
      const veredicto = cuerpo?.veredicto;
      const nota = cuerpo?.nota ?? '';
      if ((veredicto !== 'bien' && veredicto !== 'mal' && veredicto !== '') || typeof nota !== 'string')
        return error(400, 'Marca el mensaje como bien o mal.');
      const hecho = await bitacora.calificar(Number(calificar[1]), veredicto, nota.trim(), ctx.correo, ctx.ahoraSegundos);
      return hecho ? json({ ok: true }) : error(404, 'Ese mensaje ya no está: se borran a los 30 días.');
    }
  } catch (falla) {
    if (!/no such table/i.test(falla instanceof Error ? falla.message : String(falla))) throw falla;
    return error(503, 'Falta preparar la base para esta pantalla: avisa a Franco.');
  }
  return error(404, 'No encontrado.');
}
