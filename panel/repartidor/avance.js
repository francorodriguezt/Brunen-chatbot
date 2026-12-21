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
