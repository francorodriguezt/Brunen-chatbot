/**
 * Pantalla del panel: bandeja de pedidos y avisos, pedidos anotados a mano y reparto del día. JavaScript sin dependencias ni compilación: se sirve tal
 * cual desde `panel/`. Todo lo que viene de la API (nombres, direcciones, lo que escribió el cliente) se muestra con
 * `textContent`, nunca como HTML, y la política de seguridad de `_headers` no deja correr scripts ni estilos en línea.
 */

import { crearMapaDeClientes } from '/admin/mapa-clientes.js';
import { alBuscarClientes, cargarPorPedir, cargarSinPedidos, guardarCliente } from '/admin/modulos/clientes.js';
import { anotarPago, cargarCobros } from '/admin/modulos/cobros.js';
import { $, FORMAS_DE_UN_PAGO, PESTANAS, boton, estado, h, vistaDeLaDireccion } from '/admin/modulos/comun.js';
import { cargarDiasSinReparto, cargarEstadisticas, marcarDiaSinReparto, olvidarEstadisticas } from '/admin/modulos/dias-sin-reparto.js';
import {
  abrirNuevoPedido,
  actualizarTotalDelEditor,
  empezarDeNuevo,
  filaDeLinea,
  guardarEdicion,
  llenarConMensaje,
  olvidarEdicion,
  reconocerCliente,
  resumirMasDatos,
} from '/admin/modulos/editor.js';
import { elegirParte, mostrarParte, parteDeFinanzas } from '/admin/modulos/finanzas.js';
import { hoyEnSantiago, sumarDias } from '/admin/modulos/formatos.js';
import { guardarSobrantes } from '/admin/modulos/furgon.js';
import { programarSondeo, sondear } from '/admin/modulos/hoy.js';
import { abrirMensajesSueltos } from '/admin/modulos/mensajes.js';
import { cargarOpciones, llenarListasDePago, revisarFechaDelEditor } from '/admin/modulos/opciones.js';
import { instalarPanel } from '/admin/modulos/instalar.js';
import { confirmarPedidos, elegidos, elegirTodos, pedidosALaVista } from '/admin/modulos/por-confirmar.js';
import { activarPush, desactivarPush, elegirAvisos, mostrarBotonDeAvisos, probarPush } from '/admin/modulos/push.js';
import { elegirDiaDelReparto, rutaDelDia } from '/admin/modulos/reparto.js';
import { abrirDialogoDeUsuario, descargarRespaldo, guardarUsuario, salirDelPanel } from '/admin/modulos/respaldo.js';
import { api } from '/admin/modulos/servidor.js';
import { activarAvisosDelNavegador, prepararAudio } from '/admin/modulos/sonidos.js';
import { activarVista, alEscribirEnElBuscador, construirFiltros } from '/admin/modulos/vistas.js';
import { darFormatoAlRut, mostrarIngreso, pedir, registrarAplicacion } from '/ingreso.js';

// ---- Arranque ----

function iniciar() {
  construirFiltros();
  llenarListasDePago(); // con las listas conocidas, por si las opciones del servidor tardan
  mostrarBotonDeAvisos();

  PESTANAS.forEach((vista, i) => {
    const pestana = $(`pestana-${vista}`);
    pestana.addEventListener('click', () => void activarVista(vista));
    pestana.addEventListener('keydown', (evento) => {
      if (evento.key !== 'ArrowLeft' && evento.key !== 'ArrowRight') return;
      evento.preventDefault();
      const otra = PESTANAS[(i + (evento.key === 'ArrowRight' ? 1 : PESTANAS.length - 1)) % PESTANAS.length];
      void activarVista(otra);
      $(`pestana-${otra}`).focus();
    });
  });

  $('ir-equipo').addEventListener('click', () => void activarVista('equipo'));
  $('nuevo-pedido-hoy').addEventListener('click', () => abrirNuevoPedido());
  $('mensajes-hoy').addEventListener('click', abrirMensajesSueltos);
  $('mensajes-avisos').addEventListener('click', abrirMensajesSueltos);
  $('cerrar-mensajes').addEventListener('click', () => $('dialogo-mensajes').close());
  $('empezar-de-nuevo').addEventListener('click', empezarDeNuevo);
  $('elegir-todos').addEventListener('change', (evento) => elegirTodos(evento.currentTarget.checked));
  $('confirmar-elegidos').addEventListener(
    'click',
    () => void confirmarPedidos(pedidosALaVista.filter((pedido) => elegidos.has(pedido.id))),
  );
  $('formulario-editar').addEventListener('input', resumirMasDatos);
  $('formulario-editar').addEventListener('change', resumirMasDatos);
  $('salir').addEventListener('click', () => void salirDelPanel());
  $('nuevo-repartidor').addEventListener('click', () => abrirDialogoDeUsuario());
  $('formulario-usuario').addEventListener('submit', (evento) => void guardarUsuario(evento));
  $('cancelar-usuario').addEventListener('click', () => $('dialogo-usuario').close());
  $('formulario-usuario').elements.rut.addEventListener('input', (evento) => {
    evento.currentTarget.value = darFormatoAlRut(evento.currentTarget.value);
  });
  $('formulario-usuario').elements.clave.addEventListener('input', (evento) => {
    evento.currentTarget.value = evento.currentTarget.value.replace(/\D/g, '').slice(0, 4);
  });

  $('buscar-clientes').addEventListener('input', alBuscarClientes);
  $('por-pedir').addEventListener('toggle', (evento) => {
    if (evento.currentTarget.open) void cargarPorPedir();
  });
  $('sin-pedidos').addEventListener('toggle', (evento) => {
    if (evento.currentTarget.open) void cargarSinPedidos();
  });
  $('formulario-cliente').addEventListener('submit', (evento) => void guardarCliente(evento));
  $('formulario-pago').addEventListener('submit', (evento) => void anotarPago(evento));
  $('cerrar-pagos').addEventListener('click', () => $('dialogo-pagos').close());
  $('formulario-sobrantes').addEventListener('submit', (evento) => void guardarSobrantes(evento));
  $('cerrar-sobrantes').addEventListener('click', () => $('dialogo-sobrantes').close());
  $('formulario-pago').elements.forma.replaceChildren(...FORMAS_DE_UN_PAGO.map(([valor, texto]) => h('option', { value: valor }, texto)));
  $('fecha-cobros').addEventListener('change', (evento) => {
    estado.fechaCobros = evento.currentTarget.value || hoyEnSantiago();
    void cargarCobros();
  });
  // Finanzas (D172): el resumen del período o los cobros del día. Se recuerda en el dispositivo.
  mostrarParte(parteDeFinanzas());
  for (const [id, parte] of [
    ['ver-resumen', 'resumen'],
    ['ver-cobros', 'cobros'],
  ])
    $(id).addEventListener('click', () => {
      elegirParte(parte);
      void cargarCobros();
    });
  $('cerrar-cliente').addEventListener('click', () => $('dialogo-cliente').close());

  $('nuevo-pedido').addEventListener('click', () => abrirNuevoPedido());
  $('buscar-pedidos').addEventListener('input', alEscribirEnElBuscador);
  $('formulario-editar').elements.telefono.addEventListener('change', () => void reconocerCliente());
  $('llenar-con-mensaje').addEventListener('click', () => void llenarConMensaje());
  // Al pegar se llena solo: no hace falta tocar el botón.
  $('texto-pegado').addEventListener('paste', () => setTimeout(() => void llenarConMensaje(), 0));
  $('reparto-hoy').addEventListener('click', () => elegirDiaDelReparto(hoyEnSantiago()));
  $('reparto-manana').addEventListener('click', () => elegirDiaDelReparto(sumarDias(hoyEnSantiago(), 1)));
  $('fecha-reparto').addEventListener('change', (evento) => elegirDiaDelReparto(evento.currentTarget.value));
  // Clientes por comuna y en el mapa (D75): se arma la primera vez que se abre; tocar una comuna filtra la lista.
  let mapaDeClientes = null;
  $('clientes-por-comuna').addEventListener('toggle', (evento) => {
    if (!evento.currentTarget.open) return;
    mapaDeClientes ??= crearMapaDeClientes({
      contenedor: $('contenido-por-comuna'),
      api,
      h,
      alElegirComuna: (comuna) => {
        const buscador = $('buscar-clientes');
        buscador.value = comuna;
        buscador.dispatchEvent(new Event('input', { bubbles: true }));
        $('lista-clientes').scrollIntoView({ behavior: 'smooth', block: 'start' });
      },
    });
    void mapaDeClientes.abrir();
  });
  $('dias-sin-reparto').addEventListener('toggle', (evento) => {
    if (evento.currentTarget.open) void cargarDiasSinReparto();
  });
  $('formulario-dia-sin-reparto').addEventListener('submit', (evento) => void marcarDiaSinReparto(evento));
  $('formulario-dia-sin-reparto').elements.fecha.min = hoyEnSantiago();
  $('bidones-entregados').addEventListener('toggle', (evento) => {
    if (evento.currentTarget.open) {
      olvidarEstadisticas(); // al abrir se piden de nuevo: pudo haber entregas desde la última vez
      void cargarEstadisticas();
    }
  });
  $('descargar-respaldo').addEventListener('click', () => void descargarRespaldo());
  $('ruta-del-dia').addEventListener('toggle', (evento) => {
    if (evento.currentTarget.open) rutaDelDia().abrir(estado.fechaReparto || hoyEnSantiago());
  });
  void cargarOpciones();

  $('activar-avisos').addEventListener('click', () => void activarAvisosDelNavegador());
  $('activar-push').addEventListener('click', () => void activarPush());
  $('desactivar-push').addEventListener('click', () => void desactivarPush());
  $('probar-push').addEventListener('click', () => void probarPush());
  $('push-todos').addEventListener('change', () => void elegirAvisos());
  $('instalar-panel').addEventListener('click', () => void instalarPanel());
  $('formulario-editar').addEventListener('submit', (evento) => void guardarEdicion(evento));
  $('cancelar-editar').addEventListener('click', () => $('dialogo-editar').close());
  $('formulario-editar').elements.fecha.addEventListener('change', revisarFechaDelEditor);
  $('agregar-linea').addEventListener('click', () => {
    $('editar-lineas').append(filaDeLinea());
    actualizarTotalDelEditor();
  });
  $('editar-lineas').addEventListener('input', actualizarTotalDelEditor);
  $('formulario-editar').elements.direccion.addEventListener('input', actualizarTotalDelEditor);
  $('dialogo-editar').addEventListener('close', () => {
    olvidarEdicion();
  });

  document.addEventListener('pointerdown', prepararAudio);
  document.addEventListener('keydown', prepararAudio);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void sondear();
  });

  // Al tocar una notificación se llega a la pestaña del aviso (D152): el panel se abre con "#pedidos" o, si ya estaba
  // abierto, el service worker se la pide por mensaje.
  const irA = (direccion) => {
    const vista = vistaDeLaDireccion(direccion);
    if (vista) void activarVista(vista);
  };
  navigator.serviceWorker?.addEventListener('message', (evento) => {
    if (evento.data?.tipo === 'abrir') irA(evento.data.url);
  });

  $('lista-pedidos').replaceChildren(h('p', { clase: 'vacio' }, 'Cargando…'));
  irA(location.hash);
  if (location.hash) history.replaceState(null, '', location.pathname); // para que al recargar no vuelva a saltar
  void sondear();
  programarSondeo();
}

function fallarAlArrancar(texto) {
  $('ingreso').replaceChildren(
    h(
      'div',
      { clase: 'ingreso' },
      h('h1', { clase: 'ingreso-titulo' }, 'Brunen'),
      h('p', { clase: 'error-formulario' }, texto),
      boton('Reintentar', 'boton', () => location.reload()),
    ),
  );
  $('ingreso').hidden = false;
}

/** Recarga la página para que Cloudflare Access vuelva a pedir el código por correo, sin quedar en un ciclo si eso falla. */
function recargarUnaVez() {
  let ultima = 0;
  try {
    ultima = Number(sessionStorage.getItem('brunen-recarga') ?? 0);
    sessionStorage.setItem('brunen-recarga', String(Date.now()));
  } catch {
    /* sin almacenamiento: se recarga igual */
  }
  if (Date.now() - ultima < 15_000) return fallarAlArrancar('No se pudo comprobar tu acceso. Cierra esta ventana y vuelve a abrir Brunen.');
  location.reload();
}

/**
 * Antes de mostrar nada se comprueba quién es. Llegar hasta aquí ya significa haber pasado por Cloudflare Access; falta
 * el RUT y la clave (o, la primera vez, elegirlos).
 */
async function arrancar() {
  registrarAplicacion();
  let sesion;
  try {
    sesion = await pedir('/admin/api/sesion');
  } catch {
    return fallarAlArrancar('Sin conexión. Revisa tu internet e intenta de nuevo.');
  }
  if (sesion.redirigida || sesion.estado === 401) return recargarUnaVez();
  if (sesion.estado !== 200 || !sesion.datos)
    return fallarAlArrancar('El panel no está disponible en este momento. Intenta de nuevo en un rato.');

  const { usuario, primerIngreso, correo } = sesion.datos;
  if (usuario) {
    $('usuario').textContent = usuario.nombre;
    $('barra').hidden = false;
    $('aplicacion').hidden = false;
    return iniciar();
  }
  mostrarIngreso({
    contenedor: $('ingreso'),
    titulo: primerIngreso ? 'Crea tu clave' : 'Administrador',
    descripcion: primerIngreso
      ? `Es tu primer ingreso con ${correo}. Elige el RUT y la clave con los que vas a entrar.`
      : 'Entra con tu RUT y tu clave.',
    rutaEntrar: primerIngreso ? '/admin/api/sesion/primer-ingreso' : '/admin/api/sesion/entrar',
    primerIngreso,
    alEntrar: () => location.reload(),
  });
}

void arrancar();
