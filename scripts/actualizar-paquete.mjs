/**
 * Arma (y después actualiza) la carpeta "Brunen-paquete" en el computador de Franco: una copia ordenada de los documentos
 * del proyecto, para tenerlos a mano, subirlos al Proyecto de Claude o mandarlos a alguien.
 *
 * Uso: npm run paquete                      (carpeta por defecto: Documentos\Brunen-paquete)
 *      npm run paquete -- --destino D:\otra\carpeta
 *
 * Solo copia documentos que ya están en el repositorio público, más la guía del dueño (que vive solo en este computador
 * porque lleva un correo de ingreso). Nunca copia secretos, `datos/`, `datos-anonimos/`, chats ni Excel. Se puede correr
 * las veces que se quiera: copia lo que cambió, retira lo que ya no va y vuelve a escribir el LEEME.
 */

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** Las carpetas del paquete y, de cada una, sus archivos (ruta desde la raíz del repositorio y para qué sirve). */
export const SECCIONES = [
  {
    carpeta: '1-Estado-y-pendientes',
    descripcion: 'Dónde vamos y qué falta. Empieza por aquí.',
    archivos: [
      ['docs/PROXIMA_SESION.md', 'Por dónde seguir en la próxima sesión'],
      ['docs/TODO_LO_PENDIENTE.md', 'La lista completa de lo pendiente, con quién hace cada cosa'],
      ['docs/DIVISION_TRABAJO.md', 'Qué le toca al Proyecto y qué a este computador, con los mensajes para pegar'],
      ['docs/PENDIENTES.md', 'Historial de pendientes y de lo publicado'],
      ['docs/ETAPAS.md', 'El plan por etapas'],
      ['docs/PRUEBAS.md', 'Cómo probar el bot, el panel y un día de reparto'],
    ],
  },
  {
    carpeta: '2-Negocio-y-decisiones',
    descripcion: 'Qué hace el negocio y por qué el sistema funciona como funciona.',
    archivos: [
      ['docs/conocimiento_brunen.md', 'La fuente de verdad del negocio: precios, horarios, reglas del bot'],
      ['docs/DECISIONES.md', 'Cada decisión y su porqué (D1 en adelante)'],
      ['docs/LO_QUE_DICEN_LOS_CHATS.md', 'Lo que muestran los chats reales y las 7 preguntas abiertas'],
      ['docs/PREGUNTAS_ABIERTAS.md', 'Preguntas que esperan respuesta del dueño o la operadora'],
      ['docs/CONVERSACIONES.md', 'Ejemplos de cómo conversa el bot'],
      ['docs/RESPUESTAS_2026-11-27.md', 'Las respuestas de Franco del 2026-11-27'],
    ],
  },
  {
    carpeta: '3-Meta-cuentas-y-privacidad',
    descripcion: 'Número de WhatsApp, cuentas y datos personales.',
    archivos: [
      ['docs/NUMERO_NUEVO.md', 'El número del bot: los dos caminos y los pasos'],
      ['docs/TECH_PROVIDER.md', 'Pasos para conectar el número de Brunen'],
      ['docs/VERIFICACION_META.md', 'Verificación de la empresa en Meta'],
      ['docs/CUENTAS.md', 'Qué cuentas hay y a nombre de quién'],
      ['docs/PASOS_FRANCO.md', 'Pasos que hace Franco'],
      ['docs/AVISO_PRIVACIDAD.md', 'Borrador del aviso de privacidad'],
      ['docs/REGISTRO_TRATAMIENTOS.md', 'Registro de tratamientos de datos personales'],
    ],
  },
  {
    carpeta: '4-Panel-y-operacion',
    descripcion: 'Usar y mantener el sistema.',
    archivos: [
      ['docs/GUIA_PANEL.md', 'Guía del panel para la operadora y el dueño'],
      ['docs/PUBLICAR.md', 'Cómo publicar cambios'],
      ['docs/RESPALDO.md', 'Respaldos y cómo restaurar'],
      ['docs/INCIDENTES.md', 'Qué hacer cuando algo falla'],
      ['docs/PLAN_B.md', 'Plan B si el bot o el panel caen'],
      ['docs/DESARROLLO.md', 'Cómo trabajar en el código'],
      ['docs/COMANDOS_Y_HERRAMIENTAS.md', 'Qué hace cada comando "/" y cuándo uso cada skill y plugin'],
      ['docs/COMANDOS_CATALOGO.md', 'Lista completa de comandos, skills y plugins instalados (generada)'],
    ],
  },
  {
    carpeta: '5-Para-el-dueno',
    descripcion: 'Lo que se le manda al dueño. Solo vive en este computador.',
    archivos: [
      ['docs/instructivo/Guia_panel_Brunen.pdf', 'Guía del panel en PDF (lleva un correo de ingreso: no la subas a un lugar público)'],
    ],
  },
  {
    carpeta: '',
    descripcion: 'Las reglas del proyecto.',
    archivos: [
      ['CLAUDE.md', 'Instrucciones del proyecto para Claude'],
      ['README.md', 'Presentación del repositorio'],
    ],
  },
];

const MARCA = 'LEEME.md';

function mismoContenido(a, b) {
  return existsSync(b) && readFileSync(a).equals(readFileSync(b));
}

/** Los archivos y carpetas que el paquete maneja (todo lo demás que haya en la carpeta no se toca). */
function carpetasDelPaquete() {
  return SECCIONES.filter((s) => s.carpeta !== '').map((s) => s.carpeta);
}

/**
 * Copia los documentos a `destino`, retira los que ya no van y escribe el LEEME. Devuelve qué hizo.
 * Se niega a escribir en una carpeta que ya tiene otras cosas y no es un paquete (no trae LEEME.md).
 */
export function armarPaquete({ raiz, destino, ahora = new Date() }) {
  if (existsSync(destino) && readdirSync(destino).length > 0 && !existsSync(join(destino, MARCA))) {
    throw new Error(`"${destino}" ya tiene archivos y no es un paquete de Brunen (falta ${MARCA}). Elige otra carpeta con --destino.`);
  }
  mkdirSync(destino, { recursive: true });

  const nuevos = [];
  const cambiados = [];
  const iguales = [];
  const faltantes = [];
  const esperados = new Set();

  for (const seccion of SECCIONES) {
    for (const [origenRelativo] of seccion.archivos) {
      const origen = join(raiz, origenRelativo);
      const nombre = origenRelativo.split('/').pop();
      const relativo = seccion.carpeta ? join(seccion.carpeta, nombre) : nombre;
      esperados.add(relativo);
      if (!existsSync(origen)) {
        faltantes.push(origenRelativo);
        continue;
      }
      const copia = join(destino, relativo);
      if (mismoContenido(origen, copia)) {
        iguales.push(relativo);
        continue;
      }
      const existia = existsSync(copia);
      mkdirSync(dirname(copia), { recursive: true });
      copyFileSync(origen, copia);
      (existia ? cambiados : nuevos).push(relativo);
    }
  }

  // Lo que quedó de una versión anterior del paquete y ya no va (solo dentro de sus carpetas numeradas).
  const retirados = [];
  for (const carpeta of carpetasDelPaquete()) {
    const ruta = join(destino, carpeta);
    if (!existsSync(ruta)) continue;
    for (const nombre of readdirSync(ruta)) {
      const relativo = join(carpeta, nombre);
      if (esperados.has(relativo)) continue;
      rmSync(join(destino, relativo), { recursive: true, force: true });
      retirados.push(relativo);
    }
    if (readdirSync(ruta).length === 0) rmSync(ruta, { recursive: true, force: true });
  }

  writeFileSync(join(destino, MARCA), escribirLeeme({ ahora, faltantes }), 'utf8');
  writeFileSync(join(destino, 'Actualizar paquete.bat'), escribirActualizador(raiz), 'utf8');
  return { nuevos, cambiados, iguales, retirados, faltantes };
}

function fechaLegible(ahora) {
  return new Intl.DateTimeFormat('es-CL', { dateStyle: 'long', timeStyle: 'short', timeZone: 'America/Santiago' }).format(ahora);
}

function escribirLeeme({ ahora, faltantes }) {
  const lineas = [
    '# Paquete del proyecto Brunen',
    '',
    `Armado el ${fechaLegible(ahora)} desde el repositorio. **Para ponerlo al día: doble clic en "Actualizar paquete.bat"** (o \`npm run paquete\` dentro del repositorio). Hazlo cada vez que avance el proyecto o antes de subir archivos al Proyecto.`,
    '',
    '**Empieza por** `1-Estado-y-pendientes/PROXIMA_SESION.md` y `TODO_LO_PENDIENTE.md`.',
    '',
  ];
  for (const seccion of SECCIONES) {
    lineas.push(`## ${seccion.carpeta || 'En esta carpeta'}`, '', seccion.descripcion, '');
    for (const [origen, para] of seccion.archivos) {
      if (faltantes.includes(origen)) continue;
      lineas.push(`- \`${origen.split('/').pop()}\`: ${para}`);
    }
    lineas.push('');
  }
  if (faltantes.length > 0) {
    lineas.push(
      '## No se pudieron copiar',
      '',
      'No estaban en el repositorio al armar el paquete:',
      '',
      ...faltantes.map((f) => `- \`${f}\``),
      '',
    );
  }
  lineas.push(
    '## Lo que NO está aquí, a propósito',
    '',
    '- Secretos, claves y contraseñas (viven en `.dev.vars` y en Cloudflare).',
    '- Datos reales de clientes: `datos/`, `datos-anonimos/`, los Excel y los chats exportados.',
    '- El código. Está en el repositorio: https://github.com/francorodriguezt/Brunen-chatbot',
    '',
  );
  return lineas.join('\n');
}

/** El archivo que se abre con doble clic: va al repositorio, corre el comando y deja la ventana abierta. */
function escribirActualizador(raiz) {
  return ['@echo off', `cd /d "${raiz}"`, 'call npm.cmd run paquete', 'echo.', 'pause', ''].join('\r\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const posicion = process.argv.indexOf('--destino');
  const destino =
    posicion > 0 && process.argv[posicion + 1] ? resolve(process.argv[posicion + 1]) : join(homedir(), 'Documents', 'Brunen-paquete');
  try {
    const r = armarPaquete({ raiz, destino });
    console.log(`Paquete en: ${destino}`);
    console.log(
      `  Nuevos: ${r.nuevos.length} · Cambiados: ${r.cambiados.length} · Sin cambios: ${r.iguales.length} · Retirados: ${r.retirados.length}`,
    );
    for (const f of r.nuevos) console.log(`  + ${f}`);
    for (const f of r.cambiados) console.log(`  ~ ${f}`);
    for (const f of r.retirados) console.log(`  - ${f}`);
    for (const f of r.faltantes) console.log(`  ! No estaba en el repositorio: ${f}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
