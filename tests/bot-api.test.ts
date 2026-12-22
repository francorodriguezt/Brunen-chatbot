import { describe, expect, it } from 'vitest';
import type { BaseDatos } from '../src/almacen';
import { RepositorioBitacora } from '../src/bitacora';
import { anotarLatido } from '../src/latido';
import { manejarBot } from '../src/panel/bot-api';
import { crearBaseSqlite } from './ayudas';

// Pantalla "Bot" del panel (D157). Teléfonos y textos ficticios.
const T = 1_794_300_000;
const ORIGEN = 'https://panel.example';

async function preparar(cuantos = 3) {
  const db = crearBaseSqlite();
  const bitacora = new RepositorioBitacora(db as BaseDatos);
  for (let n = 1; n <= cuantos; n++) {
    await bitacora.anotar(
      {
        wamid: `w${n}`,
        telefono: '56900000001',
        texto: `mensaje ${n}, llámame al 9 1234 5678`,
        intencion: 'pedido',
        respuesta: n === 1 ? null : `respuesta ${n}`,
        enviada: n !== 2,
        conIa: n === 2,
      },
      T - n,
    );
  }
  const pedir = async (ruta: string, cuerpo?: unknown, cabeceras: Record<string, string> = {}) => {
    const url = new URL(ruta, ORIGEN);
    const solicitud =
      cuerpo === undefined
        ? new Request(url)
        : new Request(url, {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'x-panel': '1', origin: ORIGEN, ...cabeceras },
            body: JSON.stringify(cuerpo),
          });
    const r = await manejarBot(solicitud, url, { db: db as BaseDatos, correo: 'operadora@brunen.test', ahoraSegundos: T });
    return r ? { estado: r.status, datos: (await r.json()) as Record<string, unknown> } : null;
  };
  return { db, pedir };
}

describe('/api/bot', () => {
  it('muestra cómo está el bot, el resumen y los mensajes sin revisar', async () => {
    const { db, pedir } = await preparar();
    await anotarLatido(db as BaseDatos, { modo: 'copiloto', numeros: 2, encendido: true }, new Date((T - 120) * 1000));
    const r = await pedir('/api/bot');
    expect(r?.estado).toBe(200);
    expect(r?.datos).toMatchObject({
      latido: { en: T - 120, modo: 'copiloto', numeros: 2, encendido: true },
      resumen: { mensajes: 3, bien: 0, mal: 0, conIa: 1 },
      hayMas: false,
    });
    expect((r?.datos.mensajes as unknown[]).length).toBe(3);
  });

  it('pausar lo deja anotado una vez, con quién fue, y se puede volver a encender (D206)', async () => {
    const { db, pedir } = await preparar();
    expect((await pedir('/api/bot'))?.datos.pausa).toBeNull();
    const pausa = { en: T, quien: 'operadora@brunen.test' };
    expect(await pedir('/api/bot/pausa', { pausado: true })).toEqual({ estado: 200, datos: { pausa } });
    db.sql("UPDATE estado_sistema SET valor = 'dueno@brunen.test' WHERE clave = 'pausa_bot'");
    expect((await pedir('/api/bot/pausa', { pausado: true }))?.datos).toEqual({ pausa: { en: T, quien: 'dueno@brunen.test' } });
    expect((await pedir('/api/bot/pausa', { pausado: false }))?.datos).toEqual({ pausa: null });
    expect((await pedir('/api/bot/pausa', { pausado: 'si' }))?.estado).toBe(400);
    expect((await pedir('/api/bot/pausa', { pausado: true }, { origin: 'https://otro.example' }))?.estado).toBe(403);
    expect((await pedir('/api/bot'))?.datos.pausa).toBeNull();
  });

  it('calificar guarda el veredicto, la nota y quién fue', async () => {
    const { db, pedir } = await preparar();
    expect((await pedir('/api/bot/2/calificar', { veredicto: 'mal', nota: 'eran de 12' }))?.estado).toBe(200);
    expect(db.sql('SELECT veredicto, nota, revisado_por FROM bitacora_bot WHERE id = 2')).toEqual([
      { veredicto: 'mal', nota: 'eran de 12', revisado_por: 'operadora@brunen.test' },
    ]);
    expect((await pedir('/api/bot?ver=mal'))?.datos).toMatchObject({ mensajes: [{ id: 2, nota: 'eran de 12' }] });
    expect(((await pedir('/api/bot'))?.datos.mensajes as Array<{ id: number }>).map((m) => m.id)).toEqual([3, 1]);
  });

  it('rechaza lo que no calza y las escrituras que no vienen del panel', async () => {
    const { pedir } = await preparar();
    expect((await pedir('/api/bot/2/calificar', { veredicto: 'regular' }))?.estado).toBe(400);
    expect((await pedir('/api/bot/99/calificar', { veredicto: 'bien' }))?.estado).toBe(404);
    expect((await pedir('/api/bot/2/calificar', { veredicto: 'bien' }, { origin: 'https://otro.example' }))?.estado).toBe(403);
    expect((await pedir('/api/bot?ver=cualquiera'))?.estado).toBe(400);
    expect((await pedir('/api/bot?antesDe=abc'))?.estado).toBe(400);
    expect(await pedir('/api/otra')).toBeNull();
  });

  it('el texto para corregir trae solo los malos, sin ningún teléfono', async () => {
    const { pedir } = await preparar();
    await pedir('/api/bot/2/calificar', { veredicto: 'mal', nota: `avisar al 56912345678, https://x.test/seguir#${'Ab1-'.repeat(5)}Zz` });
    const r = await pedir('/api/bot/malos');
    const texto = String(r?.datos.texto);
    expect(texto).toContain('Cliente: «mensaje 2, llámame al (número)»');
    expect(texto).toContain('El bot entendió: pedido (con la IA)');
    expect(texto).toContain('Habría respondido: «respuesta 2»');
    expect(texto).toContain('Qué debió pasar: avisar al (número), https://x.test/seguir#(código)');
    expect(texto).not.toMatch(/\d{4}/);
    expect(texto).not.toContain('mensaje 1');
    expect(r?.datos.cuantos).toBe(1);
  });

  it('sin la migración 0027 lo dice, en vez de fallar', async () => {
    const { db, pedir } = await preparar();
    db.sql('ALTER TABLE bitacora_bot RENAME TO otra');
    expect(await pedir('/api/bot')).toMatchObject({ estado: 503 });
  });
});
