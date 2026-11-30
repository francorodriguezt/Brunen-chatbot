# Quién hace qué: el Proyecto o este computador

Al 2026-11-29. La lista completa, con lo que te toca a ti, al dueño y a la operadora, está en [TODO_LO_PENDIENTE.md](TODO_LO_PENDIENTE.md).

**Regla:** el **Proyecto** escribe código y documentos y entrega pull requests. **Este computador** revisa, une, publica, aplica migraciones y toca la base, la planilla y los archivos locales. No trabajan lo mismo a la vez.

## Le toca a este computador

| # | Qué | Archivos que toma |
|---|---|---|
| C1 ✔ | Revisar el PR 9 (Tech Provider), resolver el choque y unirlo | los del PR 9 |
| C2 ✔ | Respaldo completo: que la copia en la planilla incluya pagos, rendiciones y condiciones de clientes, y que la restauración los devuelva | `src/respaldo.ts`, `scripts/restaurar*`, `docs/RESPALDO.md` |
| C3 ✔ | Poner al día la guía de uso y las listas de pendientes | `docs/GUIA_PANEL.md`, `PENDIENTES.md`, `PREGUNTAS_ABIERTAS.md` |
| C4 ✔ | Medido el 2026-11-29: la tarea de cada 5 minutos pasa de los 10 ms del plan gratis (detalle en PENDIENTES) | ninguno |
| C4b ✔ | Bajar ese uso de CPU (D119); falta medirlo publicado | `src/vigia.ts`, `src/alertasReparto.ts` |
| C5 | Publicar y correr `npm run comprobar` (con permiso) | — |
| C6 | Avisos al teléfono: claves, secretos y prueba en un iPhone (con permiso) | `wrangler.toml`, `wrangler.panel.toml` |
| C7 | Cuando haya datos o respuestas: acceso de la operadora, planilla definitiva, historial del Excel, privacidad, conexión del número | — |

## Le toca al Proyecto

| # | Qué | Punto de LO_QUE_FALTA |
|---|---|---|
| P1 | Una forma explícita de "abrir a todos" en `NUMEROS_PERMITIDOS` | 7 |
| P2 | Ver la foto de los comprobantes en el panel (hoy solo va a Telegram, sin configurar) | — |
| P3 | Quitar botones sin uso de Telegram; `npm audit`, CodeQL y Dependabot; subir wrangler | 91, 94, 92 |
| P4 | Borrador del registro de tratamientos y plan B si el bot se cae | 115 |
| P5 | La "y" repetida en la app del repartidor; acotar por fecha "Cerrados" y "Todos" | 88 |
| P6 | Después: tipos con `wrangler types`, Prettier y ESLint, separar `app.js`, mejoras de ruta y pantallas | 79–85, 87, 89, 93, 95–97 |

C2, C3 y C4b ya terminaron: el Proyecto puede tocar todo desde la última versión de `main`.

## Mensaje para pegar en el Proyecto

Pégalo cuando te avise que `main` ya tiene el PR 9.

> Parte desde la última versión de `main` y lee `docs/DIVISION_TRABAJO.md`. Los PR 2 a 9 ya están unidos (D117 corrige fallas encontradas al revisarlos: léela). Construye en pull requests separados, en este orden: (P1) una forma explícita de "abrir a todos" en `NUMEROS_PERMITIDOS`, sin que una lista vacía signifique todos; (P2) ver la foto de los comprobantes en el panel, con acceso solo de administrador, plazo de borrado y sin costo mensual; (P3) quitar los botones sin uso de Telegram, sumar `npm audit`, CodeQL y Dependabot y subir wrangler; (P4) borrador del registro de tratamientos y un plan B escrito si el bot se cae; (P5) la "y" repetida en la app del repartidor y acotar por fecha "Cerrados" y "Todos". No toques `src/respaldo.ts`, `scripts/restaurar*` ni `docs/GUIA_PANEL.md`: los está cambiando mi computador. No uses el nombre de la operadora. No publiques nada. Si algo necesita una decisión mía, pregúntame antes de construir.
