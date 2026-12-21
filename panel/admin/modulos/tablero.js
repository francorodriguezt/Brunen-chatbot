/**
 * El tablero de Hoy (D172): cuatro cifras que se tocan y abren su lista, los bidones de los últimos 14 días y el estado de
 * los pedidos de hoy. Las cifras salen de /api/tablero; nada se inventa ni se estima. También trae lo que usan los gráficos
 * de Finanzas (finanzas.js): SVG dibujado por atributos, porque la política de contenido no deja estilos en línea.
 */

import { $, h } from '/admin/modulos/comun.js';
import { bidonesEnTexto } from '/admin/modulos/furgon.js';
import { fechaLarga, pesos } from '/admin/modulos/formatos.js';

const NS = 'http://www.w3.org/2000/svg';

/** Crea un elemento SVG. Igual que `h`, pero con atributos tal cual (sin `clase`): los SVG no tienen className escribible. */
export function s(etiqueta, atributos = {}, ...hijos) {
  const elemento = document.createElementNS(NS, etiqueta);
  for (const [clave, valor] of Object.entries(atributos)) {
    if (valor === null || valor === undefined || valor === false) continue;
    elemento.setAttribute(clave === 'clase' ? 'class' : clave, String(valor));
  }
  for (const hijo of hijos.flat()) {
    if (hijo === null || hijo === undefined || hijo === false) continue;
    elemento.append(hijo instanceof Node ? hijo : document.createTextNode(String(hijo)));
  }
  return elemento;
}

export const icono = (nombre, clase = 'icono') => s('svg', { clase, 'aria-hidden': 'true' }, s('use', { href: `#i-${nombre}` }));

const compacto = new Intl.NumberFormat('es-CL', { notation: 'compact', maximumFractionDigits: 1 });
/** "$850 mil", "$1,2 M": para los ejes y las etiquetas de los gráficos, donde no cabe el monto entero. */
export const pesosCortos = (n) => (Math.abs(n) < 1000 ? pesos.format(n) : `$${compacto.format(n)}`);
export const plural = (n, uno, varios) => `${n.toLocaleString('es-CL')} ${n === 1 ? uno : varios}`;
const diaDeLaSemana = new Intl.DateTimeFormat('es-CL', { timeZone: 'UTC', weekday: 'narrow' });
const diaCorto = new Intl.DateTimeFormat('es-CL', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' });
const aFecha = (iso) => new Date(`${iso}T12:00:00Z`);

/**
 * Una tarjeta de cifra: se toca y lleva a la lista que la forma. `tono` pinta solo el ícono y la cifra cuando hay algo que
 * mirar (aviso, peligro); en calma queda neutra, para que el color signifique algo. Sin `alTocar` es una cifra que no
 * abre nada (su detalle está en la misma pantalla): no se dibuja como botón.
 */
export function tarjetaDeCifra({ titulo, valor, detalle = null, pie = null, tono = 'neutro', iconoDe, alTocar = null }) {
  return h(
    alTocar ? 'button' : 'div',
    alTocar ? { type: 'button', clase: `cifra cifra-${tono}`, onclick: alTocar } : { clase: `cifra cifra-${tono} cifra-fija` },
    h('span', { clase: 'cifra-cabeza' }, h('span', { clase: 'cifra-icono' }, icono(iconoDe)), h('span', { clase: 'cifra-titulo' }, titulo)),
    h('span', { clase: 'cifra-valor' }, valor),
    detalle ? h('span', { clase: 'cifra-detalle' }, detalle) : null,
    pie ? (pie instanceof Node ? pie : h('span', { clase: 'cifra-pie' }, pie)) : null,
  );
}

/** Una barra de avance con su texto (la ruta: 3 de 8 entregadas). Sin paradas no se dibuja. */
export function barraDeAvance(hechas, total) {
  if (!total) return null;
  const barra = h('span', { clase: 'avance-relleno' });
  barra.style.width = `${Math.round((Math.min(hechas, total) / total) * 100)}%`; // CSSOM: la política no deja estilo en línea
  return h(
    'span',
    { clase: 'avance', role: 'img', 'aria-label': `${hechas} de ${total} entregas hechas` },
    h('span', { clase: 'avance-fondo' }, barra),
  );
}

/**
 * Barras verticales: `puntos` = [{ etiqueta, sub, valor, parte?, titulo, resaltado? }]. `parte` (opcional) se dibuja
 * sólida dentro de la barra y el resto, claro: así se ve lo cobrado dentro de lo vendido. El eje muestra el máximo y la
 * mitad con `formato`. `ancho` es el de su espacio en la pantalla: así 12 unidades del dibujo son 12 píxeles y los textos
 * no se achican en el teléfono.
 */
export function graficoDeBarras({ puntos, formato = (n) => n.toLocaleString('es-CL'), resumen, ancho: anchoPedido = 640 }) {
  const ancho = Math.round(Math.min(1100, Math.max(280, anchoPedido || 640)));
  const alto = 200;
  const izquierda = 46;
  const abajo = 34;
  const arriba = 10;
  const maximo = Math.max(1, ...puntos.map((p) => p.valor));
  const paso = (ancho - izquierda) / Math.max(1, puntos.length);
  const grosor = Math.max(4, Math.min(34, paso * 0.62));
  const y = (v) => arriba + (alto - arriba - abajo) * (1 - v / maximo);
  const cadaCuanto = puntos.length > 16 ? Math.ceil(puntos.length / 10) : 1;
  const guias = [maximo, maximo / 2].map((v) =>
    s(
      'g',
      {},
      s('line', { x1: izquierda, x2: ancho, y1: y(v), y2: y(v), clase: 'guia' }),
      s('text', { x: izquierda - 6, y: y(v) + 4, 'text-anchor': 'end', clase: 'eje' }, formato(Math.round(v))),
    ),
  );
  const barras = puntos.map((p, i) => {
    const x = izquierda + paso * i + (paso - grosor) / 2;
    const base = alto - abajo;
    const altoTotal = Math.max(p.valor > 0 ? 2 : 0, base - y(p.valor));
    const altoParte = p.parte === undefined ? altoTotal : Math.min(altoTotal, base - y(p.parte));
    // Se cuentan desde el final: el último día (hoy) siempre lleva su número y ninguno queda pegado al anterior.
    const verEtiqueta = (puntos.length - 1 - i) % cadaCuanto === 0;
    return s(
      'g',
      { clase: p.resaltado ? 'columna resaltada' : 'columna' },
      s('title', {}, p.titulo),
      p.parte === undefined ? null : s('rect', { x, y: base - altoTotal, width: grosor, height: altoTotal, rx: 3, clase: 'barra-resto' }),
      s('rect', { x, y: base - altoParte, width: grosor, height: altoParte, rx: 3, clase: 'barra-valor' }),
      verEtiqueta ? s('text', { x: x + grosor / 2, y: alto - 18, 'text-anchor': 'middle', clase: 'eje' }, p.etiqueta) : null,
      verEtiqueta && p.sub ? s('text', { x: x + grosor / 2, y: alto - 4, 'text-anchor': 'middle', clase: 'eje eje-suave' }, p.sub) : null,
    );
  });
  return s(
    'svg',
    { viewBox: `0 0 ${ancho} ${alto}`, clase: 'grafico-barras', role: 'img', 'aria-label': resumen },
    ...guias,
    s('line', { x1: izquierda, x2: ancho, y1: alto - abajo, y2: alto - abajo, clase: 'eje-base' }),
    ...barras,
  );
}

/** Los arcos de un anillo: cada segmento con su largo y su inicio sobre una circunferencia de largo `circunferencia`. */
export function arcosDelAnillo(segmentos, circunferencia) {
  const total = segmentos.reduce((suma, x) => suma + x.valor, 0);
  if (total <= 0) return [];
  let inicio = 0;
  return segmentos
    .filter((x) => x.valor > 0)
    .map((x) => {
      const largo = (x.valor / total) * circunferencia;
      const arco = { ...x, largo, inicio };
      inicio += largo;
      return arco;
    });
}

/** Un espacio para un gráfico que se dibuja cuando ya está en la pantalla y se sabe su ancho. */
export function lienzoPara(dibujar) {
  const lienzo = h('div', { clase: 'lienzo' });
  return { lienzo, dibujar: () => lienzo.replaceChildren(dibujar(lienzo.clientWidth)) };
}

/** Anillo con leyenda: la cifra del centro y cada estado con su cantidad, para que el color nunca sea el único dato. */
export function anillo({ segmentos, centro, bajoCentro, resumen }) {
  const r = 46;
  const circunferencia = 2 * Math.PI * r;
  const arcos = arcosDelAnillo(segmentos, circunferencia);
  const dibujo = s(
    'svg',
    { viewBox: '0 0 120 120', clase: 'anillo', role: 'img', 'aria-label': resumen },
    s('circle', { cx: 60, cy: 60, r, clase: 'anillo-fondo' }),
    ...arcos.map((a) =>
      s(
        'circle',
        {
          cx: 60,
          cy: 60,
          r,
          clase: `anillo-arco tono-${a.tono}`,
          'stroke-dasharray': `${Math.max(0, a.largo - 1.5)} ${circunferencia}`,
          'stroke-dashoffset': -a.inicio,
          transform: 'rotate(-90 60 60)',
        },
        s('title', {}, `${a.nombre}: ${a.valor}`),
      ),
    ),
    s('text', { x: 60, y: 60, 'text-anchor': 'middle', clase: 'anillo-centro' }, centro),
    s('text', { x: 60, y: 77, 'text-anchor': 'middle', clase: 'anillo-bajo' }, bajoCentro),
  );
  const leyenda = h(
    'ul',
    { clase: 'leyenda' },
    ...segmentos.map((x) =>
      h(
        'li',
        { clase: x.valor === 0 ? 'en-cero' : null },
        h('span', { clase: `punto tono-${x.tono}`, 'aria-hidden': 'true' }),
        h('span', { clase: 'leyenda-nombre' }, x.nombre),
        h('b', { clase: 'leyenda-valor' }, String(x.valor)),
      ),
    ),
  );
  return h('div', { clase: 'anillo-con-leyenda' }, dibujo, leyenda);
}

export function tarjetaDeGrafico(titulo, derecha, ...contenido) {
  return h(
    'section',
    { clase: 'panel-grafico' },
    h('div', { clase: 'panel-cabeza' }, h('h3', {}, titulo), derecha ? h('span', { clase: 'panel-derecha' }, derecha) : null),
    ...contenido,
  );
}

/**
 * Dibuja el tablero de Hoy. `t` es /api/tablero (o null si no se pudo leer: entonces solo quedan las cifras que ya trae la
 * pantalla). `ir` trae las acciones de las tarjetas: { pedidos(grupo), reparto(), finanzas() }.
 */
export function pintarTablero(t, { porConfirmar, reparto, cerradoHoy, ir }) {
  // Las cifras van arriba y los gráficos después de "Lo que hay que hacer": primero lo que pide una acción.
  const contenedor = $('tablero-hoy');
  if (!t) {
    contenedor.replaceChildren(h('p', { clase: 'vacio' }, 'No se pudieron leer las cifras del día. Se intenta de nuevo en un minuto.'));
    $('graficos-hoy').replaceChildren();
    return;
  }
  const p = t.pedidos;
  const enCamino = p.confirmados + p.enRuta;
  const paradas = reparto?.paradas?.length ?? 0;
  const semana = t.semanaPasada;
  const problemas = [
    p.noEntregados > 0 ? `${plural(p.noEntregados, 'no se pudo', 'no se pudieron')} entregar` : null,
    t.dinero.sinPrecio > 0 ? plural(t.dinero.sinPrecio, 'entregado sin precio', 'entregados sin precio') : null,
  ].filter(Boolean);

  const cifras = h(
    'div',
    { clase: 'tablero-cifras' },
    tarjetaDeCifra({
      titulo: 'Pedidos de hoy',
      valor: String(p.total),
      detalle:
        p.total > 0
          ? `${plural(t.bidones.total, 'bidón', 'bidones')}: ${bidonesEnTexto(t.bidones)}`
          : cerradoHoy !== null
            ? 'Hoy no hay reparto'
            : 'Ninguno para hoy',
      pie: `Hace una semana: ${plural(semana.pedidos, 'pedido', 'pedidos')}`,
      iconoDe: 'pedidos',
      alTocar: () => ir.reparto(),
    }),
    tarjetaDeCifra({
      titulo: 'Por confirmar',
      valor: String(porConfirmar),
      detalle:
        porConfirmar === 0 ? 'Nada esperando' : p.porConfirmar > 0 ? `${plural(p.porConfirmar, 'es', 'son')} para hoy` : 'De otros días',
      tono: porConfirmar > 0 ? 'aviso' : 'neutro',
      iconoDe: 'reloj',
      alTocar: () => ir.pedidos('por_confirmar'),
    }),
    tarjetaDeCifra({
      titulo: 'En reparto',
      valor: String(enCamino),
      detalle:
        paradas > 0
          ? `${reparto.entregadas} de ${plural(paradas, 'entrega', 'entregas')} hechas`
          : enCamino > 0
            ? 'Ruta sin armar'
            : 'Nada en camino',
      pie: barraDeAvance(reparto?.entregadas ?? 0, paradas),
      tono: enCamino > 0 ? 'acento' : 'neutro',
      iconoDe: 'reparto',
      alTocar: () => ir.reparto(),
    }),
    tarjetaDeCifra({
      titulo: 'Entregados',
      valor: String(p.entregados),
      detalle:
        p.entregados > 0 ? `${pesos.format(t.dinero.vendido)} vendido · ${pesos.format(t.dinero.cobrado)} cobrado` : 'Todavía ninguno',
      pie: problemas.length > 0 ? h('span', { clase: 'cifra-pie cifra-problema' }, problemas.join(' · ')) : null,
      tono: problemas.length > 0 ? 'peligro' : p.entregados > 0 ? 'ok' : 'neutro',
      iconoDe: 'entregado',
      alTocar: () => ir.finanzas(),
    }),
  );

  const totalCatorce = t.dias.reduce((suma, d) => suma + d.bidones, 0);
  const barras = lienzoPara((ancho) =>
    graficoDeBarras({
      ancho,
      puntos: t.dias.map((d) => ({
        etiqueta: String(Number(d.fecha.slice(8))),
        sub: diaDeLaSemana.format(aFecha(d.fecha)).toUpperCase(),
        valor: d.bidones,
        resaltado: d.fecha === t.fecha,
        titulo: `${diaCorto.format(aFecha(d.fecha)).replace('.', '')}: ${plural(d.bidones, 'bidón', 'bidones')} · ${pesos.format(d.vendido)}`,
      })),
      resumen: `Bidones entregados en los últimos 14 días: ${totalCatorce} en total.`,
    }),
  );

  const estados = anillo({
    segmentos: [
      { nombre: 'Entregados', valor: p.entregados, tono: 'ok' },
      { nombre: 'En reparto', valor: enCamino, tono: 'acento' },
      { nombre: 'Por confirmar', valor: p.porConfirmar, tono: 'aviso' },
      { nombre: 'No se pudo', valor: p.noEntregados, tono: 'peligro' },
    ],
    centro: p.total > 0 ? `${p.entregados}/${p.total}` : '0',
    bajoCentro: 'entregados',
    resumen: `Pedidos de hoy: ${p.entregados} entregados, ${enCamino} en reparto, ${p.porConfirmar} por confirmar y ${p.noEntregados} que no se pudieron entregar.`,
  });

  contenedor.replaceChildren(cifras);
  $('graficos-hoy').replaceChildren(
    h(
      'div',
      { clase: 'graficos' },
      tarjetaDeGrafico('Bidones entregados', `${totalCatorce.toLocaleString('es-CL')} en 14 días`, barras.lienzo),
      tarjetaDeGrafico(
        'Pedidos de hoy',
        fechaLarga(t.fecha),
        p.total > 0 ? estados : h('p', { clase: 'vacio vacio-chico' }, 'Cuando haya pedidos para hoy, aquí se ve cómo van.'),
      ),
    ),
  );
  barras.dibujar();
}
