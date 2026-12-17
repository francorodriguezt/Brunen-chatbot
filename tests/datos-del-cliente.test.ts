import { describe, expect, it } from 'vitest';
import { csvDelCliente } from '../src/datosDelCliente';
import type { FichaDeCliente } from '../src/fichas';
import type { PedidoGuardado } from '../src/repositorio';

/** Entregarle sus datos a un cliente que los pide: lo promete el aviso de privacidad (D171). Datos ficticios. */
const FICHA = {
  id: 1,
  nombre: 'Ana; "la de la esquina"',
  tipoCliente: 'hogar',
  telefonos: ['56900000001', '56900000002'],
  direccion: null,
  pedidos: 1,
  ultimoPedido: '2026-12-01',
  precioEspecial20L: 3500,
  vaciosPendientes: 2,
  bloqueado: false,
  credito: false,
  notas: '=HIPERVINCULO("x")',
  direcciones: [
    {
      id: 1,
      direccion: 'Calle Falsa 123',
      comuna: 'Ñuñoa',
      notasRepartidor: 'Portería',
      usos: 3,
      primerUso: 1790000000,
      ultimoUso: 1796000000,
    },
  ],
  creadoEn: 1790000000,
} as FichaDeCliente;
const PEDIDO = {
  id: 'P261201-AAAAA',
  fechaEntrega: '2026-12-01',
  fechaConfirmada: '2026-12-02',
  estado: 'Entregado',
  lineas: [{ tipo: '20L', cantidad: 2, precioUnitario: 3500, subtotal: 7000 }],
  total: 7000,
  direccion: 'Calle Falsa 123',
  comuna: 'Ñuñoa',
  formaPago: 'efectivo',
  estadoPago: 'pagado',
  documento: '',
  notasRepartidor: '',
  observaciones: 'Anotado por el bot',
} as unknown as PedidoGuardado;

describe('los datos de un cliente, para entregárselos', () => {
  const csv = csvDelCliente(FICHA, [PEDIDO], [{ creadoEn: 1796000000, tipo: 'reclamo', resumen: 'Bidón con fuga' }]);

  it('trae todo lo que se guarda de esa persona, en palabras', () => {
    for (const dato of [
      '56900000001',
      '56900000002',
      'Calle Falsa 123, Ñuñoa',
      'Portería',
      '2026-12-02',
      '2 de 20 L',
      '7000',
      'efectivo',
      'Bidón con fuga',
      '3500',
    ])
      expect(csv).toContain(dato);
    expect(csv).not.toContain('undefined');
    expect(csv).not.toContain('null');
  });
  it('se abre bien en Excel: BOM, punto y coma, comillas, y nada se lee como fórmula', () => {
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain('"Ana; ""la de la esquina"""');
    expect(csv).toContain(`"'=HIPERVINCULO(""x"")"`);
    expect(
      csv
        .trim()
        .split('\r\n')
        .every((l) => l.split(';').length >= 3),
    ).toBe(true);
  });
  it('no dice qué persona del equipo hizo cada cosa', () => {
    expect(csvDelCliente(FICHA, [{ ...PEDIDO, confirmadoPor: 'operadora@brunen.test' }], [])).not.toContain('operadora@');
  });
});
