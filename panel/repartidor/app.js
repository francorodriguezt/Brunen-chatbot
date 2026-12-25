/**
 * Panel del repartidor (fase D, D61): la ruta de hoy, una tarjeta por parada, con Navegar, Llamar, Entregado (cuántos
 * vacíos retiró y si cobró) y No se pudo (el motivo).
 *
 * Sin señal: lo que marca se guarda en el teléfono y se envía solo cuando vuelve la conexión (`cola.js`, D84), y la
 * última ruta que cargó se sigue viendo. Ambas cosas se borran al salir; si quedan marcas sin enviar, pregunta antes.
 */

import { mostrarIngreso, pedir, registrarAplicacion } from '/ingreso.js';
import { agregar, cuerpoParaEnviar, enviarPendientes, normalizar, nuevaMarca, pendientes, quitar, rechazadas } from './cola.js';
import { avanceDeRuta, textoAlActualizar, textoSinPublicar } from './avance.js';
import { firmaDeCambios, textoBidones, textoDeCambios } from './cambios.js';
import { achicar, enviarFotos, guardarFoto, listarFotos, olvidarFotos, quitarFoto } from './fotos.js';
import { crearPantalla, seApagaIgual, textoDePantalla } from './pantalla.js';
import { MOTIVOS_DE_FALTANTE, faltaElMotivo, notaDeEntrega, vaciosQueFaltan } from './vacios.js';
import { esIPhone, textoParaInstalar } from './instalar.js';

const $ = (id) => document.getElementById(id);
const ZONA = 'America/Santiago';
const formatoDeHoy = new Intl.DateTimeFormat('es-CL', { timeZone: ZONA, weekday: 'long', day: 'numeric', month: 'long' });
const formatoDia = new Intl.DateTimeFormat('en-CA', { timeZone: ZONA });
const pesos = new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 });
const CLAVE_RUTA = 'brunen-ruta';
const CLAVE_COLA = 'brunen-pendientes';
const CLAVE_PANTALLA = 'brunen-pantalla-encendida';
const CLAVE_CAMBIOS_VISTOS = 'brunen-cambios-vistos';
const CLAVE_INSTALAR_NO = 'brunen-instalar-ahora-no';
const REINTENTO_MS = 30_000;

let ruta = null;
/** La tarjeta con su formulario abierto: { id, tipo: 'entregado' | 'no-se-pudo' }. */
let abierta = null;
/** El envío de la cola que está en curso (uno a la vez). */
let envioEnCurso = null;
/** Cuándo confirmó el servidor la ruta por última vez (ms) y si el último intento falló por falta de señal (D90). */
let ultimaSincronizacion = null;
let sinConexion = false;
/** El mapa de hoy (D189): se crea al abrirlo por primera vez, con su código y su biblioteca bajados en ese momento. */
let mapaDeHoy = null;
/** Las paradas con una foto guardada en el teléfono, que todavía no sale (D199). */
let fotosPorEnviar = new Set();

// ---- Utilidades ----

function h(etiqueta, atributos = {}, ...hijos) {
  const elemento = document.createElement(etiqueta);
  for (const [clave, valor] of Object.entries(atributos)) {
    if (valor === null || valor === undefined || valor === false) continue;
    if (clave === 'clase') elemento.className = valor;
    else if (clave.startsWith('on') && typeof valor === 'function') elemento.addEventListener(clave.slice(2), valor);
    else elemento.setAttribute(clave, valor === true ? '' : String(valor));
  }
  for (const hijo of hijos.flat()) {
    if (hijo === null || hijo === undefined || hijo === false) continue;
    elemento.append(hijo instanceof Node ? hijo : document.createTextNode(String(hijo)));
  }
  return elemento;
}

const boton = (texto, clase, alHacerClic) => h('button', { type: 'button', clase, onclick: alHacerClic }, texto);

const SVG = 'http://www.w3.org/2000/svg';
/** Un ícono de los dibujados en index.html, con su texto al lado: el dibujo solo no se explica. */
function conIcono(nombre, texto) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'icono');
  svg.setAttribute('aria-hidden', 'true');
  const uso = document.createElementNS(SVG, 'use');
  uso.setAttribute('href', `#i-${nombre}`);
  svg.append(uso);
  return h('span', { clase: 'con-icono' }, svg, texto);
}

function leer(clave) {
  try {
    return JSON.parse(localStorage.getItem(clave) ?? 'null');
  } catch {
    return null;
  }
}

function guardar(clave, valor) {
  try {
    if (valor === null) localStorage.removeItem(clave);
    else localStorage.setItem(clave, JSON.stringify(valor));
  } catch {
    /* sin almacenamiento (modo privado): se trabaja solo con conexión */
  }
}

let esperaDelMensaje;
function avisar(texto, esError = false) {
  const caja = $('mensaje');
  caja.textContent = texto;
  caja.classList.toggle('error', esError);
  caja.hidden = false;
  clearTimeout(esperaDelMensaje);
  esperaDelMensaje = setTimeout(() => (caja.hidden = true), 4000);
}

const hoy = () => formatoDia.format(new Date());
const cola = () => normalizar(leer(CLAVE_COLA));
const guardarCola = (nueva) => guardar(CLAVE_COLA, nueva.length > 0 ? nueva : null);

const textoMotivo = (valor) => ruta?.motivos.find((m) => m.valor === valor)?.texto ?? valor;

// ---- Pantallas ----

function mostrarSolo(id) {
  for (const zona of ['ingreso', 'otra-sesion', 'ruta']) $(zona).hidden = zona !== id;
  $('barra').hidden = id !== 'ruta';
}

function pedirClave() {
  mostrarSolo('ingreso');
  mostrarIngreso({
    contenedor: $('ingreso'),
    titulo: 'Repartidor',
    descripcion: 'Entra con tu RUT y tu clave.',
    rutaEntrar: '/api/sesion/entrar',
    alEntrar: mostrarRuta,
  });
}

function mostrarRuta(usuario) {
  $('usuario').textContent = usuario.nombre;
  mostrarSolo('ruta');
  void cargarRuta();
}

// ---- La ruta ----

/**
 * Lo marcado sin señal se ve en la tarjeta como si ya hubiera llegado, con "(por enviar)". Lo que el servidor rechazó
 * no cambia la tarjeta: se muestra el motivo para que el repartidor avise a la oficina (D84).
 */
function aplicarCola() {
  if (!ruta) return;
  for (const marca of cola()) {
    const parada = ruta.paradas.find((p) => p.idPedido === marca.id);
    if (!parada) continue;
    if (marca.rechazo) parada.rechazo = { op: marca.op, tipo: marca.tipo, motivo: marca.rechazo };
    else if (marca.tipo === 'entregado') {
      const monto = parada.cobrar ?? parada.cobrado ?? parada.montoEfectivo ?? null;
      Object.assign(parada, {
        estado: 'entregado',
        vaciosRetirados: marca.cuerpo.vacios,
        cobrado: marca.cuerpo.cobrado ? monto : null,
        cobrar: null,
        porEnviar: true,
      });
    } else Object.assign(parada, { estado: 'no_se_pudo', motivo: marca.cuerpo.motivo, porEnviar: true });
  }
}

/** Las marcas rechazadas de paradas que ya no están en la ruta (por ejemplo, de otro día): van arriba de la lista. */
function pintarNoAnotadas() {
  const caja = $('no-anotadas');
  const enLaRuta = new Set((ruta?.paradas ?? []).map((p) => p.idPedido));
  const sueltas = rechazadas(cola()).filter((m) => !enLaRuta.has(m.id));
  caja.hidden = sueltas.length === 0;
  caja.replaceChildren(
    ...(sueltas.length > 0
      ? [
          h('b', {}, sueltas.length === 1 ? 'Una marca no se anotó' : `${sueltas.length} marcas no se anotaron`),
          h('span', {}, '. Avisa a la oficina.'),
        ]
      : []),
    ...sueltas.map((m) =>
      h(
        'p',
        { clase: 'no-anotada' },
        `${m.nombre || m.id} (${m.tipo === 'entregado' ? 'Entregado' : 'No se pudo'}): ${m.rechazo} `,
        boton('Entendido', 'boton boton-chico', () => olvidarMarca(m.op)),
      ),
    ),
  );
}

// ---- Cambios de la ruta publicada (D94) ----

let confirmandoVersion = false;
/** La versión que se intentó confirmar sola en esta carga de la ruta: una sola vez, aunque falle (D97). */
let intentoSilencioso = null;

/**
 * Si la oficina volvió a publicar la ruta cuando la app ya tenía otra, se avisa hasta que el repartidor toque
 * "Entendido". La primera versión del día que recibe la app se confirma sola: no hay cambio que avisar.
 */
function pintarCambioDeRuta() {
  const caja = $('cambio-ruta');
  if (!caja) return; // una copia vieja de la página, sin esta caja
  const publicacion = ruta?.publicacion ?? null;
  const cambio = Boolean(publicacion && publicacion.vista !== null && publicacion.vista < publicacion.version);
  caja.hidden = !cambio;
  if (!cambio) {
    caja.replaceChildren();
    const clave = publicacion ? `${ruta.fecha}:${publicacion.version}` : null;
    if (publicacion && publicacion.vista === null && !sinConexion && intentoSilencioso !== clave) {
      intentoSilencioso = clave;
      void confirmarVersion(publicacion.version, true);
    }
    pintarCambiosSinPublicar(caja);
    return;
  }
  caja.replaceChildren(
    h('b', {}, `La oficina cambió la ruta a las ${hora(publicacion.publicadaEn)}.`),
    ' Revisa el orden y la siguiente parada. ',
    boton('Entendido', 'boton boton-chico boton-principal', () => void confirmarVersion(publicacion.version, false)),
  );
}

/**
 * D102: lo que cambió sin volver a publicar (un pedido nuevo va al final, uno cancelado ya no está). Se avisa hasta que
 * toque "Entendido"; si después cambia otra cosa, sale de nuevo. Se guarda solo en el teléfono.
 */
function pintarCambiosSinPublicar(caja) {
  const firma = firmaDeCambios(ruta?.fecha ?? '', ruta?.cambiosSinPublicar ?? null);
  if (!firma || leer(CLAVE_CAMBIOS_VISTOS) === firma) return;
  caja.hidden = false;
  caja.replaceChildren(
    h('b', {}, 'Cambió la ruta.'),
    ` ${textoDeCambios(ruta.cambiosSinPublicar)} `,
    boton('Entendido', 'boton boton-chico boton-principal', () => {
      guardar(CLAVE_CAMBIOS_VISTOS, firma);
      caja.hidden = true;
      caja.replaceChildren();
    }),
  );
}

async function confirmarVersion(version, enSilencio) {
  if (confirmandoVersion) return;
  confirmandoVersion = true;
  try {
    const { estado } = await pedir('/api/repartidor/ruta/vista', { version });
    if (estado === 401) return pedirClave();
    if (estado !== 200) {
      // La oficina la cambió otra vez: se lee de nuevo. Si no, se queda como está, sin reintentar en seguida (D97).
      if (estado === 409 && !enSilencio) void cargarRuta();
      return;
    }
    {
      if (ruta?.publicacion?.version === version) ruta.publicacion.vista = version;
      // También en la copia sin señal, para que el aviso no vuelva al abrir la app sin conexión.
      const guardada = leer(CLAVE_RUTA);
      if (guardada?.publicacion?.version === version)
        guardar(CLAVE_RUTA, { ...guardada, publicacion: { ...guardada.publicacion, vista: version } });
    }
  } catch {
    if (!enSilencio) avisar('Sin señal: toca Entendido de nuevo cuando vuelva.', true);
    return;
  } finally {
    confirmandoVersion = false;
  }
  pintarCambioDeRuta();
}

/** "Entendido": el repartidor ya vio el rechazo; se quita del teléfono. */
function olvidarMarca(op) {
  guardarCola(quitar(cola(), op));
  void cargarRuta();
}

async function cargarRuta() {
  limpiarVencido(); // la app puede quedar abierta de un día para otro
  try {
    const { estado, datos } = await pedir('/api/repartidor/ruta');
    if (estado === 401) return pedirClave();
    if (estado !== 200 || !datos) throw new Error('sin ruta');
    ruta = datos;
    intentoSilencioso = null; // con una ruta recién leída, la confirmación sola se puede intentar otra vez
    guardar(CLAVE_RUTA, datos);
    ultimaSincronizacion = Date.now();
    sinConexion = false;
    $('aviso-conexion').hidden = true;
  } catch {
    sinConexion = true;
    const guardada = leer(CLAVE_RUTA);
    ruta = guardada?.fecha === hoy() ? guardada : null;
    $('aviso-conexion').textContent = ruta
      ? 'Sin conexión: ves la última ruta que se cargó. Lo que marques se envía cuando vuelva la señal.'
      : 'Sin conexión. Cuando vuelva la señal, toca Actualizar.';
    $('aviso-conexion').hidden = false;
  }
  aplicarCola();
  pintar();
}

function pintar() {
  // En cada repintado y no solo al entrar: la app puede quedar abierta de un día para otro (D208).
  $('fecha-de-hoy').textContent = formatoDeHoy.format(new Date()).replace(',', '');
  // Cada cambio de la ruta (cargarla, marcar una parada) revisa si la pantalla sigue encendida.
  if ('wakeLock' in navigator) void pantalla.ajustar();
  pintarUbicacion();
  ajustarSeguimiento();
  pintarNoAnotadas();
  pintarCambioDeRuta();
  pintarSincronizacion();
  pintarAvance();
  const lista = $('paradas');
  const cifras = $('cifras-ruta');
  $('mapa-de-hoy').hidden = !ruta || ruta.paradas.length === 0;
  if (!ruta || ruta.paradas.length === 0) {
    cifras.replaceChildren();
    pintarSiguiente(null);
    pintarSinPublicar();
    pintarInstalar();
    lista.replaceChildren(
      h('p', { clase: 'vacio' }, ruta ? 'No hay entregas confirmadas para hoy.' : 'Todavía no se pudo cargar la ruta de hoy.'),
    );
    return;
  }
  const viajes = ruta.cargas.length;
  cifras.textContent = `${ruta.totalBidones} ${ruta.totalBidones === 1 ? 'bidón' : 'bidones'}${viajes > 1 ? ` en ${viajes} viajes` : ''}`;
  // La siguiente es la primera pendiente en el orden de la ruta publicada: no se reordena nada (D90).
  // Sin ruta publicada (van por comuna) no hay orden, y no se destaca ninguna (D97).
  const siguiente = ruta.publicada === false ? null : (ruta.paradas.find((p) => p.estado === 'pendiente') ?? null);
  pintarSinPublicar();
  pintarInstalar();
  pintarSiguiente(siguiente);
  ponerAlDiaElMapa();
  // Abajo, lo que viene después, por viaje y en una línea cada una; las listas, juntas al final (D205).
  const despues = ruta.cargas.flatMap((carga) => {
    const faltan = ruta.paradas.filter((p) => viajeDe(p) === carga && p.estado === 'pendiente' && p !== siguiente);
    if (faltan.length === 0) return [];
    const arriba = siguiente !== null && viajeDe(siguiente) === carga && !empezado(carga); // ya se ve sobre la siguiente
    return [
      arriba ? h('h3', { clase: 'titulo-lista' }, 'Después') : encabezadoDeCarga(carga),
      h('div', { clase: 'filas' }, ...faltan.map(tarjeta)),
    ];
  });
  lista.replaceChildren(...despues, ...[grupoDeListas(ruta.paradas.filter((p) => p.estado !== 'pendiente'))].filter(Boolean));
}

// ---- Instalar la app (D213) ----

// Chrome avisa una sola vez y temprano que se puede instalar: se guarda el aviso para usarlo al tocar el botón.
let ofertaDeInstalar = null;
window.addEventListener('beforeinstallprompt', (evento) => {
  evento.preventDefault();
  ofertaDeInstalar = evento;
  pintarInstalar();
});
window.addEventListener('appinstalled', () => {
  ofertaDeInstalar = null;
  pintarInstalar();
});

/** Abierta desde el navegador y no desde su ícono: una tarjeta ofrece instalarla, hasta que toque «Ahora no». */
function pintarInstalar() {
  const caja = $('instalar-app');
  if (!caja) return; // una copia vieja de la página, sin esta caja
  const instalado = window.matchMedia?.('(display-mode: standalone)').matches === true || navigator.standalone === true;
  const texto = leer(CLAVE_INSTALAR_NO)
    ? null
    : textoParaInstalar({
        instalado,
        hayOferta: ofertaDeInstalar !== null,
        iphone: esIPhone(navigator.userAgent, navigator.maxTouchPoints),
      });
  caja.hidden = texto === null || $('ruta').hidden;
  if (caja.hidden) return caja.replaceChildren();
  caja.replaceChildren(
    ...[
      texto,
      ' ',
      ofertaDeInstalar ? boton('Instalar', 'boton boton-chico boton-principal', () => void instalar()) : null,
      boton('Ahora no', 'boton boton-chico', () => {
        guardar(CLAVE_INSTALAR_NO, true);
        pintarInstalar();
      }),
    ].filter(Boolean), // replaceChildren escribiría "null" por un botón que no va
  );
}

async function instalar() {
  const oferta = ofertaDeInstalar;
  if (!oferta) return;
  ofertaDeInstalar = null; // Chrome deja usarla una sola vez
  await oferta.prompt();
  await oferta.userChoice.catch(() => null);
  pintarInstalar();
}

function pintarSinPublicar() {
  const caja = $('sin-publicar');
  if (!caja) return; // una copia vieja de la página, sin esta caja
  const aviso = textoSinPublicar(ruta);
  caja.hidden = aviso === null;
  caja.textContent = aviso ?? '';
}

const viajeDe = (parada) => ruta.cargas.filter((c) => c.desde <= parada.orden).at(-1) ?? ruta.cargas[0];
const empezado = (carga) => ruta.paradas.some((p) => viajeDe(p) === carga && p.estado !== 'pendiente');

/** Las que ya se marcaron, guardadas en un grupo que se abre para revisarlas o corregirlas. */
let listasAbiertas = false;
function grupoDeListas(hechas) {
  if (hechas.length === 0) return null;
  // Si una necesita que la vea (la oficina la rechazó o la está corrigiendo), el grupo se abre solo.
  const hayQueVer = hechas.some((p) => p.rechazo || abierta?.id === p.idPedido);
  return h(
    'details',
    { clase: 'grupo-listas', id: 'listas', open: listasAbiertas || hayQueVer, ontoggle: (e) => (listasAbiertas = e.currentTarget.open) },
    h('summary', {}, conIcono('listo', `Listas (${hechas.length})`)),
    h('div', { clase: 'filas' }, ...hechas.map(tarjeta)),
  );
}

/** Lleva a una parada, abriendo lo que la tenga guardada. */
function irAParada(id) {
  const elemento = document.getElementById(`parada-${id}`);
  if (!elemento) return;
  for (const d of [elemento.closest('#listas'), elemento.querySelector('details')]) if (d) d.open = true;
  elemento.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/** Si el mapa está abierto, lo pone al día (una entrega marcada se apaga). Cerrado, no hace nada ni baja nada. */
function ponerAlDiaElMapa() {
  if ($('mapa-de-hoy').open && mapaDeHoy) void mapaDeHoy.mostrar(ruta);
}

/** Al abrir "Ver el mapa de hoy" se baja su código (no antes: sin señal la app abre igual que siempre). */
async function abrirMapa() {
  if (!$('mapa-de-hoy').open) return;
  const nota = $('nota-mapa');
  if (!mapaDeHoy) {
    try {
      const { crearMapaDeRuta } = await import('/repartidor/mapa.js');
      mapaDeHoy ??= crearMapaDeRuta({
        lienzo: $('lienzo-mapa'),
        nota,
        alTocar: irAParada,
      });
    } catch {
      nota.textContent = 'Sin conexión no se puede cargar el mapa. La lista de abajo sirve igual.';
      nota.hidden = false;
      return;
    }
  }
  await mapaDeHoy.mostrar(ruta);
}

/** El avance en la cabecera: "5 de 12 listas" y su barra. Sin paradas no se muestra. */
function pintarAvance() {
  const avance = avanceDeRuta(ruta?.paradas ?? []);
  $('avance-ruta').hidden = !avance;
  $('avance-barra').hidden = !avance;
  if (!avance) return;
  $('avance-cuenta').textContent = avance.cuenta;
  $('avance-palabra').textContent = avance.palabra;
  $('avance-relleno').style.width = `${avance.porcentaje}%`; // CSSOM: la política no deja estilo en línea
}

/**
 * La parada que toca, arriba y completa (D90, D205): a quién, dónde, cuánto deja y cuánto cobra en grande, y los botones
 * para llegar y para marcarla. En la calle es lo único que se necesita ver.
 */
function pintarSiguiente(p) {
  const caja = $('siguiente');
  if (!ruta || ruta.paradas.length === 0 || ruta.publicada === false) {
    caja.hidden = true;
    return;
  }
  caja.hidden = false;
  if (!p) {
    caja.replaceChildren(h('p', { clase: 'todo-listo' }, conIcono('listo', 'Todas las paradas están listas.')));
    return;
  }
  const { lugar, google, waze } = enlacesDe(p);
  const [cobra, comoPaga, ojo] = cobroEnCorto(p);
  const dato = (nombre, valor, detalle, clase = '') =>
    h('div', { clase }, h('dt', {}, nombre), h('dd', {}, h('b', {}, valor), detalle ? h('span', {}, detalle) : null));
  const carga = viajeDe(p);
  caja.replaceChildren(
    ...[
      empezado(carga) ? null : encabezadoDeCarga(carga),
      h(
        'article',
        { clase: 'parada-actual', id: `parada-${p.idPedido}` },
        h(
          'div',
          { clase: 'actual-cabeza' },
          h('span', { clase: 'orden' }, String(p.orden)),
          h('div', {}, h('h3', {}, p.nombre || 'Sin nombre'), h('p', {}, lugar)),
          h('span', { clase: 'insignia azul' }, jornadaAbierta() ? 'En curso' : 'Siguiente'),
        ),
        h(
          'dl',
          { clase: 'actual-datos' },
          dato('Deja', textoBidones(p.bidones), null),
          dato('Cobra', cobra, comoPaga, ojo ? 'ojo' : ''),
          p.envasesARetirar > 0
            ? dato('Retira', `${p.vaciosEsperados ?? p.envasesARetirar} vacíos`, `${p.envasesARetirar} que debía`)
            : null,
        ),
        p.notas ? h('p', { clase: 'actual-notas' }, h('b', {}, 'Notas: '), p.notas) : null,
        avisoDeRechazo(p),
        h(
          'div',
          { clase: 'actual-llegar' },
          h(
            'a',
            { clase: 'boton boton-principal', href: google, target: '_blank', rel: 'noopener noreferrer' },
            conIcono('navegar', 'Navegar'),
          ),
          h('a', { clase: 'boton', href: waze, target: '_blank', rel: 'noopener noreferrer' }, 'Waze'),
          p.telefono ? h('a', { clase: 'boton', href: `tel:+${p.telefono}` }, conIcono('telefono', 'Llamar')) : null,
        ),
        // Con el formulario abierto, lo único que falta es confirmarlo o cancelarlo.
        formularioDe(p) ??
          h(
            'div',
            { clase: 'actual-marcar' },
            boton(conIcono('listo', 'Entregado'), 'boton boton-entregado', () => abrir(p.idPedido, 'entregado')),
            boton('No se pudo', 'boton', () => abrir(p.idPedido, 'no-se-pudo')),
          ),
      ),
    ].filter(Boolean),
  );
}

/** Lo que cobra en la puerta, en dos o tres palabras: [valor, detalle, hayQuePreguntar]. */
function cobroEnCorto(p) {
  if (p.cobrar !== null) return [pesos.format(p.cobrar), 'en efectivo'];
  if (p.estadoPago === 'pagado' || p.estadoPago === 'informado') return ['Nada', 'ya está pagado'];
  if (p.formaPago === 'efectivo') return ['Pregunta', 'efectivo, sin valor confirmado', true];
  if (p.formaPago) return ['Nada', `paga por ${NOMBRE_DE_PAGO[p.formaPago] ?? p.formaPago}`];
  return ['Pregunta', 'no está anotado cómo paga', true];
}

/** Una línea fija con la conexión y lo marcado (D90). Nunca dice "al día" si queda algo sin confirmar por el servidor. */
function pintarSincronizacion() {
  const linea = $('estado-sincronizacion');
  if (!linea) return;
  const porEnviar = pendientes(cola()).length;
  const marcas = (n) => `${n} ${n === 1 ? 'marca' : 'marcas'} por enviar`;
  let texto;
  if (sinConexion || !navigator.onLine) texto = porEnviar > 0 ? `Sin conexión · ${marcas(porEnviar)}` : 'Sin conexión';
  else if (envioEnCurso) texto = 'Enviando…';
  else texto = porEnviar > 0 ? marcas(porEnviar) : 'Al día';
  if (ultimaSincronizacion) texto += ` · última sincronización ${formatoHora.format(new Date(ultimaSincronizacion))}`;
  linea.textContent = texto;
  linea.classList.toggle('pendiente', porEnviar > 0 || sinConexion);
}

/** Enlaces para navegar a una parada: a su punto exacto si se conoce (D63); si no, a la dirección escrita. */
function enlacesDe(p) {
  const lugar = [p.direccion, p.comuna].filter(Boolean).join(', ') || 'sin dirección';
  const destino = encodeURIComponent(`${lugar}, Chile`);
  const coordenadas = p.punto ? `${p.punto.lat},${p.punto.lng}` : null;
  return {
    lugar,
    google: coordenadas
      ? `https://www.google.com/maps/dir/?api=1&destination=${coordenadas}&travelmode=driving`
      : `https://www.google.com/maps/search/?api=1&query=${destino}`,
    waze: coordenadas ? `https://waze.com/ul?ll=${coordenadas}&navigate=yes` : `https://waze.com/ul?q=${destino}&navigate=yes`,
  };
}

const NOMBRE_DE_DEPOSITO = { planta: 'la planta', actum: 'Actum' };

/** El encabezado de un viaje (D67): cuántos bidones de cada tamaño subir, dónde recargar y la ruta del viaje en Maps. */
function encabezadoDeCarga(carga) {
  const total = ruta.cargas.length;
  const detalle = textoBidones(carga.bidones);
  const recarga =
    carga.numero > 1
      ? carga.recargaEn
        ? `Antes, recarga en ${NOMBRE_DE_DEPOSITO[carga.recargaEn]}.`
        : 'Antes, recarga en la planta o en Actum.'
      : null;
  const mapas = carga.mapas ?? [];
  return h(
    'div',
    { clase: 'encabezado-carga' },
    h('h3', { clase: 'titulo-carga' }, conIcono('carga', total > 1 ? `Viaje ${carga.numero} de ${total}` : 'Tu viaje')),
    h(
      'p',
      {},
      h('b', {}, empezado(carga) ? 'Cargaste: ' : 'Carga: '),
      detalle || `${carga.totalBidones} bidones`,
      carga.excedeFurgon ? ' (no cabe en un viaje: avisa)' : '',
    ),
    recarga ? h('p', { clase: 'suave' }, recarga) : null,
    mapas.length > 0
      ? h(
          'div',
          { clase: 'acciones' },
          ...mapas.map((enlace, i) =>
            h(
              'a',
              { clase: 'boton', href: enlace, target: '_blank', rel: 'noopener noreferrer' },
              mapas.length > 1 ? `Ruta en Maps (parte ${i + 1})` : 'Ruta del viaje en Maps',
            ),
          ),
        )
      : null,
  );
}

function insignia(parada) {
  if (parada.estado === 'entregado')
    return h('span', { clase: 'insignia verde' }, parada.porEnviar ? 'Entregado (por enviar)' : 'Entregado');
  if (parada.estado === 'no_se_pudo')
    return h('span', { clase: 'insignia rojo' }, parada.porEnviar ? 'No se pudo (por enviar)' : 'No se pudo');
  return null;
}

/**
 * Lo que el repartidor ve de la plata de una parada (D111), con etiquetas que no se confunden: lo que **debe cobrar** va
 * en negrita y aparte; el valor del pedido es solo una referencia. Si no hay nada que cobrar, lo dice con todas sus letras.
 */
function datosDePago(p) {
  const filas = [];
  const pagado = p.estadoPago === 'pagado' || p.estadoPago === 'informado';
  if (p.estado === 'entregado') {
    // Ya entregó: lo que cobró queda en "Cobré" al corregir; aquí solo la referencia.
  } else if (p.cobrar !== null) {
    filas.push(h('span', { clase: 'cobrar' }, h('b', {}, 'Cobrar en efectivo: '), pesos.format(p.cobrar)));
  } else if (pagado) {
    filas.push(h('span', { clase: 'cobrar' }, h('b', {}, 'No cobrar: '), 'ya está pagado'));
  } else if (p.formaPago === 'efectivo') {
    filas.push(h('span', { clase: 'falta' }, h('b', {}, 'Efectivo sin valor confirmado: '), 'pregunta a la oficina cuánto cobrar'));
  } else if (p.formaPago) {
    filas.push(
      h('span', { clase: 'cobrar' }, h('b', {}, 'No cobrar en la puerta: '), `paga por ${NOMBRE_DE_PAGO[p.formaPago] ?? p.formaPago}`),
    );
  }
  if (p.total !== null && p.total !== undefined) {
    filas.push(
      h(
        'span',
        { clase: 'suave' },
        h('b', {}, 'Valor del pedido: '),
        pesos.format(p.total),
        p.pagado > 0 && p.pagado < p.total ? ` · ya pagó ${pesos.format(p.pagado)}` : '',
      ),
    );
  }
  return filas;
}

const NOMBRE_DE_PAGO = {
  transferencia: 'transferencia',
  redcompra: 'Redcompra',
  webpay: 'Webpay',
  plan: 'plan mensual',
  otro: 'otro medio',
};

/**
 * "Agregar foto" (D199): opcional, abre la cámara. La foto queda en el teléfono apenas se toma y sale cuando la parada ya
 * está marcada; el botón cambia su texto sin redibujar la tarjeta, para no borrar lo que se estaba escribiendo.
 */
function botonDeFoto(p) {
  if (!ruta?.fotos || !('indexedDB' in window)) return null;
  const texto = h('span', {}, fotosPorEnviar.has(p.idPedido) ? 'Foto lista' : p.conFoto ? 'Cambiar la foto' : 'Agregar foto');
  const campo = h('input', { type: 'file', accept: 'image/*', capture: 'environment' }); // su nombre es el texto de la etiqueta
  campo.addEventListener('change', async () => {
    const [archivo] = campo.files ?? [];
    if (!archivo) return;
    texto.textContent = 'Preparando…';
    try {
      await guardarFoto({ id: p.idPedido, fecha: ruta?.fecha ?? hoy(), datos: await achicar(archivo), tomadaEn: Date.now() });
      fotosPorEnviar.add(p.idPedido);
      texto.textContent = 'Foto lista';
      void mandarFotos();
    } catch {
      texto.textContent = 'Agregar foto';
      avisar('No se pudo preparar la foto. Inténtalo de nuevo, o sigue sin ella.', true);
    }
  });
  return h('label', { clase: 'boton boton-foto' }, conIcono('camara', texto), campo);
}

/** Las entregadas que el repartidor desplegó: la lista se vuelve a dibujar con cada cambio y no se le cierran solas. */
const desplegadas = new Set();

/**
 * El formulario abierto en esa parada, o null. Se dibuja una vez y se conserva: si vuelve la señal mientras escribe, la
 * pantalla se pone al día sin borrarle lo escrito. Se arma de nuevo solo si cambió algo de lo que muestra.
 */
let formularioAbierto = { clave: null, nodo: null };
function formularioDe(p) {
  if (abierta?.id !== p.idPedido) return null;
  const clave = JSON.stringify([
    abierta,
    p.estado,
    p.cobrar,
    p.cobrado,
    p.vaciosRetirados,
    p.vaciosEsperados,
    p.envasesARetirar,
    !p.punto || p.punto.afinar,
    ruta.fotos,
  ]);
  if (formularioAbierto.clave !== clave)
    formularioAbierto = { clave, nodo: abierta.tipo === 'entregado' ? formularioEntregado(p) : formularioNoSePudo(p) };
  return formularioAbierto.nodo;
}

/** La oficina no aceptó lo que marcó (D84): se queda a la vista hasta que toque "Entendido". */
function avisoDeRechazo(p) {
  if (!p.rechazo) return null;
  return h(
    'p',
    { clase: 'revision no-anotada' },
    h('b', {}, `No se anotó «${p.rechazo.tipo === 'entregado' ? 'Entregado' : 'No se pudo'}»: `),
    `${p.rechazo.motivo} Avisa a la oficina. `,
    boton('Entendido', 'boton boton-chico', () => olvidarMarca(p.rechazo.op)),
  );
}

/**
 * Una parada que no es la que toca va en una línea y se abre para ver el resto, marcarla o corregirla (D196, D205). Si la
 * oficina la rechazó o tiene su formulario abierto, se ve entera.
 */
function tarjeta(p) {
  const { lugar, google: enGoogle, waze: enWaze } = enlacesDe(p);
  const formulario = formularioDe(p);
  const alDesplegar = (evento) => (evento.currentTarget.open ? desplegadas.add(p.idPedido) : desplegadas.delete(p.idPedido));
  const total = Object.values(p.bidones).reduce((suma, n) => suma + n, 0);
  return h(
    'article',
    { clase: `fila-parada fila-${p.estado}`, id: `parada-${p.idPedido}` },
    h(
      'details',
      { open: desplegadas.has(p.idPedido) || Boolean(formulario) || Boolean(p.rechazo), ontoggle: alDesplegar },
      h(
        'summary',
        {},
        h('span', { clase: 'orden' }, String(p.orden)),
        h('span', { clase: 'fila-quien' }, h('b', {}, p.nombre || 'Sin nombre'), h('span', { clase: 'suave' }, lugar)),
        insignia(p) ?? h('span', { clase: 'fila-bidones' }, `${total} ${total === 1 ? 'bidón' : 'bidones'}`),
      ),
      h(
        'div',
        { clase: 'datos' },
        h('span', {}, h('b', {}, 'Deja: '), textoBidones(p.bidones)),
        // Uno por bidón es lo normal; esto avisa solo cuando además debe vacíos de antes (D72).
        p.envasesARetirar > 0
          ? h('span', {}, h('b', {}, 'Retirar: '), `${p.vaciosEsperados ?? p.envasesARetirar} vacíos (${p.envasesARetirar} que debía)`)
          : null,
        ...datosDePago(p),
        p.notas ? h('span', {}, h('b', {}, 'Notas: '), p.notas) : null,
        p.estado === 'entregado' && p.vaciosRetirados !== null
          ? h('span', { clase: 'suave' }, `Retiró ${p.vaciosRetirados} ${p.vaciosRetirados === 1 ? 'vacío' : 'vacíos'}.`)
          : null,
        p.estado === 'no_se_pudo' ? h('span', { clase: 'suave' }, `Motivo: ${textoMotivo(p.motivo)}.`) : null,
      ),
      avisoDeRechazo(p),
      h(
        'div',
        { clase: 'acciones' },
        h('a', { clase: 'boton', href: enGoogle, target: '_blank', rel: 'noopener noreferrer' }, conIcono('navegar', 'Navegar')),
        h('a', { clase: 'boton', href: enWaze, target: '_blank', rel: 'noopener noreferrer' }, 'Waze'),
        p.telefono ? h('a', { clase: 'boton', href: `tel:+${p.telefono}` }, conIcono('telefono', 'Llamar')) : null,
        p.estado === 'entregado'
          ? boton('Corregir', 'boton', () => abrir(p.idPedido, 'entregado')) // ya está lista: no compite con la que sigue
          : boton(conIcono('listo', 'Entregado'), 'boton boton-entregado', () => abrir(p.idPedido, 'entregado')),
        p.estado === 'pendiente' ? boton('No se pudo', 'boton', () => abrir(p.idPedido, 'no-se-pudo')) : null,
        p.estado === 'pendiente' ? null : botonDeFoto(p),
      ),
      formulario,
    ),
  );
}

function abrir(id, tipo) {
  abierta = abierta?.id === id && abierta.tipo === tipo ? null : { id, tipo };
  formularioAbierto = { clave: null, nodo: null }; // abrirlo de nuevo parte de cero
  pintar();
}

function formularioEntregado(p) {
  const vacios = h('input', {
    type: 'number',
    min: 0,
    max: 200,
    inputmode: 'numeric',
    value: p.vaciosRetirados ?? p.vaciosEsperados ?? p.envasesARetirar,
    clase: 'campo-corto',
    'aria-label': 'Vacíos que retiraste',
  });
  // Al corregir una entrega, la casilla muestra lo que ya cobró: si no, se borraría el cobro.
  const corrigiendo = p.estado === 'entregado';
  const monto = corrigiendo ? (p.cobrado ?? p.montoEfectivo) : p.cobrar;
  const cobro =
    monto !== null && monto !== undefined ? h('input', { type: 'checkbox', checked: corrigiendo ? p.cobrado !== null : true }) : null;
  // Solo si esa dirección no tiene su punto en el mapa o el que tiene es impreciso, y solo al entregar (no al corregir).
  const ubicar =
    !corrigiendo && (!p.punto || p.punto.afinar) && 'geolocation' in navigator ? h('input', { type: 'checkbox', checked: true }) : null;
  // Una nota para la oficina (D91): queda en el historial del pedido. Si faltan vacíos, es obligatoria (D209).
  const observacion = h('input', { type: 'text', maxlength: 200, placeholder: notaDeEntrega(0), 'aria-label': 'Observación' });
  const esperados = p.vaciosEsperados ?? p.envasesARetirar;
  const antes = corrigiendo ? (p.vaciosRetirados ?? null) : null;
  const motivos = h(
    'div',
    { clase: 'motivos-faltante', hidden: true },
    ...MOTIVOS_DE_FALTANTE.map((m) => boton(m, 'boton boton-chico', () => (observacion.value = m))),
  );
  const alCambiarVacios = () => {
    const faltan = vaciosQueFaltan(Number(vacios.value), esperados);
    observacion.placeholder = notaDeEntrega(faltan);
    motivos.hidden = faltan === 0;
  };
  vacios.addEventListener('input', alCambiarVacios);
  alCambiarVacios();
  const confirmar = async () => {
    const numero = Number(vacios.value);
    if (!Number.isInteger(numero) || numero < 0 || numero > 200) return avisar('Escribe cuántos vacíos retiraste (0 si ninguno).', true);
    const nota = observacion.value.trim();
    const falta = faltaElMotivo({ retirados: numero, esperados, antes, nota });
    if (falta) {
      observacion.focus();
      return avisar(falta, true);
    }
    const cuerpo = { vacios: numero, cobrado: cobro ? cobro.checked : false, ...(nota ? { observacion: nota } : {}) };
    if (ubicar?.checked) {
      avisar('Buscando dónde estás (unos segundos)…');
      Object.assign(cuerpo, await ubicacionActual());
    }
    void marcar(p, 'entregado', cuerpo);
  };
  return h(
    'div',
    { clase: 'formulario-parada' },
    h('label', {}, 'Vacíos que retiraste ', vacios),
    cobro ? h('label', {}, cobro, ` Cobré ${pesos.format(monto)} en efectivo`) : null,
    ubicar ? h('label', {}, ubicar, ' Guardar dónde queda esta dirección, para el mapa de la ruta') : null,
    ubicar
      ? h('p', { clase: 'suave nota-ubicacion' }, 'El teléfono dice dónde estás solo en este momento, una vez. No se sigue tu recorrido.')
      : null,
    observacion,
    motivos,
    corrigiendo ? null : botonDeFoto(p),
    corrigiendo || !ruta?.fotos
      ? null
      : h('p', { clase: 'suave nota-ubicacion' }, 'La foto es opcional: de los bidones o la puerta, sin personas.'),
    h(
      'div',
      { clase: 'acciones' },
      boton('Confirmar entrega', 'boton boton-principal', () => void confirmar()),
      boton('Cancelar', 'boton', () => abrir(p.idPedido, 'entregado')),
    ),
  );
}

function formularioNoSePudo(p) {
  const motivo = h('select', { 'aria-label': 'Motivo' }, ...ruta.motivos.map((m) => h('option', { value: m.valor }, m.texto)));
  const detalle = h('input', { type: 'text', maxlength: 200, placeholder: 'Detalle (opcional)', 'aria-label': 'Detalle' });
  return h(
    'div',
    { clase: 'formulario-parada' },
    h('label', {}, 'Motivo ', motivo),
    detalle,
    botonDeFoto(p),
    h(
      'div',
      { clase: 'acciones' },
      boton('Confirmar', 'boton boton-principal', () => void marcar(p, 'no-se-pudo', { motivo: motivo.value, detalle: detalle.value })),
      boton('Cancelar', 'boton', () => abrir(p.idPedido, 'no-se-pudo')),
    ),
  );
}

// ---- Pantalla encendida (D64, D207) ----

const quierePantallaEncendida = () => leer(CLAVE_PANTALLA) !== false;
const quedanPendientes = () => ruta?.paradas.some((p) => p.estado === 'pendiente') ?? false;
const seApaga = seApagaIgual(navigator.userAgent, navigator.standalone === true);
/** Solo mientras quedan paradas y la aplicación está a la vista. El repartidor lo puede apagar; queda en el teléfono. */
const pantalla = crearPantalla({
  pedir: () => navigator.wakeLock.request('screen'),
  debe: () => quierePantallaEncendida() && quedanPendientes() && document.visibilityState === 'visible',
  alCambiar: () => {
    $('nota-pantalla').textContent = textoDePantalla({
      quiere: quierePantallaEncendida(),
      quedan: quedanPendientes(),
      encendida: pantalla.encendida(),
      rechazada: pantalla.rechazada(),
      seApaga,
    });
  },
});

function prepararPantalla() {
  if (!('wakeLock' in navigator)) return; // navegadores antiguos: no se ofrece
  const casilla = $('pantalla-encendida');
  casilla.checked = quierePantallaEncendida();
  casilla.addEventListener('change', () => {
    guardar(CLAVE_PANTALLA, casilla.checked);
    void pantalla.ajustar();
  });
  $('opcion-pantalla').hidden = false;
  $('nota-pantalla').hidden = false;
  document.addEventListener('visibilitychange', () => void pantalla.ajustar());
  // El iPhone la rechaza si no viene de un toque: se pide con cualquiera, hasta conseguirla.
  document.addEventListener('click', () => {
    if (!pantalla.encendida()) void pantalla.ajustar({ conToque: true });
  });
}

// ---- Ubicación durante la jornada (fase E, D80) ----
//
// El navegador solo deja medir la posición con la app abierta y a la vista (D79): al cambiar a Google Maps o bloquear
// el teléfono se detiene, y vuelve sola al regresar. Por eso la hora de llegada sale sobre todo de las entregas marcadas;
// la posición la afina cuando está fresca. Solo con su consentimiento y entre "Iniciar ruta" y "Terminar jornada".

const CLAVE_POSICIONES = 'brunen-posiciones';
const CLAVE_AHORA_NO = 'brunen-ubicacion-ahora-no';
const CADA_SEGUNDOS = 30; // una posición cada 30 segundos, o antes si se movió más de 100 metros
const METROS_PARA_ENVIAR = 100;
const MAXIMO_EN_COLA = 120;
let vigilancia = null;
let ultimaGuardada = null;
let ultimaMedida = null;
let enviandoPosiciones = false;

const formatoHora = new Intl.DateTimeFormat('es-CL', { timeZone: ZONA, hour: '2-digit', minute: '2-digit', hour12: false });
const hora = (segundos) => formatoHora.format(new Date(segundos * 1000));
const jornadaAbierta = () => Boolean(ruta?.ubicacion?.jornada && ruta.ubicacion.jornada.terminadaEn === null);
const colaDePosiciones = () => leer(CLAVE_POSICIONES) ?? [];

function metrosEntre(a, b) {
  const r = Math.PI / 180;
  const x = (b.lng - a.lng) * r * Math.cos(((a.lat + b.lat) / 2) * r);
  const y = (b.lat - a.lat) * r;
  return Math.sqrt(x * x + y * y) * 6371000;
}

function ahoraNo() {
  try {
    return sessionStorage.getItem(CLAVE_AHORA_NO) === '1';
  } catch {
    return false;
  }
}

/** La tarjeta de arriba: pedir el consentimiento (una vez), "Iniciar ruta" o "Terminar jornada". */
function pintarUbicacion() {
  const caja = $('ubicacion');
  const u = ruta?.ubicacion;
  if (!u || !('geolocation' in navigator)) {
    caja.hidden = true;
    return;
  }
  const partes = [];
  if (!u.consentimiento && !ahoraNo()) {
    partes.push(
      h('h3', {}, 'Compartir tu ubicación durante la ruta'),
      h('p', {}, 'Así la oficina ve por dónde va el reparto y puede decirle al cliente que pregunta más o menos cuándo llegas.'),
      h(
        'ul',
        {},
        h('li', {}, 'Solo entre «Iniciar ruta» y «Terminar jornada», y solo de 6:00 a 22:00.'),
        h('li', {}, 'Solo con esta app abierta: no sigue tu teléfono cuando usas otra app.'),
        h(
          'li',
          {},
          'Lo ven el dueño y la oficina. A un cliente que pregunta se le dice solo una hora aproximada, nunca dónde estás. Se borra a los 3 días.',
        ),
        h('li', {}, 'Puedes dejar de compartir cuando quieras, y se borra lo guardado.'),
      ),
      h(
        'div',
        { clase: 'acciones' },
        boton('Acepto', 'boton boton-principal', () => void decidirUbicacion(true)),
        boton('Ahora no', 'boton', () => dejarParaDespues()),
      ),
    );
  }
  if (jornadaAbierta()) {
    const desde = hora(u.jornada.iniciadaEn);
    const estado = !u.consentimiento
      ? 'sin compartir tu ubicación'
      : ultimaMedida
        ? `compartiendo tu ubicación (última ${Math.max(0, Math.round(Date.now() / 1000 - ultimaMedida.en))} s)`
        : 'compartiendo tu ubicación';
    partes.push(
      h('p', {}, h('b', {}, `Ruta iniciada a las ${desde}`), ` · ${estado}`),
      h(
        'div',
        { clase: 'acciones' },
        boton('Terminar jornada', 'boton', () => void cambiarJornada('terminar')),
        u.consentimiento ? boton('Dejar de compartir', 'boton boton-chico', () => void decidirUbicacion(false)) : null,
      ),
    );
  } else {
    partes.push(
      h(
        'div',
        { clase: 'acciones' },
        boton(u.jornada ? 'Iniciar de nuevo' : 'Iniciar ruta', 'boton boton-principal', () => void cambiarJornada('iniciar')),
      ),
    );
  }
  caja.replaceChildren(...partes);
  caja.hidden = false;
  // Con la ruta iniciada, "Terminar jornada" va abajo: arriba manda la parada que toca (D205).
  if (jornadaAbierta()) $('paradas').after(caja);
  else $('siguiente').before(caja);
}

function dejarParaDespues() {
  try {
    sessionStorage.setItem(CLAVE_AHORA_NO, '1');
  } catch {
    /* sin almacenamiento: se vuelve a preguntar al recargar */
  }
  pintarUbicacion();
}

async function decidirUbicacion(acepta) {
  try {
    const { estado, datos } = await pedir('/api/repartidor/ubicacion', { acepta });
    if (estado === 401) return pedirClave();
    if (estado !== 200) return avisar(datos?.error ?? 'No se pudo guardar. Intenta de nuevo.', true);
    ruta.ubicacion = datos.ubicacion;
    if (!acepta) guardar(CLAVE_POSICIONES, null);
    avisar(acepta ? 'Gracias. Se comparte solo durante la jornada.' : 'Listo: ya no se comparte y se borró lo guardado.');
    pintar();
  } catch {
    avisar('Sin señal: inténtalo cuando vuelva.', true);
  }
}

async function cambiarJornada(accion) {
  try {
    const { estado, datos } = await pedir('/api/repartidor/jornada', { accion });
    if (estado === 401) return pedirClave();
    if (estado !== 200) return avisar(datos?.error ?? 'No se pudo. Intenta de nuevo.', true);
    ruta.ubicacion = datos.ubicacion;
    if (accion === 'terminar') await enviarPosiciones(); // lo que quedó medido antes de terminar
    avisar(accion === 'iniciar' ? 'Ruta iniciada. ¡Buen reparto!' : 'Jornada terminada. Ya no se comparte tu ubicación.');
    pintar();
  } catch {
    avisar('Sin señal: inténtalo cuando vuelva.', true);
  }
}

/** Mide solo con consentimiento, la jornada abierta y la app a la vista; si no, deja de medir. */
function ajustarSeguimiento() {
  const debe =
    Boolean(ruta?.ubicacion?.consentimiento) && jornadaAbierta() && document.visibilityState === 'visible' && 'geolocation' in navigator;
  if (debe && vigilancia === null) {
    vigilancia = navigator.geolocation.watchPosition(alMedir, () => {}, { enableHighAccuracy: true, maximumAge: 10_000, timeout: 30_000 });
  } else if (!debe && vigilancia !== null) {
    navigator.geolocation.clearWatch(vigilancia);
    vigilancia = null;
  }
}

function alMedir(posicion) {
  const medida = {
    lat: posicion.coords.latitude,
    lng: posicion.coords.longitude,
    precision: Math.round(posicion.coords.accuracy),
    en: Math.floor(Date.now() / 1000),
  };
  ultimaMedida = medida;
  const toca =
    !ultimaGuardada || medida.en - ultimaGuardada.en >= CADA_SEGUNDOS || metrosEntre(ultimaGuardada, medida) >= METROS_PARA_ENVIAR;
  if (!toca || medida.precision > 500) return;
  ultimaGuardada = medida;
  guardar(CLAVE_POSICIONES, [...colaDePosiciones(), medida].slice(-MAXIMO_EN_COLA));
  void enviarPosiciones();
  pintarUbicacion();
}

/** Envía lo medido en tandas. Sin señal quedan en el teléfono y salen después; si el servidor dice que no, se descartan. */
async function enviarPosiciones() {
  if (enviandoPosiciones) return;
  enviandoPosiciones = true;
  try {
    while (colaDePosiciones().length > 0) {
      const tanda = colaDePosiciones().slice(0, 30);
      const { estado } = await pedir('/api/repartidor/posiciones', { posiciones: tanda });
      if (estado === 401) return pedirClave();
      // 200 (guardadas), 409 (sin jornada o sin consentimiento) o 400: en todos, esa tanda ya no se reintenta.
      guardar(CLAVE_POSICIONES, colaDePosiciones().slice(tanda.length));
      if (estado === 409) {
        guardar(CLAVE_POSICIONES, null);
        void cargarRuta(); // algo cambió (terminó la jornada desde otro lado): se vuelve a leer
        return;
      }
    }
  } catch {
    /* sin señal: queda en la cola */
  } finally {
    enviandoPosiciones = false;
  }
}

// ---- Probar la ubicación en este teléfono (D79): solo local, no se envía a nadie ----

let prueba = null;

function pintarPrueba() {
  const registro = prueba?.registro ?? [];
  $('probar-ubicacion').textContent = prueba?.vigilancia !== null && prueba ? 'Terminar' : 'Empezar';
  const huecos = registro.filter((r) => r.hueco).length;
  $('resumen-prueba').hidden = registro.length === 0;
  $('resumen-prueba').textContent =
    `${registro.filter((r) => r.tipo === 'medida').length} lecturas · ${huecos} ${huecos === 1 ? 'hueco' : 'huecos'} de más de un minuto`;
  $('registro-prueba').replaceChildren(...registro.slice(-60).map((r) => h('li', { clase: r.hueco ? 'hueco' : null }, r.texto)));
}

function anotarPrueba(tipo, texto, hueco = false) {
  if (!prueba) return;
  prueba.registro.push({ tipo, texto: `${new Date().toLocaleTimeString('es-CL', { hour12: false })} · ${texto}`, hueco });
  pintarPrueba();
}

function alternarPrueba() {
  if (prueba && prueba.vigilancia !== null) {
    navigator.geolocation.clearWatch(prueba.vigilancia);
    prueba.vigilancia = null;
    anotarPrueba('fin', 'Prueba terminada.');
    return;
  }
  if (!('geolocation' in navigator)) return avisar('Este teléfono no da la ubicación al navegador.', true);
  prueba = { registro: [], ultima: null, vigilancia: null };
  prueba.vigilancia = navigator.geolocation.watchPosition(
    (p) => {
      const ahora = Date.now();
      const hueco = prueba.ultima !== null && ahora - prueba.ultima > 60_000;
      const segundos = prueba.ultima === null ? null : Math.round((ahora - prueba.ultima) / 1000);
      prueba.ultima = ahora;
      anotarPrueba('medida', `lectura (±${Math.round(p.coords.accuracy)} m${segundos === null ? '' : `, ${segundos} s después`})`, hueco);
    },
    (falla) => anotarPrueba('error', falla.code === 1 ? 'Sin permiso de ubicación para esta app.' : 'No se pudo leer la ubicación.', true),
    { enableHighAccuracy: true, maximumAge: 0, timeout: 30_000 },
  );
  anotarPrueba('inicio', 'Prueba empezada.');
}

// ---- Marcar y enviar ----

/**
 * Una sola lectura del GPS al entregar (D63): con ella, esa dirección aprende su punto en el mapa. Si no hay permiso,
 * no hay señal de GPS o tarda más de unos segundos, la entrega se anota igual, sin ubicación.
 */
function ubicacionActual() {
  return new Promise((resolver) => {
    const listo = (valor) => resolver(valor);
    try {
      navigator.geolocation.getCurrentPosition(
        (posicion) =>
          listo({ lat: posicion.coords.latitude, lng: posicion.coords.longitude, precision: Math.round(posicion.coords.accuracy) }),
        () => listo({}),
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 30_000 },
      );
    } catch {
      listo({});
    }
  });
}

/** Envía una marca: `{ estado, datos }`, o lanza si no hay red (la cola la deja para después). */
const enviar = (marca) => pedir(`/api/repartidor/pedidos/${encodeURIComponent(marca.id)}/${marca.tipo}`, cuerpoParaEnviar(marca));

async function marcar(parada, tipo, cuerpo) {
  abierta = null;
  formularioAbierto = { clave: null, nodo: null };
  const marca = nuevaMarca({ parada, tipo, cuerpo, fecha: ruta?.fecha ?? hoy(), ahoraMs: Date.now() });
  guardarCola(agregar(cola(), marca));
  aplicarCola();
  pintar();
  const resumen = await vaciarCola();
  // Se dice "anotada" solo si el servidor la confirmó (D84).
  const quedo = cola().find((m) => m.op === marca.op);
  if (!quedo) avisar(tipo === 'entregado' ? 'Entrega anotada.' : 'Anotado: avisamos para reagendar.');
  else if (quedo.rechazo) avisar(`No se anotó: ${quedo.rechazo}`, true);
  else if (resumen?.detenida === 'sin_sesion') avisar('Entra de nuevo: lo marcado quedó guardado en el teléfono y se envía después.');
  else if (resumen?.detenida === 'servidor') avisar('El sistema no respondió: quedó guardado en el teléfono y se reintenta solo.');
  else avisar('Sin señal: quedó guardado en el teléfono y se envía cuando vuelva.');
}

/** Manda las fotos de las paradas que ya quedaron marcadas en el servidor (D199). Aparte de la cola: nunca la frena. */
let mandandoFotos = false;
async function mandarFotos() {
  if (mandandoFotos || !ruta?.fotos || !('indexedDB' in window)) return;
  mandandoFotos = true;
  try {
    const enCola = new Set(cola().map((m) => m.id));
    const marcada = (id) => !enCola.has(id) && ruta.paradas.find((p) => p.idPedido === id)?.estado !== 'pendiente';
    const { enviadas, perdidas } = await enviarFotos({
      listar: listarFotos,
      quitar: quitarFoto,
      lista: marcada,
      ahoraMs: Date.now(),
      enviar: async (foto) => {
        const respuesta = await fetch(
          `/api/repartidor/pedidos/${encodeURIComponent(foto.id)}/foto?fecha=${encodeURIComponent(foto.fecha)}`,
          {
            method: 'POST',
            headers: { 'content-type': 'image/jpeg', 'x-panel': '1' },
            body: foto.datos,
            redirect: 'manual',
          },
        );
        return { estado: respuesta.status };
      },
    });
    fotosPorEnviar = new Set((await listarFotos()).map((f) => f.id));
    if (perdidas.length > 0) avisar('Una foto no se pudo guardar. La entrega sí quedó anotada.', true);
    if (enviadas.length > 0) await cargarRuta();
  } catch {
    // Sin almacén (modo privado, sin espacio): la app sigue igual, sin fotos.
  } finally {
    mandandoFotos = false;
  }
}

/** Envía lo pendiente, en orden (uno a la vez). Si otro envío está en curso, espera a que termine y vuelve a revisar. */
async function vaciarCola() {
  while (envioEnCurso) await envioEnCurso;
  envioEnCurso = enviarPendientes({ leer: cola, guardar: guardarCola, enviar }).finally(() => {
    envioEnCurso = null;
  });
  pintarSincronizacion(); // "Enviando…"
  const resumen = await envioEnCurso;
  if (resumen.detenida === 'sin_sesion') {
    pedirClave();
    return resumen;
  }
  if (navigator.onLine) {
    await cargarRuta();
    void mandarFotos();
  } else {
    aplicarCola();
    pintar();
  }
  return resumen;
}

/** El botón: envía lo que falte, vuelve a leer la ruta y siempre contesta, aunque nada haya cambiado (D208). */
async function actualizarRuta() {
  const actualizar = $('actualizar-ruta');
  actualizar.disabled = true;
  try {
    const { detenida } = await vaciarCola();
    if (detenida === 'sin_sesion' || $('ruta').hidden) return; // ya está pidiendo la clave
    const conSenal = navigator.onLine && !sinConexion;
    avisar(textoAlActualizar(ruta?.paradas ?? [], conSenal), !conSenal);
  } finally {
    actualizar.disabled = false;
  }
}

/** Un problema del reparto entero (D184). No se guarda para después: sin señal tiene que llamar, no confiar en que llegó. */
async function avisarIncidencia(evento) {
  evento.preventDefault();
  const formulario = evento.currentTarget;
  const enviarla = formulario.querySelector('button[type="submit"]');
  enviarla.disabled = true;
  try {
    const { estado, datos } = await pedir('/api/repartidor/incidencia', {
      motivo: formulario.elements.motivo.value,
      detalle: formulario.elements.detalle.value,
    });
    if (estado === 401) return pedirClave();
    if (estado !== 200) return avisar(datos?.error ?? 'No se pudo avisar: llama a la oficina.', true);
    formulario.reset();
    $('incidencia').open = false;
    avisar('Listo: la oficina ya lo ve en el panel.');
  } catch {
    avisar('Sin señal, no se pudo avisar: llama a la oficina.', true);
  } finally {
    enviarla.disabled = false;
  }
}

async function salir() {
  // Lo que no llegó al servidor se perdería al salir: se pregunta antes (D84).
  const sinEnviar = pendientes(cola()).length;
  if (sinEnviar > 0 || fotosPorEnviar.size > 0) {
    const que = sinEnviar > 0 ? 'marca' : 'foto';
    const cuantas = sinEnviar || fotosPorEnviar.size;
    const texto = cuantas === 1 ? `Hay 1 ${que} sin enviar` : `Hay ${cuantas} ${que}s sin enviar`;
    if (!window.confirm(`${texto}. Con señal, toca «Actualizar» para enviarlas. Si sales ahora, se pierden. ¿Salir igual?`)) return;
  }
  try {
    await pedir('/api/sesion/salir', {});
  } catch {
    /* sin conexión: igual se vuelve al ingreso; la sesión sigue viva hasta que haya señal */
  }
  guardar(CLAVE_RUTA, null);
  guardarCola([]);
  guardar(CLAVE_POSICIONES, null);
  fotosPorEnviar = new Set();
  await olvidarFotos().catch(() => {}); // sin almacén no hay nada que borrar
  if (vigilancia !== null) navigator.geolocation.clearWatch(vigilancia);
  vigilancia = null;
  ruta = null;
  void pantalla.ajustar(); // sin ruta no hay por qué mantenerla encendida
  pedirClave();
}

/**
 * Lo guardado en el teléfono vence (D93). La ruta de otro día, que trae nombres, direcciones y teléfonos, se borra: sin
 * señal solo sirve la de hoy. Las posiciones de más de 6 horas también, porque el servidor ya no las acepta. Las marcas
 * no vencen solas: una de hace más de 3 días el servidor la rechaza y queda a la vista hasta que toque "Entendido".
 */
const POSICION_VIGENTE_S = 6 * 3600;
function limpiarVencido() {
  if (leer(CLAVE_RUTA) && leer(CLAVE_RUTA).fecha !== hoy()) guardar(CLAVE_RUTA, null);
  const posiciones = colaDePosiciones();
  const desde = Math.floor(Date.now() / 1000) - POSICION_VIGENTE_S;
  const vigentes = Array.isArray(posiciones) ? posiciones.filter((p) => typeof p?.en === 'number' && p.en >= desde) : [];
  if (vigentes.length !== posiciones.length) guardar(CLAVE_POSICIONES, vigentes.length > 0 ? vigentes : null);
}

async function iniciar() {
  limpiarVencido();
  registrarAplicacion();
  $('salir').addEventListener('click', () => void salir());
  $('cambiar-sesion').addEventListener('click', () => void salir());
  $('actualizar-ruta').addEventListener('click', () => void actualizarRuta());
  $('formulario-incidencia').addEventListener('submit', (evento) => void avisarIncidencia(evento));
  prepararPantalla();
  $('probar-ubicacion').addEventListener('click', alternarPrueba);
  $('mapa-de-hoy').addEventListener('toggle', () => void abrirMapa());
  document.addEventListener('visibilitychange', () => {
    anotarPrueba('vista', document.visibilityState === 'visible' ? 'Volviste a la app.' : 'Saliste de la app.');
    ajustarSeguimiento();
    if (document.visibilityState === 'visible') void enviarPosiciones();
    // Al volver de Google Maps, la ruta se lee de nuevo si pasaron 2 minutos: así ve pronto un cambio de la oficina (D94).
    // Con un formulario abierto no: volver a dibujar la lista borraría lo que estaba escribiendo (D97).
    if (document.visibilityState === 'visible' && abierta === null && Date.now() - (ultimaSincronizacion ?? 0) > 120_000) void vaciarCola();
  });
  setInterval(() => {
    if (colaDePosiciones().length > 0) void enviarPosiciones();
  }, REINTENTO_MS);
  window.addEventListener('online', () => void vaciarCola());
  window.addEventListener('offline', () => {
    sinConexion = true;
    pintarSincronizacion();
  });
  setInterval(() => {
    if (pendientes(cola()).length > 0) void vaciarCola();
    else if (fotosPorEnviar.size > 0) void mandarFotos();
  }, REINTENTO_MS);

  let usuario = null;
  try {
    usuario = (await pedir('/api/sesion')).datos?.usuario ?? null;
  } catch {
    // Sin conexión: si quedó una ruta de hoy guardada, se sigue trabajando con ella.
    if (leer(CLAVE_RUTA)?.fecha === hoy()) usuario = { nombre: '', rol: 'repartidor' };
  }
  if (usuario?.rol === 'repartidor') mostrarRuta(usuario);
  else if (usuario?.rol === 'administrador') mostrarSolo('otra-sesion');
  else pedirClave();
}

void iniciar();
