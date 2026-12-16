import { describe, expect, it } from 'vitest';
import { avisoDeFecha, hayReparto, siguienteDiaAbierto } from '../panel/admin/aviso-de-fecha.js';

const HOY = '2026-11-27'; // viernes

describe('aviso al elegir la fecha de entrega (D101)', () => {
  it('un día de semana desde hoy no tiene aviso', () => {
    expect(avisoDeFecha('2026-11-27', HOY)).toBe('');
    expect(avisoDeFecha('2026-11-30', HOY)).toBe('');
  });
  it('avisa el domingo, el sábado corto, el pasado y los días sin reparto', () => {
    expect(avisoDeFecha('2026-11-29', HOY)).toBe('Es domingo: no hay reparto.');
    expect(avisoDeFecha('2026-11-28', HOY)).toBe('Es sábado: el reparto es hasta las 15:00.');
    expect(avisoDeFecha('2026-11-26', HOY)).toBe('Esa fecha ya pasó.');
    expect(avisoDeFecha('2026-12-02', HOY, { '2026-12-02': 'mantención del furgón' })).toBe(
      'Ese día está marcado sin reparto (mantención del furgón).',
    );
    expect(avisoDeFecha('2026-12-02', HOY, { '2026-12-02': '' })).toBe('Ese día está marcado sin reparto.');
  });
  it('una fecha vacía no avisa nada', () => {
    expect(avisoDeFecha('', HOY)).toBe('');
  });
});

describe('el siguiente día con reparto (D166)', () => {
  it('salta domingos, feriados y días cerrados', () => {
    expect(siguienteDiaAbierto('2026-12-23')).toBe('2026-12-24');
    expect(siguienteDiaAbierto('2026-12-24', { '2026-12-25': 'feriado' })).toBe('2026-12-26');
    expect(siguienteDiaAbierto('2026-12-24', { '2026-12-25': 'feriado', '2026-12-26': '' })).toBe('2026-12-28');
    expect(siguienteDiaAbierto('2026-12-31', { '2027-01-01': 'feriado' })).toBe('2027-01-02');
  });
  it('hoyHayReparto: no un domingo ni un día cerrado', () => {
    expect(hayReparto('2026-12-24')).toBe(true);
    expect(hayReparto('2026-12-27')).toBe(false);
    expect(hayReparto('2026-12-25', { '2026-12-25': 'feriado' })).toBe(false);
  });
});
