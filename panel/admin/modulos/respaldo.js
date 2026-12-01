/** Respaldo (D66) y las cuentas del equipo. Parte de la pantalla de administración (D139). */

import { pedirConfirmacion } from '/admin/modulos/avisar.js';
import { $, h } from '/admin/modulos/comun.js';
import { cargarEquipo } from '/admin/modulos/equipo.js';
import { cuando, hoyEnSantiago } from '/admin/modulos/formatos.js';
import { api, avisar } from '/admin/modulos/servidor.js';

let personaDelDialogo = null; // null = repartidor nuevo; si no, la persona a la que se le cambia la clave

// ---- Respaldo (D66) ----

export const NOMBRES_DE_RESPALDO = {
  RESPALDO_PEDIDOS: 'Pedidos',
  RESPALDO_CLIENTES: 'Fichas de clientes',
  RESPALDO_PAGOS: 'Pagos',
  RESPALDO_RENDICIONES: 'Rendiciones',
  RESPALDO_PEDIDOS_FIJOS: 'Pedidos fijos',
  RESPALDO_DIAS_SIN_REPARTO: 'Días sin reparto',
};

export async function mostrarEstadoDelRespaldo() {
  const lista = $('estado-respaldo');
  try {
    const { hojas } = await api('/api/respaldo/estado');
    if (hojas.length === 0) {
      lista.replaceChildren(h('li', { clase: 'suave' }, 'Todavía no se ha hecho la primera copia.'));
      return;
    }
    lista.replaceChildren(
      ...hojas.map((hoja) => {
        const nombre = NOMBRES_DE_RESPALDO[hoja.hoja] ?? hoja.hoja;
        const ultima = hoja.ultimoOk ? `última copia ${cuando(hoja.ultimoOk)}` : 'sin copias todavía';
        return h(
          'li',
          { clase: hoja.ultimoError ? 'falta' : '' },
          `${nombre}: ${ultima}${hoja.ultimoError ? `. Último error: ${hoja.ultimoError}` : ''}`,
        );
      }),
    );
  } catch (falla) {
    lista.replaceChildren(h('li', { clase: 'falta' }, falla.message));
  }
}

/** Una celda para Excel: entre comillas si hace falta, y como texto si empieza como una fórmula. */
export function celdaDeExcel(valor) {
  if (typeof valor === 'number') return String(valor);
  let texto = String(valor ?? '');
  if (/^[=+\-@]/.test(texto)) texto = `'${texto}`;
  return /[";\r\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

/** Baja todos los pedidos por páginas y arma el archivo en este equipo: ninguna solicitud se hace pesada para el servidor. */
export async function descargarRespaldo() {
  const boton = $('descargar-respaldo');
  boton.disabled = true;
  const lineas = [];
  let despues = '';
  let total = 0;
  try {
    for (let pagina = 0; pagina < 200; pagina++) {
      const datos = await api(`/api/respaldo?despues=${encodeURIComponent(despues)}`);
      if (pagina === 0) lineas.push(datos.encabezado.map(celdaDeExcel).join(';'));
      for (const fila of datos.filas) lineas.push(fila.map(celdaDeExcel).join(';'));
      total += datos.filas.length;
      boton.textContent = `Descargando… ${total.toLocaleString('es-CL')} pedidos`;
      if (!datos.siguiente) break;
      despues = datos.siguiente;
    }
    // El BOM y el punto y coma: así Excel en español abre el archivo con tildes y en columnas.
    const archivo = new Blob([`\ufeff${lineas.join('\r\n')}\r\n`], { type: 'text/csv;charset=utf-8' });
    const enlace = h('a', { href: URL.createObjectURL(archivo), download: `respaldo-pedidos-${hoyEnSantiago()}.csv` });
    document.body.append(enlace);
    enlace.click();
    enlace.remove();
    setTimeout(() => URL.revokeObjectURL(enlace.href), 10_000);
    avisar(`Listo: ${total.toLocaleString('es-CL')} pedidos descargados. Guarda el archivo en un lugar seguro: tiene datos de clientes.`);
  } catch (falla) {
    avisar(falla.message, true);
  } finally {
    boton.disabled = false;
    boton.textContent = 'Descargar todos los pedidos (Excel)';
  }
}

export function abrirDialogoDeUsuario(persona = null) {
  personaDelDialogo = persona;
  const formulario = $('formulario-usuario');
  formulario.reset();
  for (const campo of formulario.querySelectorAll('.solo-alta')) campo.hidden = persona !== null;
  $('titulo-usuario').textContent =
    persona === null ? 'Nuevo repartidor' : persona.soyYo ? 'Cambiar mi clave' : `Cambiar la clave de ${persona.nombre}`;
  $('texto-usuario').textContent =
    persona === null
      ? 'Dile su clave en persona. Podrá entrar de inmediato desde la entrada "Repartidor".'
      : persona.soyYo
        ? 'Al guardar se cierra tu sesión en todos tus dispositivos y vuelves a entrar con la clave nueva.'
        : 'Al guardar se cierra su sesión en todos sus dispositivos y se quita el bloqueo, si lo tenía.';
  $('error-usuario').hidden = true;
  $('dialogo-usuario').showModal();
}

export async function guardarUsuario(evento) {
  evento.preventDefault();
  const formulario = $('formulario-usuario');
  const fallar = (texto) => {
    $('error-usuario').textContent = texto;
    $('error-usuario').hidden = false;
  };
  const clave = formulario.elements.clave.value.trim();
  if (!/^\d{4}$/.test(clave)) return fallar('La clave tiene que ser de 4 dígitos.');
  $('guardar-usuario').disabled = true;
  try {
    if (personaDelDialogo === null) {
      await api('/api/usuarios', { nombre: formulario.elements.nombre.value, rut: formulario.elements.rut.value, clave });
      avisar('Repartidor creado.');
    } else {
      const { salir } = await api(`/api/usuarios/${personaDelDialogo.id}/clave`, { clave });
      if (salir) return location.reload(); // era la clave propia: hay que volver a entrar
      avisar('Clave cambiada.');
    }
    $('dialogo-usuario').close();
    await cargarEquipo();
  } catch (falla) {
    fallar(falla.message);
  } finally {
    $('guardar-usuario').disabled = false;
  }
}

export async function cerrarSesiones(persona) {
  const respuesta = await pedirConfirmacion({
    titulo: persona.soyYo ? 'Cerrar mis otros dispositivos' : `Cerrar las sesiones de ${persona.nombre}`,
    texto: persona.soyYo
      ? 'Los demás dispositivos donde entraste tendrán que volver a pedir tu RUT y tu clave. Este queda abierto.'
      : 'Tendrá que volver a entrar con su RUT y su clave en todos sus dispositivos.',
    etiqueta: 'Cerrar sesiones',
    clase: 'boton-peligro',
    conMotivo: false,
  });
  if (!respuesta) return;
  try {
    await api(`/api/usuarios/${persona.id}/sesiones/cerrar`, {});
    avisar('Sesiones cerradas.');
    await cargarEquipo();
  } catch (falla) {
    avisar(falla.message, true);
  }
}

export async function cambiarEstadoDePersona(persona, activo) {
  if (!activo) {
    const respuesta = await pedirConfirmacion({
      titulo: `Desactivar a ${persona.nombre}`,
      texto: 'No podrá entrar y se cierran sus sesiones. Se puede volver a activar cuando quieras.',
      etiqueta: 'Desactivar',
      clase: 'boton-peligro',
      conMotivo: false,
    });
    if (!respuesta) return;
  }
  try {
    await api(`/api/usuarios/${persona.id}/estado`, { activo });
    avisar(activo ? 'Usuario activado.' : 'Usuario desactivado.');
    await cargarEquipo();
  } catch (falla) {
    avisar(falla.message, true);
  }
}

export async function salirDelPanel() {
  try {
    await api('/api/sesion/salir', {});
  } catch {
    /* si no hay conexión, igual se vuelve a la portada */
  }
  location.href = '/';
}
