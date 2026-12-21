/** Opciones del formulario: listas de pago, comunas y la fecha sugerida. Parte de la pantalla de administración (D139). */

import { avisoDeFecha } from '/admin/aviso-de-fecha.js';
import { $, CAMPOS_DE_PAGO, ESTADOS_DE_PAGO_A_MANO, ETIQUETAS, estado, h } from '/admin/modulos/comun.js';
import { hoyEnSantiago } from '/admin/modulos/formatos.js';
import { api } from '/admin/modulos/servidor.js';

/** Llena los desplegables de pago, documento y tipo de cliente. Los que admiten "sin definir" empiezan con esa opción. */
export function llenarListasDePago(opciones = {}) {
  const tipos = ['', ...(opciones.tipoCliente ?? ['hogar', 'minimarket', 'empresa'])];
  $('formulario-cliente').elements.tipoCliente.replaceChildren(
    ...tipos.map((valor) => h('option', { value: valor }, ETIQUETAS.tipoCliente[valor] ?? valor)),
  );
  const formulario = $('formulario-editar');
  for (const campo of CAMPOS_DE_PAGO) {
    const valores = opciones[campo] ?? Object.keys(ETIQUETAS[campo]).filter(Boolean);
    const conVacio = campo === 'estadoPago' ? valores.filter((v) => ESTADOS_DE_PAGO_A_MANO.includes(v)) : ['', ...valores];
    formulario.elements[campo].replaceChildren(...conVacio.map((valor) => h('option', { value: valor }, ETIQUETAS[campo][valor] ?? valor)));
  }
}

/** Las comunas que se atienden (para escribirlas siempre igual) y la fecha de entrega sugerida para un pedido nuevo. */
/** Bajo la fecha del pedido: domingo, sábado corto, fecha pasada o día sin reparto (D101). No impide guardar. */
export function revisarFechaDelEditor() {
  const pista = $('pista-fecha');
  const aviso = avisoDeFecha($('formulario-editar').elements.fecha.value, hoyEnSantiago(), estado.opciones.diasSinReparto ?? {});
  pista.textContent = aviso;
  pista.hidden = !aviso;
}

export async function cargarOpciones() {
  try {
    const opciones = await api('/api/opciones');
    const { comunas, fechaSugerida } = opciones;
    estado.opciones = {
      comunas: comunas ?? [],
      fechaSugerida: fechaSugerida ?? '',
      precios: Array.isArray(opciones.precios) ? opciones.precios : [],
      diasSinReparto: opciones.diasSinReparto && typeof opciones.diasSinReparto === 'object' ? opciones.diasSinReparto : {},
      feriados: Array.isArray(opciones.feriados) ? opciones.feriados : [],
      transferencia: typeof opciones.transferencia === 'string' ? opciones.transferencia : '',
      cargaInicial: Array.isArray(opciones.cargaInicial) ? opciones.cargaInicial : [],
    };
    llenarListasDePago(opciones);
    $('lista-comunas').replaceChildren(...estado.opciones.comunas.map((comuna) => h('option', { value: comuna })));
  } catch {
    /* sin opciones el formulario funciona igual: la comuna y la fecha se escriben a mano */
  }
}
