# Quién hace qué: el Proyecto o este computador

Al 2026-11-30 (noche). La lista completa, con lo que te toca a ti, al dueño y a la operadora, está en [TODO_LO_PENDIENTE.md](TODO_LO_PENDIENTE.md).

**Regla:** el **Proyecto** escribe código y documentos y entrega pull requests. **Este computador** revisa, une, publica, aplica migraciones y toca la base, la planilla y los archivos locales. Cuando trabajan a la vez, cada uno toca **solo sus archivos**.

**Cómo está:** publicado todo hasta D120. El Proyecto entregó P1 a P5 y P8, ya unidos a `main` (D130 a D136); falta publicarlos junto con D121 a D123.

**Los chats:** los tiene el Proyecto (se le mandaron el 27-11, D103 y D110). Este computador no los tiene, y las mejoras del bot del 30-11 (D121 y D123) se probaron solo con frases inventadas. Por eso su primer encargo es volver a medir con ellos.

## Mientras trabajan en paralelo

| Quién | Archivos que toma |
|---|---|
| Proyecto, mientras hace P12 | El intérprete y las respuestas del bot: `src/interprete.ts`, `src/contexto.ts`, `src/llegada.ts`, `src/motor.ts`, `src/textos.ts`, `src/flujo.ts`, `src/llm.ts`, `src/fechas.ts`, `src/comunas.ts`, `tests/mensajes.json` y sus pruebas |
| Este computador, mientras tanto | Publicar, la base y la planilla; documentos de pruebas |

Si el Proyecto necesita una migración, es la `0025`. Sus decisiones van desde la D137; aquí se usan D124 a D129.

## Le toca a este computador

| # | Qué |
|---|---|
| C14 | Revisar y unir lo que entregue P12 y publicar lo de `main` (migraciones `0023` y `0024`, tres Workers y `npm run comprobar`), con permiso |
| C11 | Desde el 2026-12-01, ver las copias nocturnas en la planilla y la CPU en la analítica |
| C15 | Acompañar las pruebas ([PRUEBAS.md](PRUEBAS.md)) y corregir lo que el bot entienda mal |
| C6 | Avisos al teléfono: claves, secretos y prueba en un iPhone (con permiso) |
| C7 | Cuando haya datos o respuestas: acceso de la operadora, planilla definitiva, historial del Excel, privacidad, conexión del número |

## Le toca al Proyecto

| # | Qué | Punto de LO_QUE_FALTA |
|---|---|---|
| P12 | **Volver a medir el bot con los chats**, corregir lo que no entienda y decir qué información de los chats aún no está en el proyecto | 61, 44 |
| P6a | Subir la `compatibility_date`, tipos de `Env` con `wrangler types`, Prettier y ESLint | 92, 93, 95 |
| P6b | Separar `panel/admin/app.js` en módulos con pruebas de pantalla | 89 |
| P9 | Estado "En curso" en una parada, navegación abajo en el teléfono y tablas anchas | 83, 84, 85 |
| P10 | Panel de administración instalable en el celular | 87 |
| P11 | Horarios de clientes como condición de la ruta (preguntar antes si hace falta) | 80 |

## Mensaje para pegar en el Proyecto

> Parte desde la última versión de `main` y lee `docs/DIVISION_TRABAJO.md`. Tus puntos P1 a P5 y P8 ya están unidos. Primero, y en un pull request aparte, haz P12: con los chats de WhatsApp que te mandé el 27 de noviembre, corre `npm run medir-bot` con la versión actual de `main` (si ya no los tienes, pídemelos y te vuelvo a enviar el zip). Dime cuántos mensajes de clientes entiende ahora comparado con antes, corrige lo que entienda mal con sus pruebas, y haz una lista de la información importante de los chats que todavía no esté en `docs/conocimiento_brunen.md` ni en el bot: cómo responde el equipo, qué hacen cuando un cliente pregunta la hora de llegada, precios o condiciones que mencionen, preguntas frecuentes y cualquier regla del negocio. Lo que sea dudoso pregúntamelo, no lo des por cierto. Nada de nombres, teléfonos, direcciones ni mensajes textuales de clientes en el repositorio, en el pull request ni en las pruebas: los ejemplos van reescritos con datos ficticios. Después, en pull requests separados y en este orden: (P6a) subir la `compatibility_date`, tipos de `Env` con `wrangler types`, Prettier y ESLint, sin cambiar el comportamiento; (P6b) separar `panel/admin/app.js` en módulos con pruebas, sin cambiar lo que se ve; (P9) estado "En curso" en una parada, navegación abajo en el teléfono y tablas anchas; (P10) panel de administración instalable en el celular. Si necesitas una migración, es la 0025; las decisiones, desde la D137. No uses el nombre de la operadora. No publiques nada. Si algo necesita una decisión mía, pregúntame antes de construir.
