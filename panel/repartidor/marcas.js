/**
 * Qué se dibuja en el mapa de la app del repartidor (D189), sin tocar la pantalla: así se puede probar sin navegador.
 *
 * Cada parada con su punto exacto es una marca con su número en el orden de la ruta. La siguiente se destaca y las hechas
 * (entregadas o que no se pudieron) se apagan. Una parada sin punto exacto no se dibuja: ponerla en el centro de su
 * comuna lo llevaría a otro lado. Esas se cuentan para decirlo debajo del mapa.
 */

/** La siguiente es la primera pendiente de la ruta publicada, igual que en la lista (D90). Sin ruta publicada, ninguna (D97). */
export function siguienteParada(ruta) {
  if (!ruta || ruta.publicada === false) return null;
  return ruta.paradas.find((p) => p.estado === 'pendiente') ?? null;
}

/**
 * @returns {{ marcas: Array<{ id: string, numero: number, lat: number, lng: number, estado: 'siguiente' | 'pendiente' | 'hecha', titulo: string }>, sinPunto: number }}
 */
export function marcasDeRuta(ruta) {
  const paradas = ruta?.paradas ?? [];
  const siguiente = siguienteParada(ruta);
  const marcas = [];
  let sinPunto = 0;
  for (const p of paradas) {
    if (!p.punto || !Number.isFinite(p.punto.lat) || !Number.isFinite(p.punto.lng)) {
      sinPunto += 1;
      continue;
    }
    const estado = p.estado !== 'pendiente' ? 'hecha' : p === siguiente ? 'siguiente' : 'pendiente';
    const como =
      estado === 'hecha' ? (p.estado === 'entregado' ? ' (entregada)' : ' (no se pudo)') : estado === 'siguiente' ? ' (siguiente)' : '';
    marcas.push({
      id: p.idPedido,
      numero: p.orden,
      lat: p.punto.lat,
      lng: p.punto.lng,
      estado,
      titulo: `${p.orden}. ${p.nombre || 'Sin nombre'}${como}`,
    });
  }
  return { marcas, sinPunto };
}

/**
 * Los tramos que faltan por recorrer, para dibujarlos por las calles (D204): desde la última hecha (si va antes) hasta la
 * siguiente, y de ahí en adelante. Entre dos viajes hay una recarga en la planta: ese tramo no se dibuja, porque no va
 * directo. Sin ruta publicada el orden no significa nada, así que no hay tramos.
 */
export function tramosPorRecorrer(ruta) {
  if (!ruta || ruta.publicada === false) return [];
  const conPunto = (p) => p.punto && Number.isFinite(p.punto.lat) && Number.isFinite(p.punto.lng);
  const empiezaViaje = new Set((ruta.cargas ?? []).filter((c) => c.numero > 1).map((c) => c.desde));
  const tramos = [];
  ruta.paradas.forEach((p, i) => {
    const anterior = ruta.paradas[i - 1];
    if (p.estado !== 'pendiente' || !anterior || empiezaViaje.has(p.orden) || !conPunto(p) || !conPunto(anterior)) return;
    tramos.push({ desde: anterior.punto, hasta: p.punto, siguiente: p === siguienteParada(ruta) });
  });
  return tramos;
}

/** La línea bajo el mapa cuando hay paradas que no se pueden dibujar, o null. */
export function textoSinPunto(sinPunto) {
  if (sinPunto <= 0) return null;
  return sinPunto === 1
    ? '1 parada no sale en el mapa porque su dirección todavía no tiene su punto. Está en la lista.'
    : `${sinPunto} paradas no salen en el mapa porque su dirección todavía no tiene su punto. Están en la lista.`;
}

/** Cambia solo si cambian las paradas dibujadas o su lugar: entonces se vuelve a encuadrar (marcar una entrega no mueve el mapa). */
export function firmaDeMarcas(marcas) {
  return marcas.map((m) => `${m.id}@${m.lat},${m.lng}`).join('|');
}
