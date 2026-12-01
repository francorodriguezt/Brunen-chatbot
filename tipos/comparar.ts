/**
 * Compara el entorno que genera `wrangler types` con el que declara el código (D138). Solo tipos: no corre nada.
 * - `Faltan`: lo que está en wrangler.toml (o en .dev.vars.example) y el código no declara. Debe quedar en `never`.
 * - `Distintos`: lo que el código declara con otro tipo. Debe quedar en `never`.
 */
export type Faltan<Generado, Codigo> = Exclude<keyof Generado, keyof Codigo>;
export type Distintos<Generado, Codigo> = {
  [K in keyof Generado & keyof Codigo]: NonNullable<Generado[K]> extends NonNullable<Codigo[K]> ? never : K;
}[keyof Generado & keyof Codigo];
/** Compila solo si `T` es `never`; si no, el error de tsc nombra la variable que sobra o no calza. */
export const nada = <T extends never>(): T | undefined => undefined;
