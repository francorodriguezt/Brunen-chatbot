/**
 * Mensajes listos para el cliente (D183). Cuando pasa algo (un reclamo, un atraso, un pago que no calza), la operadora toca un
 * botón y el panel abre el chat de ese cliente con el texto escrito; ella lo revisa y lo envía desde la app del negocio, sin
 * gastar los mensajes gratis del bot. Reemplaza al grupo de Telegram: la incidencia y su respuesta quedan en el mismo lugar.
 *
 * Solo funciones puras (los textos y cuáles sugerir), para probarlas sin navegador. Todo lo que afirman sale de
 * docs/conocimiento_brunen.md. Un mensaje al que le falta un dato para tener sentido devuelve '' y no se ofrece.
 */

import { primerNombre } from '/admin/avisar-cliente.js';

const hola = (d) => `Hola${primerNombre(d.nombre)}, te escribimos de Brunen.`;
const suPedido = (d) => `tu pedido${d.bidones ? ` de ${d.bidones}` : ''}`;
/** "¿Te lo llevamos el sábado 26?" o, sin saber el próximo día de reparto, una pregunta abierta. */
const otroDia = (d) => (d.siguiente ? `¿Te lo llevamos el ${d.siguiente}?` : '¿Qué día te acomoda?');

export const MENSAJES = [
  {
    id: 'atraso',
    grupo: 'Entrega',
    titulo: 'Vamos con atraso',
    texto: (d) =>
      `${hola(d)} El reparto de hoy va con atraso, pero ${suPedido(d)} sigue para hoy. Si prefieres otro día, respóndenos por aquí.`,
  },
  {
    id: 'no_llegamos',
    grupo: 'Entrega',
    titulo: 'Hoy no alcanzamos a llegar',
    texto: (d) =>
      `${hola(d)} Hoy tuvimos un problema con el reparto y no alcanzamos a llegar con ${suPedido(d)}. ${otroDia(d)} Disculpa la demora 🙏.`,
  },
  {
    id: 'no_habia_nadie',
    grupo: 'Entrega',
    titulo: 'Pasamos y no había nadie',
    texto: (d) => `${hola(d)} Pasamos a dejarte ${suPedido(d)} y no encontramos a nadie. ${otroDia(d)} Si no te sirve, dinos cuándo.`,
  },
  {
    id: 'sin_vacios',
    grupo: 'Entrega',
    titulo: 'No encontramos los vacíos',
    texto: (d) =>
      `${hola(d)} Pasamos con ${suPedido(d)} y no encontramos los bidones vacíos para el cambio. ${otroDia(d)} Déjalos listos, por favor; en conserjería está bien.`,
  },
  {
    id: 'hoy_lleno',
    grupo: 'Entrega',
    titulo: 'Para hoy ya no alcanzamos',
    texto: (d) => `${hola(d)} Para hoy ya no alcanzamos a llevarte ${suPedido(d)}. ${otroDia(d)}`,
  },
  {
    id: 'en_conserjeria',
    grupo: 'Entrega',
    titulo: 'Lo dejamos en conserjería',
    texto: (d) => `${hola(d)} Dejamos ${suPedido(d)} en conserjería. ¡Gracias!`,
  },
  {
    id: 'confirmar',
    grupo: 'Pedido',
    titulo: 'Tu pedido está confirmado',
    texto: (d) =>
      d.fecha
        ? `${hola(d)} Quedó confirmado ${suPedido(d)} para el ${d.fecha}${d.total ? `, por ${d.total}` : ''}. Deja los vacíos listos, por favor ♻️.`
        : '',
  },
  {
    id: 'repetido',
    grupo: 'Pedido',
    titulo: '¿Son dos pedidos o es el mismo?',
    texto: (d) => `${hola(d)} Tenemos anotados dos pedidos tuyos para el mismo día. ¿Son los dos o es el mismo?`,
  },
  {
    id: 'confirmar_cantidad',
    grupo: 'Pedido',
    titulo: 'Confirmar cuántos y de qué tamaño',
    texto: (d) => `${hola(d)} ¿Nos confirmas cuántos bidones necesitas y de cuántos litros (20, 12 o 10)?`,
  },
  {
    id: 'pedir_direccion',
    grupo: 'Pedido',
    titulo: 'Pedir la dirección',
    texto: (d) =>
      `${hola(d)} Para coordinar la entrega, ¿nos mandas tu dirección con la comuna? Si es departamento, también el edificio y el número.`,
  },
  {
    id: 'confirmar_direccion',
    grupo: 'Pedido',
    titulo: 'Confirmar dónde se entrega',
    texto: (d) =>
      d.direccion ? `${hola(d)} ¿Te llevamos ${suPedido(d)} a ${d.direccion}? Si es en otra parte, mándanos la dirección.` : '',
  },
  {
    id: 'fuera_de_zona',
    grupo: 'Pedido',
    titulo: 'No llegamos a tu comuna',
    texto: (d) => (d.comunas?.length ? `${hola(d)} Por ahora no despachamos a tu comuna. Atendemos: ${d.comunas.join(', ')}.` : ''),
  },
  {
    id: 'carga_inicial',
    grupo: 'Pedido',
    titulo: 'Primera vez, sin envases',
    texto: (d) =>
      d.cargaInicial?.length
        ? `${hola(d)} Si aún no tienes bidones, la primera vez se paga la carga inicial, que es el envase con su carga:\n${d.cargaInicial.map((l) => `- ${l}`).join('\n')}\nDespués pagas solo la recarga. El despacho es gratis.`
        : '',
  },
  {
    id: 'datos_transferencia',
    grupo: 'Pago',
    titulo: 'Datos para transferir (solos, para copiar)',
    // Sin saludo a propósito: en Android se copia el mensaje entero, y así el banco recibe solo los datos.
    texto: (d) => (d.transferencia ? `${d.transferencia.trim()}${d.total ? `\nMonto: ${d.total}` : ''}` : ''),
  },
  {
    id: 'pago_recibido',
    grupo: 'Pago',
    titulo: 'Recibimos tu pago',
    texto: (d) => `${hola(d)} Recibimos tu pago${d.total ? ` de ${d.total}` : ''}. ¡Gracias!`,
  },
  {
    id: 'falta_comprobante',
    grupo: 'Pago',
    titulo: 'Falta el comprobante',
    texto: (d) =>
      `${hola(d)} ¿Nos mandas el comprobante de tu transferencia${d.total ? ` por ${d.total}` : ''}? Así la dejamos registrada.`,
  },
  {
    id: 'pago_no_calza',
    grupo: 'Pago',
    titulo: 'El pago no calza',
    texto: (d) =>
      `${hola(d)} Revisamos tu comprobante y no calza con ${suPedido(d)}${d.total ? `, que suma ${d.total}` : ''}. ¿Lo revisas y nos cuentas?`,
  },
  {
    id: 'saldo',
    grupo: 'Pago',
    titulo: 'Queda un pago pendiente',
    texto: (d) =>
      `${hola(d)} Queda pendiente el pago de ${suPedido(d)}${d.total ? ` (${d.total})` : ''}. Puedes transferir o pagar en efectivo en la próxima entrega.`,
  },
  {
    id: 'disculpa',
    grupo: 'Reclamo',
    titulo: 'Disculparse y pedir una foto',
    texto: (d) =>
      `${hola(d)} Lamentamos lo que pasó 🙏. ¿Nos cuentas qué bidón fue y nos mandas una foto? Lo resolvemos a más tardar mañana.`,
  },
  {
    id: 'cambio_sin_costo',
    grupo: 'Reclamo',
    titulo: 'Te lo cambiamos sin costo',
    texto: (d) =>
      `${hola(d)} Te cambiamos el bidón sin costo. ${d.siguiente ? `¿Te acomoda que pasemos el ${d.siguiente}?` : '¿Qué día te acomoda que pasemos?'}`,
  },
  {
    id: 'factura',
    grupo: 'Otros',
    titulo: 'Pedir los datos de la factura',
    texto: (d) => `${hola(d)} Para hacer tu factura necesitamos la razón social, el RUT, el giro, la dirección con comuna y un correo.`,
  },
  {
    id: 'vacios',
    grupo: 'Otros',
    titulo: 'Dejar listos los vacíos',
    texto: (d) => `${hola(d)} ¿Nos dejas listos los bidones vacíos para la próxima entrega? Si no vas a estar, en conserjería está bien.`,
  },
  {
    id: 'cuentanos',
    grupo: 'Otros',
    titulo: 'Preguntar qué necesita',
    texto: (d) => `${hola(d)} Vimos tu mensaje. ¿Nos cuentas qué necesitas para ayudarte?`,
  },
];

/** Los que sirven para avisarles lo mismo a varios clientes del reparto, uno por uno. */
export const MENSAJES_PARA_EL_REPARTO = ['atraso', 'no_llegamos'];

/** Qué responder a cada aviso, del más probable al menos. Lo que falla en el sistema no se le escribe a nadie. */
export function sugeridosDeAviso({ tipo, resumen = '', texto = '' }) {
  const dice = `${resumen} ${texto}`.toLowerCase();
  switch (tipo) {
    case 'reclamo':
      return /no (?:me )?(?:ha |han )?lleg|esperando|atras|tarde/.test(dice)
        ? ['no_llegamos', 'atraso', 'disculpa']
        : ['disculpa', 'cambio_sin_costo'];
    case 'factura':
      return ['factura'];
    case 'pago':
      if (/^envió/i.test(resumen)) return ['pago_recibido', 'pago_no_calza'];
      if (/cuánto debe/i.test(resumen)) return ['saldo', 'datos_transferencia'];
      if (/avisa que pagó/i.test(resumen)) return ['falta_comprobante', 'pago_recibido'];
      return ['datos_transferencia'];
    case 'envases':
      return /no tiene envases/i.test(resumen) ? ['carga_inicial'] : ['vacios'];
    case 'no_entendido':
    case 'escalamiento':
      if (/cambió de dirección/i.test(resumen)) return ['pedir_direccion'];
      if (/no dejó los vacíos/i.test(dice)) return ['sin_vacios', 'no_habia_nadie'];
      if (/no se pudo|no había|no pudimos/i.test(resumen)) return ['no_habia_nadie', 'no_llegamos'];
      return ['cuentanos'];
    default:
      return [];
  }
}

/** Qué escribir según cómo está el pedido. `dia` y `hoy` van como YYYY-MM-DD. */
export function sugeridosDePedido({ estado, dia, direccion, observaciones = '', estadoPago, total }, hoy) {
  if (estado === 'Fuera_de_zona') return ['fuera_de_zona'];
  if (estado === 'Pendiente_Confirmacion') {
    const revisar = [
      !direccion && 'pedir_direccion',
      /agenda alcanza/i.test(observaciones) && 'hoy_lleno',
      /ya ten[ií]a otro pedido/i.test(observaciones) && 'repetido',
      /cuántos quiere|cantidad/i.test(observaciones) && 'confirmar_cantidad',
      /dónde se entrega|cambió de dirección/i.test(observaciones) && 'confirmar_direccion',
    ].filter(Boolean);
    return [...revisar, 'confirmar'];
  }
  if (estado === 'Confirmado' || estado === 'En_Ruta') {
    if (dia < hoy) return ['no_llegamos', 'no_habia_nadie'];
    return dia === hoy ? ['atraso', 'no_llegamos', 'no_habia_nadie'] : ['confirmar'];
  }
  if (estado === 'Entregado' && total !== null && !['pagado', 'informado'].includes(estadoPago)) return ['saldo', 'datos_transferencia'];
  return [];
}

/** Los mensajes con su texto: primero los sugeridos y después el resto, por grupo. Sin los que no se pueden escribir. */
export function mensajesPara(datos, sugeridos = []) {
  const escritos = new Map(
    MENSAJES.map((m) => [m.id, { id: m.id, grupo: m.grupo, titulo: m.titulo, texto: m.texto(datos) }]).filter(([, m]) => m.texto !== ''),
  );
  const primero = sugeridos.map((id) => escritos.get(id)).filter(Boolean);
  const resto = [...escritos.values()].filter((m) => !primero.includes(m));
  const grupos = [...new Set(resto.map((m) => m.grupo))].map((nombre) => ({ nombre, mensajes: resto.filter((m) => m.grupo === nombre) }));
  return { sugeridos: primero, grupos };
}
