/**
 * La ruta del día en el mapa (fase C, D63). Muestra el orden en que conviene repartir, desde la planta hasta la planta,
 * con las recargas, y deja cambiarlo, ubicar a mano una dirección y publicar el orden para el repartidor.
 *
 * El orden lo calcula el servidor (`src/ruta.ts`); aquí solo se dibuja. El mapa es MapLibre (código abierto, copiado en
 * `vendor/`) con los mosaicos de OpenFreeMap: por esa dirección solo se piden los mosaicos de la zona que se mira, nunca
 * una dirección ni un nombre. Si el mapa no se puede dibujar (sin internet, sin WebGL), la lista sirve igual.
 */

import { cargarCalles } from '/admin/modulos/calles.js';
import { icono } from '/admin/modulos/tablero.js';
import { COLORES_DE_VIAJE, colorDeViaje, horaDelMinuto, llegaDeVuelta, moverA, trazosPorViaje } from '/admin/modulos/trazado.js';

/** Un mapa gris y tranquilo: lo que resalta es la ruta (D205). */
const ESTILO_DEL_MAPA = 'https://tiles.openfreemap.org/styles/positron';

/** Los textos que muestra MapLibre (vienen en inglés): en el celular aparece "Use two fingers to move the map". */
export const TEXTOS_DEL_MAPA = {
  'CooperativeGesturesHandler.WindowsHelpText': 'Usa Ctrl + rueda del mouse para acercar el mapa',
  'CooperativeGesturesHandler.MacHelpText': 'Usa ⌘ + rueda del mouse para acercar el mapa',
  'CooperativeGesturesHandler.MobileHelpText': 'Usa dos dedos para mover el mapa',
  'NavigationControl.ZoomIn': 'Acercar',
  'NavigationControl.ZoomOut': 'Alejar',
  'NavigationControl.ResetBearing': 'Volver al norte',
  'AttributionControl.ToggleAttribution': 'Ver créditos del mapa',
  'Map.Title': 'Mapa',
  'Marker.Title': 'Marcador',
};
const NOMBRES_DE_DEPOSITO = { planta: 'la planta', actum: 'Actum' };

let bibliotecaDelMapa = null;

/** MapLibre pesa más de 1 MB: se baja solo la primera vez que alguien abre el mapa. */
export function cargarBiblioteca() {
  if (!bibliotecaDelMapa) {
    if (!document.querySelector('link[data-mapa]')) {
      const estilos = document.createElement('link');
      estilos.rel = 'stylesheet';
      estilos.href = '/admin/vendor/maplibre-gl.css';
      estilos.dataset.mapa = '';
      document.head.append(estilos);
    }
    bibliotecaDelMapa = import('/admin/vendor/maplibre-gl.mjs').catch((falla) => {
      bibliotecaDelMapa = null; // se puede intentar de nuevo más tarde
      throw falla;
    });
  }
  return bibliotecaDelMapa;
}

function duracion(minutos) {
  const total = Math.round(minutos);
  const horas = Math.floor(total / 60);
  const resto = total % 60;
  if (horas === 0) return `${resto} min`;
  return resto === 0 ? `${horas} h` : `${horas} h ${resto} min`;
}

const kilometros = (km) => `${km.toLocaleString('es-CL', { maximumFractionDigits: 1 })} km`;
const lugarDe = (parada) => [parada.direccion, parada.comuna].filter(Boolean).join(', ');

/** La flecha que marca el sentido de la ruta, dibujada aquí para no bajar una imagen. */
function flecha() {
  const lado = 24;
  const lienzo = document.createElement('canvas');
  lienzo.width = lienzo.height = lado;
  const c = lienzo.getContext('2d');
  c.strokeStyle = '#ffffff';
  c.lineWidth = 4;
  c.lineCap = c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(9, 6);
  c.lineTo(16, 12);
  c.lineTo(9, 18);
  c.stroke();
  return c.getImageData(0, 0, lado, lado);
}

/**
 * @param {object} piezas `contenedor` donde se dibuja, y lo que comparte la pantalla del panel: `api`, `h`, `boton`,
 *   `avisar`, y `alPublicar` para volver a pedir la lista del reparto cuando cambia el orden.
 */
export function crearRutaDelDia({ contenedor, api, h, boton, avisar, alPublicar }) {
  const estado = {
    fecha: null,
    datos: null,
    orden: [],
    /** El orden que ve el repartidor (ids unidos por coma), si se sabe; null si no hay uno vigente. */
    ordenPublicado: null,
    /** El orden se cambió a mano o se recalculó y no es el publicado: no se pisa solo. */
    cambiosSinPublicar: false,
    /** Mientras había cambios sin publicar, cambió el reparto del día (un pedido nuevo, una entrega). */
    desactualizada: false,
    /** Cambió el reparto sin que se pudiera leer la ruta (otra parte a la vista, o ubicando una dirección). */
    porLeer: false,
    ubicando: null,
    biblioteca: null,
    mapa: null,
    mapaListo: false,
    sinMapa: false,
    marcadores: [],
    encuadrada: null,
    ocupado: false,
    turno: 0,
    /** Tras mover una parada, el foco vuelve a su botón (para quien usa el teclado o un lector de pantalla). */
    enfocar: null,
    /** Los tramos ya dibujados por las calles, para no calcularlos de nuevo al mover una parada (D204). */
    trazados: new Map(),
    trazo: 0,
    /** La fila que se está arrastrando. */
    arrastrada: null,
    /** La parada elegida en la lista o en el mapa: se destaca en los dos. */
    destacada: null,
  };

  const cabecera = h('div', { clase: 'ruta-cabecera' });
  const avisoUbicar = h('p', { clase: 'revision', hidden: true });
  const lienzo = h('div', { clase: 'mapa-ruta', role: 'region', 'aria-label': 'Mapa de la ruta' });
  const lista = h('div', { clase: 'ruta-lista' });
  contenedor.replaceChildren(cabecera, avisoUbicar, h('div', { clase: 'ruta-cuerpo' }, h('div', { clase: 'ruta-mapa' }, lienzo), lista));

  const porId = () => new Map((estado.datos?.paradas ?? []).map((p) => [p.idPedido, p]));

  /** `aMano`: el orden lo pidió una persona (recalcular o mover), no es el que se carga al abrir. */
  function recibir(datos, aMano) {
    if (!aMano) estado.ordenPublicado = datos.sigueLaPublicada ? datos.plan.orden.join() : null;
    estado.datos = datos;
    estado.orden = [...datos.plan.orden];
    estado.cambiosSinPublicar = aMano && datos.plan.orden.join() !== estado.ordenPublicado;
    estado.desactualizada = false;
    estado.porLeer = false;
    pintar();
  }

  const esLaPublicada = () => estado.ordenPublicado !== null && estado.orden.join() === estado.ordenPublicado;

  async function cargar(modo) {
    if (!estado.fecha) return;
    const turno = ++estado.turno;
    try {
      const antes = estado.datos?.plan;
      const datos = await api(`/api/ruta?fecha=${encodeURIComponent(estado.fecha)}${modo === 'optima' ? '&modo=optima' : ''}`);
      if (turno !== estado.turno) return;
      recibir(datos, modo === 'optima');
      if (modo === 'optima') avisar(ahorro(antes, datos.plan));
    } catch (falla) {
      if (turno === estado.turno) avisar(falla.message, true);
    }
  }

  /** Qué se gana con el orden calculado frente al que se estaba mirando. */
  function ahorro(antes, ahora) {
    if (antes && antes.orden.join() === ahora.orden.join()) return 'El orden que tienes ya es el más eficiente.';
    const minutos = Math.round((antes?.minutos ?? 0) - ahora.minutos);
    const km = (antes?.km ?? 0) - ahora.km;
    const gana = [minutos >= 1 ? duracion(minutos) : null, km >= 0.1 ? kilometros(km) : null].filter(Boolean).join(' y ');
    return gana
      ? `Este orden ahorra ${gana}. Publícalo para que el repartidor lo vea.`
      : `Ruta calculada: ${kilometros(ahora.km)}. Publícala para que el repartidor la vea.`;
  }

  /** Kilómetros y cargas de un orden a mano. El servidor revisa que el orden use justo las paradas del día. */
  async function evaluar(orden) {
    const turno = ++estado.turno;
    try {
      const datos = await api('/api/ruta/evaluar', { fecha: estado.fecha, orden });
      if (turno === estado.turno) recibir(datos, true);
    } catch (falla) {
      avisar(falla.message, true);
      if (falla.codigo === 422) await cargar();
    }
  }

  function mover(indice, paso) {
    const destino = indice + paso;
    if (estado.ocupado || destino < 0 || destino >= estado.orden.length) return;
    const orden = [...estado.orden];
    [orden[indice], orden[destino]] = [orden[destino], orden[indice]];
    estado.orden = orden; // un segundo toque antes de la respuesta parte de este orden, no del anterior
    estado.enfocar = { id: orden[destino], subir: paso < 0 };
    estado.destacada = orden[destino];
    void evaluar(orden);
  }

  /** Se soltó una fila sobre otra (en el computador): queda en ese lugar. */
  function soltarEn(id) {
    const orden = moverA(estado.orden, estado.arrastrada, id);
    estado.arrastrada = null;
    if (estado.ocupado || orden === estado.orden) return;
    estado.orden = orden;
    void evaluar(orden);
  }

  /** Muestra una parada en el mapa: se acerca y su marcador se destaca. */
  function mostrarEnElMapa(parada) {
    if (!estado.mapa || parada.lat === null) return;
    destacar(parada.idPedido);
    estado.mapa.easeTo({ center: [parada.lng, parada.lat], zoom: Math.max(estado.mapa.getZoom(), 14) });
    if (lienzo.getBoundingClientRect().top < 0) lienzo.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  function destacar(id) {
    estado.destacada = id;
    for (const e of contenedor.querySelectorAll('.destacada')) e.classList.remove('destacada');
    for (const e of contenedor.querySelectorAll(`[data-parada="${CSS.escape(id)}"]`)) e.classList.add('destacada');
  }

  async function publicar() {
    if (estado.ocupado) return;
    estado.ocupado = true;
    try {
      const { version } = await api('/api/ruta/publicar', { fecha: estado.fecha, orden: estado.orden });
      // D94: desde la segunda publicación del día, la app del repartidor le avisa del cambio hasta que lo confirme.
      avisar(
        version > 1
          ? 'Ruta cambiada. Si el repartidor ya tenía la anterior, su app le avisa hasta que lo confirme.'
          : 'Ruta publicada: el repartidor ya ve las paradas en este orden.',
      );
      estado.ocupado = false;
      await cargar();
      alPublicar?.();
    } catch (falla) {
      avisar(falla.message, true);
      if (falla.codigo === 422) await cargar();
    } finally {
      estado.ocupado = false;
    }
  }

  function empezarAUbicar(parada) {
    estado.ubicando = parada;
    avisoUbicar.hidden = false;
    avisoUbicar.replaceChildren(
      `Toca el mapa justo donde queda ${lugarDe(parada) || 'esta parada'}. `,
      boton('Cancelar', 'boton boton-chico', () => {
        terminarDeUbicar();
        if (estado.porLeer) seccion.actualizar(estado.fecha, true);
      }),
    );
    lienzo.classList.add('ubicando');
    avisoUbicar.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  function terminarDeUbicar() {
    estado.ubicando = null;
    avisoUbicar.hidden = true;
    lienzo.classList.remove('ubicando');
  }

  async function guardarPunto(lngLat) {
    const parada = estado.ubicando;
    terminarDeUbicar();
    try {
      await api('/api/puntos', { direccion: parada.direccion, comuna: parada.comuna, lat: lngLat.lat, lng: lngLat.lng });
      avisar(
        'Punto guardado: esa dirección queda ubicada para los próximos repartos. Si la ruta cambió mucho, calcula de nuevo la más eficiente.',
      );
      // Con cambios a mano sin publicar, se conserva ese orden (si la parada ya estaba en la ruta); si no, se pide de nuevo.
      if (estado.cambiosSinPublicar && estado.orden.includes(parada.idPedido)) await evaluar(estado.orden);
      else await cargar();
    } catch (falla) {
      avisar(falla.message, true);
    }
  }

  // ---- Lista ----

  function pintar() {
    const datos = estado.datos;
    if (!datos) return;
    const { plan } = datos;
    const paradas = porId();

    if (datos.paradas.length === 0) {
      cabecera.replaceChildren(h('p', { clase: 'vacio' }, 'No hay entregas confirmadas para este día.'));
      lista.replaceChildren();
      lienzo.hidden = true;
      return;
    }
    lienzo.hidden = estado.sinMapa;

    const porRecorrer = plan.orden.length;
    const vuelve = llegaDeVuelta(plan);
    const cifra = (numero, palabra) => h('li', {}, h('b', {}, numero), ` ${palabra}`);
    // En qué está este orden: una etiqueta corta y lo que significa para el repartidor.
    const nota = (etiqueta, color, texto) => h('p', { clase: 'ruta-estado' }, h('span', { clase: `insignia ${color}` }, etiqueta), texto);
    let situacion;
    if (porRecorrer === 0) situacion = h('p', { clase: 'suave' }, 'No quedan paradas por recorrer.');
    else if (estado.desactualizada)
      situacion = h(
        'p',
        { clase: 'revision' },
        'Cambió el reparto del día y tienes cambios sin publicar. ',
        boton('Ver la ruta de nuevo', 'boton boton-chico', () => void cargar()),
      );
    else if (esLaPublicada()) situacion = nota('Publicada', 'verde', 'El repartidor ve las paradas en este orden.');
    else if (!datos.publicada) situacion = nota('Sin publicar', 'ambar', 'El repartidor ve las paradas ordenadas por comuna.');
    else if (estado.cambiosSinPublicar) situacion = nota('Cambios sin publicar', 'ambar', 'El repartidor sigue viendo el orden anterior.');
    else situacion = nota('Por publicar de nuevo', 'ambar', 'Hay paradas nuevas: este orden ya las incluye.');

    cabecera.replaceChildren(
      ...[
        h(
          'div',
          { clase: 'ruta-barra' },
          h(
            'ul',
            { clase: 'cifras' },
            porRecorrer > 0 ? cifra(`~${kilometros(plan.km)}`, 'en total') : null,
            porRecorrer > 0 ? cifra(`~${duracion(plan.minutos)}`, 'de reparto') : null,
            vuelve !== null ? cifra(`~${horaDelMinuto(vuelve)}`, 'de vuelta en la planta') : null,
          ),
          porRecorrer > 0
            ? h(
                'div',
                { clase: 'acciones' },
                boton('Calcular la más eficiente', 'boton', () => void cargar('optima')),
                boton('Publicar ruta', esLaPublicada() ? 'boton' : 'boton boton-principal', () => void publicar()),
              )
            : null,
        ),
        situacion,
        datos.fueraDeHorario?.length > 0
          ? h(
              'p',
              { clase: 'revision' },
              `Con este orden no calza el horario de ${datos.fueraDeHorario.map((f) => `${f.nombre} (${f.recibe}; llegaría cerca de las ${f.llega})`).join(', ')}. Muévelos en la lista o avísales.`,
            )
          : null,
        estado.sinMapa
          ? h('p', { clase: 'suave' }, 'No se pudo dibujar el mapa en este equipo: la lista y el orden funcionan igual.')
          : null,
      ].filter(Boolean),
    );

    // Los números siguen los de la lista del día: las entregadas ya ocuparon los primeros.
    let indice = 0;
    const filas = plan.cargas.map((carga) => {
      const desde = carga.recargaEn ? `recarga en ${NOMBRES_DE_DEPOSITO[carga.recargaEn]}` : 'sale de la planta';
      const titulo = h(
        'h3',
        { clase: `titulo-carga${carga.excedeFurgon ? ' excede' : ''}` },
        // Aquí cuenta solo lo que falta entregar: con entregas hechas, los viajes se rearman y no calzan con los de la lista.
        `${datos.entregadas.length > 0 ? 'Lo que queda, viaje' : 'Viaje'} ${carga.numero}: ${carga.bidones} de 20 L, ${desde}${carga.excedeFurgon ? ' (un pedido no cabe en un viaje: divídelo)' : ''}`,
      );
      return h(
        'section',
        { clase: `viaje viaje-${(carga.numero - 1) % COLORES_DE_VIAJE.length}` },
        titulo,
        h('ol', { clase: 'lista-ruta' }, ...carga.paradas.map((id) => filaDeParada(paradas.get(id), indice++))),
      );
    });
    const sinUbicar = datos.sinUbicar.map((id) => paradas.get(id)).filter(Boolean);
    const entregadas = datos.entregadas.length;
    lista.replaceChildren(
      ...[
        porRecorrer > 0 ? h('p', { clase: 'suave solo-telefono' }, 'Toca una parada para moverla o corregir su punto.') : null,
        ...filas,
        porRecorrer > 0
          ? h(
              'p',
              { clase: 'suave nota-ruta' },
              datos.porCalles
                ? 'Horas y kilómetros aproximados, por las calles y sus sentidos, a la velocidad de un día normal. No ven el tráfico del momento: sirven para ordenar, no para prometer una hora.'
                : 'Horas y kilómetros aproximados, en línea recta con un margen por las calles: sirven para comparar órdenes, no para prometer una hora.',
            )
          : null,
        sinUbicar.length > 0
          ? h(
              'h3',
              { clase: 'titulo-carga excede' },
              sinUbicar.length === 1 ? '1 parada sin ubicar: va al final' : `${sinUbicar.length} paradas sin ubicar: van al final`,
            )
          : null,
        sinUbicar.length > 0 ? h('ol', { clase: 'lista-ruta' }, ...sinUbicar.map((p) => filaDeParada(p, -1))) : null,
        entregadas > 0
          ? h(
              'p',
              { clase: 'suave' },
              entregadas === 1 ? '1 parada ya entregada: sale de la ruta.' : `${entregadas} paradas ya entregadas: salen de la ruta.`,
            )
          : null,
      ].filter(Boolean),
    );

    if (estado.enfocar) {
      const botones = [...(document.getElementById(`ruta-${estado.enfocar.id}`)?.querySelectorAll('.fila-botones button') ?? [])].slice(
        0,
        2,
      );
      const elegido = estado.enfocar.subir ? botones[0] : botones[1];
      (elegido && !elegido.disabled ? elegido : botones.find((b) => !b.disabled))?.focus({ preventScroll: false });
      estado.enfocar = null;
    }
    void dibujar();
  }

  const numeroDe = (indice) => estado.datos.entregadas.length + indice + 1;

  /** Una parada en una línea: su número, dónde es, a qué hora se llegaría y los botones para moverla o corregir su punto. */
  function filaDeParada(parada, indice) {
    if (!parada) return null;
    const enRuta = indice >= 0;
    const numero = enRuta ? String(numeroDe(indice)) : '–';
    const lugar = lugarDe(parada) || 'Sin dirección';
    const llega = estado.datos.plan.llegadas?.[parada.idPedido];
    const ubicable = !estado.sinMapa && parada.direccion.trim() !== '';
    const falta = parada.aproximado
      ? 'Ubicación aproximada: el centro de la comuna.'
      : enRuta
        ? null
        : 'Sin ubicación: ubícala en el mapa para sumarla a la ruta.';
    const accion = (nombre, dibujo, alTocar, deshabilitado = false) =>
      h(
        'button',
        { type: 'button', clase: 'boton-icono', 'aria-label': nombre, title: nombre, disabled: deshabilitado, onclick: alTocar },
        icono(dibujo),
      );
    const id = parada.idPedido;
    return h(
      'li',
      {
        clase: `fila-ruta${estado.destacada === id ? ' destacada' : ''}`,
        id: `ruta-${id}`,
        onclick: (e) => {
          if (!e.target.closest('button')) destacar(id);
        },
        'data-parada': id,
        draggable: enRuta && estado.orden.length > 1 ? 'true' : null,
        ondragstart: (e) => {
          estado.arrastrada = id;
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', numero);
        },
        ondragend: () => (estado.arrastrada = null),
        ondragover: (e) => {
          if (!enRuta || estado.arrastrada === null || estado.arrastrada === id) return;
          e.preventDefault();
          e.currentTarget.classList.add('soltar-aqui');
        },
        ondragleave: (e) => e.currentTarget.classList.remove('soltar-aqui'),
        ondrop: (e) => {
          e.preventDefault();
          e.currentTarget.classList.remove('soltar-aqui');
          if (enRuta && estado.arrastrada !== null) soltarEn(id);
        },
      },
      h(
        'button',
        {
          type: 'button',
          clase: 'fila-numero',
          'aria-label': `Ver en el mapa la parada ${numero}: ${lugar}`,
          disabled: parada.lat === null || estado.sinMapa,
          onclick: () => mostrarEnElMapa(parada),
        },
        numero,
      ),
      h(
        'div',
        { clase: 'fila-texto' },
        h('strong', {}, lugar),
        h(
          'span',
          { clase: 'suave' },
          llega === undefined ? null : h('b', { title: 'Hora aproximada de llegada' }, `~${horaDelMinuto(llega)}`),
          llega === undefined ? null : ' · ',
          [`${parada.bidones} ${parada.bidones === 1 ? 'bidón' : 'bidones'}`, parada.nombre].filter(Boolean).join(' · '),
        ),
        falta ? h('span', { clase: 'falta' }, falta) : null,
      ),
      h(
        'div',
        { clase: 'fila-botones' },
        enRuta ? accion(`Subir la parada ${numero}`, 'subir', () => mover(indice, -1), indice === 0) : null,
        enRuta ? accion(`Bajar la parada ${numero}`, 'despues', () => mover(indice, 1), indice === estado.orden.length - 1) : null,
        ubicable
          ? accion(parada.aproximado || !enRuta ? `Ubicar en el mapa: ${lugar}` : `Corregir el punto de la parada ${numero}`, 'pin', () =>
              empezarAUbicar(parada),
            )
          : null,
      ),
    );
  }

  // ---- Mapa ----

  async function asegurarMapa() {
    if (estado.mapa || estado.sinMapa || !estado.datos) return estado.mapa;
    try {
      const maplibre = await cargarBiblioteca();
      if (estado.mapa) return estado.mapa;
      const { planta } = estado.datos;
      const mapa = new maplibre.Map({
        container: lienzo,
        style: ESTILO_DEL_MAPA,
        center: [planta.lng, planta.lat],
        zoom: 11,
        cooperativeGestures: true, // en el celular se mueve con dos dedos: con uno se sigue bajando por la página
        attributionControl: { compact: true },
        locale: TEXTOS_DEL_MAPA,
      });
      mapa.addControl(new maplibre.NavigationControl({ showCompass: false }), 'top-right');
      mapa.on('load', () => {
        // Los nombres del mapa en español cuando los hay ("Aeropuerto", no "Airport").
        for (const capa of mapa.getStyle().layers)
          if (capa.type === 'symbol' && JSON.stringify(capa.layout?.['text-field'] ?? '').includes('name'))
            mapa.setLayoutProperty(capa.id, 'text-field', ['coalesce', ['get', 'name:es'], ['get', 'name']]);
        mapa.addImage('flecha', flecha(), { pixelRatio: 2 });
        mapa.addSource('ruta', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
        // Un poco a la derecha de la calle, como se maneja: la ida y la vuelta por la misma calle se ven las dos.
        const trazo = { type: 'line', source: 'ruta', layout: { 'line-join': 'round', 'line-cap': 'round' } };
        const ancho = (px) => ['interpolate', ['linear'], ['zoom'], 10, px, 15, px * 1.8];
        mapa.addLayer({
          ...trazo,
          id: 'ruta-borde',
          paint: { 'line-color': '#ffffff', 'line-width': ancho(6.5), 'line-offset': ancho(1.6) },
        });
        mapa.addLayer({
          ...trazo,
          id: 'ruta-linea',
          paint: { 'line-color': ['get', 'color'], 'line-width': ancho(3.8), 'line-offset': ancho(1.6) },
        });
        mapa.addLayer({
          id: 'ruta-sentido',
          type: 'symbol',
          source: 'ruta',
          minzoom: 11,
          layout: {
            'symbol-placement': 'line',
            'symbol-spacing': 90,
            'icon-image': 'flecha',
            'icon-size': ['interpolate', ['linear'], ['zoom'], 11, 0.75, 15, 1.2],
            'icon-offset': [0, 2.4],
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
          },
        });
        estado.mapaListo = true;
        void dibujar();
      });
      mapa.on('click', (evento) => {
        if (estado.ubicando) void guardarPunto(evento.lngLat);
      });
      mapa.on('error', (evento) => console.warn('Mapa:', evento.error?.message ?? evento));
      estado.biblioteca = maplibre;
      estado.mapa = mapa;
      return mapa;
    } catch (falla) {
      console.warn('No se pudo dibujar el mapa:', falla);
      estado.sinMapa = true;
      pintar();
      return null;
    }
  }

  function marcador(contenido, clase, titulo, punto, id = null) {
    const elegida = id !== null && id === estado.destacada ? ' destacada' : '';
    const elemento = h('div', { clase: `marcador ${clase}${elegida}`, title: titulo, 'aria-hidden': 'true', 'data-parada': id }, contenido);
    // Tocar una parada en el mapa la muestra en la lista (con el teclado, la lista lleva al mapa).
    if (id)
      elemento.addEventListener('click', (e) => {
        if (estado.ubicando) return;
        e.stopPropagation();
        destacar(id);
        document.getElementById(`ruta-${id}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      });
    return new estado.biblioteca.Marker({ element: elemento }).setLngLat([punto.lng, punto.lat]).addTo(estado.mapa);
  }

  /** Dibuja la ruta: primero recta, para no esperar, y en cuanto está la red de calles, por donde pasa el furgón (D204). */
  async function trazar(mapa, coordenada) {
    const turno = ++estado.trazo;
    const clave = (a, b) => `${a.lat},${a.lng}>${b.lat},${b.lng}`;
    const poner = () =>
      mapa.getSource('ruta')?.setData({
        type: 'FeatureCollection',
        features: trazosPorViaje(estado.datos.plan.tramos, coordenada, (a, b) => estado.trazados.get(clave(a, b))).map((t) => ({
          type: 'Feature',
          properties: { color: colorDeViaje(t.viaje) },
          geometry: { type: 'LineString', coordinates: t.linea },
        })),
      });
    poner();
    const { tramos } = estado.datos.plan;
    const red = tramos.length > 0 ? await cargarCalles() : null;
    if (!red || turno !== estado.trazo) return;
    for (const tramo of tramos) {
      const [a, b] = [coordenada(tramo.desde), coordenada(tramo.hasta)];
      if (!a || !b || estado.trazados.has(clave(a, b))) continue;
      estado.trazados.set(clave(a, b), red.camino(a, b));
      await new Promise((seguir) => setTimeout(seguir)); // entre tramos, la pantalla responde
      if (turno !== estado.trazo) return;
    }
    poner();
  }

  async function dibujar() {
    const mapa = await asegurarMapa();
    if (!mapa || !estado.mapaListo || !estado.datos) return;
    const { datos } = estado;
    const paradas = porId();
    for (const m of estado.marcadores) m.remove();
    const usaActum = datos.plan.cargas.some((c) => c.recargaEn === 'actum');
    estado.marcadores = [
      marcador('Planta', 'deposito', 'Planta: salida y llegada', datos.planta),
      marcador('Actum', `deposito${usaActum ? '' : ' sin-usar'}`, 'Actum: recarga', datos.actum),
      ...datos.entregadas
        .map((id) => paradas.get(id))
        .filter((p) => p && p.lat !== null)
        .map((p) => marcador(icono('listo'), 'entregada', `Entregada: ${lugarDe(p)}`, p)),
    ];
    // Dónde se vio al repartidor por última vez hoy (D80). Con la señal vieja se ve apagado: no es "en vivo".
    const r = datos.repartidor;
    if (r) {
      const minutos = Math.round(r.haceSegundos / 60);
      const viejo = !r.jornadaAbierta || r.haceSegundos > 15 * 60;
      estado.marcadores.push(
        marcador(
          icono('reparto'),
          `repartidor${viejo ? ' senal-vieja' : ''}`,
          `${r.nombre || 'Repartidor'}: ${minutos < 1 ? 'recién' : `hace ${minutos} min`}`,
          r,
        ),
      );
    }
    datos.plan.orden.forEach((id, i) => {
      const p = paradas.get(id);
      if (!p || p.lat === null) return;
      const viaje = `viaje-${((p.carga ?? 1) - 1) % COLORES_DE_VIAJE.length}`;
      const llega = datos.plan.llegadas?.[id];
      const hora = llega === undefined ? '' : `, cerca de las ${horaDelMinuto(llega)}`;
      const titulo = `${numeroDe(i)}. ${lugarDe(p)}${hora}${p.aproximado ? ' (ubicación aproximada)' : ''}`;
      estado.marcadores.push(marcador(String(numeroDe(i)), `${viaje}${p.aproximado ? ' aproximado' : ''}`, titulo, p, id));
    });

    void trazar(mapa, (clave) => {
      if (clave === 'planta' || clave === 'actum') return datos[clave];
      const p = paradas.get(clave);
      return p && p.lat !== null ? p : null;
    });

    // Se encuadra una vez por día elegido, para no mover el mapa mientras alguien lo está mirando. Oculto mide cero y el
    // encuadre saldría mal: queda para cuando se vea.
    if (estado.encuadrada !== estado.fecha && lienzo.clientWidth > 0) {
      estado.encuadrada = estado.fecha;
      const limites = new estado.biblioteca.LngLatBounds();
      for (const m of estado.marcadores) limites.extend(m.getLngLat());
      mapa.fitBounds(limites, { padding: { top: 40, right: 50, bottom: 70, left: 40 }, maxZoom: 14, duration: 0 });
    }
  }

  const seccion = {
    /**
     * Cambió el reparto o se eligió otro día. Con la sección abierta, la ruta se actualiza sola, salvo que haya cambios a
     * mano sin publicar: esos no se pisan, se avisa.
     */
    actualizar(fecha, abierta) {
      const otroDia = fecha !== estado.fecha;
      estado.fecha = fecha;
      if (otroDia) {
        terminarDeUbicar();
        estado.datos = null;
        estado.ordenPublicado = null;
        estado.cambiosSinPublicar = false;
      }
      estado.porLeer = true; // hasta que llegue: si la carga falla, se pide al volver
      if (!abierta || estado.ubicando || estado.ocupado) return;
      if (!otroDia && estado.cambiosSinPublicar) {
        estado.porLeer = false;
        estado.desactualizada = true;
        pintar();
        return;
      }
      void cargar();
    },
    /** Se abrió la sección: la primera vez se baja el mapa. Lo que cambió mientras no se veía se lee ahora. */
    abrir(fecha) {
      if (fecha !== estado.fecha || !estado.datos || estado.porLeer) return seccion.actualizar(fecha, true);
      estado.mapa?.resize();
      if (estado.encuadrada !== estado.fecha) void dibujar();
    },
  };
  return seccion;
}
