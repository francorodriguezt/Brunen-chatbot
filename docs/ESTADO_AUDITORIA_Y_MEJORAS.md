# Estado de la auditoría y las mejoras (checkpoint)

Sesión de auditoría del **2026-12-07, de 14:28 a 15:58** (ventana de 90 minutos pedida por Franco). Rama `main`. Commit de partida: `0583c5c`. Franco pidió no subir, ni publicar, ni aplicar migraciones en la base real sin autorización específica; **la dio paso a paso y todo quedó subido a GitHub (`66634b8`) y publicado el mismo 2026-12-07** (ver "Publicación").

## Estado del repositorio al cerrar
- Rama `main` igual a `origin/main` (último commit de la auditoría: `66634b8`). Sin cambios sin guardar. El CI de GitHub (`check` y `codeql`) terminó en verde para ese commit.
- Los PR 25 (P17, D144, documentos) y 26 (ESLint 10.16.0, Dependabot) quedaron **MERGED** al subir, porque sus commits ya estaban dentro.
- Línea base antes de cambiar nada: `npm run check` en 0, **2.210 pruebas**. Al cerrar, 2.234 pruebas (ver el último comando de abajo).
- **Migración `0025_indices_de_atencion.sql` aplicada en la base local y, el 2026-12-07, también en la real** (se comprobó con una consulta de solo lectura que existe `idx_avisos_telefono`).

## Publicación (2026-12-07, con la autorización de Franco)
1. Punto de restauración de la base antes de migrar: marcador `00001e5b-00000000-0000513a-af26da2313c98f2c0fc68b5e68e220b0` (`wrangler d1 time-travel restore brunen-chatbot --bookmark=…` si hubiera que volver atrás).
2. Migración `0025` en la base real (era la única pendiente).
3. Panel de administración (`brunen-admin`), versión `2c766a5e-0124-4964-92c4-9d5353f54584`.
4. Panel público y app del repartidor (`brunen-panel`), versión `e6ce56e6-7ec8-4941-b1c2-73f1aefa1c1c`.
5. Bot (`brunen-chatbot`), versión `3223cca1-85b4-4ebf-81b7-ec4a0c65bd7d`.
6. `npm run comprobar`: **9 de 9 en orden**.
Para volver atrás un Worker: `wrangler rollback` a la versión anterior (el índice no estorba y se puede dejar).

## Auditorías hechas (con evidencia)
| Área | Qué se revisó | Resultado |
|---|---|---|
| GitHub | PR, ramas, issues, alertas de Dependabot, de secretos y de CodeQL, Actions | 0 alertas abiertas; 2 PR abiertos (revisados); sin releases ni issues |
| Historial de Git | Patrones de claves en todo el historial (solo conteo de archivos) | Sin secretos reales. 339 coincidencias de `EAA…` son todas la librería `maplibre-gl.mjs` (falso positivo) |
| Dependencias | `npm audit`, `npm outdated` | 0 vulnerabilidades. Desactualizadas (menores): prettier 3.10.2, globals 17.15.0, wrangler 4.171.1 |
| Seguridad de las APIs | Firma del webhook, JWT de Access (solo RS256, falla cerrada), CSP, cookies (HttpOnly, SameSite=Strict, Secure), protección CSRF (JSON + `X-Panel` + `Origin`) en **todas** las rutas de escritura, qué se envía a la IA | Sólido; sin hallazgos |
| Base de datos | 24 migraciones, índices, claves, consultas con **13.700 pedidos** (el doble del volumen real), planes con `EXPLAIN QUERY PLAN` | Consultas calientes de 0 a 6 ms; "Cerrados", "Todos" y "Por pedir" entre 22 y 50 ms (ver pendientes) |
| Rendimiento del bot | Intérprete con 16 textos hostiles de 1.000 caracteres | 0,14 a 0,42 ms por mensaje (límite: 10 ms de CPU) |
| Bot, casos límite (simulador, datos ficticios) | Cantidades extremas, mensajes sin contexto, cambio de dirección en texto libre | 30, 70 y 150 bidones quedan "Pendiente_Confirmacion" con "Cantidad inusual" (no se confirman solos); 1.000 va a una persona; 0 pregunta cuántos; lo que no entiende va a una persona con su aviso |
| Panel (escritorio y 375 px) | Medición real: 97 elementos táctiles, tamaños, nombres accesibles, contraste, foco, scroll horizontal | Ningún elemento bajo 36 px, 0 problemas de contraste, sin scroll horizontal |
| App del repartidor | Service worker, cola sin señal, idempotencia de "Entregado" y de los vacíos | Red primero, nunca guarda `/api` ni `/admin`; reintentos seguros (estado + compensación de vacíos) |

## Mejoras implementadas (commits locales)
1. **Panel**: el pedido confirmado por el bot muestra "Confirmó: el bot, solo (revísalo si algo no calza)" y en el historial "el bot, solo" (`panel/admin/modulos/pedidos.js`, `formatos.js`).
2. **Panel, Hoy**: "Reparto de hoy… · 1 confirmada sola por el bot" (`src/reparto.ts`, `hoy.js`).
3. **Panel**: botón **"Volver a por confirmar"** en lo que confirmó el bot (D126 prometía poder deshacerlo y la pantalla no lo ofrecía). Verificado en pantalla.
4. **Bot**: un día pedido que no se puede (domingo, feriado, ya no alcanza) deja el pedido **en revisión** en vez de confirmarlo solo: el cliente no aceptó el otro día.
5. **Bot**: "¿para hoy se puede?" antes de las 9:00 ya no promete "te lo llevamos hoy" (contradecía D128).
6. **Bot**: un pedido que habla de vacíos sale como "para revisar", no como pedido normal.
7. **Bot**: de una indicación ("toquen el timbre") se guarda solo la frase, no el mensaje entero.
8. **Bot**: "pedí 3 y me llegaron 2" es un reclamo.
9. **Pruebas**: rendimiento del intérprete con textos hostiles (`tests/rendimiento-interprete.test.ts`) y casos nuevos de lo anterior.
10. **CRM, ficha del cliente: "Atención reciente"** (reclamos, facturas, pagos y comprobantes del cliente, de todos sus teléfonos, los 10 más nuevos). Muestra solo tipo, resumen, estado y quién lo resolvió; **sin el mensaje completo del cliente** (el resumen lo arma el bot y, solo en el motivo de una cancelación, cita hasta 300 caracteres de lo que dijo, como ya hace la pestaña Avisos), y deja fuera los avisos de pedido (esos se ven en el pedido). Con su prueba de API (`tests/panel.test.ts`) y verificado en pantalla con un cliente de prueba. Archivos: `src/repositorio.ts` (`avisosDeCliente`), `src/panel/clientes-api.ts`, `panel/admin/modulos/clientes.js`, `migrations/0025_indices_de_atencion.sql`.
11. **Panel, celular (375 px)**: en el "Pedido fijo" de la ficha, "cada" y "días" se partían letra por letra y los campos quedaban comprimidos. Ahora las filas de la ficha pasan a la línea siguiente cuando no caben y los campos cortos conservan su ancho (`panel/estilos.css`, solo CSS). Verificado en 375 px y en escritorio.

## Descartado con evidencia
- **Índice `pedidos(creado_en)`** para acelerar "Cerrados" y "Todos": se había propuesto y se probó. `EXPLAIN QUERY PLAN` muestra que SQLite **no lo usa** ("Cerrados" filtra con `idx_pedidos_estado` y ordena aparte; "Todos" ordena primero por un `CASE` sobre el estado y recorre la tabla). Habría ocupado espacio y encarecido cada escritura sin ganar nada, así que **no está en la migración**. Se corrigió antes de aplicarse en cualquier base real.

## Archivos modificados en la sesión
`src/reparto.ts`, `src/interprete.ts`, `src/motor.ts`, `src/textos.ts`, `src/repositorio.ts`, `src/panel/clientes-api.ts`, `panel/admin/modulos/{pedidos,formatos,hoy,clientes}.js`, `migrations/0025_indices_de_atencion.sql`, `tests/{flujo,reparto,panel,panel-modulos}.test.*`, `tests/rendimiento-interprete.test.ts`, `docs/{DECISIONES,conocimiento_brunen,PENDIENTES,ESTADO_AUDITORIA_Y_MEJORAS}.md`. Más lo que traen los PR 25 y 26 (documentos y `package.json`/`package-lock.json`).

## Problemas encontrados que NO se corrigieron
- **Medio — "Cerrados" y "Todos" recorren toda la tabla `pedidos`** para ordenar (22 a 40 ms con 13.700 filas en la base local; hoy sin impacto, crece con el historial). Un índice simple no lo arregla (ver "Descartado"). Opciones cuando haga falta: leer cada estado por separado con su `LIMIT` y juntar en el código, o dejar "Todos" solo con filtro de fechas. Con el volumen actual (unas 14 filas diarias) no urge.
- **Medio — sin claves foráneas** en la base (la integridad se cuida en el código y está probada). Decisión consciente; agregarlas a D1 exige recrear tablas.
- **Bajo** — `wrangler` 4.171.1 y prettier 3.10.2 disponibles. El simulador muestra "¡Anotado!" a un "efectivo" sin pedido (en producción se corrige y va a una persona).
- **Decisiones de Franco pendientes** (TODO_LO_PENDIENTE, ítem 46e): confirmar solo cuando el tamaño es el de siempre, varias direcciones por ficha (P18), "disculpen la demora" como cierre y el tope de pedidos por día.
- **No verificado**: nada de lo nuevo se probó por WhatsApp real; el panel se probó solo en local con datos ficticios. En producción solo se comprobó con `npm run comprobar` (9 de 9: salud, firma falsa rechazada, portada, repartidor y Access), que no abre fichas ni manda mensajes.

## Próximo paso exacto
1. **Probar por WhatsApp** de punta a punta (guion en `docs/PRUEBAS.md`) con tu número y unos pocos clientes conocidos. Es lo que falta para confiar en lo publicado.
2. Mirar en el panel la ficha de un cliente real con reclamos ("Atención reciente") y un pedido que haya confirmado el bot ("Confirmó: el bot, solo").
3. Revisar la analítica de CPU del bot unos días después de publicar (el límite es 10 ms).
4. Después: las decisiones del ítem 46e y P18 (varias direcciones por ficha, migración `0029`: hasta la `0028` ya se usaron).

## Comandos para retomar
```powershell
cd <carpeta del proyecto>
git status -sb ; git log --oneline -5
npm.cmd run check
npm.cmd run probar-bot -- --hora 2026-12-08T10:00 "/cliente" "2 de 20"
npm.cmd run paquete
```
