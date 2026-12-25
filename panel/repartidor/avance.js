/**
 * El avance de la ruta de hoy: "5 de 12 listas" y cuánto llena la barra. Lista es la parada que ya no espera al
 * repartidor: entregada o "no se pudo". Función pura, para probarla sin navegador.
 */
export function avanceDeRuta(paradas) {
  const total = paradas.length;
  if (total === 0) return null;
  const hechas = paradas.filter((p) => p.estado !== 'pendiente').length;
  return {
    cuenta: `${hechas} de ${total}`,
    palabra: total === 1 ? 'lista' : 'listas',
    porcentaje: Math.floor((hechas / total) * 100), // hacia abajo: 100 % solo cuando no queda ninguna
  };
}

/** Lo que contesta "Actualizar la ruta" (D208): si nada cambió, sin esto parece que el botón no funciona. */
export function textoAlActualizar(paradas, conSenal) {
  if (!conSenal) return 'No se pudo actualizar: revisa tu internet e intenta de nuevo.';
  if (paradas.length === 0) return 'Ruta actualizada: no hay entregas para hoy.';
  const quedan = paradas.filter((p) => p.estado === 'pendiente').length;
  if (quedan === 0) return 'Ruta actualizada: no quedan entregas.';
  return `Ruta actualizada: ${quedan === 1 ? 'queda 1 entrega' : `quedan ${quedan} entregas`}.`;
}

/** Sin ruta publicada (D97, D211): las paradas van por comuna y ninguna es "la que sigue". Se dice, para que no parezca una falla. */
export function textoSinPublicar(ruta) {
  if (!ruta || ruta.paradas.length === 0 || ruta.publicada !== false) return null;
  return 'La oficina todavía no publica la ruta: las paradas van ordenadas por comuna. Cuando la publique, toca «Actualizar la ruta» y verás el orden y la que sigue.';
}
