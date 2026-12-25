/**
 * Worker de la aplicación de Brunen (D32, D49, D51). Es un Worker aparte del bot, con su propia dirección
 * (`wrangler.panel.toml`): el webhook de Meta del bot tiene que seguir siendo público, y la aplicación no necesita
 * ningún secreto de WhatsApp, Google ni Groq (menos que robar si algo falla). Comparte con el bot la base D1.
 *
 * Tres zonas:
 *  - Pública: la portada con las dos entradas, la pantalla del repartidor y los archivos para instalar la aplicación.
 *    Son archivos sin datos. Los datos del repartidor se piden por `/api/…` y exigen su sesión (RUT y clave).
 *  - Administración (`/admin/…`): nada se sirve, ni la pantalla, sin una sesión válida de Cloudflare Access. Los datos
 *    (`/admin/api/…`) exigen además la sesión de un administrador con su RUT y su clave.
 *  - `/salud`, para el monitoreo.
 *
 * Lo público se sirve desde una lista cerrada de rutas: cualquier otra dirección responde 404, para que ningún
 * archivo de administración se pueda pedir escribiendo su ruta de otra forma.
 */

import type { BaseDatos } from '../almacen';
import { RepositorioD1 } from '../repositorio';
import { autenticar, esLocal, type EntornoAcceso } from './acceso';
import { error, json, leerCuerpo, manejarApi } from './api';
import { RepositorioClientes } from '../fichas';
import { RepositorioFijos } from '../fijos';
import { manejarClientes } from './clientes-api';
import { manejarCobros } from './cobros-api';
import { manejarTablero } from './tablero-api';
import { manejarPush } from './push-api';
import { seguirPorEnlace } from '../enlaces';
import { fechaHoraLocal } from '../despacho';
import { manejarBot } from './bot-api';
import { RepositorioSobrantes } from '../sobrantes';
import { manejarComprobantes } from './comprobantes-api';
import type { EntornoComprobantes } from '../comprobantes';
import type { EntornoFotosDeEntrega } from '../fotosEntrega';
import { avisarPorPush, type EntornoPush } from '../push';
import { RepositorioCobros } from '../cobros';
import { RepositorioEntregas } from '../entregas';
import { manejarRepartidor } from './repartidor-api';
import { manejarRuta } from './ruta-api';
import { RepositorioPuntos } from '../puntos';
import { RepositorioRespaldo } from '../respaldo';
import { RepositorioDiasSinReparto } from '../diasSinReparto';
import { RepositorioSeguimiento } from '../seguimiento';
import { datosDeConexion, pintarConexion, POLITICA_CONECTAR, type EntornoConectar } from '../conectar';
import { datosDePrivacidad, pintarPrivacidad, type EntornoPrivacidad } from '../privacidad';
import { vigilarAlBot, type EntornoVigilancia } from '../latido';
import { Cuentas } from './cuentas';
import {
  cookieDeSesion,
  esDelAdministrador,
  manejarSesionAdmin,
  manejarSesionPublica,
  manejarUsuarios,
  tokenDeCookie,
  type ContextoDeIngreso,
} from './ingreso';

export interface EntornoPanel
  extends
    EntornoAcceso,
    EntornoPush,
    EntornoPrivacidad,
    EntornoConectar,
    Pick<EntornoComprobantes, 'COMPROBANTES'>,
    EntornoFotosDeEntrega,
    Pick<EntornoVigilancia, 'BOT'> {
  DB?: BaseDatos;
  /** Archivos de la pantalla (carpeta `panel/`). */
  ASSETS: { fetch(request: Request): Promise<Response> };
  /** Secreto con el que se calculan las huellas de las claves. Se carga con `wrangler secret put`, nunca en el repositorio. */
  PANEL_SECRETO?: string;
  /**
   * Solo en la dirección pública, cuando la administración vive en otra dirección entera detrás de Access (D56,
   * opción 1): por ejemplo `https://brunen-admin.<subdominio>.workers.dev`. Vacío = la administración está aquí en `/admin`.
   */
  PANEL_ADMIN_URL?: string;
}

/** La otra dirección de la administración, si está bien escrita (https y sin ruta); si no, null. */
function administracionAparte(env: EntornoPanel): string | null {
  const valor = env.PANEL_ADMIN_URL?.trim() ?? '';
  return /^https:\/\/[a-z0-9.-]+$/i.test(valor) ? valor : null;
}

/**
 * Cabeceras de seguridad de toda respuesta. La política de contenido solo deja correr los scripts y estilos propios
 * (nada en línea ni de terceros) y no permite que otra página muestre la aplicación dentro de un marco. Van aquí y no
 * en un archivo `_headers` para que valgan igual en producción y en local, y para poder probarlas.
 *
 * Dos zonas piden un permiso más y solo ellas lo tienen (D63):
 * - La administración y la app del repartidor (D189) dibujan el mapa de la ruta: sus mosaicos vienen de OpenFreeMap
 *   (gratis, sin clave). Por esa dirección no sale ninguna dirección ni nombre de cliente; solo se piden los mosaicos de
 *   la zona que se está mirando. La portada, el seguimiento del cliente y lo demás no lo tienen.
 * - El repartidor puede dejar que el teléfono diga dónde está al confirmar una entrega (una sola lectura).
 */
const MAPA_EXTERNO = 'https://tiles.openfreemap.org';
const politica = (imagenes = '', conexiones = ''): string =>
  `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:${imagenes}; connect-src 'self'${conexiones}; frame-ancestors 'none'; base-uri 'none'; form-action 'self'`;
const POLITICA_BASE = politica();
// El "worker" del mapa es un archivo propio (/admin/vendor o /repartidor/vendor): lo cubre script-src 'self', sin abrir nada más.
const POLITICA_CON_MAPA = politica(` blob: ${MAPA_EXTERNO}`, ` ${MAPA_EXTERNO}`);

/**
 * La biblioteca del mapa para la app del repartidor (D189). Es la misma copia de `panel/admin/vendor`, que en la dirección
 * pública no se sirve (está detrás de Access): aquí se entregan solo estos tres archivos, que son código abierto y no
 * traen datos.
 */
const BIBLIOTECA_DEL_REPARTIDOR: Readonly<Record<string, string>> = {
  '/repartidor/vendor/maplibre-gl.mjs': '/admin/vendor/maplibre-gl.mjs',
  '/repartidor/vendor/maplibre-gl-worker.mjs': '/admin/vendor/maplibre-gl-worker.mjs',
  '/repartidor/vendor/maplibre-gl.css': '/admin/vendor/maplibre-gl.css',
  // Las calles para dibujar por dónde va la ruta (D204): datos públicos de OpenStreetMap y el código que los lee.
  '/repartidor/calles.js': '/admin/modulos/calles.js',
  '/repartidor/mapas/calles.bin': '/admin/mapas/calles.bin',
};
/** Lo que pesa y no trae datos de nadie: el navegador lo guarda y solo pregunta si cambió (D204). */
const ES_BIBLIOTECA = /^\/(admin|repartidor)\/(vendor|mapas)\//;
const CABECERAS_DE_SEGURIDAD: Readonly<Record<string, string>> = {
  'content-security-policy': POLITICA_BASE,
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'same-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
  'cache-control': 'no-store',
};

const ESTATICOS_PUBLICOS: ReadonlySet<string> = new Set([
  '/',
  '/portada.js',
  '/ingreso.js',
  '/estilos.css',
  '/manifest.webmanifest',
  '/sw.js',
  '/repartidor',
  '/repartidor/',
  '/repartidor/app.js',
  '/repartidor/app.css',
  '/repartidor/cola.js',
  '/repartidor/cambios.js',
  '/repartidor/avance.js',
  '/repartidor/fotos.js',
  '/repartidor/pantalla.js',
  '/repartidor/vacios.js',
  '/repartidor/instalar.js',
  '/repartidor/marcas.js',
  '/repartidor/mapa.js',
  '/repartidor/mapa.css',
  '/seguir',
  '/seguir.js',
  '/seguir.css',
]);
const ES_ICONO = /^\/iconos\/[a-z0-9-]+\.png$/;

const esDeZona = (ruta: string, zona: string): boolean => ruta === zona || ruta.startsWith(`${zona}/`);

function conCabeceras(respuesta: Response, ruta: string): Response {
  const protegida = new Response(respuesta.body, respuesta); // copia con cabeceras que se pueden cambiar
  for (const [nombre, valor] of Object.entries(CABECERAS_DE_SEGURIDAD)) protegida.headers.set(nombre, valor);
  if (esDeZona(ruta, '/admin') || esDeZona(ruta, '/repartidor')) protegida.headers.set('content-security-policy', POLITICA_CON_MAPA);
  if (ruta === '/conectar') protegida.headers.set('content-security-policy', POLITICA_CONECTAR);
  if (esDeZona(ruta, '/repartidor')) protegida.headers.set('permissions-policy', 'camera=(), microphone=(), geolocation=(self)');
  if (ES_BIBLIOTECA.test(ruta) && (respuesta.status === 200 || respuesta.status === 304))
    protegida.headers.set('cache-control', 'private, no-cache');
  return protegida;
}

function texto(estado: number, mensaje: string): Response {
  return new Response(mensaje, { status: estado, headers: { 'content-type': 'text/plain; charset=utf-8' } });
}

const esLectura = (request: Request): boolean => request.method === 'GET' || request.method === 'HEAD';

/** Lo que necesita cualquier ruta de datos. Sin base o sin secreto no se atiende: falla cerrado. */
function contexto(request: Request, env: EntornoPanel, ahoraSegundos: number): ContextoDeIngreso | Response {
  if (!env.DB) return texto(503, 'El panel no tiene base de datos conectada.');
  if (!Cuentas.secretoValido(env.PANEL_SECRETO)) return texto(503, 'El panel todavía no está configurado.');
  return {
    cuentas: new Cuentas(env.DB, env.PANEL_SECRETO),
    repositorio: new RepositorioD1(env.DB),
    ahoraSegundos,
    cookieSegura: !esLocal(new URL(request.url).hostname),
    seguimiento: new RepositorioSeguimiento(env.DB as BaseDatos),
    avisarAlTelefono: (alerta) => avisarPorPush(env, alerta, ahoraSegundos),
  };
}

/** Deja correr algo después de responder (`waitUntil`); sin él, se espera. */
type SegundoPlano = ((tarea: Promise<unknown>) => void) | undefined;

async function apiPublica(
  request: Request,
  url: URL,
  env: EntornoPanel,
  ahoraSegundos: number,
  segundoPlano: SegundoPlano,
): Promise<Response> {
  const ctx = contexto(request, env, ahoraSegundos);
  if (ctx instanceof Response) return ctx;
  try {
    const deSesion = await manejarSesionPublica(request, url, ctx);
    if (deSesion) return deSesion;
    // El link de seguimiento (D163): sin sesión; lo abre quien tiene el código, y solo dice en qué va el pedido.
    if (url.pathname === '/api/seguir' && request.method === 'POST') {
      const hoy = fechaHoraLocal(new Date(ahoraSegundos * 1000)).fecha;
      const pedido = await seguirPorEnlace(env.DB as BaseDatos, (await leerCuerpo(request))?.token, hoy, ahoraSegundos);
      return pedido ? json({ pedido }) : error(404, 'Este enlace ya no está disponible.');
    }
    // El repartidor (fase D, D61): solo con la sesión de un repartidor; un administrador usa su propia puerta.
    if (url.pathname.startsWith('/api/repartidor/')) {
      const token = tokenDeCookie(request);
      const sesion = await ctx.cuentas.sesionDe(token, ahoraSegundos);
      if (sesion?.usuario.rol !== 'repartidor') return error(401, 'Entra con tu RUT y tu clave.');
      const respuesta = await manejarRepartidor(request, url, {
        repositorio: ctx.repositorio,
        entregas: new RepositorioEntregas(env.DB as BaseDatos),
        puntos: new RepositorioPuntos(env.DB as BaseDatos),
        ahoraSegundos,
        nombre: sesion.usuario.nombre,
        usuarioId: sesion.usuario.id,
        seguimiento: new RepositorioSeguimiento(env.DB as BaseDatos),
        ...(env.FOTOS_ENTREGA && { fotos: env.FOTOS_ENTREGA }),
        avisarAlTelefono: async (alerta) => {
          const envio = avisarPorPush(env, alerta, ahoraSegundos);
          if (segundoPlano) segundoPlano(envio);
          else await envio;
        },
      });
      if (respuesta && sesion.renovada && token) respuesta.headers.append('set-cookie', cookieDeSesion(token, true, ctx.cookieSegura));
      return respuesta ?? error(404, 'No encontrado.');
    }
    return error(404, 'No encontrado.');
  } catch (falla) {
    console.error('Error en el ingreso o en la ruta del repartidor:', falla instanceof Error ? falla.message : falla);
    return error(500, 'No se pudo completar. Intenta de nuevo.');
  }
}

async function apiDeAdministracion(
  request: Request,
  url: URL,
  env: EntornoPanel,
  correo: string,
  ahoraSegundos: number,
): Promise<Response> {
  const ctx = contexto(request, env, ahoraSegundos);
  if (ctx instanceof Response) return ctx;
  // Por dentro las rutas no llevan el prefijo: `/admin/api/pedidos` se atiende como `/api/pedidos`.
  const interna = new URL(url);
  interna.pathname = url.pathname.slice('/admin'.length);

  try {
    const deSesion = await manejarSesionAdmin(request, interna, { ...ctx, correo });
    if (deSesion) return deSesion;

    const token = tokenDeCookie(request);
    const sesion = await ctx.cuentas.sesionDe(token, ahoraSegundos);
    if (!esDelAdministrador(sesion?.usuario, correo)) return error(401, 'Entra con tu RUT y tu clave.');

    const clientes = new RepositorioClientes(env.DB as BaseDatos);
    const respuesta =
      (await manejarUsuarios(request, interna, { ...ctx, yo: sesion.usuario })) ??
      (await manejarRuta(request, interna, {
        repositorio: ctx.repositorio,
        puntos: new RepositorioPuntos(env.DB as BaseDatos),
        seguimiento: new RepositorioSeguimiento(env.DB as BaseDatos),
        entregas: new RepositorioEntregas(env.DB as BaseDatos),
        ahoraSegundos,
      })) ??
      (await manejarClientes(request, interna, {
        clientes,
        repositorio: ctx.repositorio,
        fijos: new RepositorioFijos(env.DB as BaseDatos),
        puntos: new RepositorioPuntos(env.DB as BaseDatos),
        ahoraSegundos,
        correo,
        comprobantes: env.COMPROBANTES,
        fotosDeEntrega: env.FOTOS_ENTREGA,
      })) ??
      (await manejarComprobantes(request, interna, {
        repositorio: ctx.repositorio,
        kv: env.COMPROBANTES,
        fotos: env.FOTOS_ENTREGA,
        ahoraSegundos,
      })) ??
      (await manejarPush(request, interna, { db: env.DB as BaseDatos, entorno: env, correo, ahoraSegundos })) ??
      (await manejarBot(request, interna, { db: env.DB as BaseDatos, correo, ahoraSegundos })) ??
      (await manejarCobros(request, interna, {
        cobros: new RepositorioCobros(env.DB as BaseDatos),
        repositorio: ctx.repositorio,
        ahoraSegundos,
        correo,
      })) ??
      (await manejarTablero(request, interna, { db: env.DB as BaseDatos, ahoraSegundos })) ??
      (await manejarApi(request, interna, {
        repositorio: ctx.repositorio,
        correo,
        ahoraSegundos,
        clientes,
        cobros: new RepositorioCobros(env.DB as BaseDatos),
        entregas: new RepositorioEntregas(env.DB as BaseDatos),
        respaldo: new RepositorioRespaldo(env.DB as BaseDatos),
        dias: new RepositorioDiasSinReparto(env.DB as BaseDatos),
        sobrantes: new RepositorioSobrantes(env.DB as BaseDatos),
        seguimiento: new RepositorioSeguimiento(env.DB as BaseDatos),
        baseDeMensajes: env.DB as BaseDatos,
      }));
    if (sesion?.renovada && token) respuesta.headers.append('set-cookie', cookieDeSesion(token, true, ctx.cookieSegura));
    return respuesta;
  } catch (falla) {
    console.error('Error en la administración:', falla instanceof Error ? falla.message : falla);
    return error(500, 'No se pudo completar. Intenta de nuevo.');
  }
}

/** El aviso de privacidad (D116): solo existe cuando el dueño lo publicó y sus datos están completos; si no, 404. */
async function paginaDePrivacidad(url: URL, env: EntornoPanel): Promise<Response> {
  const datos = datosDePrivacidad(env);
  if (!datos) return texto(404, 'No existe.');
  const plantilla = await archivo(env, url, '/privacidad');
  if (!plantilla.ok) return texto(404, 'No existe.');
  return new Response(pintarPrivacidad(await plantilla.text(), datos), {
    headers: { 'content-type': 'text/html; charset=utf-8' },
  });
}

/** Un archivo del servidor de archivos, siguiendo una redirección (`/x.html` → `/x`) una sola vez. */
async function archivo(env: EntornoPanel, url: URL, ruta: string, conocido: string | null = null): Promise<Response> {
  // `conocido`: la versión que el navegador ya tiene; si sigue igual, se responde 304 sin mandarla de nuevo.
  let respuesta = await env.ASSETS.fetch(new Request(new URL(ruta, url), { headers: conocido ? { 'if-none-match': conocido } : {} }));
  const destino = respuesta.headers.get('location');
  if (respuesta.status >= 300 && respuesta.status < 400 && destino) respuesta = await env.ASSETS.fetch(new Request(new URL(destino, url)));
  return respuesta;
}

/** La página para conectar el número de WhatsApp (D116): solo existe el día de la conexión; el resto del tiempo, 404. */
async function paginaDeConexion(url: URL, env: EntornoPanel): Promise<Response> {
  const datos = datosDeConexion(env);
  if (!datos) return texto(404, 'No existe.');
  if (url.pathname === '/conectar.js') return archivo(env, url, '/conectar.js');
  const plantilla = await archivo(env, url, '/conectar');
  if (!plantilla.ok) return texto(404, 'No existe.');
  return new Response(pintarConexion(await plantilla.text(), datos), { headers: { 'content-type': 'text/html; charset=utf-8' } });
}

async function atender(request: Request, env: EntornoPanel, segundoPlano: SegundoPlano): Promise<Response> {
  const url = new URL(request.url);
  const ruta = url.pathname;
  if (ruta === '/salud') return texto(200, 'ok');
  const ahoraSegundos = Math.floor(Date.now() / 1000);

  if (ruta === '/admin' || ruta.startsWith('/admin/')) {
    // Dirección pública con la administración aparte (D56, opción 1): aquí nunca se sirve nada de administración.
    const aparte = administracionAparte(env);
    if (aparte) {
      if ((ruta === '/admin' || ruta === '/admin/') && esLectura(request)) return Response.redirect(`${aparte}/admin/`, 302);
      return texto(404, 'No existe.');
    }
    const acceso = await autenticar(request, env, ahoraSegundos);
    if (!acceso.ok) return texto(acceso.estado, acceso.motivo);
    if (ruta.startsWith('/admin/api/')) return apiDeAdministracion(request, url, env, acceso.correo, ahoraSegundos);
    if (!esLectura(request)) return texto(405, 'Método no permitido.');
    return env.ASSETS.fetch(request);
  }

  if (ruta.startsWith('/api/')) return apiPublica(request, url, env, ahoraSegundos, segundoPlano);
  if (!esLectura(request)) return texto(405, 'Método no permitido.');
  if (ESTATICOS_PUBLICOS.has(ruta) || ES_ICONO.test(ruta)) return env.ASSETS.fetch(request);
  const deLaBiblioteca = BIBLIOTECA_DEL_REPARTIDOR[ruta];
  if (deLaBiblioteca) return archivo(env, url, deLaBiblioteca, request.headers.get('if-none-match'));
  if (ruta === '/privacidad') return paginaDePrivacidad(url, env);
  if (ruta === '/conectar' || ruta === '/conectar.js') return paginaDeConexion(url, env);
  return texto(404, 'No existe.');
}

export default {
  async fetch(request: Request, env: EntornoPanel, ctx?: { waitUntil(tarea: Promise<unknown>): void }): Promise<Response> {
    const segundoPlano = ctx && ((tarea: Promise<unknown>) => ctx.waitUntil(tarea));
    return conCabeceras(await atender(request, env, segundoPlano), new URL(request.url).pathname);
  },

  /** Solo la administración tiene tarea programada (`wrangler.panel.toml`): vigila que el bot siga andando (D158). */
  async scheduled(evento: { scheduledTime: number }, env: EntornoPanel, ctx: { waitUntil(tarea: Promise<unknown>): void }): Promise<void> {
    ctx.waitUntil(vigilarAlBot(env, new Date(evento.scheduledTime)));
  },
};
