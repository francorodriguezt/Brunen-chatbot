import { describe, expect, it } from 'vitest';
import { esIPhone, textoParaInstalar } from '../panel/repartidor/instalar.js';

// La app del repartidor ofrece instalarse cuando se abre desde el navegador (D213): un ícono que abre la ruta con un toque.
describe('textoParaInstalar', () => {
  it('instalada no dice nada', () => {
    expect(textoParaInstalar({ instalado: true, hayOferta: true, iphone: false })).toBeNull();
  });
  it('en Android, si Chrome lo permite, invita a tocar «Instalar»', () => {
    expect(textoParaInstalar({ instalado: false, hayOferta: true, iphone: false })).toBe(
      'Instala la app en este teléfono: queda como un ícono y abre la ruta de hoy con un toque.',
    );
  });
  it('en iPhone explica cómo agregarla desde Safari', () => {
    expect(textoParaInstalar({ instalado: false, hayOferta: false, iphone: true })).toBe(
      'Para tenerla como app: en Safari, Compartir ▸ «Agregar a pantalla de inicio» ▸ «Agregar». Después ábrela desde ese ícono.',
    );
  });
  it('si no, explica el menú de Chrome', () => {
    expect(textoParaInstalar({ instalado: false, hayOferta: false, iphone: false })).toBe(
      'Para tenerla como app: en Chrome, menú ⋮ ▸ «Agregar a la pantalla principal» (o «Instalar aplicación»).',
    );
  });
});

describe('esIPhone', () => {
  it('reconoce el iPhone y el iPad que se presenta como Mac, pero no un Android ni un Mac', () => {
    expect(esIPhone('Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X)', 5)).toBe(true);
    expect(esIPhone('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe(true);
    expect(esIPhone('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe(false);
    expect(esIPhone('Mozilla/5.0 (Linux; Android 14; SM-A146M)', 5)).toBe(false);
  });
});
