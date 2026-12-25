/**
 * Ofrecer instalar la app del repartidor cuando se abre desde el navegador (D213): un ícono que abre la ruta de hoy con un
 * toque y sin la barra del navegador. En Android, Chrome deja mostrar su propio botón; en iPhone se agrega desde Compartir.
 * Funciones puras, para probarlas sin navegador.
 */

// Un iPad nuevo se presenta como Mac: se reconoce porque tiene pantalla táctil.
export const esIPhone = (agente, toques) => /iPhone|iPad|iPod/.test(agente) || (/Macintosh/.test(agente) && toques > 1);

/** Lo que dice la tarjeta; null si la app ya se abrió desde su ícono. */
export function textoParaInstalar({ instalado, hayOferta, iphone }) {
  if (instalado) return null;
  if (hayOferta) return 'Instala la app en este teléfono: queda como un ícono y abre la ruta de hoy con un toque.';
  if (iphone)
    return 'Para tenerla como app: en Safari, Compartir ▸ «Agregar a pantalla de inicio» ▸ «Agregar». Después ábrela desde ese ícono.';
  return 'Para tenerla como app: en Chrome, menú ⋮ ▸ «Agregar a la pantalla principal» (o «Instalar aplicación»).';
}
