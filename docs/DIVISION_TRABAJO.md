# Quién hace qué: el Proyecto o este computador

Al 2026-11-30. La lista completa, con lo que te toca a ti, al dueño y a la operadora, está en [TODO_LO_PENDIENTE.md](TODO_LO_PENDIENTE.md).

**Regla:** el **Proyecto** escribe código y documentos y entrega pull requests. **Este computador** revisa, une, publica, aplica migraciones y toca la base, la planilla y los archivos locales. No trabajan lo mismo a la vez.

**Cómo está:** el Proyecto no ha entregado nada desde el PR 9 y sus ocho ramas ya están unidas.

## Le toca a este computador (en este orden)

Ya hechos: revisar y unir el PR 9, el respaldo de cobros (D118), poner al día la guía y las listas, bajar la CPU de la tarea de cada 5 minutos (D119) y hacer las copias nocturnas por tandas, con aviso si no se completan (D120).

| # | Qué | Archivos que toma |
|---|---|---|
| C5 | Publicar D116, D118, D119 y D120, y correr `npm run comprobar` (con permiso) | — |
| C11 | Unas horas después: medir la CPU; al día siguiente: ver las hojas de respaldo en la planilla | — |
| C6 | Avisos al teléfono: claves, secretos y prueba en un iPhone (con permiso) | `wrangler.toml`, `wrangler.panel.toml` |
| C7 | Cuando haya datos o respuestas: acceso de la operadora, planilla definitiva, historial del Excel, privacidad, conexión del número | — |

## Le toca al Proyecto

| # | Qué | Punto de LO_QUE_FALTA |
|---|---|---|
| P1 | Una forma explícita de "abrir a todos" en `NUMEROS_PERMITIDOS` | 7 |
| P7 | Revisar que ningún texto del bot ni del panel prometa avisos que nadie recibe (Telegram no está configurado) | — |
| P2 | Ver la foto de los comprobantes en el panel (hoy solo va a Telegram, sin configurar) | — |
| P3 | Quitar botones sin uso de Telegram; `npm audit`, CodeQL y Dependabot; subir wrangler y las acciones de GitHub que aún usan Node 20 | 91, 94, 92 |
| P4 | Borrador del registro de tratamientos y plan B si el bot se cae | 115 |
| P5 | La "y" repetida en la app del repartidor; acotar por fecha "Cerrados" y "Todos" | 88 |
| P8 | Copiar a la planilla los pedidos fijos y los días sin reparto, y devolverlos al restaurar (como las copias de D120) | — |
| P6 | Después: tipos con `wrangler types`, Prettier y ESLint, separar `app.js`, mejoras de ruta y pantallas | 79–85, 87, 89, 93, 95–97 |

## Mensaje para pegar en el Proyecto

> Parte desde la última versión de `main` y lee `docs/DIVISION_TRABAJO.md`. Los PR 2 a 9 ya están unidos (D117 corrige fallas encontradas al revisarlos: léela). Construye en pull requests separados, en este orden: (P1) una forma explícita de "abrir a todos" en `NUMEROS_PERMITIDOS`, sin que una lista vacía signifique todos; (P7) revisar que ningún texto del bot ni del panel prometa avisos que nadie recibe, porque Telegram no está configurado; (P2) ver la foto de los comprobantes en el panel, con acceso solo de administrador, plazo de borrado y sin costo mensual; (P3) quitar los botones sin uso de Telegram, sumar `npm audit`, CodeQL y Dependabot, subir wrangler y actualizar `actions/checkout` y `actions/setup-node`; (P4) borrador del registro de tratamientos y un plan B escrito si el bot se cae; (P5) la "y" repetida en la app del repartidor y acotar por fecha "Cerrados" y "Todos"; y al final (P8) copiar a la planilla los pedidos fijos y los días sin reparto. Lee D118 a D120 antes de tocar el respaldo o la tarea programada. No uses el nombre de la operadora. No publiques nada. Si algo necesita una decisión mía, pregúntame antes de construir.
