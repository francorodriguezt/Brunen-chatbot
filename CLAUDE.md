# CLAUDE.md — Chatbot de WhatsApp para Brunen SpA

## Qué es
Bot de WhatsApp (Cloud API de Meta) que recibe pedidos de bidones, calcula precio y fecha de entrega, registra en la base D1 (con respaldo en Google Sheets), manda los comprobantes a Telegram y deriva a la operadora lo que no debe manejar. Lo construye Franco (estudiante, nivel intermedio, quiere aprender: explica el porqué de cada decisión en pocas líneas). El dueño es su hermano.

La fuente de verdad del negocio es `docs/conocimiento_brunen.md` (importado abajo). Si el código o una petición lo contradice, avisa antes de seguir. **Nunca inventes precios, horarios, comunas ni datos bancarios**: si falta un dato, márcalo PENDIENTE y que el código lo mande a revisión.

@docs/conocimiento_brunen.md

## Stack (costo objetivo: USD 0/mes)
- Cloudflare Workers + TypeScript (plan gratuito). Entrada: `src/index.ts`.
- Datos: Cloudflare D1 (pedidos, avisos, clientes, reparto, cuentas). Google Sheets para CLIENTES, PRECIOS, CONFIGURACION, FERIADOS y el respaldo (D32, D33, D66). Comprobantes y alertas urgentes: Telegram (D68). Drive no se usa.
- Panel: `brunen-admin` (administración, detrás de Cloudflare Access) y `brunen-panel` (portada y app del repartidor), en `src/panel/` y `panel/` (D51, D81).
- Interpretación de mensajes: parser por reglas primero; LLM (Groq, plan gratuito) solo como respaldo. Al LLM se envía solo el texto del mensaje, nunca nombre ni dirección.
- Pruebas: Vitest. Despliegue: `wrangler`.
- Decisiones y su porqué: `docs/DECISIONES.md`. Plan por etapas: `docs/ETAPAS.md`.

## Comandos
- `npm run check` — formato, lint, tipos del entorno, typecheck y pruebas. Córrelo antes de dar algo por terminado.
- `npm run formato` — formatea con Prettier. `npm run tipos` — regenera los tipos del entorno tras cambiar `wrangler.toml` (D138).
- `npm test` — solo pruebas. `npm run dev` — Worker local en http://localhost:8787.
- `npm run deploy` — publica en Cloudflare. **Pide confirmación antes.**
- `npm run medir-bot -- "datos/chats"` — mide el intérprete con chats reales exportados (lo corre Franco; Claude no lee `datos/` ni `datos-anonimos/`, D96).

## Principios (no negociables)
1. El LLM extrae e interpreta; el código calcula. Precios, tramos, fechas y feriados se calculan en `src/precios.ts` y `src/despacho.ts`, con pruebas.
2. El bot registra y propone; confirma solo lo que es seguro (D126) y la operadora confirma lo dudoso. Cancelar siempre lo gestiona una persona.
3. Reclamos, facturas y pagos a proveedores se derivan siempre a una persona.
4. Ante la duda, escalar en vez de adivinar.

## Reglas técnicas
- **Presupuesto de mensajes:** Meta da 1.000 mensajes de servicio gratis al mes por número; después cobra cada uno. Objetivo: 1 mensaje saliente por pedido. Nunca partir una respuesta en varios mensajes. Las alertas a la operadora van por Telegram, no por WhatsApp.
- **Webhook:** validar siempre `X-Hub-Signature-256`; responder 200 de inmediato y procesar con `ctx.waitUntil`; deduplicar por `wamid` (Meta reintenta).
- **Zona horaria:** `America/Santiago` en todo cálculo de fechas. Feriados desde la hoja FERIADOS, nunca fijos en código.
- **Pruebas:** toda función de cálculo lleva casos del documento de conocimiento (1–5 bidones de 20 L, 12 L, 10 L, cliente especial, mayorista, empresa, cliente nuevo, pedido mezclado, corte de las 9:00, sábado, domingo, feriado). Cada mensaje real mal interpretado se agrega (anonimizado) a `tests/mensajes.json`.
- **Errores:** nunca dejan al cliente sin respuesta ni rompen el 200 al webhook; se registran (registros de Workers y avisos del vigía; la hoja ERRORES solo con `REGISTRO_PLANILLA`, D44).
- Código y comentarios en español, nombres consistentes en español. Commits en presente, un cambio lógico por commit.

## Seguridad y datos
- Tokens, claves y contraseñas solo en `.dev.vars` (local, ignorado por git) o `wrangler secret put` (producción). Nunca en código, commits, logs ni en el chat.
- Logs: teléfonos enmascarados (`enmascararTelefono`). Sin direcciones ni nombres.
- Datos reales de clientes no entran al repo. Pruebas con datos ficticios.

## Antes de actuar, pregunta
- Desplegar (`wrangler deploy`) o cargar secretos.
- Cualquier cambio en la planilla o el Drive reales.
- Enviar mensajes a números que no estén en `NUMEROS_PERMITIDOS`.
- Borrar archivos u hojas; cambiar el número de WhatsApp o la verificación de empresa en Meta.
- Cualquier cosa que agregue costo mensual.

## Datos que cambian: verifica antes de afirmar
Precios de la API de WhatsApp, versión de la Graph API, límites de Groq/Gemini/Cloudflare, requisitos de Meta. Busca en la documentación oficial y registra la fuente en `docs/DECISIONES.md`.

## Herramientas de Claude (comandos "/", skills y plugins)
Qué hace cada una, cuándo la uso y cuál ha resultado mejor: `docs/COMANDOS_Y_HERRAMIENTAS.md` (lista completa en `docs/COMANDOS_CATALOGO.md`). **Cualquier skill instalada vale para cualquier tarea de Franco, sea de Brunen o no (D147): al empezar elijo la que mejor calza y la llamo con `Skill`, sin esperar a que él la nombre.** Si ninguna de la guía calza, busco con `ListSkills` (una o dos palabras en inglés); si ninguna aporta, sigo sin skill. Al cerrar digo en una línea cuál usé, y si resultó mejor o peor de lo esperado lo anoto en la sección 8 de la guía. Lo habitual: plan corto o `brainstorming` antes de algo nuevo, `systematic-debugging` ante un fallo, pruebas primero (`test-driven-development`), `/security-review` si toco webhook, panel o secretos, `cloudflare:workers-best-practices` y `wrangler` en el Worker, y `verification-before-completion` (correr `npm run check` en ese mismo mensaje) antes de decir "listo". Si una skill choca con este archivo, gana este archivo.
- Solo Franco, escribiéndolos: `/ship`, `/steward`, `/ultrareview` o `/code-review ultra`, `/send-to-project` y los diálogos de terminal (`/permissions`, `/config`, `/hooks`). `max` y `ultra` de `/code-review`, solo si él los pide.
- Piden permiso antes: `schedule`, `loop` y tareas programadas, `ecc:pm2`, `ecc:jira`, `ecc:multi-*`, `ecc:astra-review` y `ecc:council-multi-model` (mandan código a un servicio externo), y cualquier skill que publique, envíe mensajes, mueva dinero o sume costo mensual.
- Una skill de otro lenguaje o rubro se usa solo si la tarea es de eso; en el código de Brunen no, porque el stack es TypeScript en Workers con D1. Si una skill manda crear subagentes, hago esa parte yo, salvo que Franco los pida.

## Definición de terminado (por funcionalidad)
1. Funciona de punta a punta con un mensaje de prueba.
2. Tiene pruebas y `npm run check` pasa.
3. Los errores se registran y no dejan al cliente sin respuesta.
4. `docs/DECISIONES.md`, `docs/PENDIENTES.md` y `docs/ETAPAS.md` actualizados.

## Cómo trabajar con Franco
Una etapa a la vez (ver `docs/ETAPAS.md`). Antes de escribir código grande, propón el plan en pocas líneas. Al terminar una etapa, indica cómo verificarla. Al cerrar la sesión: decisiones tomadas, pendientes y qué actualizar en `docs/conocimiento_brunen.md`.
