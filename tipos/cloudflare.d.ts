/**
 * Los tipos de Cloudflare que nombran los archivos de `wrangler types` (D138). El repositorio no usa los tipos del
 * runtime (`types: []` en tsconfig.json): cada módulo declara solo lo que usa de una base, de la IA o de los archivos.
 * Aquí se apuntan a esos mismos tipos, así la comparación de `comprobar.ts` mira nombres y formas, no el runtime entero.
 */
type D1Database = import('../src/almacen').BaseDatos;
type Ai = import('../src/medios').IA;
type Fetcher = { fetch(request: Request): Promise<Response> };
type KVNamespace = NonNullable<import('../src/comprobantes').EntornoComprobantes['COMPROBANTES']> &
  import('../src/copiaDeHojas').EspacioDeHojas;
