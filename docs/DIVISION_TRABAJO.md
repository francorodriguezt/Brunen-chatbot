# Quién hace qué: el Proyecto o este computador

Al 2026-12-08, después de publicar D148. La lista completa, con lo que te toca a ti, al dueño y a la operadora, está en [TODO_LO_PENDIENTE.md](TODO_LO_PENDIENTE.md).

**Regla:** el **Proyecto** escribe código y documentos y entrega pull requests. **Este computador** revisa, une, publica, aplica migraciones y toca la base, la planilla y los archivos locales. Cuando trabajan a la vez, cada uno toca **solo sus archivos**.

**Cómo está:** el bot publicado es el de D148 (versión `85e644ef`, 2026-12-08), que incluye D126 a D128, el PR 24 (P16, D143: la cantidad sola es un pedido sin tamaño, "me faltó el total" es un pago, el horario "de 9 a 14" se anota), el PR 25 (P17, D144), la auditoría (D145), D146 y el pulido de D148. Nada unido queda sin publicar. No hay pull requests abiertos. Todo lo pedido al Proyecto está entregado y unido (P1 a P6b, P8 a P10, P12 y P15 a P17).

**Regla para no pisarse:** el Proyecto no toca `src/motor.ts`, `src/textos.ts`, `src/flujo.ts`, `src/atencion.ts` ni `src/repositorio.ts` mientras este computador corrige el bot (C18 a C20). Lo que necesite cambios ahí lo describe en su pull request.

> **Al 2026-12-21:** los 24 pull requests del Proyecto están unidos. P13, P18 y las incidencias se hicieron aquí (D176 a D186). Le tocan **P19 a P22**, con el mensaje de abajo.

## Mensaje vigente para el Proyecto (2026-12-21)

> Parte desde la última versión de `main` y lee `CLAUDE.md`, `docs/DIVISION_TRABAJO.md` y `docs/DECISIONES.md` (D181 a D187). Quiero **cuatro pull requests separados**, en este orden, cada uno con sus pruebas y con `npm run check` pasando:
>
> **P19. Quitar Telegram del código.** Se descartó (D187): las incidencias llegan al panel. Borra `src/telegram.ts`, `tests/telegram.test.ts` y `scripts/telegram-chat-id.mjs`, y todo lo que los usa en `src/atencion.ts`, `src/medios.ts`, `src/vigia.ts`, `src/fichas.ts` y las variables `TELEGRAM_*`. `avisarUrgente` queda solo con la notificación al teléfono. Las pruebas que miran `mundo.telegram` tienen que seguir comprobando que el aviso urgente sale: usa `telefonoConAvisos` de `tests/ayudas.ts`; no las borres. Quítalo también de `panel/privacidad.html`, `docs/AVISO_PRIVACIDAD.md`, `docs/REGISTRO_TRATAMIENTOS.md` y `docs/PASOS_FRANCO.md`. Nada más debe cambiar de comportamiento.
>
> **P20. Mapa dentro de la app del repartidor** (ítem 42). Las paradas de hoy numeradas en el orden de la ruta, la siguiente destacada y las hechas apagadas. Usa la misma biblioteca que ya tiene el panel (`panel/admin/vendor`, sin servicios nuevos ni costo) y cárgala solo al abrir el mapa. La política de contenido de `src/panel/index.ts` hoy permite el mapa solo a la administración: ábrela a `/repartidor/` lo justo. Sin señal, la app sigue igual que hoy. Toca solo `panel/repartidor/`, `src/panel/index.ts` y sus pruebas.
>
> **P21. Aviso de fichas sin pedidos** (ítem 47). Una vez al mes, un aviso en el panel con **cuántas** fichas llevan más de 2 años sin pedir, y un filtro en Clientes para verlas. **No borres nada solo:** decide una persona, con el botón que ya existe. Que la consulta use índice y corra lejos de las copias de la madrugada (`src/vigia.ts`). Migración, si hace falta: `0033`.
>
> **P22. Charlas completas como pruebas.** Un archivo `tests/charlas.test.ts` con unas 25 conversaciones de 3 a 5 turnos contra el bot entero (`crearBaseSqlite` y `stubMundo`), con clientes inventados que ya tienen pedidos: pedir y agregar, corregir con "*4", mudarse y pedir, varios pedidos y "¿cuánto es?", cliente nuevo que da la dirección por partes, fechas con número, feriados, indicaciones después de pedir y reclamo en medio. Comprueba qué pedido queda anotado y si se confirmó solo, no el texto entero. Si una falla por un error del bot, no lo corrijas: descríbela en el pull request.
>
> Reglas: nada de datos reales de clientes, ni el nombre de la operadora o del repartidor, ni teléfonos reales. Decisiones desde la **D188**. No publiques nada ni apliques migraciones: eso lo hace el otro computador. Si algo necesita una decisión mía, pregúntame antes de construir.

## Le toca a este computador

| # | Qué | Depende de |
|---|---|---|
| C18 | ✅ **Hecho el 2026-12-04 (D128).** Las 4 fallas graves que dejó P16 (el bot confirma solo algo equivocado o pierde lo que dijo el cliente): (1) un "para hoy" no se confirma solo, queda en revisión con "te confirmamos si alcanzamos hoy", porque no hay tope de la agenda; (2) un cliente nuevo que da su empresa y dirección en el primer mensaje no debe repetirlas; (3) si habla de vacíos que no dejó, no se le promete el día; (4) "pequeños" pregunta "¿de 12 o de 10?" | Nada: se puede ya |
| C19 | Confirmar solo cuando el tamaño es el de siempre (mira los últimos pedidos del cliente) y tratar "disculpen la demora" como cierre | **Tu decisión** (TODO, ítem 46e) |
| C20 | Publicar el bot (D143 + C18 + C19) y correr `npm run comprobar` (con permiso) | C18 |
| C15 | Acompañar tus pruebas por WhatsApp ([PRUEBAS.md](PRUEBAS.md)) y corregir lo que el bot entienda mal | Tus pruebas |
| C11 | Ver las copias nocturnas en la planilla y la CPU del bot en la analítica | — |
| C6 | Avisos al teléfono: claves, secretos y prueba en un iPhone (con permiso) | — |
| C16 | Foto de los comprobantes: espacio de KV y publicar (con permiso) | — |
| C7 | Cuando haya datos o respuestas: acceso de la operadora, planilla definitiva, historial del Excel, privacidad, conexión del número | Tú y el dueño |
| C17 | Revisar, unir y publicar lo que entregue el Proyecto | Su entrega |

## Le toca al Proyecto

| # | Qué | Depende de |
|---|---|---|
| P15 | ✅ Entregado y unido (PR 23, D142): guía del panel, conversaciones de ejemplo y documentos antiguos marcados | — |
| P16 | ✅ Entregado y unido (PR 24, D143): el bot medido con los 6 chats reales; las 9 fallas que siguen están en TODO_LO_PENDIENTE (ítem 46e) | — |
| P17 | ✅ Entregado en un pull request (D144), por revisar y unir. Documentos al día otra vez: regenerar `docs/CONVERSACIONES.md` con las respuestas de hoy (D126, D127, D143) y completar `docs/GUIA_PANEL.md` ("Confirmado por bot", la fila `CONFIRMAR_SOLO`, las notas del repartidor). Solo documentos | **Nada: se puede ya** (mensaje 3) |
| P13 | Aplicar tus respuestas a las 7 preguntas de los chats (TODO_LO_PENDIENTE, sección 7, C1 a C7) | Tus respuestas |
| P18 | Ficha con **varias direcciones** (cada una con un nombre corto: comuna o local) y **horario de recepción** por cliente, con la ruta respetándolo (migración `0025`; incluye P11). El Proyecto hace el modelo, el panel y la ruta; elegir qué dirección corresponde a un mensaje lo conecto yo en `motor.ts` | **Tu decisión** (reabre D137) y tu respuesta a C7 |
| P14 | Confirmar el `changes = 0` de D1 (97) | Lo que muestre el día de prueba |

## Mensaje 1: para pegar en el Proyecto ahora

> Parte desde la última versión de `main` y lee `docs/DIVISION_TRABAJO.md` y `docs/TODO_LO_PENDIENTE.md`. Todo lo que entregaste está unido y publicado (hasta D141, migraciones hasta 0024). Voy a empezar las pruebas, así que ahora quiero solo documentos (P15), en un pull request, sin tocar `src/`, `panel/`, `tests/`, `migrations/` ni los `wrangler*.toml`:
> 1) `docs/GUIA_PANEL.md`: revísala contra el panel actual y completa lo que falte ("En curso", las pestañas abajo en el teléfono, "El panel en este teléfono" en Equipo, las pantallas angostas, "Ver comprobante" y que el respaldo copia además los pedidos fijos y los días sin reparto). Escríbela para alguien que no programa.
> 2) `docs/CONVERSACIONES.md`: pon los ejemplos con las respuestas que da hoy el bot (sácalas ejecutando el motor, con datos ficticios), incluidas las de D121 a D123 y D137.
> 3) `docs/LO_QUE_FALTA.md`, `docs/PROPUESTA_SIGUIENTES_PASOS.md` y `docs/PROMPT_PROYECTO.md`: agrega arriba que son históricos y que la lista vigente es `docs/TODO_LO_PENDIENTE.md`. No los borres.
> Si encuentras algo del código que no calza con la guía o con `docs/conocimiento_brunen.md`, no lo cambies: anótalo en la descripción del pull request. Nada de datos reales de clientes. No uses el nombre de la operadora. Las decisiones, desde la D142. No publiques nada.

## Mensaje 2: medir el bot con los 6 chats reales (listo, sin respuestas tuyas)

El Proyecto tiene los chats completos; este computador no (D96). Pega esto tal cual:

> Parte desde la última versión de `main` y lee `docs/DIVISION_TRABAJO.md`, `docs/DECISIONES.md` (D126 y D127) y `docs/conocimiento_brunen.md`. Desde el 2026-12-01 el bot **confirma solo los pedidos seguros** (D126) y se revisó con mensajes de ejemplo (D127). Ahora quiero medirlo con los 6 chats reales que tienes, **fuera del repositorio**: ni en el repositorio ni en la descripción del pull request va un nombre, un teléfono, una dirección, un RUT ni datos bancarios.
> Qué hacer (P16):
> 1) Toma los mensajes de los clientes de los 6 chats y pásalos por el bot actual (`interpretar` y el flujo completo, como `npm run probar-bot`, con un cliente conocido y con uno nuevo, a distintas horas del día). Compara cada respuesta con lo que contestó el equipo de verdad.
> 2) Clasifica lo que el bot hace mal, de más grave a menos grave: (a) promete o confirma algo equivocado (fecha, precio, dirección, cantidad o tamaño; ojo, ahora confirma solo); (b) pierde algo que el cliente dijo (hora, indicación para el repartidor, otro lugar de entrega, vacíos, forma de pago); (c) lo lee como otra cosa (un pedido como reclamo, o al revés); (d) lo manda a una persona sin necesidad, aunque el equipo lo resolvía con una respuesta fija; (e) el texto suena raro.
> 3) Entrega un pull request con lo que se pueda corregir en `src/interprete.ts`, `src/llegada.ts` y `src/contexto.ts`, con sus pruebas, y con cada mensaje real mal entendido agregado, anonimizado, a `tests/mensajes.json` (en el formato que ya tiene). **No toques** `src/motor.ts`, `src/textos.ts`, `src/flujo.ts`, `src/atencion.ts` ni `src/repositorio.ts`: lo que necesite cambios ahí, descríbelo en el pull request (el mensaje, qué hace el bot, qué debería hacer) y lo hago yo en el otro computador.
> 4) En la descripción del pull request pon: cuántos mensajes de clientes revisaste; cuántos entiende bien el bot antes y después de tus cambios; lo que sigue mal, por gravedad; y las 10 preguntas o situaciones que más se repiten en los chats y hoy van a una persona, para decidir cuáles automatizar.
> No publiques nada. Las decisiones, desde la D143. No uses el nombre de la operadora. Si algo necesita una decisión mía, pregúntame antes de construir.

## Mensaje 3: documentos al día (P17, listo, sin respuestas tuyas)

> Parte desde la última versión de `main` y lee `docs/DIVISION_TRABAJO.md` y `docs/DECISIONES.md` (D126, D127 y D143). Quiero solo documentos (P17), en un pull request, sin tocar `src/`, `panel/`, `tests/`, `migrations/` ni los `wrangler*.toml`:
> 1) `docs/CONVERSACIONES.md`: vuelve a sacar los ejemplos con las respuestas de hoy (ejecuta el motor, con datos ficticios): el pedido confirmado solo con su día y su horario de despacho, el pago, la cancelación con su pregunta, una fecha que no entiende, la hora pedida, "¿para hoy se puede?", un número suelto, el cliente nuevo y el faltante.
> 2) `docs/GUIA_PANEL.md`: agrega, para alguien que no programa, que un pedido puede quedar **Confirmado por "bot"** y qué hacer si hay que deshacerlo; la fila `CONFIRMAR_SOLO` de la hoja CONFIGURACION (SI o NO); y que las indicaciones del cliente ("toquen el timbre") y la hora que pidió aparecen en las notas del repartidor.
> Si algo del código no calza con los documentos, no lo cambies: anótalo en la descripción del pull request. Nada de datos reales de clientes. No uses el nombre de la operadora. Las decisiones, desde la D144. No publiques nada.

## Mensaje 4: para cuando contestes las 7 preguntas

Cambia los `…` por tus respuestas:

> Parte desde la última versión de `main` y lee `docs/DIVISION_TRABAJO.md` y `docs/TODO_LO_PENDIENTE.md` (sección 7). Estas son mis respuestas a las preguntas de `docs/LO_QUE_DICEN_LOS_CHATS.md`: 1) … 2) … 3) … 4) … 5) … 6) … 7) … Haz P13 en un pull request (lo que se desprenda de las respuestas, con pruebas y actualizando `docs/conocimiento_brunen.md`) y, solo si la 7 es que sí, P11 en otro, con la migración 0025. No agregues funciones que no salgan de esas respuestas. Nada de datos reales de clientes en el repositorio. No uses el nombre de la operadora. Las decisiones, después de la última que haya en `docs/DECISIONES.md`. No publiques nada. Si algo necesita una decisión mía, pregúntame antes de construir.
