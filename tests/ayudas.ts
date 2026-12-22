/**
 * Ayudas compartidas por las pruebas: una clave de Google ficticia, un Google falso por hoja y una
 * base D1 de mentira hecha sobre SQLite real (para probar el SQL de verdad, no una copia).
 */

import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { vi } from 'vitest';
import type { BaseDatos, ResultadoD1 } from '../src/almacen';
import { copiarTanda, type HojasDeRespaldo } from '../src/respaldo';
import { aBase64Url } from '../src/push';

let clave: Promise<string> | undefined;

/** JSON de una cuenta de servicio ficticia con una clave RSA generada al vuelo (nunca una real). */
export function crearClaveJson(): Promise<string> {
  clave ??= (async () => {
    const par = await crypto.subtle.generateKey(
      { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
      true,
      ['sign', 'verify'],
    );
    const base64 = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.exportKey('pkcs8', par.privateKey))));
    const pem = `-----BEGIN PRIVATE KEY-----\n${(base64.match(/.{1,64}/g) ?? []).join('\n')}\n-----END PRIVATE KEY-----\n`;
    return JSON.stringify({ client_email: 'bot@proyecto.iam.gserviceaccount.com', private_key: pem });
  })();
  return clave;
}

export async function entornoGoogle(planillaId = 'PLANILLA1') {
  return { GOOGLE_SERVICE_ACCOUNT_JSON: await crearClaveJson(), GOOGLE_SHEET_ID: planillaId };
}

/**
 * Reemplaza `fetch` por un Google falso: cada hoja devuelve sus filas (o falla con 500).
 * Devuelve la lista de direcciones pedidas, para contar lecturas.
 */
export function stubGoogle(porHoja: Record<string, string[][] | 'falla'>): string[] {
  const llamadas: string[] = [];
  vi.stubGlobal('fetch', async (url: string) => {
    llamadas.push(url);
    if (url.startsWith('https://oauth2.googleapis.com')) {
      return new Response(JSON.stringify({ access_token: 'tk', expires_in: 3600 }), { status: 200 });
    }
    const hoja = decodeURIComponent(url.split('/values/')[1] ?? '').split('!')[0] ?? '';
    const valores = porHoja[hoja];
    if (valores === 'falla') return new Response('caído', { status: 500 });
    return new Response(JSON.stringify({ values: valores ?? [] }), { status: 200 });
  });
  return llamadas;
}

export const lecturasDe = (llamadas: string[], hoja: string): number => llamadas.filter((u) => u.includes(`/values/${hoja}`)).length;

/** Corre las copias nocturnas hasta que no quede ninguna pendiente. Devuelve cuántas filas quedó en cada hoja. */
export async function copiarTodo(db: BaseDatos, destino: HojasDeRespaldo, ahora: number): Promise<Record<string, number>> {
  const filas: Record<string, number> = {};
  for (let vuelta = 0; vuelta < 100; vuelta++) {
    const tanda = await copiarTanda(db, destino, ahora);
    if (!tanda) return filas;
    filas[tanda.hoja] = tanda.filas;
  }
  throw new Error('Las copias nocturnas no terminan');
}

/**
 * Base D1 de prueba sobre SQLite en memoria, con el esquema real de `migrations/`.
 * Imita la interfaz de D1 que usa el código: `prepare().bind().run()`, donde un SELECT devuelve `results`
 * y una escritura devuelve `meta.changes`. Con `antesDe` ("0018"), se aplican solo las migraciones anteriores: así se
 * prueba que el código sigue andando en una base que todavía no tiene la última.
 */
export function crearBaseSqlite(antesDe?: string): BaseDatos & { sql(sentencia: string, ...valores: unknown[]): unknown[] } {
  const db = new DatabaseSync(':memory:');
  const carpeta = fileURLToPath(new URL('../migrations/', import.meta.url));
  for (const archivo of readdirSync(carpeta).sort())
    if (antesDe === undefined || archivo < antesDe) db.exec(readFileSync(carpeta + archivo, 'utf8'));
  // Como D1: un SELECT, o una escritura con RETURNING, devuelve sus filas en `results`.
  const esConsulta = (sql: string) => /^\s*(select|with)\b/i.test(sql) || /\breturning\b/i.test(sql);
  const correr = (sql: string, valores: unknown[]): ResultadoD1 => {
    const sentencia = db.prepare(sql);
    if (esConsulta(sql)) return { results: sentencia.all(...valores) };
    return { meta: { changes: Number(sentencia.run(...valores).changes) } };
  };
  /** Cómo corre cada sentencia sin esperar: un lote las corre seguidas, dentro de una transacción. */
  const directas = new WeakMap<object, () => ResultadoD1>();
  return {
    prepare: (sql) => ({
      bind: (...valores) => {
        const sentencia = { run: async () => correr(sql, valores) };
        directas.set(sentencia, () => correr(sql, valores));
        return sentencia;
      },
    }),
    batch: async (sentencias) => {
      db.exec('BEGIN');
      try {
        const resultados = sentencias.map((s) => (directas.get(s) ?? directas.get(Object.getPrototypeOf(s) as object))?.() ?? {});
        db.exec('COMMIT');
        return resultados;
      } catch (falla) {
        db.exec('ROLLBACK');
        // Así dice D1 que una sentencia estaba mala: el lote entero se deshizo.
        throw new Error(`D1_ERROR: ${falla instanceof Error ? falla.message : falla}: SQLITE_ERROR`, { cause: falla });
      }
    },
    /** Para que una prueba mire el contenido de las tablas. */
    sql: (sentencia, ...valores) => db.prepare(sentencia).all(...valores),
  };
}

// Feriados nacionales de Chile 2026 y 2027, como quedaron cargados en la hoja FERIADOS
// (calendario público; ver D25). Es solo dato de prueba: el código los lee de la hoja.
export const FERIADOS_2026_2027: Set<string> = new Set([
  '2026-01-01',
  '2026-04-03',
  '2026-04-04',
  '2026-05-01',
  '2026-05-21',
  '2026-06-21',
  '2026-06-29',
  '2026-07-16',
  '2026-08-15',
  '2026-09-18',
  '2026-09-19',
  '2026-10-12',
  '2026-10-31',
  '2026-11-01',
  '2026-12-08',
  '2026-12-25',
  '2027-01-01',
  '2027-03-26',
  '2027-03-27',
  '2027-05-01',
  '2027-05-21',
  '2027-06-21',
  '2027-06-28',
  '2027-07-16',
  '2027-08-15',
  '2027-09-17',
  '2027-09-18',
  '2027-09-19',
  '2027-10-11',
  '2027-10-31',
  '2027-11-01',
  '2027-12-08',
  '2027-12-25',
]);

export interface MundoFalso {
  /** Mensajes que el bot mandó por WhatsApp. */
  enviados: Array<{ para: string; texto: string }>;
  /** Lo mismo, tal como se le pidió a Meta: para mirar el formato (botones, a quién va). */
  pedidosAMeta: Array<Record<string, unknown>>;
  /** Filas que se anotaron en la planilla. */
  anotadasEnPlanilla: string[][];
  llamadas: string[];
}

/**
 * Un mundo falso completo para probar el Worker de punta a punta: WhatsApp (Meta), Google (token y hojas) y Groq. Cada uno puede responder bien o fallar con un estado HTTP.
 */
export function stubMundo(
  opciones: {
    hojas?: Record<string, string[][] | 'falla'>;
    whatsapp?: number;
    groq?: unknown;
    /** Meta rechaza los mensajes con botones (por ejemplo, una versión de la API que no los conoce). */
    sinBotones?: boolean;
  } = {},
): MundoFalso {
  const mundo: MundoFalso = { enviados: [], pedidosAMeta: [], anotadasEnPlanilla: [], llamadas: [] };
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    mundo.llamadas.push(url);
    const cuerpo = typeof init?.body === 'string' ? init.body : '';
    if (url.startsWith('https://graph.facebook.com')) {
      const estado = opciones.whatsapp ?? 200;
      // Una consulta (GET), como la que revisa si el token sigue sirviendo, no es un envío.
      if ((init?.method ?? 'GET') === 'GET') {
        return new Response(estado === 200 ? '{"id":"000000000000000"}' : JSON.stringify({ error: { code: estado === 401 ? 190 : 1 } }), {
          status: estado,
        });
      }
      const dato = JSON.parse(cuerpo) as {
        to?: string;
        recipient?: string;
        text?: { body: string };
        interactive?: { body: { text: string } };
      };
      mundo.pedidosAMeta.push(dato);
      if (dato.interactive && opciones.sinBotones) return new Response(JSON.stringify({ error: { code: 131009 } }), { status: 400 });
      if (estado === 200)
        mundo.enviados.push({ para: dato.to ?? dato.recipient ?? '', texto: dato.text?.body ?? dato.interactive?.body.text ?? '' });
      // 401: el token venció (código 190 de Meta); cualquier otro error es una falla común.
      return new Response(estado === 200 ? '{}' : JSON.stringify({ error: { code: estado === 401 ? 190 : 1 } }), { status: estado });
    }
    if (url.startsWith('https://api.groq.com')) {
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify(
                  opciones.groq ?? { intencion: 'desconocido', items: [], envases_a_retirar: null, tipo_pregunta: null },
                ),
              },
            },
          ],
        }),
        { status: 200 },
      );
    }
    if (url.startsWith('https://oauth2.googleapis.com')) {
      return new Response(JSON.stringify({ access_token: 'tk', expires_in: 3600 }), { status: 200 });
    }
    if (url.startsWith('https://sheets.googleapis.com')) {
      if (init?.method === 'POST') {
        mundo.anotadasEnPlanilla.push(...((JSON.parse(cuerpo) as { values?: string[][] }).values ?? []));
        return new Response('{}', { status: 200 });
      }
      const varias = url.includes('/values:batchGet') ? new URL(url).searchParams.getAll('ranges') : null;
      const rangos = varias ?? [decodeURIComponent(url.split('/values/')[1] ?? '')];
      const valores = rangos.map((rango) => opciones.hojas?.[rango.split('!')[0] ?? ''] ?? []);
      if (valores.includes('falla')) return new Response('caído', { status: 500 });
      const cuerpoLeido = varias ? { valueRanges: valores.map((values) => ({ values })) } : { values: valores[0] };
      return new Response(JSON.stringify(cuerpoLeido), { status: 200 });
    }
    return new Response('no esperado', { status: 404 });
  });
  return mundo;
}

/** Un espacio de Workers KV en memoria, con el plazo de cada valor (D132). `fallar` simula KV lleno o caído. */
export function kvFalso(opciones: { fallar?: boolean } = {}) {
  const valores = new Map<string, { valor: ArrayBuffer; mime: string; ttl: number }>();
  return {
    valores,
    async put(clave: string, valor: ArrayBuffer, o: { expirationTtl: number; metadata: { mime: string } }) {
      if (opciones.fallar) throw new Error('KV put failed: 429 Too Many Requests');
      valores.set(clave, { valor, mime: o.metadata.mime, ttl: o.expirationTtl });
    },
    async getWithMetadata(clave: string) {
      const v = valores.get(clave);
      return { value: v?.valor ?? null, metadata: v ? { mime: v.mime } : null };
    },
    async delete(clave: string) {
      valores.delete(clave);
    },
  };
}

/**
 * Claves VAPID de prueba y un teléfono suscrito a los avisos. `variables` va al entorno; `avisos` cuenta lo que llega
 * al teléfono (lo demás que se pida por red pasa al `fetch` que ya había).
 */
export async function telefonoConAvisos(
  db: BaseDatos & { sql(sentencia: string, ...valores: unknown[]): unknown[] },
  { soloUrgentes = false }: { soloUrgentes?: boolean } = {},
) {
  const base64url = (b: ArrayBuffer | Uint8Array) => aBase64Url(b instanceof Uint8Array ? b : new Uint8Array(b));
  const par = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign'])) as CryptoKeyPair;
  const telefono = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
  const variables = {
    VAPID_PUBLIC_KEY: base64url(await crypto.subtle.exportKey('raw', par.publicKey)),
    VAPID_PRIVATE_KEY: (await crypto.subtle.exportKey('jwk', par.privateKey)).d as string,
    VAPID_SUBJECT: 'mailto:avisos@brunen.test',
  };
  db.sql(
    "INSERT INTO suscripciones_push (endpoint, p256dh, auth, correo, creado_en) VALUES ('https://web.push.apple.com/tel', ?1, ?2, 'ana@brunen.test', 1)",
    base64url(await crypto.subtle.exportKey('raw', telefono.publicKey)),
    base64url(crypto.getRandomValues(new Uint8Array(16))),
  );
  if (soloUrgentes) db.sql('UPDATE suscripciones_push SET todos_los_avisos = 0');
  const avisos: Uint8Array[] = [];
  const escuchar = () => {
    const base = globalThis.fetch;
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (!String(url).startsWith('https://web.push.apple.com')) return base(url, init);
      avisos.push(init?.body as Uint8Array);
      return new Response(null, { status: 201 });
    });
  };
  return { variables, avisos, escuchar };
}

/**
 * Un teléfono que recibe solo los avisos urgentes (reclamos y fallas), lo que antes iba a Telegram (D187). Se llama después
 * de `stubMundo` y de armar el entorno. Lo que llega va cifrado: el contenido se mira en la tabla de avisos.
 */
export async function avisosUrgentesAlTelefono(env: {
  DB: BaseDatos & { sql(sentencia: string, ...valores: unknown[]): unknown[] };
}): Promise<Uint8Array[]> {
  const telefono = await telefonoConAvisos(env.DB, { soloUrgentes: true });
  Object.assign(env, telefono.variables);
  telefono.escuchar();
  return telefono.avisos;
}
