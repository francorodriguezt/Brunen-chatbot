/** Hoy: lo que hay que hacer ahora (D70), y el sondeo que mantiene la pantalla al día. Parte de la pantalla de administración (D139). */

import { cargarAvisos } from '/admin/modulos/avisos.js';
import { cargarBot, frasesDelBot } from '/admin/modulos/bot.js';
import { cargarClientes, mostrarParteDeClientes } from '/admin/modulos/clientes.js';
import { cargarCobros } from '/admin/modulos/cobros.js';
import { $, AVISOS_URGENTES, INTERVALO_MS, INTERVALO_OCULTO_MS, debeRecargar, estado, h } from '/admin/modulos/comun.js';
import { cargarEquipo } from '/admin/modulos/equipo.js';
import { elegirParte } from '/admin/modulos/finanzas.js';
import { fechaLarga, formatoHora, hoyEnSantiago, pesos, sumarDias } from '/admin/modulos/formatos.js';
import { cargarPedidos } from '/admin/modulos/por-confirmar.js';
import { cargarReparto, mostrarParteDelReparto, ventanaEnTexto } from '/admin/modulos/reparto.js';
import { actualizarTitulo, api, avisar, marcarConexion } from '/admin/modulos/servidor.js';
import { avisarDeNovedades } from '/admin/modulos/sonidos.js';
import { icono, pintarTablero } from '/admin/modulos/tablero.js';
import { activarVista, limpiarBusqueda, pintarFiltros } from '/admin/modulos/vistas.js';

// ---- Hoy: lo que hay que hacer ahora, en una pantalla (D70) ----

export const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
/** "60 bidones de 20 L" o, con otros tamaños encima, "60 de 20 L y 8 de 12 y 10 L": solo los de 20 L cuentan para el furgón (D111). */
export function textoDeCarga(carga) {
  const otros = carga.totalBidones - carga.de20L;
  if (otros <= 0) return `${carga.de20L} ${carga.de20L === 1 ? 'bidón' : 'bidones'} de 20 L`;
  return carga.de20L > 0 ? `${carga.de20L} de 20 L y ${otros} de 12 y 10 L` : `${otros} de 12 y 10 L`;
}

export const bidonesDe = (reparto) => Object.values(reparto?.carga ?? {}).reduce((suma, n) => suma + (Number(n) || 0), 0);

/** El próximo día de reparto después de hoy: el domingo no se reparte. */
export function proximoDiaDeReparto(hoy) {
  const manana = sumarDias(hoy, 1);
  return new Date(`${manana}T12:00:00Z`).getUTCDay() === 0 ? sumarDias(hoy, 2) : manana;
}

/**
 * "Les toca pedir" recorre todos los pedidos (D58): en Hoy se pide como mucho cada 30 minutos, no en cada sondeo. Un
 * cliente que se atrasa no cambia de un minuto a otro, y así no se gastan las lecturas gratis de la base.
 */
export const PORPEDIR_VIGENCIA_MS = 30 * 60 * 1000;
export let porPedirGuardado = { en: 0, valor: null };
export async function porPedirDeHoy() {
  if (porPedirGuardado.valor && Date.now() - porPedirGuardado.en < PORPEDIR_VIGENCIA_MS) return porPedirGuardado.valor;
  const valor = await api('/api/clientes/por-pedir');
  porPedirGuardado = { en: Date.now(), valor };
  return valor;
}

/** Cómo está el bot (D157). Cada 10 minutos basta, y así el conteo de sus mensajes no gasta lecturas de la base en cada vuelta. */
const BOT_VIGENCIA_MS = 10 * 60 * 1000;
let botGuardado = { en: 0, valor: null };
/** Al pausarlo o encenderlo, Hoy lo muestra enseguida. */
export function olvidarBotDeHoy() {
  botGuardado = { en: 0, valor: null };
}
async function botDeHoy() {
  if (botGuardado.valor && Date.now() - botGuardado.en < BOT_VIGENCIA_MS) return botGuardado.valor;
  const { latido, resumen, pausa } = await api('/api/bot');
  botGuardado = { en: Date.now(), valor: { latido, pausa, sinRevisar: resumen.mensajes - resumen.bien - resumen.mal } };
  return botGuardado.valor;
}

/**
 * Las cifras del tablero (D172). Leen los últimos 14 días: se piden solo si cambió algún pedido (el resumen trae la hora
 * del último cambio), si cambió el día o si pasaron 10 minutos. La recarga de cada minuto no las vuelve a pedir.
 */
export const TABLERO_VIGENCIA_MS = 10 * 60 * 1000;
let tableroGuardado = { en: 0, marca: '', valor: null };
export function tableroVigente(guardado, { hoy, ultimoCambio, ahora }) {
  return guardado.valor !== null && guardado.marca === `${hoy}|${ultimoCambio}` && ahora - guardado.en < TABLERO_VIGENCIA_MS;
}
async function tableroDeHoy(hoy) {
  const ultimoCambio = estado.resumen?.ultimaActualizacionDePedidos ?? 0;
  if (tableroVigente(tableroGuardado, { hoy, ultimoCambio, ahora: Date.now() })) return tableroGuardado.valor;
  const valor = await api(`/api/tablero?fecha=${hoy}`);
  tableroGuardado = { en: Date.now(), marca: `${hoy}|${ultimoCambio}`, valor };
  return valor;
}

export async function cargarHoy() {
  const hoy = hoyEnSantiago();
  const siguiente = proximoDiaDeReparto(hoy);
  const turno = ++estado.turnoDeCarga;
  const resultados = await Promise.allSettled([
    api(`/api/reparto?fecha=${hoy}`),
    api(`/api/reparto?fecha=${siguiente}`),
    api('/api/avisos?estado=abierto'),
    porPedirDeHoy(),
    botDeHoy(),
    api('/api/pedidos?grupo=atrasados'),
    tableroDeHoy(hoy),
  ]);
  if (turno !== estado.turnoDeCarga) return;
  if (resultados.every((r) => r.status === 'rejected')) throw resultados[0].reason; // sin conexión: lo avisa quien llamó
  const [repartoHoy, repartoSiguiente, avisos, porPedir, bot, atrasados, tablero] = resultados.map((r) =>
    r.status === 'fulfilled' ? r.value : null,
  );
  const datos = {
    hoy,
    siguiente,
    resumen: estado.resumen,
    repartoHoy,
    repartoSiguiente: repartoSiguiente?.reparto ?? null,
    cerradoSiguiente: repartoSiguiente?.sinReparto ?? null,
    avisos: avisos?.avisos ?? null,
    porPedir: porPedir?.clientes?.length ?? null,
    bot,
    atrasados: atrasados?.pedidos?.length ?? 0,
    tablero,
  };
  const firma = JSON.stringify(datos);
  if (firma === estado.firmas.hoy) return;
  estado.firmas.hoy = firma;
  pintarHoy(datos);
}

export function filaDeHoy({ texto, detalle, tono = '', iconoDe, alTocar }) {
  return h(
    'li',
    {},
    h(
      'button',
      { type: 'button', clase: `fila-hoy ${tono}`, onclick: alTocar },
      h('span', { clase: 'fila-hoy-icono' }, icono(iconoDe)),
      h('span', { clase: 'fila-hoy-texto' }, texto),
      detalle ? h('span', { clase: 'fila-hoy-detalle' }, detalle) : null,
    ),
  );
}

/**
 * Mientras quedan entregas hoy: dónde se vio al repartidor y lo que viene (especificación móvil, D92). Se muestra la hora
 * de la última ubicación, no "hace N min": la pantalla no se vuelve a dibujar si nada cambió y ese texto quedaría viejo.
 * Las próximas entregas, solo con la ruta publicada: sin ella no se sabe el orden.
 */
export function filasDelRepartidor(repartoHoy, irAParada) {
  const reparto = repartoHoy?.reparto;
  const seguimiento = repartoHoy?.seguimiento ?? null;
  const entregas = repartoHoy?.entregas ?? {};
  if (!reparto) return [];
  const pendientes = reparto.paradas.filter((p) => p.estado !== 'Entregado' && !entregas[p.idPedido]?.noEntregado);
  if (pendientes.length === 0) return [];
  const filas = [];
  const r = seguimiento?.repartidor ?? null;
  if (r) {
    const hora = formatoHora.format(new Date(r.en * 1000));
    filas.push(
      filaDeHoy({
        texto: r.enVivo ? `${r.nombre || 'Repartidor'} · en vivo` : `${r.nombre || 'Repartidor'} · última ubicación a las ${hora}`,
        detalle: r.enVivo ? `Última ubicación: ${hora}` : 'Se actualiza mientras tiene la app abierta en la ruta',
        tono: r.enVivo ? 'en-vivo' : 'tranquila',
        iconoDe: 'pin',
        alTocar: () => irAParada(seguimiento.siguiente),
      }),
    );
  } else if (seguimiento) {
    filas.push(
      filaDeHoy({
        texto: 'Sin ubicación del repartidor hoy',
        // Inició la ruta (hay una parada en curso, D140) pero no comparte su ubicación, o todavía no llega la primera.
        detalle: seguimiento.enCurso
          ? 'Ya inició la ruta en su app, sin compartir su ubicación'
          : 'Aparece cuando inicia la ruta en su app',
        tono: 'tranquila',
        iconoDe: 'pin',
        alTocar: () => irAParada(null),
      }),
    );
  }
  const publicacion = repartoHoy?.publicacion ?? null;
  if (reparto.publicada && publicacion && publicacion.vistaVersion !== null && publicacion.vistaVersion < publicacion.version) {
    filas.push(
      filaDeHoy({
        texto: `El repartidor no ha visto el cambio de ruta de las ${formatoHora.format(new Date(publicacion.publicadaEn * 1000))}`,
        detalle: 'Avísale por WhatsApp para que revise su app',
        tono: 'con-algo',
        iconoDe: 'alerta',
        alTocar: () => irAParada(null),
      }),
    );
  }
  if (reparto.publicada) {
    const quien = (p) => `${p.nombre || p.direccion || 'Sin nombre'}${p.comuna ? ` (${p.comuna})` : ''}`;
    const [primera, ...resto] = pendientes;
    const ventana = seguimiento?.horas?.[primera.idPedido];
    const despues = resto.slice(0, 2).map(quien);
    const masAun = resto.length - despues.length;
    filas.push(
      filaDeHoy({
        // Con la ruta iniciada en su app, la que sigue es la que está haciendo: "En curso" (D140).
        texto: `${seguimiento?.enCurso === primera.idPedido ? 'En curso' : resto.length === 0 ? 'Última entrega' : 'Siguiente'}: ${quien(primera)}${ventana ? ` · ${ventanaEnTexto(ventana)} aprox.` : ''}`,
        detalle: despues.length > 0 ? `Después: ${despues.join(', ')}${masAun > 0 ? ` y ${plural(masAun, 'más', 'más')}` : ''}` : null,
        iconoDe: 'despues',
        alTocar: () => irAParada(primera.idPedido),
      }),
    );
  }
  return filas;
}

/** Sin latido (recién publicado, o falta la migración) no se muestra nada: no es algo que hacer. */
function filaDelBot(bot) {
  if (!bot?.latido && !bot?.pausa) return null;
  const { texto, detalle, tono } = frasesDelBot(bot.latido, Date.now(), bot.pausa);
  return filaDeHoy({
    texto,
    detalle:
      detalle ?? (bot.sinRevisar > 0 ? `${plural(bot.sinRevisar, 'respuesta', 'respuestas')} sin revisar: marca si estuvo bien` : null),
    tono,
    iconoDe: 'bot',
    alTocar: () => void activarVista('bot'),
  });
}

export function pintarHoy({
  hoy,
  siguiente,
  resumen,
  repartoHoy,
  repartoSiguiente,
  cerradoSiguiente = null,
  avisos,
  porPedir,
  bot = null,
  atrasados = 0,
  tablero = null,
}) {
  const cerradoHoy = repartoHoy?.sinReparto ?? null;
  $('titulo-hoy').textContent = fechaLarga(hoy);
  const porConfirmar = resumen?.porConfirmar ?? 0;
  const urgentes = avisos ? avisos.filter((a) => AVISOS_URGENTES.has(a.tipo)).length : 0;
  const abiertos = avisos ? avisos.length : (resumen?.avisosAbiertos ?? 0);
  const reparto = repartoHoy?.reparto ?? null;
  const caja = repartoHoy?.caja ?? null;
  const paradas = reparto?.paradas.length ?? 0;

  // La respuesta a "¿cómo va el día?" en una frase.
  const frase = [
    paradas > 0 ? `${reparto.entregadas} de ${plural(paradas, 'entrega', 'entregas')}` : null,
    caja && caja.efectivo.esperado > 0
      ? `${pesos.format(caja.efectivo.cobrado)} de ${pesos.format(caja.efectivo.esperado)} en efectivo`
      : null,
    porConfirmar > 0 ? `${porConfirmar} por confirmar` : null,
    urgentes > 0 ? plural(urgentes, 'aviso urgente', 'avisos urgentes') : null,
  ].filter(Boolean);
  $('frase-hoy').textContent = frase.length > 0 ? `${frase.join(' · ')}.` : 'Sin entregas para hoy y nada pendiente.';

  const irAPedidos = (grupo = 'por_confirmar') => {
    estado.grupo = grupo;
    estado.fecha = '';
    limpiarBusqueda();
    $('filtro-fecha').value = '';
    pintarFiltros();
    void activarVista('pedidos');
  };
  const irAlReparto = async (fecha, idParada = null) => {
    estado.fechaReparto = fecha;
    await activarVista('reparto');
    if (idParada) mostrarParteDelReparto('paradas', { recordar: false });
    if (idParada) document.getElementById(`parada-${idParada}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  pintarTablero(tablero, {
    porConfirmar,
    reparto,
    cerradoHoy,
    ir: {
      pedidos: irAPedidos,
      reparto: () => void irAlReparto(hoy),
      finanzas: () => {
        elegirParte('resumen');
        void activarVista('cobros');
      },
    },
  });

  const problemasDelReparto = caja
    ? [
        caja.noSePudo > 0 ? `${caja.noSePudo} no se ${caja.noSePudo === 1 ? 'pudo' : 'pudieron'} entregar` : null,
        caja.efectivo.entregadosSinCobrar > 0
          ? `${plural(caja.efectivo.entregadosSinCobrar, 'efectivo', 'efectivos')} sin marcar cobrado`
          : null,
      ].filter(Boolean)
    : [];
  const filas = [
    // Lo que quedó de otro día va primero y solo si existe (D165): si nadie lo mira, ese cliente se queda sin agua.
    atrasados > 0
      ? filaDeHoy({
          texto: `${plural(atrasados, 'pedido quedó', 'pedidos quedaron')} sin entregar de días anteriores`,
          detalle: 'Pásalos a otro día o márcalos como entregados',
          tono: 'urgente',
          iconoDe: 'alerta',
          alTocar: () => irAPedidos('atrasados'),
        })
      : null,
    filaDeHoy({
      texto: porConfirmar > 0 ? `${plural(porConfirmar, 'pedido', 'pedidos')} por confirmar` : 'Nada por confirmar',
      detalle: porConfirmar > 0 ? 'Puedes elegir varios y confirmarlos juntos' : 'Cuando llegue uno, suena un aviso',
      tono: porConfirmar > 0 ? 'con-algo' : 'tranquila',
      iconoDe: 'pedidos',
      alTocar: () => irAPedidos(),
    }),
    filaDeHoy({
      texto: abiertos > 0 ? `${plural(abiertos, 'aviso abierto', 'avisos abiertos')}` : 'Sin avisos abiertos',
      detalle:
        urgentes > 0
          ? `${plural(urgentes, 'es urgente', 'son urgentes')}: reclamo, problema en el reparto o falla`
          : abiertos > 0
            ? 'Comprobantes, facturas y mensajes para una persona'
            : null,
      tono: urgentes > 0 ? 'urgente' : abiertos > 0 ? 'con-algo' : 'tranquila',
      iconoDe: 'avisos',
      alTocar: () => {
        estado.estadoDeAvisos = 'abierto';
        pintarFiltros();
        void activarVista('avisos');
      },
    }),
    filaDeHoy({
      texto:
        cerradoHoy !== null
          ? `Hoy no hay reparto${cerradoHoy ? ` (${cerradoHoy})` : ''}`
          : paradas > 0
            ? `Reparto de hoy: ${reparto.entregadas} de ${plural(paradas, 'entrega', 'entregas')}`
            : 'Hoy no hay entregas confirmadas',
      detalle:
        cerradoHoy !== null && paradas + (reparto?.sinConfirmar ?? 0) > 0
          ? `Tiene ${plural(paradas + reparto.sinConfirmar, 'pedido', 'pedidos')}: cámbialos de día`
          : problemasDelReparto.length > 0
            ? `${problemasDelReparto.join(' · ')}`
            : paradas > 0
              ? [
                  plural(bidonesDe(reparto), 'bidón', 'bidones'),
                  // Lo que el bot confirmó solo (D126) nadie lo ha mirado: se avisa para darle una vuelta (D145).
                  reparto.confirmadasPorElBot > 0
                    ? `${plural(reparto.confirmadasPorElBot, 'confirmada sola por el bot', 'confirmadas solas por el bot')}`
                    : null,
                ]
                  .filter(Boolean)
                  .join(' · ')
              : reparto?.sinConfirmar > 0
                ? `${plural(reparto.sinConfirmar, 'pedido de hoy está', 'pedidos de hoy están')} sin confirmar`
                : null,
      tono:
        cerradoHoy !== null
          ? paradas + (reparto?.sinConfirmar ?? 0) > 0
            ? 'urgente'
            : 'tranquila'
          : problemasDelReparto.length > 0
            ? 'urgente'
            : paradas > 0
              ? 'con-algo'
              : 'tranquila',
      iconoDe: 'reparto',
      alTocar: () => irAlReparto(hoy),
    }),
    ...(cerradoHoy === null ? filasDelRepartidor(repartoHoy, (idParada) => irAlReparto(hoy, idParada)) : []),
    repartoSiguiente
      ? (() => {
          const pedidosSiguiente = repartoSiguiente.paradas.length + repartoSiguiente.sinConfirmar;
          if (cerradoSiguiente !== null) {
            return filaDeHoy({
              texto: `El ${fechaLarga(siguiente)} no hay reparto${cerradoSiguiente ? ` (${cerradoSiguiente})` : ''}`,
              detalle:
                pedidosSiguiente > 0
                  ? `Tiene ${plural(pedidosSiguiente, 'pedido', 'pedidos')}: cámbialos de día`
                  : 'El bot no lo ofrece a los clientes',
              tono: pedidosSiguiente > 0 ? 'urgente' : 'tranquila',
              iconoDe: 'calendario',
              alTocar: () => irAlReparto(siguiente),
            });
          }
          return filaDeHoy({
            texto:
              repartoSiguiente.paradas.length > 0
                ? `${plural(repartoSiguiente.paradas.length, 'entrega', 'entregas')} para el ${fechaLarga(siguiente)}`
                : `Nada confirmado para el ${fechaLarga(siguiente)}`,
            detalle:
              [
                repartoSiguiente.paradas.length > 0 ? plural(bidonesDe(repartoSiguiente), 'bidón', 'bidones') : null,
                repartoSiguiente.sinConfirmar > 0 ? `${repartoSiguiente.sinConfirmar} sin confirmar` : null,
              ]
                .filter(Boolean)
                .join(' · ') || null,
            tono: pedidosSiguiente > 0 ? 'con-algo' : 'tranquila',
            iconoDe: 'calendario',
            alTocar: () => irAlReparto(siguiente),
          });
        })()
      : null,
    porPedir !== null
      ? filaDeHoy({
          texto: porPedir > 0 ? `A ${plural(porPedir, 'cliente le toca', 'clientes les toca')} pedir` : 'Ningún cliente atrasado',
          detalle: porPedir > 0 ? 'Escríbeles antes de que se queden sin agua' : null,
          tono: porPedir > 0 ? 'con-algo' : 'tranquila',
          iconoDe: 'clientes',
          alTocar: () => {
            void activarVista('clientes');
            mostrarParteDeClientes('por-pedir');
          },
        })
      : null,
    filaDelBot(bot),
  ].filter(Boolean);
  $('lista-hoy').replaceChildren(...filas);
}

export async function recargarVistaActual() {
  try {
    await {
      hoy: cargarHoy,
      pedidos: cargarPedidos,
      clientes: cargarClientes,
      reparto: cargarReparto,
      cobros: cargarCobros,
      avisos: cargarAvisos,
      equipo: cargarEquipo,
      bot: cargarBot,
    }[estado.vista]();
    estado.ultimaCarga = Date.now();
    estado.porRecargar = false;
    // Que se vea de cuándo son los datos: si el teléfono estuvo sin señal, la hora queda atrás (Prompt Maestro, D88).
    $('actualizado').replaceChildren(
      h('span', { clase: 'actualizado-palabra' }, 'Actualizado '),
      formatoHora.format(new Date(estado.ultimaCarga)),
    );
    $('actualizado').hidden = false;
  } catch (falla) {
    avisar(falla.message, true);
  }
}

/** Después de una acción propia: se recarga la lista y se actualizan los contadores sin sonar por lo que uno mismo hizo. */
export async function refrescar() {
  // En orden: las cifras de Hoy se piden de nuevo solo si el resumen trae un cambio, así que el resumen va primero.
  await sondear({ silencioso: true });
  await recargarVistaActual();
}

export function pintarContadores({ porConfirmar, avisosAbiertos }) {
  for (const [id, cantidad] of [
    ['cuenta-pedidos', porConfirmar],
    ['cuenta-avisos', avisosAbiertos],
  ]) {
    $(id).hidden = cantidad === 0;
    $(id).textContent = String(cantidad);
  }
  actualizarTitulo();
}

/** Pregunta lo mínimo al servidor y recién recarga la lista si algo cambió (o si pasó un minuto, por si acaso): `debeRecargar`. */
export async function sondear({ silencioso = false } = {}) {
  if (!silencioso) {
    if (estado.sondeando) return; // ya hay una consulta en camino
    estado.sondeando = true;
  }
  try {
    const { resumen } = await api('/api/estado');
    const volvio = estado.sinConexion;
    marcarConexion(true);
    const anterior = estado.resumen;
    estado.resumen = resumen;
    pintarContadores(resumen);
    if (silencioso) return;
    if (anterior) avisarDeNovedades(anterior, resumen);
    if (!anterior || Object.keys(resumen).some((clave) => resumen[clave] !== anterior[clave])) estado.porRecargar = true;
    const hace = Date.now() - estado.ultimaCarga;
    if (debeRecargar({ vista: estado.vista, oculta: document.hidden, volvio, cambio: estado.porRecargar, hace }))
      await recargarVistaActual();
  } catch (falla) {
    // La sesión vencida ya quedó marcada dentro de `api`.
    if (!falla.sesionVencida) marcarConexion(false, falla.message);
  } finally {
    if (!silencioso) estado.sondeando = false;
  }
}

export function programarSondeo() {
  setTimeout(
    async () => {
      await sondear(); // no lanza: los fallos quedan en el aviso de conexión
      programarSondeo();
    },
    document.hidden ? INTERVALO_OCULTO_MS : INTERVALO_MS,
  );
}
