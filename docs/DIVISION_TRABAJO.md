# Quién hace qué: el Proyecto o este computador

Al 2026-12-01. La lista completa, con lo que te toca a ti, al dueño y a la operadora, está en [TODO_LO_PENDIENTE.md](TODO_LO_PENDIENTE.md).

**Regla:** el **Proyecto** escribe código y documentos y entrega pull requests. **Este computador** revisa, une, publica, aplica migraciones y toca la base, la planilla y los archivos locales. Cuando trabajan a la vez, cada uno toca **solo sus archivos**.

**Cómo está:** publicado todo hasta D120. El Proyecto entregó todo lo pedido (P1 a P6b, P8 a P10 y P12), ya unido a `main` y revisado (D125); no hay pull requests abiertos. Falta publicar.

**Recomendación:** antes de pedir funciones nuevas, publicar y probar. Lo siguiente del Proyecto sale de tus respuestas y de lo que aparezca en las pruebas.

## Le toca a este computador

| # | Qué |
|---|---|
| C14 | Publicar lo que está en `main` (migraciones `0023` y `0024`, tres Workers y `npm run comprobar`), con permiso |
| C11 | Ver las copias nocturnas en la planilla y la CPU en la analítica |
| C15 | Acompañar las pruebas ([PRUEBAS.md](PRUEBAS.md)) y corregir lo que el bot entienda mal |
| C6 | Avisos al teléfono: claves, secretos y prueba en un iPhone (con permiso) |
| C7 | Cuando haya datos o respuestas: acceso de la operadora, planilla definitiva, historial del Excel, privacidad, conexión del número |

## Le toca al Proyecto (cuando contestes)

| # | Qué | Depende de |
|---|---|---|
| P13 | Aplicar tus respuestas a las 7 preguntas de los chats (TODO_LO_PENDIENTE, sección 4) | Tus respuestas |
| P11 | Horarios en que recibe cada cliente, como condición de la ruta (migración `0025`) | Tu respuesta a la pregunta 7 |
| P14 | Avisar al repartidor si la ruta cambia sin volver a publicarse (78) y confirmar el `changes = 0` de D1 (97) | Lo que muestre el día de prueba |

## Mensaje para pegar en el Proyecto

Úsalo cuando tengas las respuestas (cámbialas donde dice `…`):

> Parte desde la última versión de `main` y lee `docs/DIVISION_TRABAJO.md` y `docs/TODO_LO_PENDIENTE.md` (sección 4). Todo lo anterior está unido. Estas son mis respuestas a las preguntas de `docs/LO_QUE_DICEN_LOS_CHATS.md`: 1) … 2) … 3) … 4) … 5) … 6) … 7) … Haz P13 en un pull request (lo que se desprenda de las respuestas, con pruebas y actualizando `docs/conocimiento_brunen.md`) y, solo si la 7 es que sí, P11 en otro, con la migración 0025. No agregues funciones que no salgan de esas respuestas. Nada de datos reales de clientes en el repositorio. No uses el nombre de la operadora. Las decisiones, desde la D142. No publiques nada. Si algo necesita una decisión mía, pregúntame antes de construir.
