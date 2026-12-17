/**
 * Los datos de un cliente en un archivo, para entregárselos cuando los pide (D171). El aviso de privacidad lo promete y la
 * Ley 21.719 lo exige en un formato electrónico de uso común: un CSV, que abre cualquier planilla. Tres columnas: de qué se
 * trata, qué dato es y su valor. No incluye quién del equipo hizo cada cosa: esos datos son de ellos.
 */

import type { FichaDeCliente } from './fichas';
import type { PedidoGuardado } from './repositorio';

const dia = (segundos: number): string => new Date(segundos * 1000).toISOString().slice(0, 10);
const conComuna = (direccion: string, comuna: string): string => [direccion, comuna].filter(Boolean).join(', ');

function celda(valor: string): string {
  // Lo que escribió una persona y empieza como una fórmula queda como texto en Excel.
  const texto = /^[=+\-@]/.test(valor) ? `'${valor}` : valor;
  return /[";\r\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

export function csvDelCliente(
  ficha: FichaDeCliente,
  pedidos: readonly PedidoGuardado[],
  atencion: ReadonlyArray<{ creadoEn: number; tipo: string; resumen: string }>,
): string {
  const filas: Array<[string, string, string]> = [['Sección', 'Dato', 'Valor']];
  const poner = (seccion: string, dato: string, valor: string | number | null | undefined) => {
    if (valor !== null && valor !== undefined && valor !== '') filas.push([seccion, dato, String(valor)]);
  };
  poner('Cliente', 'Nombre', ficha.nombre);
  for (const t of ficha.telefonos) poner('Cliente', 'Teléfono', t);
  poner('Cliente', 'Tipo', ficha.tipoCliente);
  poner('Cliente', 'Precio acordado por bidón de 20 L', ficha.precioEspecial20L);
  if (ficha.vaciosPendientes > 0) poner('Cliente', 'Envases por devolver', ficha.vaciosPendientes);
  if (ficha.credito) poner('Cliente', 'Paga después', 'sí');
  if (ficha.bloqueado) poner('Cliente', 'Atendido solo por una persona', 'sí');
  poner('Cliente', 'Notas', ficha.notas);
  poner('Cliente', 'Registrado desde', dia(ficha.creadoEn));
  for (const d of ficha.direcciones) {
    poner(
      'Dirección',
      conComuna(d.direccion, d.comuna),
      `usada ${d.usos} ${d.usos === 1 ? 'vez' : 'veces'}, la última el ${dia(d.ultimoUso)}`,
    );
    poner('Dirección', 'Indicaciones para la entrega', d.notasRepartidor);
  }
  for (const p of pedidos) {
    const seccion = `Pedido ${p.id}`;
    poner(seccion, 'Entrega', p.fechaConfirmada || p.fechaEntrega);
    poner(seccion, 'Estado', p.estado.replaceAll('_', ' '));
    poner(seccion, 'Bidones', p.lineas.map((l) => `${l.cantidad} de ${l.tipo.slice(0, 2)} L`).join(' y '));
    poner(seccion, 'Total en pesos', p.total);
    poner(seccion, 'Forma de pago', p.formaPago);
    poner(seccion, 'Estado del pago', p.estadoPago);
    poner(seccion, 'Documento', p.documento);
    poner(seccion, 'Dirección', conComuna(p.direccion, p.comuna));
    poner(seccion, 'Indicaciones para la entrega', p.notasRepartidor);
    poner(seccion, 'Observaciones', p.observaciones);
  }
  for (const a of atencion) poner(`Atención ${dia(a.creadoEn)}`, a.tipo.replaceAll('_', ' '), a.resumen);
  return `\ufeff${filas.map((f) => `${f.map(celda).join(';')}\r\n`).join('')}`;
}
