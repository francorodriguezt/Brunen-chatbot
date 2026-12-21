import { describe, expect, it } from 'vitest';
import { soloUnNombre } from '../src/datos';

// Nombres inventados (D193).
describe('soloUnNombre', () => {
  it.each(['Juan Inventado', 'Juana', 'María José Ficticia', '  Pedro   Imaginario '])('"%s" es un nombre', (texto) => {
    expect(soloUnNombre(texto)).not.toBeNull();
  });
  it.each(['gracias', 'ok', 'no sé', 'juan inventado', 'Los Aromos 55', 'Macul', 'Quiero 2', 'Hola, soy Juan', ''])(
    '"%s" no lo es',
    (texto) => {
      expect(soloUnNombre(texto)).toBeNull();
    },
  );
  it('quita los espacios de más', () => {
    expect(soloUnNombre('  Pedro   Imaginario ')).toBe('Pedro Imaginario');
  });
});
