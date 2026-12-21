import { describe, expect, it } from 'vitest';
import { MENSAJES, mensajesPara, sugeridosDeAviso, sugeridosDePedido } from '../panel/admin/mensajes-listos.js';

// Todo ficticio.
const COMPLETO = {
  nombre: 'Ana Prueba',
  bidones: '3 de 20 L',
  fecha: 'jueves 24 de diciembre',
  siguiente: 'sábado 26 de diciembre',
  total: '$9.900',
  direccion: 'Calle Falsa 123, Ñuñoa',
  transferencia: 'Banco Prueba\nCuenta 000000\nRUT 11.111.111-1',
  cargaInicial: ['20 L: 1 por $5.500 y 2 por $10.000'],
  comunas: ['Ñuñoa', 'Macul'],
};
const texto = (id, datos = COMPLETO) => MENSAJES.find((m) => m.id === id).texto(datos);

describe('Mensajes listos para el cliente (D183)', () => {
  it('cada mensaje tiene un nombre único y sale completo, sin huecos', () => {
    expect(new Set(MENSAJES.map((m) => m.id)).size).toBe(MENSAJES.length);
    for (const m of MENSAJES) {
      const t = m.texto(COMPLETO);
      expect(t, m.id).toBeTruthy();
      expect(t, m.id).not.toMatch(/undefined|null|\{|\}| {2}| \.| ,/);
      expect(t.length, m.id).toBeLessThan(700);
    }
  });

  it('sin datos del cliente también se entienden, o no se ofrecen', () => {
    for (const m of MENSAJES) {
      const t = m.texto({ nombre: '', comunas: [] });
      if (t !== '') expect(t, m.id).not.toMatch(/undefined|null| {2}| \.| ,|Hola ,/);
    }
    expect(texto('datos_transferencia', { ...COMPLETO, transferencia: '' })).toBe('');
    expect(texto('confirmar', { ...COMPLETO, fecha: '' })).toBe('');
    expect(texto('fuera_de_zona', { ...COMPLETO, comunas: [] })).toBe('');
    expect(texto('carga_inicial', { ...COMPLETO, cargaInicial: [] })).toBe('');
  });

  it('los datos de transferencia van solos, sin saludo, para que se puedan copiar enteros', () => {
    expect(texto('datos_transferencia')).toBe('Banco Prueba\nCuenta 000000\nRUT 11.111.111-1\nMonto: $9.900');
    expect(texto('datos_transferencia', { ...COMPLETO, total: '' })).toBe(COMPLETO.transferencia);
  });

  it('saluda por el primer nombre y nombra su pedido', () => {
    expect(texto('no_llegamos')).toBe(
      'Hola Ana, te escribimos de Brunen. Hoy tuvimos un problema con el reparto y no alcanzamos a llegar con tu pedido de 3 de 20 L. ¿Te lo llevamos el sábado 26 de diciembre? Disculpa la demora 🙏.',
    );
    expect(texto('no_llegamos', { nombre: '' })).toBe(
      'Hola, te escribimos de Brunen. Hoy tuvimos un problema con el reparto y no alcanzamos a llegar con tu pedido. ¿Qué día te acomoda? Disculpa la demora 🙏.',
    );
  });

  it('a cada aviso le sugiere lo que corresponde a la incidencia', () => {
    const para = (tipo, resumen = '', texto = '') => sugeridosDeAviso({ tipo, resumen, texto })[0];
    expect(para('reclamo', 'El cliente presenta un reclamo', 'el agua venía con mal sabor')).toBe('disculpa');
    expect(para('reclamo', 'El cliente presenta un reclamo', 'no me ha llegado el pedido')).toBe('no_llegamos');
    expect(para('factura')).toBe('factura');
    expect(para('pago', 'Envió una foto (posible comprobante)')).toBe('pago_recibido');
    expect(para('pago', 'Avisa que pagó o transfirió')).toBe('falta_comprobante');
    expect(para('pago', 'Pregunta cómo pagar o por los datos de transferencia')).toBe('datos_transferencia');
    expect(para('pago', 'Pregunta cuánto debe o cuánto le cobraron')).toBe('saldo');
    expect(para('envases', 'Dice que no tiene envases: ofrécele la carga inicial')).toBe('carga_inicial');
    expect(para('no_entendido', 'Avisa que cambió de dirección: corrígela')).toBe('pedir_direccion');
    expect(para('no_entendido', 'El bot no entendió el mensaje')).toBe('cuentanos');
    expect(para('escalamiento', 'No se pudo entregar: No dejó los vacíos')).toBe('sin_vacios');
    expect(para('escalamiento', 'No se pudo entregar: No estaba o no contestó')).toBe('no_habia_nadie');
    expect(para('error', 'Falló algo')).toBeUndefined();
  });

  it('a cada pedido, lo que corresponde a su estado', () => {
    const base = {
      estado: 'Confirmado',
      dia: '2026-12-24',
      direccion: 'Calle Falsa 123',
      observaciones: '',
      estadoPago: 'pendiente',
      total: 9900,
    };
    const para = (cambios) => sugeridosDePedido({ ...base, ...cambios }, '2026-12-24')[0];
    expect(para({ dia: '2026-12-26' })).toBe('confirmar');
    expect(para({})).toBe('atraso');
    expect(para({ dia: '2026-12-23' })).toBe('no_llegamos');
    expect(para({ estado: 'Pendiente_Confirmacion', direccion: '' })).toBe('pedir_direccion');
    expect(para({ estado: 'Pendiente_Confirmacion', observaciones: 'Entrega para hoy: confirma que la agenda alcanza.' })).toBe(
      'hoy_lleno',
    );
    expect(para({ estado: 'Pendiente_Confirmacion', observaciones: 'Ya tenía otro pedido para ese día: revisa' })).toBe('repetido');
    expect(para({ estado: 'Pendiente_Confirmacion', observaciones: 'confirma cuántos quiere' })).toBe('confirmar_cantidad');
    expect(para({ estado: 'Pendiente_Confirmacion', observaciones: 'confirma dónde se entrega' })).toBe('confirmar_direccion');
    expect(para({ estado: 'Fuera_de_zona' })).toBe('fuera_de_zona');
    expect(para({ estado: 'Entregado' })).toBe('saldo');
    expect(sugeridosDePedido({ ...base, estado: 'Entregado', estadoPago: 'pagado' }, '2026-12-24')).toEqual([]);
  });

  it('arma la lista: primero los sugeridos, sin repetirlos después, y deja fuera los que no se pueden escribir', () => {
    const { sugeridos, grupos } = mensajesPara({ ...COMPLETO, transferencia: '' }, ['datos_transferencia', 'saldo', 'no_existe']);
    expect(sugeridos.map((m) => m.id)).toEqual(['saldo']);
    const otros = grupos.flatMap((g) => g.mensajes.map((m) => m.id));
    expect(otros).not.toContain('saldo');
    expect(otros).not.toContain('datos_transferencia');
    expect(sugeridos.length + otros.length).toBe(MENSAJES.length - 1);
    expect(grupos.every((g) => g.mensajes.length > 0)).toBe(true);
  });
});
