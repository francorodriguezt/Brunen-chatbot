/**
 * Cliente mínimo de Google Sheets para Cloudflare Workers, con cuenta de servicio.
 *
 * Sin librerías: el JWT se firma con RS256 usando WebCrypto, se cambia por un token de acceso
 * (dura 1 hora) y ese token se guarda en memoria para no firmar en cada mensaje (el plan gratis
 * da solo 10 ms de CPU por invocación).
 */

export interface CuentaServicio {
  client_email: string;
  private_key: string;
}

export class ErrorGoogle extends Error {
  constructor(
    mensaje: string,
    readonly status?: number,
  ) {
    super(mensaje);
  }
}

const AMBITO = 'https://www.googleapis.com/auth/spreadsheets';
const URL_TOKEN = 'https://oauth2.googleapis.com/token';
const TIEMPO_MAXIMO_MS = 8000;
const MARGEN_RENOVACION_S = 120;

const codificador = new TextEncoder();

function aBase64Url(datos: Uint8Array): string {
  let texto = '';
  for (const byte of datos) texto += String.fromCharCode(byte);
  return btoa(texto).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function clavePrivada(pem: string): Promise<CryptoKey> {
  const base64 = pem.replace(/-----(BEGIN|END) [A-Z ]+-----/g, '').replace(/\s+/g, '');
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  return crypto.subtle.importKey('pkcs8', bytes, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
}

/** JWT firmado que Google cambia por un token de acceso. */
export async function firmarJwt(cuenta: CuentaServicio, ahoraSegundos: number): Promise<string> {
  const parte = (objeto: object) => aBase64Url(codificador.encode(JSON.stringify(objeto)));
  const cuerpo = `${parte({ alg: 'RS256', typ: 'JWT' })}.${parte({
    iss: cuenta.client_email,
    scope: AMBITO,
    aud: URL_TOKEN,
    iat: ahoraSegundos,
    exp: ahoraSegundos + 3600,
  })}`;
  const firma = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', await clavePrivada(cuenta.private_key), codificador.encode(cuerpo));
  return `${cuerpo}.${aBase64Url(new Uint8Array(firma))}`;
}

interface TokenGuardado {
  valor: string;
  venceSegundos: number;
}
const tokens = new Map<string, TokenGuardado>();
const tokensEnVuelo = new Map<string, Promise<string>>();

/** Solo para pruebas. */
export function olvidarTokens(): void {
  tokens.clear();
  tokensEnVuelo.clear();
}

export class ClienteSheets {
  constructor(
    private readonly cuenta: CuentaServicio,
    private readonly planillaId: string,
  ) {}

  /**
   * Un solo pedido de token a la vez: si varias lecturas llegan juntas con el Worker recién arrancado, no firman
   * cada una su propio JWT (la firma gasta CPU y el plan gratis da 10 ms por mensaje).
   */
  private token(ahoraSegundos: number): Promise<string> {
    const correo = this.cuenta.client_email;
    const guardado = tokens.get(correo);
    if (guardado && guardado.venceSegundos - MARGEN_RENOVACION_S > ahoraSegundos) return Promise.resolve(guardado.valor);
    const enVuelo = tokensEnVuelo.get(correo);
    if (enVuelo) return enVuelo;
    const nuevo = this.pedirToken(ahoraSegundos).finally(() => tokensEnVuelo.delete(correo));
    tokensEnVuelo.set(correo, nuevo);
    return nuevo;
  }

  private async pedirToken(ahoraSegundos: number): Promise<string> {
    const respuesta = await fetch(URL_TOKEN, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: await firmarJwt(this.cuenta, ahoraSegundos),
      }),
      signal: AbortSignal.timeout(TIEMPO_MAXIMO_MS),
    });
    const datos = (await respuesta.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error?: string };
    if (!respuesta.ok || !datos.access_token) {
      throw new ErrorGoogle(`Google no entregó el token: ${respuesta.status} ${datos.error ?? ''}`.trim(), respuesta.status);
    }
    tokens.set(this.cuenta.client_email, { valor: datos.access_token, venceSegundos: ahoraSegundos + (datos.expires_in ?? 3600) });
    return datos.access_token;
  }

  /** Agrega filas al final de una hoja, sin tocar las existentes. */
  async agregarFilas(
    hoja: string,
    filas: ReadonlyArray<ReadonlyArray<string | number>>,
    ahoraSegundos: number = Math.floor(Date.now() / 1000),
  ): Promise<void> {
    if (filas.length === 0) return;
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${this.planillaId}/values/${encodeURIComponent(hoja)}!A1:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`;
    const respuesta = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${await this.token(ahoraSegundos)}`, 'content-type': 'application/json' },
      body: JSON.stringify({ values: filas }),
      signal: AbortSignal.timeout(TIEMPO_MAXIMO_MS),
    });
    if (!respuesta.ok) {
      const detalle = await respuesta.text().catch(() => '');
      throw new ErrorGoogle(`Google Sheets respondió ${respuesta.status}: ${detalle.slice(0, 200)}`, respuesta.status);
    }
  }

  private async pedir(url: string, init: RequestInit, ahoraSegundos: number): Promise<Response> {
    const respuesta = await fetch(url, {
      ...init,
      headers: { Authorization: `Bearer ${await this.token(ahoraSegundos)}`, 'content-type': 'application/json' },
      signal: AbortSignal.timeout(TIEMPO_MAXIMO_MS),
    });
    if (!respuesta.ok) {
      const detalle = await respuesta.text().catch(() => '');
      throw new ErrorGoogle(`Google Sheets respondió ${respuesta.status}: ${detalle.slice(0, 200)}`, respuesta.status);
    }
    return respuesta;
  }

  /** Los nombres de las hojas (pestañas) de la planilla. */
  async titulosDeHojas(ahoraSegundos: number = Math.floor(Date.now() / 1000)): Promise<string[]> {
    const respuesta = await this.pedir(
      `https://sheets.googleapis.com/v4/spreadsheets/${this.planillaId}?fields=sheets.properties.title`,
      { method: 'GET' },
      ahoraSegundos,
    );
    const datos = (await respuesta.json()) as { sheets?: Array<{ properties?: { title?: string } }> };
    return (datos.sheets ?? []).map((hoja) => hoja.properties?.title ?? '').filter(Boolean);
  }

  /** Crea una hoja (pestaña) vacía. Falla si ya existe. */
  async crearHoja(titulo: string, ahoraSegundos: number = Math.floor(Date.now() / 1000), filas?: number): Promise<void> {
    // Una hoja nueva trae 1.000 filas; para una copia que crece se pide más al crearla.
    const properties = filas ? { title: titulo, gridProperties: { rowCount: filas, columnCount: 26 } } : { title: titulo };
    await this.pedir(
      `https://sheets.googleapis.com/v4/spreadsheets/${this.planillaId}:batchUpdate`,
      { method: 'POST', body: JSON.stringify({ requests: [{ addSheet: { properties } }] }) },
      ahoraSegundos,
    );
  }

  /** Deja la hoja con al menos `filas` filas: la crea si no existe y la agranda si quedó chica (D120). */
  async prepararHoja(titulo: string, filas: number, ahoraSegundos: number = Math.floor(Date.now() / 1000)): Promise<void> {
    const respuesta = await this.pedir(
      `https://sheets.googleapis.com/v4/spreadsheets/${this.planillaId}?fields=sheets.properties(sheetId,title,gridProperties.rowCount)`,
      { method: 'GET' },
      ahoraSegundos,
    );
    const datos = (await respuesta.json()) as {
      sheets?: Array<{ properties?: { sheetId?: number; title?: string; gridProperties?: { rowCount?: number } } }>;
    };
    const hoja = (datos.sheets ?? []).find((h) => h.properties?.title === titulo)?.properties;
    if (!hoja) return this.crearHoja(titulo, ahoraSegundos, filas);
    if ((hoja.gridProperties?.rowCount ?? 0) >= filas) return;
    const properties = { sheetId: hoja.sheetId, gridProperties: { rowCount: filas } };
    await this.pedir(
      `https://sheets.googleapis.com/v4/spreadsheets/${this.planillaId}:batchUpdate`,
      {
        method: 'POST',
        body: JSON.stringify({ requests: [{ updateSheetProperties: { properties, fields: 'gridProperties.rowCount' } }] }),
      },
      ahoraSegundos,
    );
  }

  /** Escribe filas desde la celda indicada (por ejemplo "HOJA!A1"), reemplazando lo que hubiera en esas celdas. */
  async escribirRango(
    rango: string,
    filas: ReadonlyArray<ReadonlyArray<string | number>>,
    ahoraSegundos: number = Math.floor(Date.now() / 1000),
  ): Promise<void> {
    await this.pedir(
      `https://sheets.googleapis.com/v4/spreadsheets/${this.planillaId}/values/${encodeURIComponent(rango)}?valueInputOption=RAW`,
      { method: 'PUT', body: JSON.stringify({ values: filas }) },
      ahoraSegundos,
    );
  }

  /** Borra los valores de un rango (no la hoja ni su formato). */
  async limpiarRango(rango: string, ahoraSegundos: number = Math.floor(Date.now() / 1000)): Promise<void> {
    await this.pedir(
      `https://sheets.googleapis.com/v4/spreadsheets/${this.planillaId}/values/${encodeURIComponent(rango)}:clear`,
      { method: 'POST', body: '{}' },
      ahoraSegundos,
    );
  }

  /** Varios rangos en una sola llamada, en el mismo orden. Si falta una hoja, Google rechaza todo el pedido. */
  async leerRangos(rangos: readonly string[], ahoraSegundos: number = Math.floor(Date.now() / 1000)): Promise<string[][][]> {
    const consulta = rangos.map((rango) => `ranges=${encodeURIComponent(rango)}`).join('&');
    const respuesta = await this.pedir(
      `https://sheets.googleapis.com/v4/spreadsheets/${this.planillaId}/values:batchGet?${consulta}`,
      { method: 'GET' },
      ahoraSegundos,
    );
    const datos = (await respuesta.json()) as { valueRanges?: Array<{ values?: string[][] }> };
    return rangos.map((_, i) => datos.valueRanges?.[i]?.values ?? []);
  }

  /** Lee las filas de un rango (por ejemplo "FERIADOS!A2:B"). Las celdas vacías del final se omiten. */
  async leerFilas(rango: string, ahoraSegundos: number = Math.floor(Date.now() / 1000)): Promise<string[][]> {
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${this.planillaId}/values/${encodeURIComponent(rango)}`;
    const respuesta = await fetch(url, {
      headers: { Authorization: `Bearer ${await this.token(ahoraSegundos)}` },
      signal: AbortSignal.timeout(TIEMPO_MAXIMO_MS),
    });
    if (!respuesta.ok) {
      const detalle = await respuesta.text().catch(() => '');
      throw new ErrorGoogle(`Google Sheets respondió ${respuesta.status}: ${detalle.slice(0, 200)}`, respuesta.status);
    }
    return ((await respuesta.json()) as { values?: string[][] }).values ?? [];
  }
}
