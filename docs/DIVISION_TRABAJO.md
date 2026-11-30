# Quién hace qué: el Proyecto o este computador

Al 2026-11-30 (tarde). La lista completa, con lo que te toca a ti, al dueño y a la operadora, está en [TODO_LO_PENDIENTE.md](TODO_LO_PENDIENTE.md).

**Regla:** el **Proyecto** escribe código y documentos y entrega pull requests. **Este computador** revisa, une, publica, aplica migraciones y toca la base, la planilla y los archivos locales. Cuando trabajan a la vez, cada uno toca **solo sus archivos**.

**Cómo está:** publicado todo hasta D120. El Proyecto todavía no ha entregado nada desde el PR 9.

## Mientras trabajan en paralelo (2026-11-30)

| Quién | Archivos que toma |
|---|---|
| Este computador | `src/interprete.ts`, `src/contexto.ts`, `src/llegada.ts`, `src/motor.ts`, `src/textos.ts`, `src/flujo.ts`, `src/llm.ts`, `src/fechas.ts`, `src/comunas.ts`, `tests/mensajes.json` y sus pruebas, `panel/estilos.css`, `scripts/probar*` (más una línea en `package.json`) y los documentos de pruebas |
| Proyecto | El resto de lo que pidan sus puntos; `src/atencion.ts` solo lo mínimo para P2; si necesita una migración, es la `0025` (la `0023` es de D122 y la `0024`, de D132) |

## Le toca a este computador

Ya hechos: revisar y unir el PR 9, el respaldo de cobros (D118), poner al día la guía y las listas, bajar la CPU de la tarea de cada 5 minutos (D119), hacer las copias nocturnas por tandas (D120) y publicar todo hasta D120.

| # | Qué |
|---|---|
| C12 | Mejorar el intérprete y las respuestas del bot, y revisar que ningún texto prometa avisos que nadie recibe (antes P7) |
| C13 | Escribir qué falta para empezar las pruebas y un guion de mensajes de prueba |
| C11 | Medir la CPU en la analítica; desde el 2026-12-01, ver las copias nocturnas en la planilla |
| C6 | Avisos al teléfono: claves, secretos y prueba en un iPhone (con permiso) |
| C7 | Cuando haya datos o respuestas: acceso de la operadora, planilla definitiva, historial del Excel, privacidad, conexión del número |

## Le toca al Proyecto

| # | Qué | Punto de LO_QUE_FALTA |
|---|---|---|
| P1 | Una forma explícita de "abrir a todos" en `NUMEROS_PERMITIDOS` | 7 |
| P2 | Ver la foto de los comprobantes en el panel (hoy solo va a Telegram, sin configurar) | — |
| P3 | Quitar botones sin uso de Telegram; `npm audit`, CodeQL y Dependabot; subir wrangler y las acciones de GitHub que aún usan Node 20 | 91, 94, 92 |
| P4 | Borrador del registro de tratamientos y plan B si el bot se cae | 115 |
| P5 | La "y" repetida en la app del repartidor; acotar por fecha "Cerrados" y "Todos" | 88 |
| P8 | Copiar a la planilla los pedidos fijos y los días sin reparto, y devolverlos al restaurar (como las copias de D120) | — |
| P6 | Después: tipos con `wrangler types`, Prettier y ESLint, separar `app.js`, mejoras de ruta y pantallas | 79–85, 87, 89, 93, 95–97 |

## Mensaje para pegar en el Proyecto

> Parte desde la última versión de `main` y lee `docs/DIVISION_TRABAJO.md`. Los PR 2 a 9 ya están unidos y todo hasta D120 está publicado. Construye en pull requests separados, en este orden: (P1) una forma explícita de "abrir a todos" en `NUMEROS_PERMITIDOS`, sin que una lista vacía signifique todos; (P2) ver la foto de los comprobantes en el panel, con acceso solo de administrador, plazo de borrado y sin costo mensual; (P3) quitar los botones sin uso de Telegram, sumar `npm audit`, CodeQL y Dependabot, subir wrangler y actualizar `actions/checkout` y `actions/setup-node`; (P4) borrador del registro de tratamientos y un plan B escrito si el bot se cae; (P5) la "y" repetida en la app del repartidor y acotar por fecha "Cerrados" y "Todos"; y al final (P8) copiar a la planilla los pedidos fijos y los días sin reparto. Lee D118 a D120 antes de tocar el respaldo o la tarea programada. En paralelo, desde el computador se están trabajando el intérprete y las respuestas del bot y los estilos del panel: no toques `src/interprete.ts`, `src/motor.ts`, `src/textos.ts`, `src/flujo.ts`, `src/llm.ts`, `src/fechas.ts`, `src/comunas.ts`, `tests/mensajes.json` ni `panel/estilos.css`; si P2 necesita cambiar `src/atencion.ts`, que sea lo mínimo y dilo en el PR. Si necesitas una migración, es la 0025. No uses el nombre de la operadora. No publiques nada. Si algo necesita una decisión mía, pregúntame antes de construir.
