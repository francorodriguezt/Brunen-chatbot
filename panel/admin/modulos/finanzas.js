/**
 * Finanzas (D172): el resumen del período en la pestaña que antes se llamaba Cobros. Lo vendido (entregado), lo cobrado, lo
 * que falta y la deuda de los clientes; por día o por mes; por forma de pago, tipo de cliente y comuna; la caja de las
 * rendiciones y los clientes del período. Cada cifra dice qué es, porque vender, cobrar y tener la plata son cosas distintas.
 *
 * Se pide al abrir la pestaña o al cambiar el período, y se guarda 10 minutos: la recarga de cada minuto no la vuelve a
 * pedir (cada consulta lee el período entero de la base, D167).
 */

import { $, h } from '/admin/modulos/comun.js';
import { fechaLarga, partirGrupos, pesos, pesosCortos } from '/admin/modulos/formatos.js';
import { recargarVistaActual } from '/admin/modulos/hoy.js';
import { api } from '/admin/modulos/servidor.js';
import { graficoDeBarras, icono, lienzoPara, plural, tarjetaDeCifra, tarjetaDeGrafico } from '/admin/modulos/tablero.js';

export const PERIODOS_DE_FINANZAS = [
  ['7d', '7 días'],
  ['30d', '30 días'],
  ['mes', 'Este mes'],
  ['mes-anterior', 'Mes pasado'],
  ['anio', 'Este año'],
];
const VIGENCIA_MS = 10 * 60 * 1000;
const CLAVE_PARTE = 'brunen.finanzas.parte';

const NOMBRES_DE_FORMA = {
  transferencia: 'Transferencia',
  efectivo: 'Efectivo',
  redcompra: 'Redcompra',
  webpay: 'Webpay',
  plan: 'Plan mensual',
  otro: 'Otra',
  '': 'Sin dato',
};
const NOMBRES_DE_TIPO = { hogar: 'Hogar', minimarket: 'Minimarket', empresa: 'Empresa', '': 'Sin tipo' };
export const nombreDeForma = (clave) => NOMBRES_DE_FORMA[clave] ?? clave;
export const nombreDeTipo = (clave) => NOMBRES_DE_TIPO[clave] ?? clave;

const local = { periodo: 'mes', guardadas: new Map() };
const meses = new Intl.DateTimeFormat('es-CL', { timeZone: 'UTC', month: 'short' });

/** Qué parte de Finanzas se ve: el resumen o los cobros del día. Se recuerda en este dispositivo. */
export function parteDeFinanzas() {
  try {
    return localStorage.getItem(CLAVE_PARTE) === 'cobros' ? 'cobros' : 'resumen';
  } catch {
    return 'resumen';
  }
}

export function elegirParte(parte) {
  try {
    localStorage.setItem(CLAVE_PARTE, parte);
  } catch {
    /* sin almacenamiento (modo privado): vale solo mientras la pantalla está abierta */
  }
  mostrarParte(parte);
}

export function mostrarParte(parte) {
  $('ver-resumen').setAttribute('aria-pressed', String(parte === 'resumen'));
  $('ver-cobros').setAttribute('aria-pressed', String(parte === 'cobros'));
  $('finanzas').hidden = parte !== 'resumen';
  $('cobros-del-dia').hidden = parte !== 'cobros';
}

const sinDiaDeSemana = (iso) => fechaLarga(iso).replace(/^\S+\s/, ''); // "20 de diciembre"

/** El período en palabras: "1 al 20 de diciembre" o "21 de noviembre al 20 de diciembre". */
export function rangoEnPalabras({ desde, hasta }) {
  if (desde === hasta) return sinDiaDeSemana(desde);
  return desde.slice(0, 7) === hasta.slice(0, 7)
    ? `${Number(desde.slice(8))} al ${sinDiaDeSemana(hasta)}`
    : `${sinDiaDeSemana(desde)} al ${sinDiaDeSemana(hasta)}`;
}

export async function cargarFinanzas({ forzar = false } = {}) {
  const periodo = local.periodo;
  const guardada = local.guardadas.get(periodo);
  if (!forzar && guardada && Date.now() - guardada.en < VIGENCIA_MS) {
    pintarFinanzas(guardada.datos);
    return;
  }
  if (!guardada) $('finanzas').replaceChildren(selectorDePeriodo(), h('p', { clase: 'vacio' }, 'Sumando el período…'));
  const datos = await api(`/api/finanzas?periodo=${encodeURIComponent(periodo)}`);
  local.guardadas.set(periodo, { en: Date.now(), datos });
  if (local.periodo === periodo) pintarFinanzas(datos);
}

function selectorDePeriodo() {
  return h(
    'div',
    { clase: 'barra-periodo' },
    h(
      'div',
      { clase: 'segmentos segmentos-periodo', role: 'group', 'aria-label': 'Período' },
      ...PERIODOS_DE_FINANZAS.map(([clave, texto]) =>
        h(
          'button',
          {
            type: 'button',
            'aria-pressed': String(clave === local.periodo),
            onclick: () => {
              local.periodo = clave;
              void cargarFinanzas().catch(() => {});
            },
          },
          texto,
        ),
      ),
    ),
    h(
      'a',
      {
        clase: 'boton boton-chico boton-descarga',
        href: `/admin/api/finanzas.csv?periodo=${encodeURIComponent(local.periodo)}`,
        download: '',
      },
      icono('bajar', 'icono icono-chico'),
      'Descargar en Excel',
    ),
  );
}

/** Lista de barras horizontales: cada grupo con su parte de lo vendido. Las largas (doce comunas) se pliegan (D195). */
export function listaDeGrupos(grupos, nombrar) {
  const total = grupos.reduce((suma, g) => suma + g.vendido, 0);
  if (grupos.length === 0) return h('p', { clase: 'vacio vacio-chico' }, 'Sin entregas en el período.');
  const fila = (g) => {
    const relleno = h('span', { clase: 'grupo-relleno' });
    relleno.style.width = `${total > 0 ? Math.max(1, Math.round((g.vendido / total) * 100)) : 0}%`; // CSSOM, no estilo en línea
    return h(
      'li',
      {},
      h('span', { clase: 'grupo-nombre' }, nombrar(g.clave)),
      h('span', { clase: 'grupo-valor' }, pesos.format(g.vendido)),
      h('span', { clase: 'grupo-barra' }, relleno),
      h('span', { clase: 'grupo-detalle' }, `${plural(g.pedidos, 'pedido', 'pedidos')} · ${plural(g.bidones, 'bidón', 'bidones')}`),
    );
  };
  const { primeros, resto } = partirGrupos(grupos);
  const lista = h('ol', { clase: 'grupos' }, ...primeros.map(fila));
  if (resto.length === 0) return lista;
  return h(
    'div',
    {},
    lista,
    h(
      'details',
      { clase: 'grupos-resto' },
      h('summary', {}, `Ver las otras ${resto.length}`),
      h('ol', { clase: 'grupos', start: primeros.length + 1 }, ...resto.map(fila)),
    ),
  );
}

const dato = (titulo, valor, detalle) =>
  h('div', { clase: 'dato' }, h('dt', {}, titulo), h('dd', {}, h('b', {}, valor), detalle ? h('span', {}, detalle) : null));

export function pintarFinanzas(f) {
  const { dinero, periodo } = f;
  const porcentaje = dinero.vendido > 0 ? Math.round((dinero.cobrado / dinero.vendido) * 100) : null;
  const conPrecio = f.pedidos - dinero.sinPrecio;
  const ticket = conPrecio > 0 ? Math.round(dinero.vendido / conPrecio) : null;
  const confirmados = f.confirmacion.bot + f.confirmacion.personas;
  const irADeudas = () => {
    elegirParte('cobros');
    void recargarVistaActual().then(() => $('titulo-saldos')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  const cifras = h(
    'div',
    { clase: 'tablero-cifras' },
    tarjetaDeCifra({
      titulo: 'Vendido',
      valor: pesos.format(dinero.vendido),
      detalle: `${plural(f.pedidos, 'pedido entregado', 'pedidos entregados')}`,
      pie:
        dinero.sinPrecio > 0
          ? h('span', { clase: 'cifra-pie cifra-problema' }, `${plural(dinero.sinPrecio, 'sin precio', 'sin precio')}: no suman`)
          : null,
      tono: dinero.sinPrecio > 0 ? 'peligro' : 'neutro',
      iconoDe: 'finanzas',
    }),
    tarjetaDeCifra({
      titulo: 'Cobrado',
      valor: pesos.format(dinero.cobrado),
      detalle: porcentaje === null ? 'Nada vendido aún' : `${porcentaje} % de lo vendido`,
      pie: `${pesos.format(dinero.verificado)} verificado`,
      tono: 'ok',
      iconoDe: 'pago',
      alTocar: () => elegirYRecargar('cobros'),
    }),
    tarjetaDeCifra({
      titulo: 'Falta cobrar',
      valor: pesos.format(dinero.porCobrar),
      detalle: 'De lo vendido en el período',
      tono: dinero.porCobrar > 0 ? 'aviso' : 'neutro',
      iconoDe: 'reloj',
      alTocar: irADeudas,
    }),
    tarjetaDeCifra({
      titulo: 'Deuda de clientes',
      valor: pesos.format(f.deudaDeClientes),
      detalle: 'Todo lo que deben hoy, de cualquier fecha',
      tono: f.deudaDeClientes > 0 ? 'aviso' : 'neutro',
      iconoDe: 'clientes',
      alTocar: irADeudas,
    }),
  );

  const etiquetaDe = (clave) =>
    periodo.agrupar === 'mes' ? meses.format(new Date(`${clave}-15T12:00:00Z`)).replace('.', '') : String(Number(clave.slice(8)));
  const grafico = lienzoPara((ancho) =>
    graficoDeBarras({
      ancho,
      puntos: f.serie.map((p) => ({
        etiqueta: etiquetaDe(p.clave),
        valor: p.vendido,
        parte: p.cobrado,
        titulo: `${periodo.agrupar === 'mes' ? etiquetaDe(p.clave) : fechaLarga(p.clave)}: ${pesos.format(p.vendido)} vendido, ${pesos.format(p.cobrado)} cobrado, ${plural(p.bidones, 'bidón', 'bidones')}`,
      })),
      formato: pesosCortos,
      resumen: `Vendido por ${periodo.agrupar === 'mes' ? 'mes' : 'día'}: ${pesos.format(dinero.vendido)} en total, ${pesos.format(dinero.cobrado)} cobrado.`,
    }),
  );
  const leyenda = h(
    'ul',
    { clase: 'leyenda leyenda-linea' },
    h('li', {}, h('span', { clase: 'punto tono-acento', 'aria-hidden': 'true' }), 'Cobrado'),
    h('li', {}, h('span', { clase: 'punto tono-claro', 'aria-hidden': 'true' }), 'Falta cobrar'),
  );

  const datos = h(
    'dl',
    { clase: 'tablero-datos' },
    dato(
      'Bidones entregados',
      f.bidones.total.toLocaleString('es-CL'),
      [
        f.bidones['20L'] ? `${f.bidones['20L'].toLocaleString('es-CL')} de 20 L` : null,
        f.bidones['12L'] ? `${f.bidones['12L'].toLocaleString('es-CL')} de 12 L` : null,
        f.bidones['10L'] ? `${f.bidones['10L'].toLocaleString('es-CL')} de 10 L` : null,
      ]
        .filter(Boolean)
        .join(' · '),
    ),
    dato(
      'Clientes atendidos',
      f.clientes.activos.toLocaleString('es-CL'),
      f.clientes.nuevos > 0 ? `${plural(f.clientes.nuevos, 'nuevo', 'nuevos')}` : 'Ninguno nuevo',
    ),
    dato('Pedido promedio', ticket === null ? '—' : pesos.format(ticket), 'Lo vendido dividido por los pedidos con precio'),
    dato(
      'Confirmados por el bot',
      confirmados > 0 ? `${Math.round((f.confirmacion.bot / confirmados) * 100)} %` : '—',
      `${f.confirmacion.bot} solos, ${f.confirmacion.personas} por una persona${f.confirmacion.historial > 0 ? `, ${f.confirmacion.historial} del Excel` : ''}`,
    ),
  );

  const caja =
    f.caja.dias > 0
      ? h(
          'dl',
          { clase: 'tablero-datos tablero-datos-caja' },
          dato('Efectivo cobrado', pesos.format(f.caja.efectivo), plural(f.caja.dias, 'día rendido', 'días rendidos')),
          dato('Bencina', pesos.format(f.caja.bencina), 'Pagada con ese efectivo'),
          dato('Entregado', pesos.format(f.caja.entregado), 'Lo que el repartidor rindió'),
        )
      : h('p', { clase: 'vacio vacio-chico' }, 'No hay días rendidos en el período. Se rinde en Finanzas ▸ Cobros del día.');

  $('finanzas').replaceChildren(
    selectorDePeriodo(),
    h('p', { clase: 'rango' }, rangoEnPalabras(periodo)),
    cifras,
    tarjetaDeGrafico(periodo.agrupar === 'mes' ? 'Vendido por mes' : 'Vendido por día', leyenda, grafico.lienzo),
    h(
      'div',
      { clase: 'graficos graficos-tres' },
      tarjetaDeGrafico('Por forma de pago', null, listaDeGrupos(f.porFormaDePago, nombreDeForma)),
      tarjetaDeGrafico('Por tipo de cliente', null, listaDeGrupos(f.porTipoDeCliente, nombreDeTipo)),
      tarjetaDeGrafico(
        'Por comuna',
        null,
        listaDeGrupos(f.porComuna, (c) => c || 'Sin comuna'),
      ),
    ),
    h('div', { clase: 'graficos' }, tarjetaDeGrafico('Bidones y clientes', null, datos), tarjetaDeGrafico('Caja del reparto', null, caja)),
    h(
      'details',
      { clase: 'definiciones' },
      h('summary', {}, 'Qué significa cada cifra'),
      h(
        'dl',
        {},
        h('dt', {}, 'Vendido'),
        h('dd', {}, 'La suma de los pedidos entregados en el período, por su día de entrega. Los que no tienen precio no suman.'),
        h('dt', {}, 'Cobrado'),
        h('dd', {}, 'Lo que los clientes pagaron de eso: el total de los pedidos pagados y lo abonado o informado de los demás.'),
        h('dt', {}, 'Verificado'),
        h('dd', {}, 'Lo que una persona vio llegar (el efectivo al rendir, la transferencia en el banco).'),
        h('dt', {}, 'Falta cobrar y deuda de clientes'),
        h('dd', {}, 'Falta cobrar es solo de lo vendido en el período; la deuda de clientes es todo lo que deben hoy, de cualquier fecha.'),
        h('dt', {}, 'Caja del reparto'),
        h('dd', {}, 'Sale de las rendiciones del efectivo. No hay otros gastos anotados, por eso no se muestra utilidad ni margen.'),
      ),
    ),
  );
  grafico.dibujar();
}

function elegirYRecargar(parte) {
  elegirParte(parte);
  void recargarVistaActual();
}
