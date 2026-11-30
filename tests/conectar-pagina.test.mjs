import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ejecutarWrangler, versionDelBot } from '../scripts/conectar/wrangler.mjs';

const leer = (ruta) => readFileSync(new URL(`../${ruta}`, import.meta.url), 'utf8');

/** Corre panel/conectar.js con un documento, una ventana y un SDK de mentira. */
function abrirPagina() {
  const elemento = () => ({
    textContent: '',
    hidden: false,
    disabled: false,
    dataset: { appId: '111', configId: '222', version: 'v25.0' },
    oyentes: {},
    append() {},
    replaceChildren() {},
    addEventListener(tipo, oyente) {
      this.oyentes[tipo] = oyente;
    },
  });
  const porId = {};
  const documento = { getElementById: (id) => (porId[id] ??= elemento()), createElement: elemento, head: elemento() };
  const oyentes = {};
  let alEntrar;
  const ventana = {
    addEventListener: (tipo, oyente) => (oyentes[tipo] = oyente),
    FB: { init() {}, login: (respuesta) => (alEntrar = respuesta) },
  };
  new Function('document', 'window', 'navigator', leer('panel/conectar.js'))(documento, ventana, {});
  porId.iniciar.oyentes.click();
  return {
    porId,
    entregarCodigo: (code) => alEntrar({ authResponse: { code } }),
    mensajeDeMeta: (datos, origin = 'https://www.facebook.com') => oyentes.message({ origin, data: JSON.stringify(datos) }),
  };
}

const FIN = { type: 'WA_EMBEDDED_SIGNUP', event: 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING', data: { waba_id: '555000111' } };

describe('la página /conectar', () => {
  it('con coexistencia Meta manda solo la cuenta: el comando sale igual, sin --telefono', () => {
    const p = abrirPagina();
    p.mensajeDeMeta(FIN);
    p.entregarCodigo('CODIGO-DE-UN-SOLO-USO');
    expect(p.porId.comando.textContent).toBe('npm run conectar-numero -- --code CODIGO-DE-UN-SOLO-USO --waba 555000111 --guardar');
    expect(p.porId.copiar.disabled).toBe(false);
  });

  it('si Meta manda el número, el comando lo lleva', () => {
    const p = abrirPagina();
    p.mensajeDeMeta({ ...FIN, data: { waba_id: '555000111', phone_number_id: '777000222' } });
    p.entregarCodigo('CODIGO-DE-UN-SOLO-USO');
    expect(p.porId.comando.textContent).toContain('--telefono 777000222');
  });

  it('no escucha mensajes de otros dominios', () => {
    const p = abrirPagina();
    p.mensajeDeMeta(FIN, 'https://malo-facebook.com');
    p.entregarCodigo('CODIGO-DE-UN-SOLO-USO');
    expect(p.porId.copiar.disabled).toBe(true);
  });
});

describe('wrangler desde un script', () => {
  it('se puede ejecutar también en Windows, donde "npx" no se puede lanzar directo', () => {
    expect(ejecutarWrangler(['--version'], { stdio: 'pipe' })).toBe(0);
  }, 60_000);

  it('el comando, el bot y la página usan la misma versión de la Graph API', () => {
    const delBot = versionDelBot();
    expect(delBot).toMatch(/^v\d+\.\d+$/);
    expect(versionDelBot(leer('wrangler.panel.toml'))).toBe(delBot);
  });
});
