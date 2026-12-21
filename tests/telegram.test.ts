import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Alerta } from '../src/alertas';
import { configTelegram, enviarAlerta, escaparHtml, formatearAlerta, telefonoLegible } from '../src/telegram';
import { esUrgente } from '../src/alertas';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// Valores ficticios: ningún token ni teléfono real.
const CONFIG = { token: '123456:TOKEN-DE-PRUEBA', chatId: '777' };
const PEDIDO: Alerta = {
  tipo: 'pedido',
  telefono: '56911111111',
  nombre: 'Ana Prueba',
  resumen: '2 bidones de 20 L · Ñuñoa',
  motivos: [],
  idPedido: 'P261028-3K7Q9',
};

function stubTelegram(estado = 200) {
  const llamadas = vi.fn(async (_url: string, _init: RequestInit) => new Response('{"ok":true}', { status: estado }));
  vi.stubGlobal('fetch', llamadas);
  return llamadas;
}
const cuerpoDe = (llamadas: ReturnType<typeof stubTelegram>, i = 0) =>
  JSON.parse((llamadas.mock.calls[i]?.[1] as RequestInit).body as string);

describe('configTelegram', () => {
  it('solo hay configuración si están el token y el chat', () => {
    expect(configTelegram({ TELEGRAM_BOT_TOKEN: 't', TELEGRAM_CHAT_ID: 'c' })).toEqual({ token: 't', chatId: 'c' });
    expect(configTelegram({ TELEGRAM_BOT_TOKEN: 't' })).toBeNull();
    expect(configTelegram({})).toBeNull();
  });
});

describe('formatearAlerta', () => {
  it('un pedido lleva el cliente y el contacto de WhatsApp, sin botones (D133)', () => {
    expect(formatearAlerta(PEDIDO)).toEqual({
      texto:
        '<b>🟢 Pedido nuevo</b> · <code>P261028-3K7Q9</code>\nAna Prueba · <a href="https://wa.me/56911111111">+56 9 1111 1111</a>\n2 bidones de 20 L · Ñuñoa',
    });
  });

  it('los motivos de revisión y lo que escribió el cliente salen en el aviso', () => {
    const { texto } = formatearAlerta({
      ...PEDIDO,
      tipo: 'pedido_revision',
      motivos: ['Cantidad inusual', 'Fecha por confirmar'],
      texto: 'quiero 25 de 20',
    });
    expect(texto).toContain('<b>🟡 Pedido para revisar</b>');
    expect(texto).toContain('⚠ Cantidad inusual\n⚠ Fecha por confirmar');
    expect(texto.endsWith('<i>“quiero 25 de 20”</i>')).toBe(true);
  });

  it('el texto del cliente y los nombres no pueden inyectar HTML', () => {
    const { texto } = formatearAlerta({ ...PEDIDO, nombre: 'Ana <b>x</b>', texto: '<a href="x">hola</a> & chao', resumen: 'a < b' });
    expect(texto).not.toContain('<b>x</b>');
    expect(texto).toContain('Ana &lt;b&gt;x&lt;/b&gt;');
    expect(texto).toContain('&lt;a href="x"&gt;hola&lt;/a&gt; &amp; chao');
    expect(texto).toContain('a &lt; b');
  });

  it('un aviso enorme se recorta por partes: no pasa el máximo de Telegram ni deja una etiqueta HTML cortada', () => {
    const { texto } = formatearAlerta({
      ...PEDIDO,
      nombre: 'N'.repeat(1000),
      resumen: 'R'.repeat(5000),
      texto: '<&>'.repeat(5000),
      motivos: Array.from({ length: 200 }, () => 'motivo largo '.repeat(50)),
    });
    // Telegram cuenta los caracteres ya interpretados: sin etiquetas y con las entidades como un solo carácter.
    const visible = texto.replace(/<[^>]*>/g, '').replace(/&(?:amp|lt|gt);/g, '?');
    expect(visible.length).toBeLessThanOrEqual(4096);
    expect(texto).toContain('… y 190 motivo(s) más');
    // Cada etiqueta que se abre se cierra.
    const abiertas = texto.match(/<(?:b|i|code|a)[ >]/g)?.length;
    const cerradas = texto.match(/<\/(?:b|i|code|a)>/g)?.length;
    expect(abiertas).toBe(cerradas);
  });
});

describe('telefonoLegible y escaparHtml', () => {
  it('da formato a los celulares chilenos y deja los otros con su +', () => {
    expect(telefonoLegible('56987654321')).toBe('+56 9 8765 4321');
    expect(telefonoLegible('5491123456789')).toBe('+5491123456789');
  });

  it('escapa solo los tres caracteres que exige Telegram', () => {
    expect(escaparHtml('a & b < c > d "e"')).toBe('a &amp; b &lt; c &gt; d "e"');
  });
});

describe('enviarAlerta', () => {
  it('envía el aviso al chat de la operadora, sin teclado de botones (D133)', async () => {
    const llamadas = stubTelegram();
    expect(await enviarAlerta(CONFIG, PEDIDO)).toBe(true);
    expect(llamadas.mock.calls[0]?.[0]).toBe('https://api.telegram.org/bot123456:TOKEN-DE-PRUEBA/sendMessage');
    expect(cuerpoDe(llamadas)).toMatchObject({
      chat_id: '777',
      parse_mode: 'HTML',
      disable_web_page_preview: true,
    });
    expect(cuerpoDe(llamadas).reply_markup).toBeUndefined();
  });

  it('sin configuración no hace nada', async () => {
    const llamadas = stubTelegram();
    expect(await enviarAlerta(null, PEDIDO)).toBe(false);
    expect(llamadas).not.toHaveBeenCalled();
  });

  it('si Telegram rechaza el aviso devuelve false y el log no lleva el token ni el contenido', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    stubTelegram(400);
    expect(await enviarAlerta(CONFIG, { ...PEDIDO, texto: 'mensaje secreto del cliente' })).toBe(false);
    expect(String(error.mock.calls[0]?.[0])).toBe('Telegram sendMessage respondió 400');
    expect(JSON.stringify(error.mock.calls)).not.toContain('TOKEN-DE-PRUEBA');
    expect(JSON.stringify(error.mock.calls)).not.toContain('secreto');
  });

  it('si falla la red o se agota el tiempo, no lanza errores', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new DOMException('timeout', 'TimeoutError');
      }),
    );
    expect(await enviarAlerta(CONFIG, PEDIDO)).toBe(false);
    expect(JSON.stringify(error.mock.calls)).not.toContain('TOKEN-DE-PRUEBA');
  });
});

describe('avisos del sistema y avisos urgentes', () => {
  it('un aviso del sistema no lleva nombre ni enlace de WhatsApp', () => {
    const { texto } = formatearAlerta({ tipo: 'error', telefono: '', resumen: 'El token de WhatsApp venció', motivos: [] });
    expect(texto).toBe('<b>🛠 Error del sistema</b>\nEl token de WhatsApp venció');
    expect(texto).not.toContain('wa.me');
  });

  it('solo los reclamos y las fallas del sistema son urgentes', () => {
    const urgentes = (['reclamo', 'error'] as const).map((tipo) => esUrgente({ ...PEDIDO, tipo }));
    expect(urgentes).toEqual([true, true]);
    for (const tipo of [
      'pedido',
      'pedido_revision',
      'cliente_nuevo',
      'fuera_de_zona',
      'factura',
      'proveedor',
      'pago',
      'envases',
      'no_entendido',
      'escalamiento',
    ] as const) {
      expect(esUrgente({ ...PEDIDO, tipo })).toBe(false);
    }
  });
});
