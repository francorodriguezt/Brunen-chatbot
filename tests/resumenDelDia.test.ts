import { describe, expect, it } from 'vitest';
import { cierreDelDia } from '../src/caja';
import { manejarApi } from '../src/panel/api';
import type { PedidoARegistrar } from '../src/pedidos';
import { armarReparto } from '../src/reparto';
import { RepositorioD1 } from '../src/repositorio';
import { RepositorioEntregas } from '../src/entregas';
import { textoDelResumen } from '../src/resumenDelDia';
import { RepositorioSobrantes } from '../src/sobrantes';
import { crearBaseSqlite } from './ayudas';

// Resumen del día (D161). Datos ficticios. 2026-12-16 es miércoles.
const T = 1_797_430_000;

async function preparar() {
  const db = crearBaseSqlite();
  const repositorio = new RepositorioD1(db, () => 1);
  const entregas = new RepositorioEntregas(db);
  const sobrantes = new RepositorioSobrantes(db);
  const pedido = async (id: string, fecha: string, cantidad: number, estado: string, extra: Partial<PedidoARegistrar> = {}) => {
    await repositorio.guardarPedido(
      {
        idPedido: id,
        telefono: '56900000001',
        nombre: 'Ana Prueba',
        lineas: [{ tipo: '20L', cantidad, precioUnitario: 2750, subtotal: 2750 * cantidad }],
        fechaEntrega: fecha,
        estado: 'Pendiente_Confirmacion',
        comuna: 'Ñuñoa',
        direccion: 'Calle Falsa 123',
        notasRepartidor: '',
        envasesARetirar: 0,
        observaciones: '',
        ...extra,
      },
      T,
    );
    db.sql(`UPDATE pedidos SET estado = '${estado}', fecha_confirmada = '${fecha}' WHERE id = '${id}'`);
  };
  const pedir = async (ruta: string) => {
    const url = new URL(ruta, 'https://panel.example');
    const r = await manejarApi(new Request(url), url, {
      repositorio,
      entregas,
      sobrantes,
      correo: 'operadora@brunen.test',
      ahoraSegundos: T,
    });
    return { estado: r.status, datos: (await r.json()) as { texto?: string; error?: string } };
  };
  return { db, sobrantes, pedido, pedir };
}

describe('resumen del día', () => {
  it('cuenta las entregas, los bidones, el efectivo, los vacíos, los sobrantes y el próximo reparto', async () => {
    const { db, sobrantes, pedido, pedir } = await preparar();
    await pedido('P261216-AAAAA', '2026-12-16', 4, 'Entregado');
    await pedido('P261216-BBBBB', '2026-12-16', 6, 'Entregado');
    await pedido('P261216-CCCCC', '2026-12-16', 2, 'Confirmado');
    db.sql("UPDATE pedidos SET forma_pago = 'efectivo', vacios_retirados = 3, cobrado_en_entrega = 11000 WHERE id = 'P261216-AAAAA'");
    db.sql("UPDATE pedidos SET forma_pago = 'transferencia', vacios_retirados = 6 WHERE id = 'P261216-BBBBB'");
    await sobrantes.guardar('2026-12-16', { '20L': 2, '12L': 0, '10L': 0 }, 'operadora@brunen.test', T);
    await pedido('P261218-AAAAA', '2026-12-18', 5, 'Confirmado');
    await pedido('P261218-BBBBB', '2026-12-18', 3, 'Pendiente_Confirmacion');

    const { estado, datos } = await pedir('/api/reparto/resumen?fecha=2026-12-16');
    expect(estado).toBe(200);
    expect(datos.texto).toBe(
      [
        'Brunen · miércoles 16 de diciembre',
        'Entregas: 2 de 3 (falta 1)',
        'Bidones entregados: 10 de 20 L',
        'Efectivo: $11.000 de $11.000',
        'Vacíos retirados: 9 de 10 (faltaron en 1 parada)',
        'Quedaron llenos en el furgón: 2 de 20 L',
        '',
        'Próximo reparto, viernes 18 de diciembre: 1 parada, 5 de 20 L. Falta confirmar 1 pedido.',
      ].join('\n'),
    );
    // Se manda por WhatsApp: ningún dato de un cliente.
    expect(datos.texto).not.toMatch(/Ana|Falsa|569/);
  });

  it('un día sin entregas y sin nada agendado lo dice, sin líneas vacías', async () => {
    const { pedir } = await preparar();
    expect((await pedir('/api/reparto/resumen?fecha=2026-12-16')).datos.texto).toBe(
      'Brunen · miércoles 16 de diciembre\nSin entregas este día.\n\nNo hay pedidos agendados para más adelante.',
    );
  });

  it('dice lo que hay que resolver: no se pudo entregar y efectivo sin marcar', () => {
    const reparto = armarReparto([], '2026-12-16');
    const caja = cierreDelDia(reparto, [], new Map());
    const texto = textoDelResumen({
      fecha: '2026-12-16',
      caja: {
        ...caja,
        paradas: 5,
        entregadas: 3,
        noSePudo: 2,
        efectivo: { esperado: 9000, cobrado: 4500, entregadosSinCobrar: 1, sinPrecio: 0 },
      },
      quedaron: null,
      proximo: null,
    });
    expect(texto).toContain('Entregas: 3 de 5 (2 no se pudieron: hay que reagendar)');
    expect(texto).toContain('Efectivo: $4.500 de $9.000 (1 entrega sin marcar como cobrada)');
    expect(texto).not.toContain('furgón');
  });

  it('una fecha inválida se rechaza', async () => {
    const { pedir } = await preparar();
    expect((await pedir('/api/reparto/resumen?fecha=ayer')).estado).toBe(400);
  });
});
