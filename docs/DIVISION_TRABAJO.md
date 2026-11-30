# Quién hace qué: el Proyecto o este computador

Al 2026-11-30 (noche). La lista completa, con lo que te toca a ti, al dueño y a la operadora, está en [TODO_LO_PENDIENTE.md](TODO_LO_PENDIENTE.md).

**Regla:** el **Proyecto** escribe código y documentos y entrega pull requests. **Este computador** revisa, une, publica, aplica migraciones y toca la base, la planilla y los archivos locales. Cuando trabajan a la vez, cada uno toca **solo sus archivos**.

**Cómo está:** publicado todo hasta D120. El Proyecto entregó P1 a P5 y P8, ya unidos a `main` (D130 a D136); falta publicarlos junto con D121 a D123.

## Mientras trabajan en paralelo

| Quién | Archivos que toma |
|---|---|
| Este computador | Lo que salga de las pruebas del bot: `src/interprete.ts`, `src/contexto.ts`, `src/llegada.ts`, `src/motor.ts`, `src/textos.ts`, `src/flujo.ts`, `src/llm.ts`, `src/fechas.ts`, `src/comunas.ts`, `tests/mensajes.json` y sus pruebas; `scripts/probar*` y los documentos de pruebas |
| Proyecto | El resto de lo que pidan sus puntos. Si necesita una migración, es la `0025`. Decisiones desde la D137 (aquí se usan D124 a D129) |

## Le toca a este computador

| # | Qué |
|---|---|
| C14 | Publicar lo que está en `main` (migraciones `0023` y `0024`, tres Workers y `npm run comprobar`), con permiso |
| C11 | Desde el 2026-12-01, ver las copias nocturnas en la planilla y la CPU en la analítica |
| C15 | Acompañar las pruebas ([PRUEBAS.md](PRUEBAS.md)) y corregir lo que el bot entienda mal |
| C6 | Avisos al teléfono: claves, secretos y prueba en un iPhone (con permiso) |
| C7 | Cuando haya datos o respuestas: acceso de la operadora, planilla definitiva, historial del Excel, privacidad, conexión del número |

## Le toca al Proyecto

| # | Qué | Punto de LO_QUE_FALTA |
|---|---|---|
| P6a | Subir la `compatibility_date`, tipos de `Env` con `wrangler types`, Prettier y ESLint | 92, 93, 95 |
| P6b | Separar `panel/admin/app.js` en módulos con pruebas de pantalla | 89 |
| P9 | Estado "En curso" en una parada, navegación abajo en el teléfono y tablas anchas | 83, 84, 85 |
| P10 | Panel de administración instalable en el celular | 87 |
| P11 | Horarios de clientes como condición de la ruta (preguntar antes si hace falta) | 80 |

## Mensaje para pegar en el Proyecto

> Parte desde la última versión de `main` (incluye cambios míos en `panel/admin/app.js` y `panel/admin/index.html`) y lee `docs/DIVISION_TRABAJO.md`. Tus puntos P1 a P5 y P8 ya están unidos. Construye en pull requests separados, en este orden: (P6a) subir la `compatibility_date`, tipos de `Env` con `wrangler types`, Prettier y ESLint, sin cambiar el comportamiento y sin reformatear los archivos que estoy tocando; (P6b) separar `panel/admin/app.js` en módulos con pruebas, sin cambiar lo que se ve; (P9) estado "En curso" en una parada, navegación abajo en el teléfono y tablas anchas; (P10) panel de administración instalable en el celular. En paralelo, desde el computador se corrige el bot con lo que salga de las pruebas: no toques `src/interprete.ts`, `src/contexto.ts`, `src/llegada.ts`, `src/motor.ts`, `src/textos.ts`, `src/flujo.ts`, `src/llm.ts`, `src/fechas.ts`, `src/comunas.ts` ni `tests/mensajes.json`. Si necesitas una migración, es la 0025; las decisiones, desde la D137. No uses el nombre de la operadora. No publiques nada. Si algo necesita una decisión mía, pregúntame antes de construir.
