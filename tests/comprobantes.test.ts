import { afterEach, describe, expect, it, vi } from 'vitest';
import { borrarComprobantes, diasDeComprobantes, guardarComprobante, leerComprobante, tipoPermitido } from '../src/comprobantes';
import { kvFalso } from './ayudas';

// D123: la foto del comprobante queda en Workers KV y se borra sola.
const FOTO = { datos: new Uint8Array([0xff, 0xd8, 0xff]).buffer, mime: 'image/jpeg' };
const AHORA = 1_800_000_000;

afterEach(() => vi.restoreAllMocks());

describe('fotos de los comprobantes', () => {
  it('el plazo es de 60 días salvo que COMPROBANTES_DIAS diga otro válido (1 a 365)', () => {
    expect(diasDeComprobantes({})).toBe(60);
    expect(diasDeComprobantes({ COMPROBANTES_DIAS: '30' })).toBe(30);
    for (const malo of ['', '0', '366', '2.5', 'treinta', '-1']) expect(diasDeComprobantes({ COMPROBANTES_DIAS: malo })).toBe(60);
  });

  it('solo guarda fotos y PDF; nunca HTML ni otros archivos', () => {
    expect(tipoPermitido('image/jpeg')).toBe('image/jpeg');
    expect(tipoPermitido('Application/PDF; charset=binary')).toBe('application/pdf');
    for (const malo of ['text/html', 'image/svg+xml', 'application/octet-stream', '']) expect(tipoPermitido(malo)).toBeNull();
  });

  it('guarda con su plazo y la clave del mensaje, y se puede leer', async () => {
    const kv = kvFalso();
    const hasta = await guardarComprobante({ COMPROBANTES: kv, COMPROBANTES_DIAS: '30' }, 'wamid.F1', FOTO, AHORA);
    expect(hasta).toBe(AHORA + 30 * 86_400);
    expect(kv.valores.get('comprobante:wamid.F1')).toMatchObject({ mime: 'image/jpeg', ttl: 30 * 86_400 });
    expect(await leerComprobante(kv, 'wamid.F1')).toEqual({ datos: FOTO.datos, mime: 'image/jpeg' });
    expect(await leerComprobante(kv, 'wamid.OTRO')).toBeNull();
  });

  it('sin KV, con un tipo no permitido o si KV falla, no guarda y no lanza', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await guardarComprobante({}, 'wamid.F1', FOTO, AHORA)).toBeNull();
    expect(await guardarComprobante({ COMPROBANTES: kvFalso() }, 'wamid.F1', { ...FOTO, mime: 'text/html' }, AHORA)).toBeNull();
    expect(await guardarComprobante({ COMPROBANTES: kvFalso({ fallar: true }) }, 'wamid.F1', FOTO, AHORA)).toBeNull();
  });

  it('borra las fotos de un cliente', async () => {
    const kv = kvFalso();
    await guardarComprobante({ COMPROBANTES: kv }, 'wamid.F1', FOTO, AHORA);
    await guardarComprobante({ COMPROBANTES: kv }, 'wamid.F2', FOTO, AHORA);
    expect(await borrarComprobantes(kv, ['wamid.F1', 'wamid.NO_EXISTE'])).toBe(0);
    expect([...kv.valores.keys()]).toEqual(['comprobante:wamid.F2']);
    expect(await borrarComprobantes(undefined, ['wamid.F2'])).toBe(0);
  });
});
