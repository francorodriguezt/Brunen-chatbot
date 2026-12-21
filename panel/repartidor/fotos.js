/**
 * La foto opcional al entregar (D199), del lado del teléfono: para cuando el pedido queda en conserjería o no hay nadie.
 *
 * - Se achica antes de guardarla (lado mayor de 1.280 puntos, unos 200 KB). Al volver a dibujarla se pierden la ubicación
 *   y los demás datos que agrega la cámara: solo viaja la imagen.
 * - Se guarda en el teléfono (IndexedDB) hasta que el servidor la recibe: sin señal espera. Nunca frena una entrega, que va
 *   por su propia cola (`cola.js`), y se manda recién cuando esa parada ya quedó marcada.
 *
 * `enviarFotos` no toca el navegador: recibe cómo listar, enviar y quitar. Así se prueba sola (tests/fotos-repartidor).
 */

import { clasificar } from './cola.js';

const LADO_MAYOR = 1280;
const CALIDAD = 0.7;
const DIAS_QUE_ESPERA = 3; // lo mismo que vale una marca atrasada (D84)

/** A qué tamaño se dibuja: nunca se agranda ni se deforma. */
export function medidas(ancho, alto) {
  const factor = Math.min(1, LADO_MAYOR / Math.max(ancho, alto));
  return { ancho: Math.round(ancho * factor), alto: Math.round(alto * factor) };
}

/** La foto de la cámara, achicada y sin sus datos. Lanza si el archivo no es una imagen que el teléfono sepa abrir. */
export async function achicar(archivo) {
  const imagen = await createImageBitmap(archivo);
  const { ancho, alto } = medidas(imagen.width, imagen.height);
  const lienzo = document.createElement('canvas');
  lienzo.width = ancho;
  lienzo.height = alto;
  lienzo.getContext('2d').drawImage(imagen, 0, 0, ancho, alto);
  imagen.close();
  const foto = await new Promise((listo) => lienzo.toBlob(listo, 'image/jpeg', CALIDAD));
  if (!foto) throw new Error('no se pudo preparar la foto');
  return foto;
}

export const vencida = (foto, ahoraMs) => ahoraMs - foto.tomadaEn > DIAS_QUE_ESPERA * 86_400_000;

/**
 * Manda las fotos que esperan. `lista(id)`: si esa parada ya quedó marcada en el servidor. Se detiene en la primera que no
 * sale (sin señal o servidor caído). La que el servidor no acepta se descarta: reintentarla no cambiaría nada.
 */
export async function enviarFotos({ listar, enviar, quitar, lista, ahoraMs }) {
  const resumen = { enviadas: [], perdidas: [] };
  for (const foto of await listar()) {
    if (vencida(foto, ahoraMs)) {
      await quitar(foto.id);
      continue;
    }
    if (!lista(foto.id)) continue;
    let resultado;
    try {
      resultado = clasificar((await enviar(foto)).estado);
    } catch {
      return resumen;
    }
    if (resultado !== 'anotada' && resultado !== 'rechazada') return resumen;
    await quitar(foto.id);
    resumen[resultado === 'anotada' ? 'enviadas' : 'perdidas'].push(foto.id);
  }
  return resumen;
}

// ---- El almacén del teléfono ----

const BASE = 'brunen-fotos';
const ALMACEN = 'fotos';

const abrir = () =>
  new Promise((listo, fallo) => {
    const pedido = indexedDB.open(BASE, 1);
    pedido.onupgradeneeded = () => pedido.result.createObjectStore(ALMACEN, { keyPath: 'id' });
    pedido.onsuccess = () => listo(pedido.result);
    pedido.onerror = () => fallo(pedido.error);
  });

async function usar(modo, accion) {
  const base = await abrir();
  try {
    return await new Promise((listo, fallo) => {
      const transaccion = base.transaction(ALMACEN, modo);
      const pedido = accion(transaccion.objectStore(ALMACEN));
      transaccion.oncomplete = () => listo(pedido.result);
      transaccion.onabort = transaccion.onerror = () => fallo(transaccion.error);
    });
  } finally {
    base.close();
  }
}

export const guardarFoto = (foto) => usar('readwrite', (a) => a.put(foto));
export const listarFotos = () => usar('readonly', (a) => a.getAll());
export const quitarFoto = (id) => usar('readwrite', (a) => a.delete(id));
/** Al salir de la app: las fotos son de los clientes de ese repartidor. */
export const olvidarFotos = () => usar('readwrite', (a) => a.clear());
