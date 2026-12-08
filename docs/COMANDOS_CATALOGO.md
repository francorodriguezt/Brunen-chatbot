# Catálogo de comandos, skills y plugins (generado)

Generado el 2026-12-07 recorriendo lo instalado en este computador: la carpeta de plugins de Claude Code, `~/.claude/skills` y los datos de la app de escritorio. **No se edita a mano**: cuando cambien los plugins, se pide "actualiza el catálogo de comandos" y se regenera. Revisado el 2026-12-08 contra el disco (los recuentos coinciden), contra la lista de esta sesión y contra la página oficial de comandos (127 filas, sin diferencias); se corrigieron a mano dos cosas que una regeneración debe repetir: los nombres de `headroom` y la nota de `setup-cowork`. La explicación de cada comando integrado y la regla de cuándo uso cada herramienta están en [COMANDOS_Y_HERRAMIENTAS.md](COMANDOS_Y_HERRAMIENTAS.md).

## Resumen

| Origen | Skills | Comandos |
|---|---|---|
| Comandos integrados de la CLI | — | 127 |
| Plugin `andrej-karpathy-skills` | 1 | 0 |
| Plugin `cloudflare` | 22 | 0 |
| Plugin `ecc` | 327 | 98 |
| Plugin `headroom-large-file-and-log-reader` (se llama `headroom:`) | 1 | 1 |
| Plugin `impeccable` | 1 | 0 |
| Plugin `superpowers` | 15 | 0 |
| App de escritorio y locales (sección 4) | 60 únicas | — |

Las skills de un plugin se invocan como `plugin:nombre` (por ejemplo `superpowers:brainstorming`). Los plugins traen copias traducidas o repetidas en carpetas internas; aquí cada nombre cuenta una vez.

## 1. Comandos integrados (127)

`/access`, `/add-dir`, `/advisor`, `/agents`, `/artifact-capabilities`, `/artifact-diagramming`, `/artifacts`, `/auto-mode-setup`, `/autocompact`, `/autofix-pr`, `/background`, `/batch`, `/branch`, `/btw`, `/bug`, `/cd`, `/chrome`, `/claude-api`, `/claude-approvals`, `/claude-in-chrome`, `/clear`, `/code-review`, `/color`, `/compact`, `/config`, `/context`, `/copy`, `/cost`, `/dataviz`, `/debug`, `/deep-research`, `/design`, `/design-login`, `/design-sync`, `/desktop`, `/diff`, `/doctor`, `/effort`, `/exit`, `/export`, `/fast`, `/feedback`, `/fewer-permission-prompts`, `/focus`, `/fork`, `/goal`, `/heapdump`, `/help`, `/hooks`, `/ide`, `/import`, `/init`, `/insights`, `/install-github-app`, `/install-slack-app`, `/keybindings`, `/list-agents`, `/login`, `/logout`, `/loop`, `/mcp`, `/memory`, `/mobile`, `/model`, `/motion`, `/output-style`, `/passes`, `/permissions`, `/plan`, `/plugin`, `/plugin-authoring`, `/powerup`, `/pr-comments` (removido), `/privacy-settings`, `/radio`, `/rate-limit-options`, `/recap`, `/release-notes`, `/reload-plugins`, `/reload-skills`, `/remote-control`, `/remote-env`, `/rename`, `/restart`, `/resume`, `/review`, `/rewind`, `/run`, `/run-skill-generator`, `/sandbox`, `/schedule`, `/scroll-speed`, `/security-review`, `/setup-bedrock`, `/setup-vertex`, `/ship`, `/ship:review`, `/simplify`, `/skill-doctor`, `/skills`, `/slides`, `/stats`, `/status`, `/statusline`, `/steward`, `/stickers`, `/stop`, `/subtask`, `/tasks`, `/team-onboarding`, `/teleport`, `/terminal-setup`, `/theme`, `/tui`, `/ultraplan` (removido), `/ultrareview`, `/update-config`, `/upgrade`, `/usage`, `/usage-credits`, `/verify`, `/vim` (removido), `/voice`, `/web-setup`, `/whiteboard`, `/workflow-authoring`, `/workflows`

## 2. Plugins pequeños y medianos

### superpowers

| Nombre | Qué hace |
|---|---|
| `superpowers:brainstorming` | Aclarar qué se quiere antes de construir (diseño corto con Franco) |
| `superpowers:diagnosing-superpowers` | Averiguar por qué una sesión con superpowers salió mal |
| `superpowers:dispatching-parallel-agents` | Repartir 2 o más tareas independientes entre agentes en paralelo |
| `superpowers:executing-plans` | Ejecutar un plan escrito, por pasos y con puntos de control |
| `superpowers:finishing-a-development-branch` | Cerrar una rama: pruebas en verde y decidir entre unir, PR o descartar |
| `superpowers:receiving-code-review` | Recibir una revisión: comprobar cada comentario antes de aplicarlo |
| `superpowers:requesting-code-review` | Pedir una revisión a un subagente antes de unir |
| `superpowers:subagent-driven-development` | Ejecutar un plan con un subagente por tarea y revisión entre cada una |
| `superpowers:systematic-debugging` | Depurar buscando la causa raíz antes de proponer arreglos |
| `superpowers:test-driven-development` | Escribir la prueba que falla antes del código |
| `superpowers:using-git-worktrees` | Trabajar en un worktree aislado |
| `superpowers:using-superpowers` | Cómo encontrar y usar las skills (se carga al iniciar cada sesión) |
| `superpowers:verification-before-completion` | Correr la verificación y leer el resultado antes de decir "listo" |
| `superpowers:writing-plans` | Escribir el plan paso a paso desde una especificación |
| `superpowers:writing-skills` | Crear, editar y probar skills |

### cloudflare

| Nombre | Qué hace |
|---|---|
| `cloudflare:agents-sdk` | Aplicaciones con el SDK de Agents (agentes con estado sobre Workers) |
| `cloudflare:basin` | Flujos de analítica con Basin (Pipelines y Catalog) |
| `cloudflare:cf-cli` | La CLI oficial `cf` (beta) para la API de Cloudflare y proyectos Workers |
| `cloudflare:cloudflare` | Elegir productos de Cloudflare según lo que se quiere construir |
| `cloudflare:cloudflare-app-bootstrap` | Dejar una app Workers respondiendo en local (bindings y secretos) |
| `cloudflare:cloudflare-email-service` | Envío y enrutamiento de correo con Cloudflare Email |
| `cloudflare:cloudflare-one` | Zero Trust y SASE (Access, Gateway, cliente): lo que protege el panel |
| `cloudflare:cloudflare-one-migrations` | Planear migraciones desde otra VPN o SASE a Cloudflare One |
| `cloudflare:durable-objects` | Durable Objects: estado persistente y coordinación |
| `cloudflare:frameworks-on-cloudflare` | Publicar frameworks web en Workers |
| `cloudflare:gateway-workers` | Workers invocados por la acción Forward de las políticas HTTP de Gateway |
| `cloudflare:k2` | K2 y K2 Streams (registros durables) |
| `cloudflare:nextjs-on-cloudflare` | Next.js en Workers con vinext |
| `cloudflare:sandbox-migrate-to-next` | Migrar apps de Cloudflare Sandbox a `@cloudflare/sandbox@next` |
| `cloudflare:sandbox-next` | Apps de Cloudflare Sandbox en `@next` (SDK 1.0 de prueba) |
| `cloudflare:sandbox-stable` | Apps de Cloudflare Sandbox en el paquete estable |
| `cloudflare:turnstile-spin` | Turnstile: verificación contra bots en un frontend existente |
| `cloudflare:web-perf` | Auditar velocidad de carga, Core Web Vitals e interacción |
| `cloudflare:workers-best-practices` | Buenas prácticas de Workers para escribir o revisar código de producción |
| `cloudflare:workers-development` | Correr y depurar Workers en local (`wrangler dev`, Local Explorer) |
| `cloudflare:workers-profiling` | Medir CPU y memoria de Workers ya publicados |
| `cloudflare:wrangler` | Comandos de Wrangler en proyectos con `wrangler.toml` o `wrangler.jsonc` |

### andrej-karpathy-skills

| Nombre | Qué hace |
|---|---|
| `andrej-karpathy-skills:karpathy-guidelines` | Cambios mínimos y quirúrgicos, supuestos explícitos y metas verificables |

### headroom (carpeta `headroom-large-file-and-log-reader`)

| Nombre | Qué hace |
|---|---|
| `headroom:headroom` | Trabajar con documentos, logs o datos demasiado grandes para leerlos enteros |
| `headroom:peek` | Esquema de un archivo grande para leer solo las partes necesarias |

### impeccable

| Nombre | Qué hace |
|---|---|
| `impeccable:impeccable` | Diseñar, rediseñar, criticar, auditar y pulir interfaces y sistemas de diseño |

## 3. ecc (Everything Claude Code)

Es la biblioteca más grande: 98 comandos y 327 skills. Casi todo es para otros lenguajes y rubros; se agrupa por familia y solo se usan las de la primera tabla.

### Las que sí uso en Brunen

| Nombre | Qué hace |
|---|---|
| `ecc:security-review` | Lista de comprobación de seguridad: entradas, secretos, endpoints |
| `ecc:tdd-workflow` | Prueba que falla primero, luego el código (refuerza superpowers) |
| `ecc:verification-loop` | Verificación en fases: compilar, tipos, lint, pruebas, seguridad |
| `ecc:database-migrations` | Migraciones reversibles y sin cortes (patrón expandir y contraer) |
| `ecc:frontend-a11y` | Accesibilidad de interfaces: HTML semántico, ARIA, formularios |
| `ecc:accessibility` | Accesibilidad WCAG 2.2 AA en web y móvil |
| `ecc:search-first` | Buscar en el repositorio y en npm antes de escribir una utilidad nueva |
| `ecc:council` | Cuatro voces para una decisión ambigua o un "sí/no" |
| `ecc:strategic-compact` | Cuándo conviene pedir `/compact` en un trabajo largo |
| `ecc:git-workflow` | Ramas, commits y cómo mantener limpio el historial |
| `ecc:github-ops` | Triaje de issues y PR, CI, con `gh` |
| `ecc:api-design` | Nombres de recursos, códigos de estado y paginación en APIs REST |
| `ecc:error-handling` | Errores tipados y recuperación en TypeScript, Python y Go |
| `ecc:typescript-patterns` | TypeScript estricto y mantenible |
| `ecc:backend-patterns` | Arquitectura de backend, optimización de base de datos |
| `ecc:regex-vs-llm-structured-text` | Cuándo basta el parser por reglas y cuándo hace falta el LLM (es nuestro diseño) |
| `ecc:cost-aware-llm-pipeline` | Elegir modelo por dificultad y controlar el gasto de LLM |
| `ecc:prompt-caching-strategy` | Subir los aciertos de caché de prompts |
| `ecc:documentation-lookup` | Documentación actual de librerías con Context7 en lugar de la memoria |
| `ecc:e2e-testing` | Pruebas de extremo a extremo con Playwright |
| `ecc:browser-qa` | Verificación de interfaz después de publicar con un navegador automatizado |
| `ecc:coding-standards` | Convenciones base de nombres, legibilidad e inmutabilidad |
| `ecc:safety-guard` | Evitar operaciones destructivas (tres modos) |
| `ecc:gateguard` | El hook que pide justificar antes de la primera edición de cada archivo (ya activo) |
| `ecc:context-budget` | Revisar el uso de contexto sin leer archivos |
| `ecc:cost-tracking` | Uso de tokens y gasto de Claude Code desde el registro local |
| `ecc:deployment-patterns` | CI/CD, comprobaciones de salud y vuelta atrás |
| `ecc:mcp-server-patterns` | Construir servidores MCP con el SDK de Node |
| `ecc:change-impact` | Análisis de impacto con evidencia antes de cambiar código o interfaces |
| `ecc:agent-self-evaluation` | Autoevaluación de lo hecho en cinco ejes |
| `ecc:quality-gate` | (comando) Puerta de calidad antes de dar algo por terminado |
| `ecc:build-fix` | (comando) Arregla errores de compilación y tipos con cambios mínimos |
| `ecc:checkpoint` | (comando) Puntos de control del flujo de trabajo |
| `ecc:test-coverage` | (comando) Revisa la cobertura de pruebas |
| `ecc:refactor-clean` | (comando) Limpieza de código muerto y duplicado |
| `ecc:update-docs` | (comando) Pone al día la documentación |
| `ecc:review-pr` | (comando) Revisión multiagente de un PR |
| `ecc:save-session` | (comando) Guarda el estado de la sesión |
| `ecc:resume-session` | (comando) Retoma una sesión guardada |

### Rubros y dominios ajenos (53)

No aplica a Brunen: salud, logística, manufactura, energía, aduana, finanzas y cripto, redes y homelab, ciencia, aprendizaje automático y similares.

- **Skills:** `agent-payment-x402`, `blender-motion-state-inspection`, `carrier-relationship-management`, `cisco-ios-patterns`, `customer-billing-ops`, `customs-trade-compliance`, `defi-amm-security`, `energy-procurement`, `esign-field-placement`, `evm-token-decimals`, `finance-billing-ops`, `healthcare-cdss-patterns`, `healthcare-emr-patterns`, `healthcare-eval-harness`, `healthcare-phi-compliance`, `hipaa-compliance`, `homelab-network-readiness`, `homelab-network-setup`, `homelab-pihole-dns`, `homelab-vlan-segmentation`, `homelab-wireguard-vpn`, `inventory-demand-planning`, `ito-baskets`, `ito-compute`, `ito-inference`, `ito-training`, `lead-intelligence`, `leanrea`, `llm-trading-agent-security`, `logistics-exception-management`, `master-agreement-generator`, `ml-adoption-playbook`, `mle-workflow`, `netmiko-ssh-automation`, `network-bgp-diagnostics`, `network-config-validation`, `network-interface-health`, `nodejs-keccak256`, `osint-investigation`, `prediction-market-oracle-research`, `prediction-market-risk-review`, `production-scheduling`, `quality-nonconformance`, `recsys-pipeline-architect`, `returns-reverse-logistics`, `roundhouse-x402`, `scientific-db-openalex-database`, `scientific-db-pubmed-database`, `scientific-db-uspto-database`, `scientific-pkg-gget`, `scientific-thinking-literature-review`, `scientific-thinking-scholar-evaluation`, `visa-doc-translate`

### Lenguajes, frameworks y bases de datos ajenos al stack (105)

No aplica: Brunen es TypeScript en Cloudflare Workers con D1. Quedan fuera Django, Laravel, Rails, Spring, Kotlin, Swift, Flutter, Go, Rust, C++, Perl, F#, C#, Godot, React, Vue, Next.js y más.

- **Comandos:** `cpp-build`, `cpp-review`, `cpp-test`, `fastapi-review`, `flutter-build`, `flutter-review`, `flutter-test`, `go-build`, `go-review`, `go-test`, `gradle-build`, `kotlin-build`, `kotlin-review`, `kotlin-test`, `python-review`, `react-build`, `react-review`, `react-test`, `rust-build`, `rust-review`, `rust-test`, `vue-review`
- **Skills:** `android-clean-architecture`, `angular-developer`, `bengali-nlp`, `bun-runtime`, `clickhouse-io`, `compose-multiplatform-patterns`, `cpp-coding-standards`, `cpp-testing`, `csharp-testing`, `dart-flutter-patterns`, `django-celery`, `django-patterns`, `django-security`, `django-tdd`, `django-verification`, `docker-patterns`, `dotnet-patterns`, `fastapi-patterns`, `flox-environments`, `flutter-dart-code-review`, `foundation-models-on-device`, `fsharp-testing`, `generating-python-installer`, `godot-patterns`, `godot-testing`, `golang-patterns`, `golang-testing`, `java-coding-standards`, `jpa-patterns`, `kotlin-coroutines-flows`, `kotlin-exposed-patterns`, `kotlin-ktor-patterns`, `kotlin-patterns`, `kotlin-testing`, `kubernetes-patterns`, `laravel-patterns`, `laravel-plugin-discovery`, `laravel-security`, `laravel-tdd`, `laravel-verification`, `mybatis-patterns`, `mysql-patterns`, `nestjs-patterns`, `nextjs-turbopack`, `nuxt4-patterns`, `perl-patterns`, `perl-security`, `perl-testing`, `platform-factory`, `postgres-patterns`, `prisma-patterns`, `python-patterns`, `python-testing`, `pytorch-patterns`, `quarkus-patterns`, `quarkus-security`, `quarkus-tdd`, `quarkus-verification`, `rails-patterns`, `rails-security`, `react-native-patterns`, `react-patterns`, `react-performance`, `react-testing`, `redis-patterns`, `rust-patterns`, `rust-testing`, `springboot-patterns`, `springboot-security`, `springboot-tdd`, `springboot-verification`, `swift-actor-persistence`, `swift-concurrency-6-2`, `swift-protocol-di-testing`, `swiftui-patterns`, `terraform-patterns`, `tinystruct-patterns`, `ui-to-vue`, `uncloud`, `vite-patterns`, `vue-patterns`, `windows-desktop-e2e`, `yoruba-localization-testing`

### Seguridad (9)

Sí: `security-review` y `/security-review` al tocar el webhook, el panel, secretos o entradas de usuario.

- **Comandos:** `security-scan`
- **Skills:** `agent-security-hardening`, `gateguard`, `mcp-dependency-review`, `safety-guard`, `security-bounty-hunter`, `security-review`, `security-scan`, `web-perimeter-owasp-2025-audit`

### Calidad, revisión y pruebas (30)

Sí, las genéricas: verificación, cobertura, e2e, revisión de commits y de PR. Las de un lenguaje concreto están en la familia de lenguajes.

- **Comandos:** `astra-review`, `build-fix`, `checkpoint`, `code-review`, `issue-review`, `quality-gate`, `refactor-clean`, `review-pr`, `test-coverage`
- **Skills:** `agent-eval`, `agent-self-evaluation`, `ai-regression-testing`, `benchmark`, `browser-qa`, `canary-watch`, `change-impact`, `click-path-audit`, `codehealth-mcp`, `coding-standards`, `conventional-commit-review`, `delivery-gate`, `e2e-testing`, `error-handling`, `inherit-legacy-style`, `issue-review`, `plankton-code-quality`, `production-audit`, `tdd-workflow`, `test-collaboration`, `verification-loop`

### Git, GitHub y entrega (10)

A veces: `git-workflow`, `github-ops`, `database-migrations` y `deployment-patterns`. `pm2` y `jira` no (piden permiso).

- **Comandos:** `jira`, `pm2`, `pr`, `prp-commit`, `prp-pr`
- **Skills:** `database-migrations`, `deployment-patterns`, `git-workflow`, `github-ops`, `jira-integration`

### Planificación y método de trabajo (58)

Sí, con medida: `plan`, `search-first`, `council`, `change-impact`. Si chocan con `CLAUDE.md` gana el proyecto (por ejemplo, las decisiones van en `docs/DECISIONES.md`, no en `docs/adr`).

- **Comandos:** `epic-claim`, `epic-decompose`, `epic-publish`, `epic-review`, `epic-sync`, `epic-unblock`, `epic-validate`, `feature-dev`, `orch-add-feature`, `orch-build-mvp`, `orch-change-feature`, `orch-fix-defect`, `orch-refine-code`, `orch-review`, `plan`, `plan-canvas`, `plan-prd`, `project-init`, `projects`, `prp-implement`, `prp-plan`, `prp-prd`, `santa-loop`, `update-codemaps`, `update-docs`
- **Skills:** `architecture-decision-records`, `blueprint`, `brownfield-retrospective`, `code-tour`, `codebase-onboarding`, `context-and-decisions`, `contract-first`, `council`, `council-multi-model`, `dev-team`, `docs-governance`, `growth-log`, `hexagonal-architecture`, `intent-driven-development`, `living-docs-governance`, `module-governance`, `module-regression`, `orch-add-feature`, `orch-build-mvp`, `orch-change-feature`, `orch-fix-defect`, `orch-pipeline`, `orch-refine-code`, `plan-canvas`, `plan-orchestrate`, `product-capability`, `product-lens`, `project-flow-ops`, `ralphinho-rfc-pipeline`, `recursive-decision-ledger`, `santa-method`, `search-first`, `story-lifecycle`

### Agentes, contexto, memoria y automatización de Claude (94)

Casi nada: es maquinaria para operar agentes. Útiles: `strategic-compact`, `context-budget`, `cost-tracking`, `regex-vs-llm-structured-text` y `cost-aware-llm-pipeline`. `loop`, `schedule`, `multi-*` y las que tocan configuración piden permiso.

- **Comandos:** `aside`, `cost-report`, `ecc-guide`, `evolve`, `gan-build`, `gan-design`, `harness-audit`, `hookify`, `hookify-configure`, `hookify-help`, `hookify-list`, `instinct-export`, `instinct-import`, `instinct-status`, `learn`, `learn-eval`, `loop-start`, `loop-status`, `model-route`, `multi-backend`, `multi-execute`, `multi-frontend`, `multi-plan`, `multi-workflow`, `promote`, `prune`, `resume-session`, `save-session`, `sessions`, `skill-create`, `skill-health`, `skill-host-compat`, `token-card`
- **Skills:** `agent-architecture-audit`, `agent-harness-construction`, `agent-introspection-debugging`, `agent-runtime-gateway-smoke-test`, `agent-sort`, `agentic-engineering`, `agentic-os`, `automation-audit-ops`, `autonomous-agent-harness`, `autonomous-loops`, `ck`, `config-gc`, `config-health`, `configure-ecc`, `content-hash-cache-pattern`, `context-budget`, `continuous-agent-loop`, `continuous-learning`, `continuous-learning-v2`, `cost-aware-llm-pipeline`, `cost-tracking`, `counterparty-channel-discipline`, `deepseek-harness-setup`, `devfleet`, `dmux-workflows`, `dynamic-workflow-mode`, `ecc-contribution-review`, `ecc-guide`, `ecc-recipes`, `ecc-tools-cost-audit`, `enterprise-agent-ops`, `eval-harness`, `gan-style-harness`, `hermes-imports`, `hookify-rules`, `iterative-retrieval`, `loop-design-check`, `mcp-server-patterns`, `nanoclaw-repl`, `nasiko-control-plane`, `openclaw-persona-forge`, `operator-approval-loop`, `parallel-execution-optimizer`, `prompt-caching-strategy`, `prompt-optimizer`, `regex-vs-llm-structured-text`, `rules-distill`, `skill-comply`, `skill-host-compat`, `skill-scout`, `skill-stocktake`, `strategic-compact`, `team-agent-orchestration`, `team-builder`, `terminal-opener`, `terminal-ops`, `token-budget-advisor`, `token-card`, `unified-memory`, `unified-notifications-ops`, `workspace-surface-audit`

### Interfaces y diseño (16)

A veces, para el panel y la app del repartidor: `frontend-a11y`, `accessibility`, `design-system`, `make-interfaces-feel-better`.

- **Skills:** `accessibility`, `design-system`, `frontend-a11y`, `frontend-design-direction`, `frontend-patterns`, `frontend-slides`, `liquid-glass-design`, `make-interfaces-feel-better`, `motion-advanced`, `motion-foundations`, `motion-patterns`, `taste`, `taste-application`, `taste-distillation`, `tasteforge-video`, `ui-demo`

### Backend, API y datos aplicables (7)

A veces: `api-design`, `backend-patterns`, `typescript-patterns` al diseñar endpoints del panel.

- **Skills:** `api-connector-builder`, `api-design`, `backend-patterns`, `dashboard-builder`, `data-throughput-accelerator`, `latency-critical-systems`, `typescript-patterns`

### Investigación y documentos (13)

A veces: `deep-research` y `documentation-lookup` para datos que cambian (Meta, Groq, límites de Cloudflare); registrar la fuente en `docs/DECISIONES.md`.

- **Skills:** `benchmark-methodology`, `benchmark-optimization-loop`, `competitive-platform-analysis`, `competitive-report-structure`, `deep-research`, `documentation-lookup`, `exa-search`, `google-workspace-ops`, `i18n-sync`, `knowledge-ops`, `market-research`, `nutrient-document-processing`, `research-ops`

### Marketing, contenido, video y mensajería (23)

No aplica. Ojo: `email-ops`, `messages-ops`, `social-publisher`, `crosspost`, `x-api` y `mailtrap-email-integration` envían o publican de verdad: jamás sin permiso expreso.

- **Comandos:** `marketing-campaign`
- **Skills:** `article-writing`, `brand-discovery`, `brand-voice`, `connections-optimizer`, `content-engine`, `crosspost`, `email-ops`, `fal-ai-media`, `investor-materials`, `investor-outreach`, `mailtrap-email-integration`, `manim-video`, `marketing-campaign`, `messages-ops`, `remotion-video-creation`, `seo`, `short-video-distribution`, `social-graph-ranker`, `social-publisher`, `video-editing`, `videodb`, `x-api`

### Otras de ecc (7)

Sin familia clara; ninguna se usa en el proyecto.

- **Comandos:** `auto-update`, `setup-pm`
- **Skills:** `ai-first-engineering`, `data-scraper-agent`, `ios-icon-gen`, `opensource-pipeline`, `repo-scan`

## 4. App de escritorio, plugins de la organización y locales ("Otros")

### Locales en `~/.claude/skills/synced` (copias de las de la app) (14)

| Nombre | Qué hace |
|---|---|
| `built-in-browser` | Cómo usar el navegador integrado de la app |
| `canvas-design` | Arte visual en .png y .pdf |
| `chrome-browser` | Cómo usar Claude in Chrome |
| `computer-use` | Control del escritorio: permisos, niveles de acceso y seguridad |
| `deep-research` | Investigar un tema en varias fuentes y entregar un informe con citas |
| `docs` | Documentos editables para compartir y comentar (el formato por defecto) |
| `docx` | Archivos Word |
| `google-workspace` | Drive, Docs, Sheets y Slides |
| `import-memory` | Importar la memoria de otro asistente |
| `morning` | Resumen de la mañana como artefacto o tarea recurrente |
| `pdf` | Leer, unir, dividir, rellenar y crear PDFs |
| `pptx` | Presentaciones .pptx |
| `skill-creator` | Crear y mejorar skills y medir su rendimiento |
| `xlsx` | Hojas de cálculo |

### Skills de la app (`anthropic-skills`) (19)

Las 19 están en el disco de la app. En esta sesión de Código se ofrecen 17 con el prefijo `anthropic-skills:`; `schedule` sale suelta (sin prefijo) y `setup-cowork` no se ofrece.

| Nombre | Qué hace |
|---|---|
| `built-in-browser` | Cómo usar el navegador integrado de la app |
| `canvas-design` | Arte visual en .png y .pdf |
| `chrome-browser` | Cómo usar Claude in Chrome |
| `computer-use` | Control del escritorio: permisos, niveles de acceso y seguridad |
| `consolidate-memory` | Repaso de la memoria: unir duplicados, corregir datos viejos, ordenar el índice |
| `deep-research` | Investigar un tema en varias fuentes y entregar un informe con citas |
| `docs` | Documentos editables para compartir y comentar (el formato por defecto) |
| `docx` | Archivos Word |
| `explain-usage` | Explica en qué se fueron los tokens de la sesión, con un gráfico |
| `google-workspace` | Drive, Docs, Sheets y Slides |
| `import-memory` | Importar la memoria de otro asistente |
| `morning` | Resumen de la mañana como artefacto o tarea recurrente |
| `pdf` | Leer, unir, dividir, rellenar y crear PDFs |
| `pptx` | Presentaciones .pptx |
| `schedule` | Tareas programadas que corren solas |
| `setup-claude` | Configuración guiada: plugins según el rol y conexión de herramientas |
| `setup-cowork` | Configuración guiada, igual que `setup-claude` |
| `skill-creator` | Crear y mejorar skills y medir su rendimiento |
| `xlsx` | Hojas de cálculo |

### Plugin `frontend-design` (1)

| Nombre | Qué hace |
|---|---|
| `frontend-design` | Diseño visual con intención al construir o rehacer una interfaz |

### Plugin `engineering` (10)

| Nombre | Qué hace |
|---|---|
| `architecture` | Registro de decisión de arquitectura (ADR) o comparar tecnologías |
| `code-review` | Revisar un PR o diff por seguridad, rendimiento y corrección |
| `debug` | Sesión de depuración: reproducir, aislar, diagnosticar y arreglar |
| `deploy-checklist` | Lista de verificación antes de publicar (migraciones, CI, plan de vuelta atrás) |
| `documentation` | Escribir y mantener documentación técnica |
| `incident-response` | Atender un incidente: triage, comunicar y postmortem |
| `standup` | Resumen diario de la actividad reciente |
| `system-design` | Diseñar sistemas, servicios y arquitecturas |
| `tech-debt` | Identificar, clasificar y priorizar deuda técnica |
| `testing-strategy` | Estrategia y plan de pruebas |

### Plugin personal de Franco `coach-lo-de-hoy` (1)

| Nombre | Qué hace |
|---|---|
| `coach-lo-de-hoy` | Skill personal de Franco: sesiones de gym y MMA ("lo de hoy") |

### Copia de `superpowers` que trae la app (las mismas 15 de la sección 2) (15)

| Nombre | Qué hace |
|---|---|
| `brainstorming` | Aclarar qué se quiere antes de construir (diseño corto con Franco) |
| `diagnosing-superpowers` | Averiguar por qué una sesión con superpowers salió mal |
| `dispatching-parallel-agents` | Repartir 2 o más tareas independientes entre agentes en paralelo |
| `executing-plans` | Ejecutar un plan escrito, por pasos y con puntos de control |
| `finishing-a-development-branch` | Cerrar una rama: pruebas en verde y decidir entre unir, PR o descartar |
| `receiving-code-review` | Recibir una revisión: comprobar cada comentario antes de aplicarlo |
| `requesting-code-review` | Pedir una revisión a un subagente antes de unir |
| `subagent-driven-development` | Ejecutar un plan con un subagente por tarea y revisión entre cada una |
| `systematic-debugging` | Depurar buscando la causa raíz antes de proponer arreglos |
| `test-driven-development` | Escribir la prueba que falla antes del código |
| `using-git-worktrees` | Trabajar en un worktree aislado |
| `using-superpowers` | Cómo encontrar y usar las skills (se carga al iniciar cada sesión) |
| `verification-before-completion` | Correr la verificación y leer el resultado antes de decir "listo" |
| `writing-plans` | Escribir el plan paso a paso desde una especificación |
| `writing-skills` | Crear, editar y probar skills |

### Integradas en la CLI y copia del plugin de Cloudflare registrada por el MCP

No están como archivos en el disco, así que no las recorre el generador; salen de la lista que trae la sesión: `update-config`, `keybindings-help`, `code-review`, `simplify`, `ship` (solo la lanza Franco), `steward` (solo la lanza Franco), `fewer-permission-prompts`, `claude-approvals`, `loop`, `schedule`, `claude-api`, `run`, `plugin-authoring`, `init`, `security-review`, `dataviz`; y `plugin_cloudflare_cloudflare:*`, que repite las skills de `cloudflare:*` y suma `artifacts` y `flagship`. Ver [COMANDOS_Y_HERRAMIENTAS.md](COMANDOS_Y_HERRAMIENTAS.md), sección 5.

`~/.claude/skills/learned` está vacía (0 archivos).
