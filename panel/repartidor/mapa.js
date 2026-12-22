/**
 * El mapa de las paradas de hoy en la app del repartidor (D189, ítem 42).
 *
 * Usa la misma biblioteca que la administración (MapLibre, copiada en `panel/admin/vendor`), servida en
 * `/repartidor/vendor/` porque el repartidor no entra por Cloudflare Access. Pesa más de 1 MB: este archivo y la biblioteca
 * se bajan solo al abrir "Ver el mapa". Los mosaicos vienen de OpenFreeMap (gratis, sin clave): por esa dirección solo se
 * piden los mosaicos de la zona que se mira, nunca un nombre ni una dirección.
 *
 * Sin señal o sin WebGL, el mapa dice por qué no se ve y la lista sigue igual.
 */

import { firmaDeMarcas, marcasDeRuta, textoSinPunto, tramosPorRecorrer } from './marcas.js';

/** Gris y tranquilo: lo que resalta es la ruta (D205). */
const ESTILO_DEL_MAPA = 'https://tiles.openfreemap.org/styles/positron';
/** Santiago, por si no hay ninguna parada con punto. */
const CENTRO = [-70.62, -33.44];

/** Los textos que muestra MapLibre vienen en inglés. */
const TEXTOS_DEL_MAPA = {
  'CooperativeGesturesHandler.MobileHelpText': 'Usa dos dedos para mover el mapa',
  'CooperativeGesturesHandler.WindowsHelpText': 'Usa Ctrl + rueda del mouse para acercar el mapa',
  'CooperativeGesturesHandler.MacHelpText': 'Usa ⌘ + rueda del mouse para acercar el mapa',
  'NavigationControl.ZoomIn': 'Acercar',
  'NavigationControl.ZoomOut': 'Alejar',
  'NavigationControl.ResetBearing': 'Volver al norte',
  'GeolocateControl.FindMyLocation': 'Ver dónde estoy',
  'GeolocateControl.LocationNotAvailable': 'No se puede ver tu ubicación',
  'AttributionControl.ToggleAttribution': 'Ver créditos del mapa',
  'Map.Title': 'Mapa',
  'Marker.Title': 'Parada',
};

let biblioteca = null;

function agregarEstilos(href) {
  if (document.querySelector(`link[href="${href}"]`)) return;
  const enlace = document.createElement('link');
  enlace.rel = 'stylesheet';
  enlace.href = href;
  document.head.append(enlace);
}

function cargarBiblioteca() {
  if (!biblioteca) {
    agregarEstilos('/repartidor/vendor/maplibre-gl.css');
    agregarEstilos('/repartidor/mapa.css');
    biblioteca = import('/repartidor/vendor/maplibre-gl.mjs').catch((falla) => {
      biblioteca = null; // se puede intentar de nuevo cuando vuelva la señal
      throw falla;
    });
  }
  return biblioteca;
}

/**
 * @param {object} piezas `lienzo` donde va el mapa, `nota` para lo que no se dibuja o la falla, y `alTocar(id)` para ir a
 *   la tarjeta de esa parada.
 */
export function crearMapaDeRuta({ lienzo, nota, alTocar }) {
  let maplibre = null;
  let mapa = null;
  let marcadores = [];
  let firma = null;
  let ultimaRuta = null;
  let listo = false;
  let trazo = 0;
  const recorridos = new Map(); // los tramos ya calculados por las calles

  /** La línea de lo que falta: primero recta y, con la red de calles, por donde se maneja (D204). */
  async function trazar() {
    if (!listo) return;
    const turno = ++trazo;
    const tramos = tramosPorRecorrer(ultimaRuta).map((t) => ({
      ...t,
      clave: `${t.desde.lat},${t.desde.lng}>${t.hasta.lat},${t.hasta.lng}`,
    }));
    const poner = () =>
      mapa.getSource('ruta')?.setData({
        type: 'FeatureCollection',
        features: tramos.map((t) => ({
          type: 'Feature',
          properties: { siguiente: t.siguiente },
          geometry: {
            type: 'LineString',
            coordinates: recorridos.get(t.clave) ?? [
              [t.desde.lng, t.desde.lat],
              [t.hasta.lng, t.hasta.lat],
            ],
          },
        })),
      });
    poner();
    if (tramos.every((t) => recorridos.has(t.clave))) return;
    try {
      const { cargarCalles } = await import('/repartidor/calles.js');
      const red = await cargarCalles('/repartidor/mapas/calles.bin');
      if (!red) return;
      for (const t of tramos) {
        if (recorridos.has(t.clave)) continue;
        recorridos.set(t.clave, red.camino(t.desde, t.hasta));
        await new Promise((seguir) => setTimeout(seguir)); // entre tramos, la app responde
        if (turno !== trazo) return;
      }
      poner();
    } catch {
      /* sin señal quedan las líneas rectas */
    }
  }

  const decir = (texto) => {
    nota.textContent = texto ?? '';
    nota.hidden = !texto;
  };

  function marcador(m) {
    const elemento = document.createElement('button');
    elemento.type = 'button';
    elemento.className = `marcador parada-mapa ${m.estado}`;
    elemento.textContent = String(m.numero);
    elemento.title = m.titulo;
    elemento.setAttribute('aria-label', m.titulo);
    elemento.addEventListener('click', () => alTocar(m.id));
    return new maplibre.Marker({ element: elemento }).setLngLat([m.lng, m.lat]).addTo(mapa);
  }

  function dibujar() {
    if (!mapa || !ultimaRuta) return;
    const { marcas, sinPunto } = marcasDeRuta(ultimaRuta);
    for (const m of marcadores) m.remove();
    // Las hechas primero y la siguiente al final: si se tapan, la que importa queda encima.
    const orden = { hecha: 0, pendiente: 1, siguiente: 2 };
    marcadores = [...marcas].sort((a, b) => orden[a.estado] - orden[b.estado]).map(marcador);
    decir(
      marcas.length === 0 && sinPunto > 0
        ? 'Ninguna parada de hoy tiene su punto en el mapa todavía. Usa la lista.'
        : textoSinPunto(sinPunto),
    );
    void trazar();
    const nueva = firmaDeMarcas(marcas);
    if (nueva === firma || marcas.length === 0) return;
    firma = nueva;
    if (marcas.length === 1) {
      mapa.jumpTo({ center: [marcas[0].lng, marcas[0].lat], zoom: 14 });
      return;
    }
    const limites = new maplibre.LngLatBounds();
    for (const m of marcas) limites.extend([m.lng, m.lat]);
    mapa.fitBounds(limites, { padding: 50, maxZoom: 15, duration: 0 });
  }

  /** Abre o pone al día el mapa con la ruta. Nunca lanza: si no se puede, lo dice en `nota`. */
  async function mostrar(ruta) {
    ultimaRuta = ruta;
    if (mapa) return dibujar();
    if (!ruta || ruta.paradas.length === 0) return decir('No hay paradas para mostrar.');
    decir('Cargando el mapa…');
    try {
      maplibre = await cargarBiblioteca();
    } catch {
      return decir('Sin conexión no se puede cargar el mapa. La lista de abajo sirve igual.');
    }
    if (mapa) return dibujar(); // se abrió dos veces mientras cargaba
    try {
      mapa = new maplibre.Map({
        container: lienzo,
        style: ESTILO_DEL_MAPA,
        center: CENTRO,
        zoom: 11,
        locale: TEXTOS_DEL_MAPA,
        cooperativeGestures: true,
        attributionControl: { compact: true },
      });
      mapa.addControl(new maplibre.NavigationControl({ showCompass: false }), 'top-right');
      // El punto azul de dónde está, solo en su teléfono: no se manda a ninguna parte.
      mapa.addControl(
        new maplibre.GeolocateControl({ trackUserLocation: true, positionOptions: { enableHighAccuracy: true } }),
        'top-right',
      );
      mapa.on('load', () => {
        const linea = { type: 'line', source: 'ruta', layout: { 'line-join': 'round', 'line-cap': 'round' } };
        mapa.addSource('ruta', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
        mapa.addLayer({ ...linea, id: 'ruta-borde', paint: { 'line-color': '#ffffff', 'line-width': 7 } });
        mapa.addLayer({
          ...linea,
          id: 'ruta-linea',
          paint: { 'line-color': ['case', ['get', 'siguiente'], '#d9480f', '#0b6cb0'], 'line-width': 4 },
        });
        listo = true;
        void trazar();
      });
    } catch {
      mapa = null;
      return decir('Este teléfono no puede dibujar el mapa. La lista de abajo sirve igual.');
    }
    decir(null);
    dibujar();
  }

  return { mostrar };
}
