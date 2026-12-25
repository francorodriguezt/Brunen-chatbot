/**
 * Lo que anota el repartidor en cada parada (fase D, D61): "Entregado", con los vacíos que retiró y si cobró, y
 * "No se pudo", con el motivo. Una parada es un pedido del día; los datos viven en el pedido (migración 0011).
 *
 * "No se pudo" no cambia el estado del pedido (no hay "Reprogramado"): queda abierto con su motivo y un aviso para
 * que una persona lo reagende o llame al cliente. Solo se aceptan pedidos de ese día: el repartidor no puede tocar
 * pedidos de otros días ni los que nadie confirmó.
 */

import type { BaseDatos } from './almacen';
import { fechaHoraLocal } from './despacho';
import { RepositorioCobros } from './cobros';
import { RepositorioClientes } from './fichas';
import { RepositorioD1, type EstadoDePedido, type PedidoGuardado } from './repositorio';

/** Motivos de "No se pudo", con el texto que ve el repartidor y que llega en el aviso. */
export const MOTIVOS_NO_ENTREGA = {
  no_estaba: 'No estaba o no contestó',
  direccion: 'No encontré la dirección',
  cerrado: 'Estaba cerrado',
  no_quiso: 'No quiso recibir',
  // En los chats, sin vacíos a veces no se entregó, porque faltaban envases para prestar (D185): lo decide el repartidor.
  sin_vacios: 'No dejó los vacíos',
  otro: 'Otro motivo',
} as const;

export type MotivoNoEntrega = keyof typeof MOTIVOS_NO_ENTREGA;

/** Problemas del reparto entero, no de una parada (D184). Los que nombró Franco (furgón, emergencia) y los obvios. */
export const MOTIVOS_DE_INCIDENCIA = {
  furgon: 'falla del furgón',
  accidente: 'tuve un accidente',
  salud: 'tengo una emergencia',
  atraso: 'voy con mucho atraso',
  sin_bidones: 'me quedé sin bidones',
  otro: 'otro problema',
} as const;

export type ErrorDeEntrega = 'no_existe' | 'no_es_de_hoy' | 'no_disponible' | 'datos_invalidos';
/** `sinNovedad`: la misma marca de «No se pudo» otra vez (un reintento de la cola): no hay que volver a avisar (D154). */
export type ResultadoDeEntrega = { ok: true; sinNovedad?: true } | { ok: false; error: ErrorDeEntrega };

export interface EstadoDeEntrega {
  vaciosRetirados: number | null;
  /** Lo que cobró al entregar; null si no cobró. */
  cobrado: number | null;
  entregadoEn: number | null;
  /** Cuándo mandó una foto (D199); null = sin foto. */
  fotoEn: number | null;
  /** Lo que escribió al entregar (D91): si faltaron vacíos, el motivo (D209). '' = sin nota. */
  nota: string;
  /** El último "No se pudo" de ese día, si lo hubo y el pedido no se entregó después. */
  noEntregado: { motivo: string; en: number } | null;
}

interface Opciones {
  /** El día de la ruta (YYYY-MM-DD, hora de Santiago). */
  fecha: string;
  /** Quién lo marcó, para el historial del pedido. */
  quien: string;
  ahora: number;
  /**
   * Cuándo lo marcó en su teléfono, si la marca llegó con atraso (sin señal, D84). Es la hora de la entrega o del
   * "No se pudo"; `ahora` sigue siendo la del registro. Por defecto, `ahora`.
   */
  hecho?: number;
}

/** " Lo marcó sin señal el 2026-11-13 a las 09:00." cuando la marca llegó con atraso (D84). */
function textoDeAtraso(o: Opciones): string {
  if (o.hecho === undefined || o.hecho >= o.ahora) return '';
  const local = fechaHoraLocal(new Date(o.hecho * 1000));
  const dos = (n: number) => String(n).padStart(2, '0');
  return ` Lo marcó sin señal el ${local.fecha} a las ${dos(local.hora)}:${dos(local.minuto)}.`;
}

const ESTADOS_EN_RUTA: ReadonlySet<EstadoDePedido> = new Set<EstadoDePedido>(['Confirmado', 'En_Ruta']);
const MAXIMO_VACIOS = 200;
const MAXIMO_DETALLE = 200;

const numeroONulo = (v: unknown): number | null => (typeof v === 'number' ? v : null);

export class RepositorioEntregas {
  private readonly repositorio: RepositorioD1;
  private readonly cobros: RepositorioCobros;
  private readonly clientes: RepositorioClientes;

  constructor(private readonly db: BaseDatos) {
    this.repositorio = new RepositorioD1(db);
    this.cobros = new RepositorioCobros(db);
    this.clientes = new RepositorioClientes(db);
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

  private async historial(id: string, o: Opciones, accion: string, detalle: string): Promise<void> {
    await this.cambios(
      'INSERT INTO historial_pedidos (pedido_id, en, quien, accion, detalle) VALUES (?1, ?2, ?3, ?4, ?5)',
      id,
      o.ahora,
      o.quien,
      accion,
      detalle,
    );
  }

  /** El pedido, si es de ese día y está en uno de los estados aceptados. */
  private async pedidoDelDia(
    id: string,
    fecha: string,
    estados: ReadonlySet<EstadoDePedido>,
  ): Promise<{ pedido: PedidoGuardado } | { error: ErrorDeEntrega }> {
    const pedido = await this.repositorio.obtenerPedido(id);
    if (!pedido) return { error: 'no_existe' };
    if ((pedido.fechaConfirmada ?? pedido.fechaEntrega) !== fecha) return { error: 'no_es_de_hoy' };
    if (!estados.has(pedido.estado)) return { error: 'no_disponible' };
    return { pedido };
  }

  /**
   * "Entregado". Se puede volver a marcar el mismo día para corregir los vacíos o el cobro. `observacion` (opcional,
   * D91): lo que el repartidor quiera dejar anotado ("dejé en conserjería"); va al historial del pedido.
   */
  async entregar(id: string, datos: { vacios: number; cobrado: boolean; observacion?: string }, o: Opciones): Promise<ResultadoDeEntrega> {
    if (!Number.isInteger(datos.vacios) || datos.vacios < 0 || datos.vacios > MAXIMO_VACIOS || typeof datos.cobrado !== 'boolean') {
      return { ok: false, error: 'datos_invalidos' };
    }
    const observacion = (datos.observacion ?? '').trim().replace(/\s+/g, ' ').slice(0, MAXIMO_DETALLE);
    const encontrado = await this.pedidoDelDia(id, o.fecha, new Set<EstadoDePedido>([...ESTADOS_EN_RUTA, 'Entregado']));
    if (!('pedido' in encontrado)) return { ok: false, error: encontrado.error };
    const { pedido } = encontrado;
    if (pedido.estado !== 'Entregado') {
      const cambio = await this.repositorio.cambiarEstado(id, 'Entregado', o.quien, o.ahora);
      if (!cambio.ok) return { ok: false, error: 'no_disponible' };
    }
    // El cobro queda como un pago "informado" (D107): lo que falta del pedido, que una persona verifica al rendir el día.
    const cobrado = await this.cobros.cobroDeEntrega(id, datos.cobrado, { quien: o.quien, ahora: o.ahora, fecha: o.fecha });
    await this.cambios(
      `UPDATE pedidos SET
         vacios_retirados = ?2,
         entregado_en = COALESCE(entregado_en, ?4),
         cobrado_en_entrega = ?5,
         no_entregado_en = NULL,
         no_entregado_motivo = '',
         nota_entrega = CASE WHEN ?6 != '' THEN ?6 ELSE nota_entrega END,
         actualizado_en = ?3
       WHERE id = ?1`,
      id,
      datos.vacios,
      o.ahora,
      o.hecho ?? o.ahora,
      cobrado,
      observacion, // corregir la entrega sin escribir de nuevo no borra la nota de la primera vez
    );
    const vacios = `Retiró ${datos.vacios} ${datos.vacios === 1 ? 'vacío' : 'vacíos'}`;
    const detalle = cobrado !== null ? `${vacios}; cobró $${cobrado.toLocaleString('es-CL')}.` : `${vacios}.`;
    const deuda = await this.vaciosQueQuedanDebiendo(pedido, datos.vacios);
    const textoDeDeuda = deuda !== null && deuda > 0 ? ` Le quedan ${deuda} ${deuda === 1 ? 'vacío' : 'vacíos'} por retirar.` : '';
    await this.historial(id, o, 'entrega', detalle + textoDeDeuda + (observacion ? ` Nota: ${observacion}` : '') + textoDeAtraso(o));
    return { ok: true };
  }

  /**
   * Los vacíos que faltan quedan como deuda del cliente y se retiran la próxima vez (D108). El cliente recibió `bidones`
   * y entregó `vacios`: la diferencia se suma a su ficha (o se resta, si trajo de más), sin bajar de 0. Así el siguiente
   * pedido ya dice cuántos vacíos extra retirar. Lo que ya se le sumó por este pedido (`vacios_a_deuda`) se descuenta,
   * para que marcar de nuevo la entrega (una corrección, o la cola sin señal) no lo cuente dos veces.
   *
   * Un cliente sin entregas anteriores no tiene vacíos que devolver (es una carga inicial): no se le anota deuda.
   * Nunca falla la entrega: si algo no se puede, el pedido queda entregado igual. Devuelve lo que la ficha debe ahora.
   */
  private async vaciosQueQuedanDebiendo(pedido: PedidoGuardado, vacios: number): Promise<number | null> {
    try {
      const [fila] = ((await this.db.prepare('SELECT cliente_id, vacios_a_deuda FROM pedidos WHERE id = ?1').bind(pedido.id).run())
        .results ?? []) as Array<Record<string, unknown>>;
      const clienteId = typeof fila?.cliente_id === 'number' ? fila.cliente_id : await this.clientes.clienteDeTelefono(pedido.telefono);
      if (clienteId === null) return null;
      const yaAplicado = Number(fila?.vacios_a_deuda) || 0;
      const [previas] = ((
        await this.db
          .prepare("SELECT COUNT(*) AS n FROM pedidos WHERE estado = 'Entregado' AND id != ?1 AND (cliente_id = ?2 OR telefono = ?3)")
          .bind(pedido.id, clienteId, pedido.telefono)
          .run()
      ).results ?? []) as Array<Record<string, unknown>>;
      const bidones = pedido.lineas.reduce((suma, l) => suma + (Number.isFinite(l.cantidad) ? l.cantidad : 0), 0);
      const nuevo = Number(previas?.n) > 0 ? bidones - vacios : 0;
      const deuda = await this.clientes.ajustarVacios(clienteId, nuevo - yaAplicado);
      if (nuevo !== yaAplicado) await this.cambios('UPDATE pedidos SET vacios_a_deuda = ?2 WHERE id = ?1', pedido.id, nuevo);
      return deuda;
    } catch {
      return null;
    }
  }

  /** "No se pudo": el pedido sigue abierto y una persona lo reagenda. El aviso sale una vez por pedido y día. */
  async noEntregado(id: string, datos: { motivo: string; detalle: string }, o: Opciones): Promise<ResultadoDeEntrega> {
    if (!(datos.motivo in MOTIVOS_NO_ENTREGA) || typeof datos.detalle !== 'string') return { ok: false, error: 'datos_invalidos' };
    const motivo = datos.motivo as MotivoNoEntrega;
    const detalle = datos.detalle.trim().slice(0, MAXIMO_DETALLE);
    const encontrado = await this.pedidoDelDia(id, o.fecha, ESTADOS_EN_RUTA);
    if (!('pedido' in encontrado)) return { ok: false, error: encontrado.error };
    const { pedido } = encontrado;

    await this.cambios(
      'UPDATE pedidos SET no_entregado_en = ?4, no_entregado_motivo = ?3, actualizado_en = ?2 WHERE id = ?1',
      id,
      o.ahora,
      motivo,
      o.hecho ?? o.ahora,
    );
    const texto = `${MOTIVOS_NO_ENTREGA[motivo]}${detalle ? ` (${detalle})` : ''}`;
    const atraso = textoDeAtraso(o);
    await this.historial(id, o, 'no_entregado', atraso ? `${texto}.${atraso}` : texto);
    const resumen = `No se pudo entregar: ${texto}. Reagenda el pedido o llama al cliente.`;
    const origen = `no-entregado:${id}:${o.fecha}`;
    const [anterior] = ((await this.db.prepare('SELECT resumen FROM avisos WHERE origen = ?1').bind(origen).run()).results ?? []) as Array<{
      resumen: string;
    }>;
    const nuevo = await this.repositorio.guardarAviso(
      { tipo: 'escalamiento', telefono: pedido.telefono, nombre: pedido.nombre, resumen, motivos: [], idPedido: id },
      origen,
      o.ahora,
    );
    // Si corrigió el motivo el mismo día, el aviso que ya existe dice el motivo nuevo (y se reabre si alguien lo cerró).
    if (!nuevo)
      await this.cambios(
        "UPDATE avisos SET resumen = ?2, estado = 'abierto', resuelto_por = NULL, resuelto_en = NULL WHERE origen = ?1",
        origen,
        resumen,
      );
    return anterior?.resumen === resumen ? { ok: true, sinNovedad: true } : { ok: true };
  }

  /** Si a esa parada se le puede poner una foto (D199): de ese día y ya marcada, entregada o no. */
  async puedeLlevarFoto(id: string, fecha: string): Promise<{ ok: true } | { ok: false; error: ErrorDeEntrega }> {
    const encontrado = await this.pedidoDelDia(id, fecha, new Set<EstadoDePedido>([...ESTADOS_EN_RUTA, 'Entregado']));
    if (!('pedido' in encontrado)) return { ok: false, error: encontrado.error };
    const marcada = encontrado.pedido.estado === 'Entregado' || (await this.deDia(fecha)).get(id)?.noEntregado;
    return marcada ? { ok: true } : { ok: false, error: 'no_disponible' };
  }

  /** La foto ya quedó guardada: se anota cuándo, para que el panel la ofrezca (D199). */
  async anotarFoto(id: string, o: Pick<Opciones, 'fecha' | 'quien' | 'ahora'>): Promise<void> {
    await this.cambios('UPDATE pedidos SET foto_entrega_en = ?2, actualizado_en = MAX(actualizado_en + 1, ?2) WHERE id = ?1', id, o.ahora);
    await this.historial(id, o, 'foto', 'Mandó una foto de la entrega.');
  }

  /** Lo anotado en las paradas de ese día, por pedido. */
  async deDia(fecha: string): Promise<Map<string, EstadoDeEntrega>> {
    const filas = ((
      await this.db
        .prepare(
          `SELECT id, vacios_retirados, cobrado_en_entrega, entregado_en, no_entregado_en, no_entregado_motivo, foto_entrega_en, nota_entrega FROM pedidos
           WHERE COALESCE(fecha_confirmada, fecha_entrega) = ?1 AND estado != 'Cancelado' LIMIT 500`,
        )
        .bind(fecha)
        .run()
    ).results ?? []) as Array<Record<string, unknown>>;
    return new Map(
      filas.map((f) => {
        // Un "No se pudo" de otro día (el pedido se reagendó) no cuenta para la ruta de este día.
        const noEnBruto = numeroONulo(f.no_entregado_en);
        const noEn = noEnBruto !== null && fechaHoraLocal(new Date(noEnBruto * 1000)).fecha === fecha ? noEnBruto : null;
        return [
          String(f.id),
          {
            vaciosRetirados: numeroONulo(f.vacios_retirados),
            cobrado: numeroONulo(f.cobrado_en_entrega),
            entregadoEn: numeroONulo(f.entregado_en),
            fotoEn: numeroONulo(f.foto_entrega_en),
            nota: typeof f.nota_entrega === 'string' ? f.nota_entrega : '',
            noEntregado:
              noEn !== null && typeof f.no_entregado_motivo === 'string' && f.no_entregado_motivo
                ? { motivo: f.no_entregado_motivo, en: noEn }
                : null,
          },
        ];
      }),
    );
  }
}
