/** Lo que se calcula para mostrar la ruta en el mapa y en la lista (D204, D205). Sin pantalla: lo prueba tests/trazado.test.mjs. */

/**
 * Un color por viaje del furgón. Se evitan el verde, el ámbar y el rojo, que en el panel ya significan entregado, por
 * confirmar y problema. Los mismos colores están en `reparto.css` (`.viaje-0` a `.viaje-3`).
 */
export const COLORES_DE_VIAJE = ['#0b6cb0', '#6d3fa8', '#a8326e', '#3d5a73'];
export const colorDeViaje = (numero) => COLORES_DE_VIAJE[(numero - 1) % COLORES_DE_VIAJE.length];

/** 620 → "10:20". Pasada la medianoche vuelve a empezar. */
export function horaDelMinuto(minuto) {
  const total = ((Math.round(minuto) % 1440) + 1440) % 1440;
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** Lo que se demora en cada parada, igual que en el servidor (`MINUTOS_POR_PARADA` de src/ruta.ts). */
const MINUTOS_POR_PARADA = 5;

/** A qué minuto del día estaría de vuelta en la planta, o null si no hay ruta. */
export function llegaDeVuelta(plan) {
  const ultima = plan.orden.at(-1);
  const llega = plan.llegadas?.[ultima];
  const vuelta = plan.tramos.at(-1);
  return llega === undefined || !vuelta ? null : llega + MINUTOS_POR_PARADA + vuelta.minutos;
}

/** El orden con `id` puesto en el lugar de `destino`. Si no cambia nada, devuelve el mismo arreglo. */
export function moverA(orden, id, destino) {
  const [de, a] = [orden.indexOf(id), orden.indexOf(destino)];
  if (de < 0 || a < 0 || de === a) return orden;
  const nuevo = orden.filter((x) => x !== id);
  nuevo.splice(a, 0, id);
  return nuevo;
}

const DEPOSITOS = new Set(['planta', 'actum']);

/**
 * Una línea continua por viaje: [{ viaje, linea: [[lng, lat], …] }]. Un viaje nuevo empieza al salir de un depósito.
 * `punto(clave)` da { lat, lng } o null; `porCalles(a, b)`, el recorrido por las calles si ya se calculó.
 */
export function trazosPorViaje(tramos, punto, porCalles = () => null) {
  const trazos = [];
  let viaje = 0;
  tramos.forEach((tramo, i) => {
    if (i === 0 || DEPOSITOS.has(tramo.desde)) viaje++;
    const [a, b] = [punto(tramo.desde), punto(tramo.hasta)];
    if (!a || !b) return;
    const recorrido = porCalles(a, b) ?? [
      [a.lng, a.lat],
      [b.lng, b.lat],
    ];
    const ultimo = trazos.at(-1);
    if (ultimo?.viaje === viaje) ultimo.linea.push(...recorrido.slice(1));
    else trazos.push({ viaje, linea: [...recorrido] });
  });
  return trazos;
}
