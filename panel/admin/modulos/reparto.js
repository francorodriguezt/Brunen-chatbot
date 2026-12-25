/** Reparto del día. Parte de la pantalla de administración (D139). */

import { crearRutaDelDia } from '/admin/mapa.js';
import { entregarPedido } from '/admin/modulos/avisar.js';
import { verPedido } from '/admin/modulos/avisos.js';
import { $, ESTADOS, TAMANOS_DE_MAYOR_A_MENOR, boton, estado, h } from '/admin/modulos/comun.js';
import {
  cargarDiasSiFaltan,
  cargarDiasSinReparto,
  cargarEstadisticas,
  olvidarEstadisticas,
  verPorConfirmarDelDia,
} from '/admin/modulos/dias-sin-reparto.js';
import { bloqueDelFurgon } from '/admin/modulos/furgon.js';
import { enlaceWhatsApp, fechaLarga, formatoHora, hoyEnSantiago, pesos, sumarDias } from '/admin/modulos/formatos.js';
import { bloqueDeEntrega } from '/admin/modulos/fotos.js';
import { recargarVistaActual, textoDeCarga } from '/admin/modulos/hoy.js';
import { avisarALosQueFaltan } from '/admin/modulos/mensajes.js';
import { api, avisar } from '/admin/modulos/servidor.js';
import { barraDeAvance, plural } from '/admin/modulos/tablero.js';

// ---- Reparto del día ----

/** Copia al portapapeles; si el navegador no deja, muestra el texto ya seleccionado para copiarlo a mano. */
export async function copiar(texto, mensaje) {
  try {
    await navigator.clipboard.writeText(texto);
    avisar(mensaje);
  } catch {
    $('texto-copiar').value = texto;
    $('dialogo-copiar').showModal();
    $('texto-copiar').select();
  }
}

/** El resumen para mandarle al dueño al terminar (D161): sin datos de clientes. */
async function copiarResumen(fecha) {
  try {
    const { texto } = await api(`/api/reparto/resumen?fecha=${encodeURIComponent(fecha)}`);
    await copiar(texto, 'Resumen copiado: pégalo en WhatsApp.');
  } catch (falla) {
    avisar(falla.message, true);
  }
}

/** La última comparación pedida: no se vuelve a pedir mientras no haya una entrega nueva. */
let tramosGuardados = { clave: '', datos: null };
const MOTIVOS_TRAMO = { recarga: 'hubo una recarga', sin_punto: 'sin punto en el mapa', pausa: 'pausa larga', juntas: 'marcadas juntas' };

/** Horas reales contra las calculadas (D212), al final del cierre. Se pide aparte: si falla, el cierre se ve igual. */
async function agregarTramos(fecha, entregadas) {
  const clave = `${fecha}:${entregadas}`;
  let datos = tramosGuardados.clave === clave ? tramosGuardados.datos : null;
  if (!datos) {
    try {
      datos = await api(`/api/ruta/tramos?fecha=${encodeURIComponent(fecha)}`);
    } catch {
      return;
    }
    tramosGuardados = { clave, datos };
  }
  if (estado.fechaReparto !== fecha || datos.tramos.length === 0) return;
  const minutos = (n) => `${Math.round(n)} min`;
  const caja = $('parte-cierre');
  caja.querySelector('.tramos-dia')?.remove(); // la pantalla se pudo pintar de nuevo mientras llegaba la respuesta
  caja.append(
    h(
      'div',
      { clase: 'cierre-dia tramos-dia' },
      h('h3', {}, 'Horas reales y calculadas'),
      h('p', {}, datos.resumen),
      h(
        'details',
        {},
        h('summary', {}, 'Ver cada tramo'),
        h(
          'ul',
          {},
          ...datos.tramos.map((t) =>
            h(
              'li',
              { clase: t.cuenta ? '' : 'suave' },
              `${t.desde} → ${t.hasta}: ${minutos(t.realMin)}`,
              t.calculadoMin === null ? '' : ` (calculado ${minutos(t.calculadoMin)})`,
              t.cuenta ? '' : ` · no cuenta: ${MOTIVOS_TRAMO[t.noCuenta] ?? t.noCuenta}`,
            ),
          ),
        ),
      ),
      h(
        'p',
        { clase: 'suave' },
        'De una entrega a la siguiente, con 5 minutos por parada. Sirve para ajustar la velocidad de las calles; no ve el tráfico del momento.',
      ),
    ),
  );
}

/** Lo que anotó el repartidor en esa parada (fase D, D61). */
export function lineasDeEntrega(entrega, motivos, parada) {
  if (!entrega) return [];
  const lineas = [];
  if (entrega.noEntregado && parada.estado !== 'Entregado') {
    lineas.push(
      h(
        'span',
        { clase: 'falta' },
        `No se pudo: ${motivos?.[entrega.noEntregado.motivo] ?? entrega.noEntregado.motivo} (${formatoHora.format(new Date(entrega.noEntregado.en * 1000))})`,
      ),
    );
  }
  if (entrega.entregadoEn)
    lineas.push(h('span', { clase: 'suave' }, `Entregó a las ${formatoHora.format(new Date(entrega.entregadoEn * 1000))}`));
  if (entrega.vaciosRetirados !== null)
    lineas.push(h('span', {}, h('b', {}, 'Retiró: '), `${entrega.vaciosRetirados} ${entrega.vaciosRetirados === 1 ? 'vacío' : 'vacíos'}`));
  if (entrega.cobrado !== null) lineas.push(h('span', {}, h('b', {}, 'Cobró: '), pesos.format(entrega.cobrado)));
  if (entrega.nota) lineas.push(h('span', {}, h('b', {}, 'Nota: '), entrega.nota));
  return lineas;
}

/** "12:05–12:25": la ventana de llegada estimada (D80), en hora de Santiago. */
export const ventanaEnTexto = (v) => `${formatoHora.format(new Date(v.desde * 1000))}–${formatoHora.format(new Date(v.hasta * 1000))}`;

export function tarjetaDeParada(parada, entrega, motivos, mensaje, seguimiento = null) {
  const siguiente = seguimiento?.siguiente === parada.idPedido;
  const llegada = seguimiento?.horas?.[parada.idPedido] ?? null;
  // Con la ruta iniciada en su app, la primera parada que falta va "En curso" (D140); si no, "Siguiente" cuando se sabe.
  const enCurso = seguimiento?.enCurso === parada.idPedido;
  const insignia = enCurso
    ? { texto: 'En curso', color: 'azul' }
    : siguiente
      ? { texto: 'Siguiente', color: 'azul' }
      : (ESTADOS[parada.estado] ?? { texto: parada.estado, color: '' });
  const pedido = { id: parada.idPedido, nombre: parada.nombre, telefono: parada.telefono, actualizadoEn: parada.actualizadoEn };
  // Lo que más hace aquí la administración es mandarle la parada al repartidor; "Entregado" lo marca él desde su app,
  // y queda aquí solo para cuando avisa por teléfono. "En ruta" sigue en la tarjeta del pedido.
  const pendiente = parada.estado === 'Confirmado' || parada.estado === 'En_Ruta';
  const acciones = pendiente ? [boton('Entregado', 'boton boton-chico', () => entregarPedido(pedido))] : [];
  const bidones = TAMANOS_DE_MAYOR_A_MENOR.filter(([tipo]) => parada.bidones[tipo] > 0)
    .map(([tipo, texto]) => `${parada.bidones[tipo]} × ${texto}`)
    .join(', ');
  const dato = (nombre, valor) => h('span', {}, h('b', {}, `${nombre}: `), valor);
  return h(
    'article',
    { clase: `tarjeta parada${parada.estado === 'Entregado' ? ' hecha' : ''}`, id: `parada-${parada.idPedido}` },
    h(
      'div',
      { clase: 'tarjeta-cabecera' },
      h('span', { clase: 'orden' }, String(parada.orden)),
      h('strong', { clase: 'direccion' }, [parada.direccion, parada.comuna].filter(Boolean).join(', ') || 'Sin dirección'),
      h('span', { clase: `insignia ${insignia.color}` }, insignia.texto),
    ),
    h('div', { clase: 'cliente' }, parada.nombre ? h('span', {}, parada.nombre) : null, enlaceWhatsApp(parada.telefono)),
    h(
      'div',
      { clase: 'datos' },
      // Para responderle al cliente que pregunta: una ventana aproximada, nunca una promesa (D80).
      llegada ? dato('Llegaría', `${ventanaEnTexto(llegada)} aprox.`) : null,
      dato('Deja', bidones || 'sin bidones'),
      dato('Cobra', parada.total === null ? h('span', { clase: 'falta' }, 'sin precio') : pesos.format(parada.total)),
      parada.envasesARetirar > 0 ? dato('Vacíos extra', `${parada.envasesARetirar} además del cambio`) : null,
      parada.notas ? dato('Notas', parada.notas) : null,
      ...lineasDeEntrega(entrega, motivos, parada),
    ),
    bloqueDeEntrega(parada.idPedido, entrega?.fotoEn),
    h(
      'div',
      { clase: 'acciones' },
      // Mientras el repartidor no use su aplicación, se le manda un mensaje por parada, en el orden de la ruta (D64).
      mensaje && pendiente
        ? boton('Copiar mensaje', 'boton boton-chico boton-principal', () =>
            copiar(mensaje, `Mensaje de la parada ${parada.orden} copiado: pégalo en el chat del repartidor.`),
          )
        : null,
      acciones,
      boton('Ver pedido', 'boton boton-chico', () => verPedido(parada.idPedido)),
    ),
  );
}

/**
 * Cierre del día (D64): lo que el repartidor debería traer y lo que marcó. Se muestra desde que hay una entrega o un
 * "No se pudo"; antes, solo lo esperado. Lo que no cuadra va destacado para preguntarle.
 */
export function cierreDelDia(caja) {
  if (!caja || caja.paradas === 0) return null;
  const empezo = caja.entregadas + caja.noSePudo > 0;
  const fila = (texto, destacar = false) => h('li', { clase: destacar ? 'falta' : '' }, texto);
  const { efectivo, vacios } = caja;
  const filas = [
    empezo
      ? fila(`${caja.entregadas} de ${caja.paradas} entregadas${caja.pendientes > 0 ? `, ${caja.pendientes} por entregar` : ''}`)
      : null,
    caja.noSePudo > 0
      ? fila(`${caja.noSePudo} no se ${caja.noSePudo === 1 ? 'pudo' : 'pudieron'} entregar: hay que reagendar`, true)
      : null,
    efectivo.esperado > 0 || efectivo.cobrado > 0
      ? fila(
          empezo
            ? `Efectivo: cobró ${pesos.format(efectivo.cobrado)} de ${pesos.format(efectivo.esperado)}`
            : `Efectivo por cobrar: ${pesos.format(efectivo.esperado)}`,
        )
      : null,
    efectivo.entregadosSinCobrar > 0
      ? fila(
          `${efectivo.entregadosSinCobrar} ${efectivo.entregadosSinCobrar === 1 ? 'entrega' : 'entregas'} en efectivo sin marcar como cobrada: pregúntale`,
          true,
        )
      : null,
    efectivo.sinPrecio > 0
      ? fila(
          `${efectivo.sinPrecio} ${efectivo.sinPrecio === 1 ? 'pedido' : 'pedidos'} en efectivo sin precio: complétalo para saber cuánto cobrar`,
          true,
        )
      : null,
    // A mitad del día se compara con lo ya entregado; el total del día va aparte (D72).
    vacios.esperados > 0 || vacios.retirados > 0
      ? fila(
          empezo
            ? caja.pendientes > 0
              ? `Vacíos retirados en lo ya entregado: ${vacios.retirados} de ${vacios.esperadosEntregadas ?? vacios.esperados}. En todo el día se esperan ${vacios.esperados}.`
              : `Vacíos retirados: ${vacios.retirados} de ${vacios.esperadosEntregadas ?? vacios.esperados}`
            : `Vacíos por retirar: ${vacios.esperados}`,
        )
      : null,
    vacios.paradasConFaltante > 0
      ? h(
          'li',
          { clase: 'falta' },
          `En ${vacios.paradasConFaltante} ${vacios.paradasConFaltante === 1 ? 'parada' : 'paradas'} retiró menos vacíos de los que había`,
          // Cuáles y por qué (D209): el motivo lo escribe el repartidor al entregar.
          (vacios.faltantes ?? []).length > 0
            ? h(
                'ul',
                { clase: 'detalle-faltante' },
                ...vacios.faltantes.map((f) =>
                  h('li', {}, `${f.nombre} (${f.comuna}): ${f.retirados} de ${f.esperados}`, f.nota ? ` · «${f.nota}»` : ' · sin motivo'),
                ),
              )
            : null,
        )
      : null,
  ].filter(Boolean);
  if (filas.length === 0) return null;
  return h('div', { clase: 'cierre-dia' }, h('h3', {}, empezo ? 'Cierre del día' : 'Para el cierre del día'), h('ul', {}, ...filas));
}

/** "Hace 3 min", "hace 1 h 10 min". */
export function haceCuanto(segundos) {
  const minutos = Math.max(0, Math.round(segundos / 60));
  if (minutos < 1) return 'recién';
  if (minutos < 60) return `hace ${minutos} min`;
  return `hace ${Math.floor(minutos / 60)} h${minutos % 60 ? ` ${minutos % 60} min` : ''}`;
}

/** La última señal del repartidor (D80): en vivo si es reciente y su jornada sigue abierta. */
export function lineaDelRepartidor(seguimiento) {
  const r = seguimiento?.repartidor;
  if (!r) return null;
  const hace = haceCuanto(Date.now() / 1000 - r.en);
  return h(
    'p',
    { clase: `senal-repartidor${r.enVivo ? ' en-vivo' : ''}` },
    h('b', {}, r.nombre || 'Repartidor'),
    r.enVivo ? ` · en vivo, ${hace}` : ` · última señal ${hace}`,
  );
}

/**
 * La versión de la ruta publicada (D94): a qué hora se publicó y, hoy, si la app del repartidor ya la tiene. Un cambio que
 * no confirmó va destacado: puede estar siguiendo el orden anterior.
 */
export function lineaDePublicacion(publicacion, fecha) {
  if (!publicacion) return null;
  const hora = (s) => formatoHora.format(new Date(s * 1000));
  const cuando = `${publicacion.version > 1 ? 'Cambiada' : 'Publicada'} a las ${hora(publicacion.publicadaEn)}`;
  if (fecha !== hoyEnSantiago()) return h('p', { clase: 'suave' }, `${cuando}.`);
  if (publicacion.vistaVersion === null) return h('p', { clase: 'suave' }, `${cuando}. El repartidor todavía no abre la ruta en su app.`);
  if (publicacion.vistaVersion < publicacion.version) {
    return h('p', { clase: 'falta' }, `${cuando}: el repartidor todavía no confirma el cambio en su app. Avísale por WhatsApp.`);
  }
  return h('p', { clase: 'suave' }, `${cuando}. El repartidor la tiene desde las ${hora(publicacion.vistaEn)}.`);
}

/**
 * D102: lo que cambió desde que se publicó la ruta sin volver a publicarla. La app del repartidor ya lo avisa (lo nuevo
 * va al final); aquí se recuerda que volver a publicar pone las paradas nuevas en el orden más corto.
 */
export function lineaDeCambiosSinPublicar(cambios) {
  if (!cambios) return null;
  const partes = [];
  const n = (lista) => lista.length;
  if (n(cambios.agregadas) > 0)
    partes.push(n(cambios.agregadas) === 1 ? 'se agregó 1 parada' : `se agregaron ${n(cambios.agregadas)} paradas`);
  if (n(cambios.quitadas) > 0) partes.push(n(cambios.quitadas) === 1 ? 'se quitó 1' : `se quitaron ${n(cambios.quitadas)}`);
  if (partes.length === 0) return null;
  const despues =
    n(cambios.agregadas) > 0 ? ' Publícala de nuevo para ponerlas en orden: por ahora van al final.' : ' El repartidor lo ve como aviso.';
  return h('p', { clase: 'revision' }, `Desde que publicaste la ruta, ${partes.join(' y ')}.${despues}`);
}

/** Bajo el título: en qué está la ruta y, hoy, dónde anda el repartidor. */
function fraseDelReparto({ reparto, publicacion, seguimiento }) {
  if (reparto.paradas.length === 0) return ['Sin entregas confirmadas.'];
  const orden = reparto.publicada
    ? lineaDePublicacion(publicacion, reparto.fecha)
    : h('p', { clase: 'suave' }, 'Ruta sin publicar: el repartidor ve las paradas ordenadas por comuna.');
  return [orden, lineaDelRepartidor(seguimiento)].filter(Boolean);
}

/** El día en cifras, en una sola franja: cuánto hay que llevar, cuánto va y qué hay que traer de vuelta. */
export function franjaDelDia(reparto, caja) {
  const dato = (nombre, valor, detalle, extra = null) =>
    h(
      'div',
      { clase: 'franja-dato' },
      h('dt', {}, nombre),
      h('dd', {}, h('b', {}, valor), detalle ? h('span', { clase: 'suave' }, detalle) : null, extra),
    );
  const paradas = reparto.paradas.length;
  const bidones = TAMANOS_DE_MAYOR_A_MENOR.filter(([tipo]) => reparto.carga[tipo] > 0);
  const total = bidones.reduce((suma, [tipo]) => suma + reparto.carga[tipo], 0);
  const viajes = reparto.cargas.length;
  const vacios = caja?.vacios;
  const efectivo = caja?.efectivo;
  return h(
    'dl',
    { clase: 'franja' },
    dato(
      'Entregas',
      `${reparto.entregadas} de ${paradas}`,
      reparto.entregadas === paradas ? 'Todas hechas' : `${plural(paradas - reparto.entregadas, 'falta', 'faltan')}`,
      barraDeAvance(reparto.entregadas, paradas),
    ),
    dato('Bidones', String(total), bidones.map(([tipo, nombre]) => `${reparto.carga[tipo]} de ${nombre}`).join(' · ')),
    viajes > 1 ? dato('Viajes', String(viajes), 'con recarga en el camino') : null,
    efectivo && (efectivo.esperado > 0 || efectivo.cobrado > 0)
      ? dato('Efectivo', pesos.format(efectivo.cobrado), `de ${pesos.format(efectivo.esperado)} por cobrar`)
      : null,
    vacios && (vacios.esperados > 0 || vacios.retirados > 0)
      ? dato('Vacíos', String(vacios.retirados), `de ${vacios.esperados} por retirar`)
      : null,
  );
}

export function pintarReparto({
  reparto,
  texto,
  tsv,
  entregas = {},
  motivos = {},
  caja = null,
  mensajes = {},
  sinReparto = null,
  seguimiento = null,
  publicacion = null,
  cambiosSinPublicar = null,
  furgon = null,
}) {
  const resumen = $('resumen-reparto');
  const lista = $('lista-reparto');
  const hayParadas = reparto.paradas.length > 0;
  const esHoy = reparto.fecha === hoyEnSantiago();
  // Un día marcado sin reparto (D74): el bot ya no lo ofrece, pero lo que se anotó antes hay que moverlo.
  const cerrado =
    sinReparto !== null
      ? h(
          'p',
          { clase: 'aviso-sin-reparto' },
          h('b', {}, 'Día sin reparto'),
          sinReparto ? ` (${sinReparto})` : '',
          reparto.paradas.length + reparto.sinConfirmar > 0
            ? '. Estos pedidos hay que cambiarlos a otro día.'
            : '. El bot no lo ofrece a los clientes.',
        )
      : null;
  const sinConfirmar =
    reparto.sinConfirmar > 0
      ? h(
          'p',
          { clase: 'revision' },
          reparto.sinConfirmar === 1
            ? 'Hay 1 pedido de este día sin confirmar: todavía no está en la ruta. '
            : `Hay ${reparto.sinConfirmar} pedidos de este día sin confirmar: todavía no están en la ruta. `,
          boton('Verlos', 'boton boton-chico', () => verPorConfirmarDelDia(reparto.fecha)),
        )
      : null;
  $('titulo-reparto').textContent = `Reparto del ${fechaLarga(reparto.fecha)}`;
  $('frase-reparto').replaceChildren(...fraseDelReparto({ reparto, publicacion, seguimiento }));
  // Antes de salir, cuánto sacar de la planta se ve arriba; con el reparto andando, pasa a "Cierre y furgón".
  const delFurgon = bloqueDelFurgon(furgon, reparto);
  const antesDeSalir = delFurgon && reparto.entregadas === 0 && reparto.fecha >= hoyEnSantiago();
  resumen.hidden = false;
  resumen.replaceChildren(
    ...[
      hayParadas ? franjaDelDia(reparto, caja) : null,
      cerrado,
      lineaDeCambiosSinPublicar(cambiosSinPublicar),
      sinConfirmar,
      antesDeSalir ? delFurgon : null,
    ].filter(Boolean),
  );
  const cierre = [antesDeSalir ? null : delFurgon, cierreDelDia(caja)].filter(Boolean);
  $('parte-cierre').replaceChildren(
    ...(cierre.length > 0
      ? cierre
      : [h('p', { clase: 'vacio' }, 'Cuando haya entregas, aquí se ve lo que el repartidor debería traer y lo que trajo.')]),
    caja?.entregadas > 0
      ? h(
          'div',
          { clase: 'acciones' },
          boton('Copiar resumen del día', 'boton boton-principal', () => copiarResumen(reparto.fecha)),
        )
      : '',
  );
  if ((caja?.entregadas ?? 0) >= 2) void agregarTramos(reparto.fecha, caja.entregadas);

  if (!hayParadas) {
    $('acciones-reparto').replaceChildren();
    lista.replaceChildren(h('p', { clase: 'vacio' }, 'No hay entregas confirmadas para este día.'));
    return;
  }
  $('acciones-reparto').replaceChildren(
    boton('Copiar lista', 'boton boton-principal', () => copiar(texto, 'Lista copiada: pégala en WhatsApp.')),
    esHoy && reparto.paradas.some((p) => ['Confirmado', 'En_Ruta'].includes(p.estado))
      ? boton('Avisar a los que faltan', 'boton', () => avisarALosQueFaltan(reparto.paradas))
      : '',
    boton('Copiar para Excel', 'boton', () => copiar(tsv, 'Copiado: pégalo en Excel.')),
    h(
      'a',
      {
        clase: 'boton',
        href: `/admin/api/reparto.csv?fecha=${encodeURIComponent(reparto.fecha)}`,
        download: `reparto-${reparto.fecha}.csv`,
      },
      'Descargar archivo',
    ),
  );
  // Con más de un viaje (el furgón lleva 65 bidones de 20 L, D60, D111), un título antes de la primera parada de cada carga.
  const conCargas = reparto.cargas.length > 1;
  lista.replaceChildren(
    ...reparto.paradas.flatMap((parada) => {
      const carga = conCargas ? reparto.cargas.find((c) => c.desde === parada.orden) : undefined;
      const titulo = carga
        ? h(
            'h3',
            { clase: `titulo-carga${carga.excedeFurgon ? ' excede' : ''}` },
            `Viaje ${carga.numero}: ${textoDeCarga(carga)}${carga.excedeFurgon ? ' (no cabe en un viaje: divídelo)' : ''}`,
          )
        : null;
      const tarjeta = tarjetaDeParada(parada, entregas[parada.idPedido], motivos, mensajes[parada.idPedido], seguimiento);
      return titulo ? [titulo, tarjeta] : [tarjeta];
    }),
  );
}

export function pintarDiaDelReparto() {
  const hoy = hoyEnSantiago();
  $('reparto-hoy').setAttribute('aria-pressed', String(estado.fechaReparto === hoy));
  $('reparto-manana').setAttribute('aria-pressed', String(estado.fechaReparto === sumarDias(hoy, 1)));
  $('fecha-reparto').value = estado.fechaReparto;
}

export function elegirDiaDelReparto(fecha) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return;
  estado.fechaReparto = fecha;
  pintarDiaDelReparto();
  void recargarVistaActual();
}

export async function cargarReparto() {
  estado.fechaReparto ||= hoyEnSantiago();
  pintarDiaDelReparto();
  void cargarDiasSiFaltan();
  const turno = ++estado.turnoDeCarga;
  const datos = await api(`/api/reparto?fecha=${encodeURIComponent(estado.fechaReparto)}`);
  if (turno !== estado.turnoDeCarga) return;
  const firma = JSON.stringify(datos);
  if (firma === estado.firmas.reparto) return;
  estado.firmas.reparto = firma;
  pintarReparto(datos);
  rutaDelDia().actualizar(estado.fechaReparto, !$('parte-ruta').hidden);
  void cargarEstadisticas(); // solo si está a la vista y cambió el día
}

// ---- Las partes de la pestaña (D205): una a la vez, para no bajar por una página larga ----

const PARTES = ['ruta', 'paradas', 'cierre', 'dias'];
const CLAVE_PARTE = 'reparto-parte';

/** La parte que se vio la última vez en este dispositivo; si no, la ruta con su mapa. */
export function parteDelReparto() {
  try {
    const guardada = localStorage.getItem(CLAVE_PARTE);
    return PARTES.includes(guardada) ? guardada : 'ruta';
  } catch {
    return 'ruta';
  }
}

/** Muestra una parte y pide lo que necesita. `recordar`: false si no la eligió la persona (se llegó desde otra pantalla). */
export function mostrarParteDelReparto(parte, { recordar = true, cargar = true } = {}) {
  for (const p of PARTES) {
    $(`ver-${p}`).setAttribute('aria-pressed', String(p === parte));
    $(`parte-${p}`).hidden = p !== parte;
  }
  if (recordar) {
    try {
      localStorage.setItem(CLAVE_PARTE, parte);
    } catch {
      /* sin almacenamiento (modo privado): vale mientras la pantalla está abierta */
    }
  }
  if (!cargar) return;
  if (parte === 'ruta') rutaDelDia().abrir(estado.fechaReparto || hoyEnSantiago());
  if (parte === 'dias') {
    olvidarEstadisticas(); // pudo haber entregas desde la última vez
    void cargarEstadisticas();
    void cargarDiasSinReparto();
  }
}

export let rutaDelDiaCreada = null;
/** La sección del mapa (D63), creada la primera vez que se usa. */
export function rutaDelDia() {
  rutaDelDiaCreada ??= crearRutaDelDia({
    contenedor: $('contenido-ruta'),
    api,
    h,
    boton,
    avisar,
    // El orden publicado cambia la lista del reparto: se pide de nuevo sin esperar la próxima consulta.
    alPublicar: () => {
      estado.firmas.reparto = '';
      void cargarReparto();
    },
  });
  return rutaDelDiaCreada;
}
