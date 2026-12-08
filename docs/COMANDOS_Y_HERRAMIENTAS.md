# Comandos "/" y herramientas de Claude: qué hace cada uno y cuándo los uso

Revisado el 2026-12-07 y ampliado el 2026-12-08 (D147) a pedido de Franco. Cubre los 127 comandos integrados que salen al escribir `/`, las skills y comandos de los plugins instalados, las skills locales y lo que cae en "Otros". La lista completa nombre por nombre está en [COMANDOS_CATALOGO.md](COMANDOS_CATALOGO.md) (se genera, no se edita a mano). Fuente de los comandos integrados: página "Commands" de la documentación oficial de Claude Code (code.claude.com/docs/en/commands, leída el 2026-12-07). Lo de los plugins sale de leer los archivos instalados en este computador.

## 1. Cómo funciona el "/"

Al escribir `/` al comienzo de un mensaje aparecen tres clases de entradas:

| Clase | Qué es | Quién puede lanzarla |
|---|---|---|
| **Integrados** | Comandos programados en la propia CLI (`/clear`, `/compact`, `/model`…). | Solo Franco, escribiéndolos. Yo no puedo ejecutarlos; cuando hay una herramienta equivalente, la uso (tabla de la sección 3). |
| **Skills y comandos de plugins** | Archivos `SKILL.md` o `commands/*.md` con instrucciones. Algunos "integrados" de la documentación también son skills (`/code-review`, `/simplify`, `/loop`…). | Franco escribiéndolos, **o yo** con la herramienta `Skill`, según lo que pida la tarea. |
| **De la app** | Skills de la app de escritorio (`anthropic-skills`), de los plugins de la organización y las locales. | Igual que la fila anterior. |

Reglas útiles: un comando solo se reconoce al **comienzo** del mensaje; se pueden encadenar hasta seis skills; `/skills` lista las disponibles, `/reload-skills` y `/reload-plugins` recargan lo que cambió en disco.

**Qué significa "agregar a mis capacidades".** No puedo darme herramientas que la sesión no trae. Lo que sí hace diferencia, y lo dejé guardado: (1) esta guía, con la regla de cuándo uso cada herramienta; (2) un apartado en `CLAUDE.md`, que leo al empezar cada sesión; (3) una memoria con la misma regla; (4) desde D147, un recordatorio automático: con cada mensaje de Franco, `scripts/elegir-skill.mjs` me sugiere las skills que calzan. Se agregó porque la regla escrita sola no bastó: entre el 1 y el 8 de diciembre no usé ninguna.

## 2. Regla de trabajo: cuándo uso cada una (Brunen)

Las instrucciones de Franco y de `CLAUDE.md` mandan sobre cualquier skill. Si una skill pide algo que choca (por ejemplo, hacer muchas preguntas antes de actuar o escribir en `docs/adr/`), gana el proyecto: plan corto y decisiones en `docs/DECISIONES.md`.

| Situación | Herramienta |
|---|---|
| Función o fase nueva sin diseño claro | `superpowers:brainstorming` (en versión corta, con Franco), luego `superpowers:writing-plans` |
| Bug, prueba que falla, algo raro en producción | `superpowers:systematic-debugging` (y `engineering:debug` si hay que ordenar la investigación) |
| Lógica de precios, fechas, intérprete, cualquier función de cálculo | `superpowers:test-driven-development`: la prueba primero (`CLAUDE.md` exige casos del documento de conocimiento) |
| Antes de decir "listo", "arreglado" o "pasa" | `superpowers:verification-before-completion`: correr `npm run check` en ese mismo mensaje |
| Un mensaje que el bot entiende mal | `ecc:regex-vs-llm-structured-text` (¿regla o LLM?) y la prueba primero |
| Antes de un commit | `/simplify` y `/code-review` (nivel por defecto; `max` y `ultra` solo si Franco los pide) |
| Webhook, endpoints, panel, secretos, entradas del usuario | `/security-review` y `ecc:security-review` (lista de comprobación) |
| Código de un Worker | `cloudflare:workers-best-practices`; `cloudflare:wrangler` para comandos; `cloudflare:workers-profiling` para el CPU (límite de 10 ms) |
| Verificar un límite, precio o requisito de Cloudflare | MCP de Cloudflare `docs`/`search`; registrar la fuente en `docs/DECISIONES.md` |
| Migraciones de D1 | `ecc:database-migrations` (patrones reversibles), `ecc:change-impact` (qué más se toca) y `EXPLAIN QUERY PLAN` antes de agregar un índice |
| Antes de publicar | `engineering:deploy-checklist` como lista; publicar solo con el permiso de Franco |
| Después de publicar | `npm run comprobar` y `ecc:canary-watch`; si algo se cae, `engineering:incident-response` |
| Auditoría o "busca mejoras en todo" | `ecc:production-audit`, `ecc:error-handling`, `ecc:test-coverage` y `ecc:refactor-clean`, según lo que se busque |
| Pantallas del panel o la app del repartidor | `impeccable` / `frontend-design`, `ecc:click-path-audit` (qué hace cada botón), `ecc:accessibility` (`ecc:frontend-a11y` es para React); probar en el navegador del app con `preview_start` |
| Confirmar que un cambio funciona en la app real | `/run` y `/verify` (o el navegador del app) |
| Investigar un dato externo (Meta, Groq, límites) | `anthropic-skills:deep-research` o `firecrawl_search`; nunca con datos de clientes en la consulta |
| Documentos para compartir | `anthropic-skills:docs` por defecto; `xlsx`, `docx`, `pdf`, `pptx` si Franco nombra el formato; sin datos reales de clientes |
| Gráficos o tableros | `dataviz` |
| Permisos, variables de entorno, hooks | `update-config`; `fewer-permission-prompts` para la lista de permitidos |
| Archivo enorme (logs, diffs) | `headroom:peek`. **Nunca sobre `datos/` ni `datos-anonimos/`** (D96, D47) |
| Contexto largo | `/autocompact` ya está en automático; `ecc:strategic-compact` para decidir cuándo pedir `/compact` |
| Decisión ambigua con varias salidas | `ecc:council` (cuatro voces) y después recomiendo una opción a Franco |
| Antes de escribir una utilidad nueva | `ecc:search-first`: buscar primero en el repositorio y en npm |
| Revisar un PR o un issue de GitHub | `/code-review <n>` o `ecc:issue-review`, con `gh` (el MCP de GitHub no sirve) |
| Universidad, textos largos, bibliografía | `ecc:article-writing`, `ecc:scientific-thinking-literature-review`, `anthropic-skills:docs` |
| Gym o MMA ("lo de hoy") | `coach-lo-de-hoy` |
| Nada de lo anterior calza | `ListSkills` con una o dos palabras en inglés: busca en todas, con su descripción |
| Código de otro lenguaje o framework (Django, Rails, Kotlin…) | En Brunen no; sí, si la tarea es de ese lenguaje |

## 3. Comandos integrados (127)

Columna "Yo": **Skill** = puedo llamarla porque está en mi lista de esta sesión; **Equivalente** = no ejecuto el comando pero tengo una herramienta que hace lo mismo (solo cuando Franco lo pide); **Franco** = solo él, escribiéndolo.

### A. Sesión y contexto
| Comando | Qué hace | Yo |
|---|---|---|
| `/clear [nombre]` | Empieza una conversación nueva con el contexto vacío | Franco |
| `/compact [instrucciones]` | Libera contexto resumiendo la conversación | Franco (se hace solo con `/autocompact`) |
| `/context [all]` | Muestra el uso del contexto en una grilla de colores | Franco |
| `/autocompact [auto\|tokens]` | Define cuánto se llena el contexto antes de resumir solo; hoy "auto, cerca de 400k" en modelos de 1 M | Franco |
| `/resume` | Retoma una conversación por id o nombre | Franco |
| `/fork` | Copia la conversación en una sesión de fondo y sigue acá | Equivalente: `start_session` |
| `/branch [nombre]` | Bifurca la conversación en este punto para probar otro camino | Franco |
| `/rewind` | Vuelve la conversación y/o el código a un punto anterior | Franco |
| `/rename` | Pone nombre a la sesión | Equivalente: `set_session_title` |
| `/recap` | Resumen de una línea de la sesión | Franco |
| `/btw [pregunta]` | Pregunta aparte sin agregarla a la conversación | Franco |
| `/copy [N]` | Copia la última respuesta al portapapeles | Franco |
| `/export` | Exporta la conversación como texto | Equivalente: `export_transcript` |
| `/cd <ruta>` | Mueve la sesión a otra carpeta de trabajo | Equivalente: `change_directory` (con permiso) |
| `/add-dir <ruta>` | Agrega una carpeta a la que se puede acceder | Equivalente: `request_directory` |
| `/exit` | Sale de la CLI | Franco |
| `/restart` | Reinicia Claude Code y retoma la sesión (aplica una actualización) | Franco |
| `/focus` | Vista que muestra solo tu último mensaje, un resumen de herramientas y la respuesta final | Franco |
| `/diff` | Revisa los cambios del árbol de trabajo | Equivalente: `git diff` |
| `/goal` | Fija una meta: sigo trabajando entre turnos hasta cumplirla | Franco |
| `/plan` | Entra al modo plan | Equivalente: `EnterPlanMode` |
| `/effort` | Nivel de esfuerzo (low a max, auto) | Equivalente: `set_session_effort` |
| `/fast` | Activa o apaga el modo rápido | Equivalente: `set_session_fast_mode` |
| `/advisor [modelo\|off]` | Consulta a un segundo modelo en momentos clave | Franco |
| `/model` | Cambia el modelo y lo guarda como predeterminado | Equivalente: `set_session_model` |
| `/output-style` | Cambia el estilo de salida (por ejemplo "concise") | Equivalente: `set_session_output_style` |

### B. Memoria, ajustes y permisos
| Comando | Qué hace | Yo |
|---|---|---|
| `/init` | Genera una guía `CLAUDE.md` del proyecto | Skill (ya existe una; no la regenero) |
| `/memory` | Edita los `CLAUDE.md`, activa o apaga la memoria automática y muestra sus entradas | Franco (yo escribo mi memoria con `Write`) |
| `/config [clave=valor]` | Abre los ajustes | Equivalente: `ccd_settings` (solo lo que Franco pida) |
| `/status` | Ajustes en la pestaña de estado: versión, modelo, cuenta, conexión | Franco |
| `/permissions` | Reglas de permitir, preguntar y denegar por herramienta | Franco (en la app solo abre el selector de modo) |
| `/fewer-permission-prompts` | Revisa mis transcripciones y propone una lista de permitidos de lectura | Skill |
| `/update-config` | Edita `settings.json` (permisos, variables, hooks) | Skill |
| `/sandbox` | Activa el modo aislado donde existe | Franco |
| `/hooks` | Ver la configuración de hooks | Franco (en la app, no está disponible el diálogo) |
| `/keybindings` | Abre el archivo de atajos | Skill (`keybindings-help`) |
| `/statusline` | Configura la línea de estado | Franco |
| `/theme`, `/color`, `/tui`, `/scroll-speed`, `/terminal-setup`, `/voice` | Apariencia y entrada de la terminal: tema, color de la barra, renderizador, velocidad de scroll, Shift+Enter, dictado | Franco |
| `/privacy-settings` | Ver o cambiar los ajustes de privacidad | Franco |
| `/auto-mode-setup` | Propone entradas de `autoMode.environment` desde el proyecto y las guarda en tu configuración | Franco |
| `/access` | Lista de solo lectura de los programas de verificación de la cuenta | Franco |
| `/doctor` | Revisión del equipo: instalación, ajustes, extensiones y `CLAUDE.md` | Franco |
| `/skill-doctor` | Cuánto contexto cuesta cada skill y cuánto se usa | Franco |
| `/debug [descripción]` | Activa el registro de depuración de la sesión y lo lee | Franco |
| `/heapdump` | Escribe una foto de la memoria de JavaScript en el escritorio | Franco |

### C. Revisión, calidad y entrega
| Comando | Qué hace | Yo |
|---|---|---|
| `/code-review [nivel] [--fix] [--comment] [PR\|rama\|ruta]` | Revisa el diff buscando errores; `--fix` aplica, `--comment` publica comentarios en el PR; `ultra` corre en la nube y se factura | Skill (`max` y `ultra`: solo si Franco los pide; `ultra` solo lo lanza él) |
| `/review`, `/ship:review` | Alias de `/code-review` | Skill |
| `/security-review` | Busca vulnerabilidades en los cambios de la rama | Skill |
| `/simplify` | Limpia lo cambiado (reuso, simplificación, eficiencia) y lo aplica | Skill |
| `/verify` | Confirma un cambio construyendo y corriendo la app | Franco; para esto uso `/run` o el navegador del app |
| `/run`, `/run-skill-generator` | Lanza la app para verla funcionar; el segundo escribe la receta para el proyecto | `/run` es Skill |
| `/ship` | Commit, push, PR si falta y revisión | **Solo Franco**, escribiéndolo |
| `/steward` | Vigila el PR abierto y arregla CI, conflictos y comentarios | **Solo Franco** |
| `/autofix-pr` | Sesión en la nube que vigila el PR y empuja arreglos | Franco |
| `/ultrareview` | Revisión profunda multiagente en la nube (alias antiguo de `/code-review ultra`) | **Solo Franco** (se factura) |
| `/batch <instrucción>` | Orquesta cambios grandes en paralelo | Franco |
| `/install-github-app`, `/web-setup` | Instalan la app de GitHub y conectan la cuenta para sesiones en la nube | Franco |

### D. Paralelo, fondo y automatización
| Comando | Qué hace | Yo |
|---|---|---|
| `/loop [intervalo] [prompt]` | Repite un prompt mientras la sesión sigue abierta | Skill (pido permiso antes de dejar algo recurrente) |
| `/schedule` | Tareas programadas en la nube | Skill (con permiso de Franco) |
| `/background`, `/subtask`, `/stop` | Pasan la sesión o una tarea a segundo plano y la detienen | Equivalentes: `Agent` y `start_session` |
| `/tasks`, `/list-agents`, `/agents` | Ver trabajo de fondo, listar agentes a los que puedo escribir, recordatorio para crear subagentes | Equivalente: `ListAgents` |
| `/workflows`, `/deep-research` | Vista de flujos de trabajo; investigación con fuentes citadas | `anthropic-skills:deep-research` |
| `/remote-control`, `/remote-env`, `/teleport`, `/desktop`, `/mobile` | Continuar la sesión desde otro lugar, entorno en la nube y app móvil | Equivalente: `set_remote_control` (con permiso) |

### E. Extensiones
| Comando | Qué hace | Yo |
|---|---|---|
| `/plugin` | Instalar, activar, desactivar plugins | Franco |
| `/reload-plugins`, `/reload-skills` | Recargan plugins o skills sin reiniciar | Franco |
| `/skills` | Lista las skills disponibles | Franco (yo veo la lista en mi contexto) |
| `/mcp` | Conexiones MCP y su autorización | Franco (yo solo reviso el estado con `session_connectors_status`) |
| `/ide`, `/chrome`, `/claude-in-chrome` | Integración con el editor y con Claude in Chrome | Franco; Chrome solo si él lo pide |
| `/import` | Trae la configuración de Codex, Gemini CLI o Cursor | Franco |
| `/claude-api` | Referencia de la API y SDK de Claude | Skill |
| `/claude-approvals` | Edita o explica una política de Claude Approvals | Skill |
| `/plugin-authoring`, `/workflow-authoring` | Referencias para escribir un mod o un script de flujo | Skill (`plugin-authoring`) |

### F. Artefactos y diseño
| Comando | Qué hace | Yo |
|---|---|---|
| `/artifacts`, `/artifact-capabilities`, `/artifact-diagramming` | Lista artefactos; capacidades y guía de diagramas para páginas | Uso las herramientas `claude-artifacts` (guía antes de publicar) |
| `/dataviz` | Guía de gráficos, tableros y paletas | Skill |
| `/design`, `/design-login`, `/design-sync` | Maquetas en un lienzo y sincronizar el sistema de diseño de React | Franco |
| `/slides`, `/whiteboard`, `/motion` | Presentación, pizarra o animación como artefacto | Franco |

### G. Cuenta, uso y ayuda
| Comando | Qué hace |
|---|---|
| `/login`, `/logout` | Entrar o salir de la cuenta de Anthropic |
| `/usage` (alias `/cost`, `/stats`) | Costo de la sesión, límites del plan y estadísticas |
| `/usage-credits`, `/rate-limit-options`, `/upgrade` | Créditos de uso, opciones al llegar al límite, subir de plan |
| `/help`, `/release-notes`, `/feedback`, `/bug` | Ayuda, historial de cambios, comentarios y reporte de errores |
| `/insights`, `/team-onboarding`, `/powerup` | Informe de tus sesiones, guía de incorporación de equipo, lecciones interactivas |
| `/install-slack-app`, `/setup-bedrock`, `/setup-vertex` | Slack y proveedores en la nube (no se usan en este proyecto) |
| `/passes`, `/stickers`, `/radio` | Pases gratis, stickers y radio lo-fi |

Los de esta tabla los escribe Franco; no tengo nada que hacer con ellos salvo explicarlos.

### H. Removidos
`/pr-comments` (v2.1.91: pídeme los comentarios del PR directamente), `/ultraplan` (usar el modo plan) y `/vim` (v2.1.92: `/config`, "Editor mode").

## 4. Plugins instalados

Los nombres completos están en [COMANDOS_CATALOGO.md](COMANDOS_CATALOGO.md). Resumen por familia y cuándo sirve:

| Plugin | Qué trae | Uso en Brunen |
|---|---|---|
| **superpowers** (15) | Método de trabajo: brainstorming, planes, TDD, depuración, verificación, revisión, worktrees, agentes en paralelo | Núcleo. Es la base de la sección 2 |
| **cloudflare** (22 + MCP) | Wrangler, Workers, D1, Durable Objects, Access (`cloudflare-one`), rendimiento, Turnstile | Núcleo: es el stack. `execute` cambia recursos reales: se trata como un despliegue y pide permiso |
| **engineering** (10) | Arquitectura, revisión, depuración, lista de despliegue, documentación, incidentes, deuda técnica | Apoyo: `deploy-checklist`, `incident-response`, `debug`, `testing-strategy` |
| **ecc** (98 comandos, 327 skills) | Biblioteca enorme: calidad, seguridad, bases de datos, agentes, y decenas de lenguajes y rubros | Las de la sección 2 y cualquiera que `ListSkills` encuentre para la tarea |
| **impeccable**, **frontend-design** | Diseño de interfaces | Panel y app del repartidor |
| **karpathy-guidelines** | Cambios mínimos y quirúrgicos | Rige mi forma de editar |
| **headroom** (`/peek`) | Ver un archivo grande por partes | Logs y diffs; nunca `datos/` |
| **anthropic-skills** (19) | De la app: documentos, hojas, PDF, presentaciones, navegador, computer use, investigación, memoria | Documentos y navegador del app |
| **coach-lo-de-hoy** | Skill personal de Franco: sesiones de gym y MMA | Cuando habla de su entrenamiento; nada que ver con Brunen |

Familias de `ecc` que no calzan con el código de Brunen (las uso solo si Franco me da una tarea de eso): lenguajes y frameworks ajenos (Django, Laravel, Rails, Spring, Quarkus, Kotlin, Swift, Flutter, Go, Rust, C++, Perl, F#, C#, Godot), blockchain y mercados de predicción, salud (HIPAA, EMR), logística y manufactura, redes y homelab, video y contenido, marketing e inversionistas, ciencia (PubMed, OpenAlex, USPTO), OSINT y captación de leads.

## 5. "Otros" y skills locales

Interpretación mía de "todo lo que está en Otros" (no veo esa pestaña en la app): lo que no pertenece a las familias principales de la sección 4. Si en tu pantalla "Otros" es otra cosa, dímelo y lo cambio.

- **Integradas en la CLI** (no vienen de un plugin): `update-config`, `keybindings-help`, `code-review`, `simplify`, `fewer-permission-prompts`, `claude-approvals`, `loop`, `schedule`, `claude-api`, `run`, `plugin-authoring`, `init`, `security-review`, `dataviz`, y las que solo tú puedes lanzar: `ship` y `steward`.
- **Copia del plugin de Cloudflare registrada por el MCP** (`plugin_cloudflare_cloudflare:*`): repite las 22 skills de `cloudflare:*` y suma `artifacts` y `flagship`. Uso la versión `cloudflare:*`; la de `artifacts` solo si hace falta.
- **De la app de escritorio** (`anthropic-skills`): `built-in-browser`, `chrome-browser`, `computer-use`, `docs`, `docx`, `xlsx`, `pdf`, `pptx`, `canvas-design`, `deep-research`, `google-workspace`, `schedule`, `consolidate-memory`, `import-memory`, `morning`, `explain-usage`, `setup-claude`, `setup-cowork`, `skill-creator`.
- **Locales** en `~/.claude/skills`: `learned` está vacía (0 archivos) y `synced` trae 14 copias de las skills de la app (`built-in-browser`, `canvas-design`, `chrome-browser`, `computer-use`, `deep-research`, `docs`, `docx`, `google-workspace`, `import-memory`, `morning`, `pdf`, `pptx`, `skill-creator`, `xlsx`); son las mismas de `anthropic-skills`, así que cuentan una vez.
- **Personal de Franco:** `coach-lo-de-hoy` (registro de sesiones de gym y MMA, "lo de hoy"). Es la única skill hecha a medida; no tiene relación con Brunen: la uso cuando habla de su entrenamiento.
- **Herramientas MCP conectadas** (no son "/" pero las uso): navegador del app, Claude in Chrome, Playwright, computer use, Cloudflare (`docs`, `search`, `execute`, `whoami`), Firecrawl (búsqueda y raspado; nunca con datos de clientes en la consulta), artefactos y Claude Docs, terminal, tareas programadas, y el registro de conectores. Con autorización pendiente están asana, atlassian, datadog, github, linear, notion, pagerduty y slack del plugin `engineering` (no los necesitas ahora), y Firebase falló al conectar (sobra: el stack es D1).

## 6. Límites y permisos

- **Solo Franco, escribiéndolo:** `/ship`, `/steward`, `/ultrareview` o `/code-review ultra`, y cualquier diálogo de terminal (`/permissions`, `/config`, `/hooks`). Si me pides algo parecido con otras palabras, te digo cuál escribir.
- **`/send-to-project`:** `SendToProject` solo funciona si Franco lo escribe.
- **Pedir permiso antes:** `ecc:pm2`, `ecc:jira`, `ecc:multi-*`, `ecc:astra-review` y `ecc:council-multi-model` (mandan código a un servicio externo), `schedule`, `loop` y las tareas programadas (dejan algo recurrente), todo lo que publica, envía mensajes, mueve dinero o suma costo mensual (`ecc:social-publisher`, `ecc:email-ops`, `ecc:messages-ops`, `ecc:x-api`, `ecc:agent-payment-x402` y similares).
- **Siguen mandando las reglas de `CLAUDE.md`:** no publico ni subo a GitHub sin tu permiso en ese momento, no leo `datos/` ni `datos-anonimos/`, no escribo secretos ni datos de clientes, y mis commits van en español, en presente y sin líneas de atribución.
- **Hook de GateGuard:** antes de crear o editar un archivo por primera vez debo decir qué lo usa y qué te pedí; es normal que lo haga.

## 7. Cómo se mantiene

Los plugins se actualizan solos y la lista cambia. Para regenerar el catálogo, pídeme "actualiza el catálogo de comandos": recorro de nuevo la carpeta de plugins y reescribo `COMANDOS_CATALOGO.md`. Si algo falta o se rompió, `/reload-skills`, `/reload-plugins` y `/skill-doctor` (los escribes tú) ayudan a ver qué se cargó.

**El recordatorio (D147).** Vive en `scripts/elegir-skill.mjs` (situación → skills, con pruebas en `tests/elegir-skill.test.mjs`) y lo lanza el hook `UserPromptSubmit` de `.claude/settings.local.json`, que no está en git: solo corre en este computador. No guarda ni envía el mensaje. Para apagarlo, se borra el bloque `hooks` de ese archivo.

## 8. Qué skill ha resultado mejor

Lo lleno yo, solo cuando una skill resulta mejor o peor de lo esperado; si algo cambia la elección, también ajusto la sección 2 y `scripts/elegir-skill.mjs`.

| Skill | Para qué | Resultado |
|---|---|---|
| `superpowers:test-driven-development` | Escribir código | Sirve siempre: es la base del proyecto |
| `update-config` | Hooks y permisos | Sirve, pero llena mucho contexto: una vez por tarea |
| `ecc:skill-stocktake` | Revisar las skills instaladas | No sirve aquí: solo mira las locales y usa subagentes. Mejor `ListSkills` |
| `ecc:frontend-a11y` | Accesibilidad del panel | No calza (es para React). Mejor `ecc:accessibility` |
| `superpowers:requesting-code-review` | Revisar antes de un commit | Exige subagentes. Mejor `code-review` |
