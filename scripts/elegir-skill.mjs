/**
 * Recordatorio de skills (D147): con cada mensaje de Franco, le sugiere a Claude qué skills instaladas calzan con lo que
 * pide. Lo corre el hook UserPromptSubmit de `.claude/settings.local.json`; lo que imprime llega al contexto de Claude.
 *
 * Existe porque la regla escrita en CLAUDE.md no bastó: con casi 500 skills, Claude ve la mayoría solo por su nombre.
 * Es una sugerencia, no una orden. El mensaje no se guarda, no se repite y no sale del computador.
 */

import { pathToFileURL } from 'node:url';

const MAXIMO = 3;

/** Situación → skills, de lo más específico a lo más general. Las expresiones van sin tildes y en minúsculas. */
const SITUACIONES = [
  ['entrenamiento', /\b(gym|mma|lo de hoy|rpe)\b/, ['coach-lo-de-hoy:coach-lo-de-hoy']],
  [
    'estudio',
    /\b(universidad|ensayo|tesis|paper|bibliografi\w*)\b/,
    ['ecc:article-writing', 'ecc:scientific-thinking-literature-review', 'anthropic-skills:docs'],
  ],
  [
    'algo falla',
    /\b(error(es)?|fall(a|o|as|os|an|aron|ando)|arregl\w*|bug|problemas?|se cayo|no (funciona|responde|anda|carga|abre))\b/,
    ['superpowers:systematic-debugging', 'superpowers:test-driven-development', 'engineering:incident-response'],
  ],
  [
    'el bot entiende mal',
    /\b(no (entend|entiend)\w*|(interpret|entend|entiend)\w* mal)/,
    ['ecc:regex-vs-llm-structured-text', 'superpowers:test-driven-development'],
  ],
  ['publicar', /\b(public(a|ar)(l[oa]s?)?|despl(ieg|eg)\w*|deploy)\b/, ['engineering:deploy-checklist', 'ecc:canary-watch']],
  [
    'seguridad',
    /\b(segur(o|a|idad)|vulnerab\w*|hacke\w*|contrasenas?|tokens?|secretos?|privacidad)\b/,
    ['security-review', 'ecc:security-review'],
  ],
  [
    'rendimiento o Cloudflare',
    /\b(lent(o|a)|rendimiento|cpu|cloudflare|workers?|wrangler)\b/,
    ['cloudflare:workers-profiling', 'cloudflare:workers-best-practices', 'cloudflare:wrangler'],
  ],
  ['base de datos', /\b(base de datos|d1|sql|migracion(es)?|indices?)\b/, ['ecc:database-migrations', 'ecc:change-impact']],
  [
    'documento',
    /\b(excel|word|pdf|powerpoint|presentacion|diapositivas?|informe|documento)\b/,
    ['anthropic-skills:docs', 'anthropic-skills:xlsx', 'anthropic-skills:docx', 'anthropic-skills:pdf', 'anthropic-skills:pptx'],
  ],
  ['gráfico', /\b(graficos?|tablero|dashboard)\b/, ['dataviz']],
  [
    'panel o diseño',
    /\b(panel|pantallas?|diseno|interfaz|boton(es)?)\b/,
    ['impeccable:impeccable', 'ecc:click-path-audit', 'ecc:accessibility'],
  ],
  ['investigar', /\b(investiga\w*|averigua\w*|busca en (internet|la web))\b/, ['anthropic-skills:deep-research']],
  ['decidir', /\b(que conviene|cual es mejor|que opinas)\b/, ['ecc:council']],
  ['GitHub', /\b(github|pull request|pr|merge)\b/, ['code-review', 'superpowers:finishing-a-development-branch']],
  ['skills o configuración de Claude', /\b(skills?|plugins?|hooks?)\b/, ['update-config', 'anthropic-skills:skill-creator']],
  ['revisar o mejorar', /\b(revis\w*|audit\w*|mejora\w*)\b/, ['code-review', 'ecc:production-audit', 'simplify']],
  [
    'función nueva',
    /\b(agreg\w*|crea(r|me|l[oa]s?)?|constru\w*|implement\w*|nuev[oa]s?)\b/,
    ['superpowers:brainstorming', 'superpowers:test-driven-development'],
  ],
  ['planificar', /\b(plan|planifica\w*)\b/, ['superpowers:writing-plans']],
];

const normalizar = (texto) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Las situaciones que calzan con el mensaje (tres como máximo) y sus skills. */
export function sugerir(texto) {
  const limpio = normalizar(texto);
  return SITUACIONES.filter(([, expresion]) => expresion.test(limpio))
    .slice(0, MAXIMO)
    .map(([situacion, , skills]) => ({ situacion, skills }));
}

/** El aviso para Claude. Vacío si no hay un pedido de Franco (un comando "/" o un evento automático). */
export function recordatorio(texto) {
  const pedido = typeof texto === 'string' ? texto.trim() : '';
  if (!pedido || pedido.startsWith('/') || /^<(?!pasted_content)/.test(pedido)) return '';
  return [
    'Skills (D147): elige la que mejor calce con esta tarea y llámala con Skill antes de actuar; ninguna si no aporta.',
    ...sugerir(pedido).map((s) => `- ${s.situacion}: ${s.skills.join(', ')}`),
    '- por acción: código → superpowers:test-driven-development; publicar → engineering:deploy-checklist; antes de decir "listo" → superpowers:verification-before-completion',
    '- si nada calza: ListSkills con una o dos palabras clave en inglés. Al cerrar, di en una línea cuál usaste.',
  ].join('\n');
}

async function principal() {
  let entrada = '';
  for await (const trozo of process.stdin) entrada += trozo;
  const aviso = recordatorio(JSON.parse(entrada).prompt);
  if (aviso) console.log(aviso);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // Un recordatorio nunca debe frenar un mensaje de Franco: si algo falla, no dice nada.
  principal().catch(() => {});
}
