/**
 * Junta en un solo viaje las consultas a D1 que se piden a la vez (D206). Cada viaje gasta algo más de 1 ms de los 10 que da
 * el plan gratis por mensaje, y además hace esperar al cliente: un pedido llegó a hacer 24.
 *
 * El código no cambia: quien quiera que dos consultas vayan juntas las pide con `Promise.all`. Las que una necesita para
 * armar la siguiente siguen yendo una después de la otra.
 *
 * D1 corre un lote en orden y como una transacción: si una sentencia está mala, deshace todas. Como aquí se juntan consultas
 * que no tienen que ver entre sí, en ese caso cada una se corre sola y solo falla la mala. Si lo que se cortó fue la
 * conexión no se repite nada, porque no se sabe si alcanzó a guardar.
 */

import type { BaseDatos, ResultadoD1, SentenciaD1 } from './almacen';

/**
 * Una lectura que se adelanta para que viaje con otras. Si falla y nadie llega a usarla no pasa nada; a quien la espera le
 * llega la falla igual.
 */
export function adelantada<T>(lectura: Promise<T>): Promise<T> {
  lectura.catch(() => undefined);
  return lectura;
}

interface EnEspera {
  sentencia: SentenciaD1;
  bien: (resultado: ResultadoD1) => void;
  mal: (falla: unknown) => void;
}

/** D1 lo pone en los errores de la consulta misma, no en los de conexión: el lote se deshizo y se puede repetir. */
const seDeshizo = (falla: unknown): boolean => falla instanceof Error && falla.message.includes('SQLITE_');

/** Una base por cada mensaje atendido: en Workers, lo que se pide en un mensaje no se puede contestar desde otro. */
export function juntarConsultas(db: BaseDatos): BaseDatos {
  const lote = db.batch?.bind(db);
  if (!lote) return db;
  let cola: EnEspera[] = [];

  const solas = (tanda: readonly EnEspera[]) => {
    for (const { sentencia, bien, mal } of tanda) sentencia.run().then(bien, mal);
  };
  const despachar = async () => {
    const tanda = cola;
    cola = [];
    if (tanda.length === 1) return solas(tanda);
    try {
      const resultados = await lote(tanda.map((e) => e.sentencia));
      tanda.forEach((e, i) => e.bien(resultados[i] ?? {}));
    } catch (falla) {
      if (seDeshizo(falla)) solas(tanda);
      else for (const e of tanda) e.mal(falla);
    }
  };

  return {
    prepare: (sql) => ({
      bind: (...valores) => {
        const sentencia = db.prepare(sql).bind(...valores);
        return {
          run: () =>
            new Promise((bien, mal) => {
              // Se espera a que termine lo que ya está corriendo: ahí caben las consultas que se piden a la vez.
              if (cola.length === 0) setTimeout(() => void despachar(), 0);
              cola.push({ sentencia, bien, mal });
            }),
        };
      },
    }),
  };
}
