# Quién hace qué: el Proyecto o este computador

Al 2026-12-01, después de publicar. La lista completa, con lo que te toca a ti, al dueño y a la operadora, está en [TODO_LO_PENDIENTE.md](TODO_LO_PENDIENTE.md).

**Regla:** el **Proyecto** escribe código y documentos y entrega pull requests. **Este computador** revisa, une, publica, aplica migraciones y toca la base, la planilla y los archivos locales. Cuando trabajan a la vez, cada uno toca **solo sus archivos**.

**Cómo está:** publicado todo hasta D141, con las migraciones 0001 a 0024. El Proyecto entregó todo lo pedido (P1 a P6b, P8 a P10 y P12), ya unido, revisado y publicado; no hay pull requests abiertos.

**Recomendación:** ahora toca probar. Al Proyecto se le pueden dar ya los documentos (P15), que no tocan el bot; el código nuevo espera tus respuestas y lo que aparezca en las pruebas.

## Le toca a este computador

| # | Qué |
|---|---|
| C11 | Ver las copias nocturnas en la planilla y la CPU en la analítica |
| C15 | Acompañar las pruebas ([PRUEBAS.md](PRUEBAS.md)) y corregir lo que el bot entienda mal |
| C6 | Avisos al teléfono: claves, secretos y prueba en un iPhone (con permiso) |
| C16 | Foto de los comprobantes: espacio de KV y publicar (con permiso) |
| C7 | Cuando haya datos o respuestas: acceso de la operadora, planilla definitiva, historial del Excel, privacidad, conexión del número |
| C17 | Revisar, unir y publicar lo que entregue el Proyecto |

## Le toca al Proyecto

| # | Qué | Depende de |
|---|---|---|
| P15 | ✅ **Entregado y unido (PR 23, D142, 2026-12-01):** guía del panel, conversaciones de ejemplo y documentos antiguos marcados. Dejó 5 puntos que no calzan: están en TODO_LO_PENDIENTE (ítem 46c) | — |
| P16 | ✅ **Entregado (D143, 2026-12-02):** el bot medido con los 6 chats reales; corregido lo que cabía en `interprete.ts` y lo demás descrito en el pull request (mensaje 2) | — |
| P13 | Aplicar tus respuestas a las 7 preguntas de los chats (TODO_LO_PENDIENTE, sección 7, C1 a C7) | Tus respuestas |
| P11 | Horarios en que recibe cada cliente, como condición de la ruta (migración `0025`) | Tu respuesta a C7 |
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

## Mensaje 3: para cuando contestes las 7 preguntas

Cambia los `…` por tus respuestas:

> Parte desde la última versión de `main` y lee `docs/DIVISION_TRABAJO.md` y `docs/TODO_LO_PENDIENTE.md` (sección 7). Estas son mis respuestas a las preguntas de `docs/LO_QUE_DICEN_LOS_CHATS.md`: 1) … 2) … 3) … 4) … 5) … 6) … 7) … Haz P13 en un pull request (lo que se desprenda de las respuestas, con pruebas y actualizando `docs/conocimiento_brunen.md`) y, solo si la 7 es que sí, P11 en otro, con la migración 0025. No agregues funciones que no salgan de esas respuestas. Nada de datos reales de clientes en el repositorio. No uses el nombre de la operadora. Las decisiones, después de la última que haya en `docs/DECISIONES.md`. No publiques nada. Si algo necesita una decisión mía, pregúntame antes de construir.
