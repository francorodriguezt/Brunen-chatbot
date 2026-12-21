/**
 * Bitácora del bot (D157): lo que escribió cada cliente, lo que entendió el bot y lo que respondió. En modo copiloto
 * (el bot lee y no contesta) guarda lo que **habría** respondido. Una persona marca en el panel si estuvo bien o mal: así
 * se sabe, con números, cuándo conviene dejar que conteste, y lo que falló queda listo para corregirlo.
 *
 * Esquema: migrations/0027_bitacora_y_estado.sql. Es un registro de ayuda: si falla, el bot atiende igual.
 */

import type { BaseDatos } from './almacen';

/** Lo que promete el aviso de privacidad: a los 30 días se borra sola. */
export const DIAS_DE_BITACORA = 30;
const MAX_TEXTO = 1000;
const POR_PAGINA = 40;

export type Veredicto = '' | 'bien' | 'mal';
export const FILTROS_DE_BITACORA = ['sin_revisar', 'mal', 'todos'] as const;
export type FiltroDeBitacora = (typeof FILTROS_DE_BITACORA)[number];

export interface EntradaDeBitacora {
  wamid: string;
  telefono: string;
  texto: string;
  intencion: string;
  /** null = ese mensaje no lleva respuesta. */
  respuesta: string | null;
  /** false = el bot solo leía: la respuesta no se envió. */
  enviada: boolean;
  conIa: boolean;
  idPedido?: string;
}

export interface FilaDeBitacora extends Omit<EntradaDeBitacora, 'wamid'> {
  id: number;
  creadoEn: number;
  nombre: string;
  veredicto: Veredicto;
  nota: string;
}

export interface ResumenDeBitacora {
  mensajes: number;
  pedidos: number;
  conIa: number;
  bien: number;
  mal: number;
}

const texto = (valor: unknown): string => (typeof valor === 'string' ? valor : '');

export class RepositorioBitacora {
  constructor(private readonly db: BaseDatos) {}

  private async filas(sql: string, ...valores: unknown[]): Promise<Array<Record<string, unknown>>> {
    return ((
      await this.db
        .prepare(sql)
        .bind(...valores)
        .run()
    ).results ?? []) as Array<Record<string, unknown>>;
  }

  private async cambios(sql: string, ...valores: unknown[]): Promise<number> {
    return (
      (
        await this.db
          .prepare(sql)
          .bind(...valores)
          .run()
      ).meta?.changes ?? 0
    );
  }

  /** Nunca lanza: sin la bitácora (o sin su migración) el cliente recibe su respuesta igual. */
  async anotar(e: EntradaDeBitacora, ahoraSegundos: number): Promise<void> {
    try {
      await this.cambios(
        `INSERT OR IGNORE INTO bitacora_bot (wamid, creado_en, telefono, texto, intencion, respuesta, enviada, con_ia, id_pedido)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)`,
        e.wamid,
        ahoraSegundos,
        e.telefono,
        e.texto.slice(0, MAX_TEXTO),
        e.intencion,
        e.respuesta === null ? null : e.respuesta.slice(0, MAX_TEXTO),
        e.enviada ? 1 : 0,
        e.conIa ? 1 : 0,
        e.idPedido ?? null,
      );
    } catch (error) {
      console.error('No se pudo anotar en la bitácora del bot:', error instanceof Error ? error.message : error);
    }
  }

  /** Cuántas respuestas se le mandaron a ese teléfono desde entonces, y cuántas de ellas a este mismo texto (D180). */
  async respuestasDesde(telefono: string, mensaje: string, desde: number): Promise<{ total: number; iguales: number }> {
    const [fila] = await this.filas(
      `SELECT COUNT(*) AS total, COALESCE(SUM(texto = ?2), 0) AS iguales FROM bitacora_bot
       WHERE telefono = ?1 AND creado_en >= ?3 AND enviada = 1 AND respuesta IS NOT NULL`,
      telefono,
      mensaje.slice(0, MAX_TEXTO),
      desde,
    );
    return { total: Number(fila?.total ?? 0), iguales: Number(fila?.iguales ?? 0) };
  }

  /** Del más nuevo al más viejo. `antesDe` es el id de la última fila de la página anterior. */
  async listar(filtro: FiltroDeBitacora, antesDe?: number): Promise<{ mensajes: FilaDeBitacora[]; hayMas: boolean }> {
    const condicion = filtro === 'sin_revisar' ? "b.veredicto = ''" : filtro === 'mal' ? "b.veredicto = 'mal'" : '1 = 1';
    const filas = await this.filas(
      `SELECT b.*, COALESCE((SELECT c.nombre FROM telefonos_cliente t JOIN clientes c ON c.id = t.cliente_id WHERE t.telefono = b.telefono), '') AS nombre
       FROM bitacora_bot b WHERE ${condicion} AND b.id < ?1 ORDER BY b.id DESC LIMIT ${POR_PAGINA + 1}`,
      antesDe ?? Number.MAX_SAFE_INTEGER,
    );
    return {
      hayMas: filas.length > POR_PAGINA,
      mensajes: filas.slice(0, POR_PAGINA).map((f) => ({
        id: Number(f.id),
        creadoEn: Number(f.creado_en),
        telefono: texto(f.telefono),
        nombre: texto(f.nombre),
        texto: texto(f.texto),
        intencion: texto(f.intencion),
        respuesta: typeof f.respuesta === 'string' ? f.respuesta : null,
        enviada: f.enviada === 1,
        conIa: f.con_ia === 1,
        ...(typeof f.id_pedido === 'string' && { idPedido: f.id_pedido }),
        veredicto: (f.veredicto === 'bien' || f.veredicto === 'mal' ? f.veredicto : '') as Veredicto,
        nota: texto(f.nota),
      })),
    };
  }

  async resumen(desdeSegundos: number): Promise<ResumenDeBitacora> {
    const [f] = await this.filas(
      `SELECT COUNT(*) AS mensajes, COUNT(id_pedido) AS pedidos, COALESCE(SUM(con_ia), 0) AS con_ia,
              COALESCE(SUM(veredicto = 'bien'), 0) AS bien, COALESCE(SUM(veredicto = 'mal'), 0) AS mal
       FROM bitacora_bot WHERE creado_en >= ?1`,
      desdeSegundos,
    );
    return {
      mensajes: Number(f?.mensajes ?? 0),
      pedidos: Number(f?.pedidos ?? 0),
      conIa: Number(f?.con_ia ?? 0),
      bien: Number(f?.bien ?? 0),
      mal: Number(f?.mal ?? 0),
    };
  }

  /** false si esa fila ya no existe. Con veredicto vacío se deshace la revisión. */
  async calificar(id: number, veredicto: Veredicto, nota: string, quien: string, ahoraSegundos: number): Promise<boolean> {
    return (
      (await this.cambios(
        'UPDATE bitacora_bot SET veredicto = ?2, nota = ?3, revisado_por = ?4, revisado_en = ?5 WHERE id = ?1',
        id,
        veredicto,
        nota.slice(0, 300),
        veredicto === '' ? null : quien,
        veredicto === '' ? null : ahoraSegundos,
      )) > 0
    );
  }

  async limpiar(ahoraSegundos: number): Promise<number> {
    return this.cambios('DELETE FROM bitacora_bot WHERE creado_en < ?1', ahoraSegundos - DIAS_DE_BITACORA * 86_400);
  }
}
