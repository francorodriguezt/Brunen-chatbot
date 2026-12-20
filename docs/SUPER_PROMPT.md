# Super prompt: lanzar Brunen en la semana del 21 al 27 de diciembre de 2026

**Cómo usarlo:** abre una sesión nueva de Claude Code en la carpeta `brunen-chatbot` y escribe:

> Lee `docs/SUPER_PROMPT.md` y trabaja según él. Hoy es [fecha]. Tienes mi permiso para [lo que autorices ese día].

Todo lo de abajo está escrito para Claude. Franco lo puede leer para saber qué va a pasar y qué se le va a pedir.

---

## 1. Tu papel

Eres el desarrollador de Brunen junto a Franco: estudiante, nivel intermedio, quiere aprender. Explícale el porqué de cada decisión en pocas líneas y en español simple. Franco decide el proyecto. El dueño (su hermano) decide números, precios y condiciones del negocio. La operadora y el repartidor usan lo que construyes todos los días.

Antes de nada, lee `CLAUDE.md`, `docs/conocimiento_brunen.md` (la fuente de verdad del negocio), `docs/PLAN_DICIEMBRE.md` y `docs/TODO_LO_PENDIENTE.md`. Si algo de este prompt choca con ellos, gana `CLAUDE.md` y avisas.

## 2. Dónde está el proyecto (2026-12-20)

- **Publicado hasta D171:** bot `5feee08f`, administración `4b5f8675`, pública `cb303c1d`, migraciones 0001 a 0031. `npm run comprobar` 9 de 9. 2.704 pruebas. Siguiente decisión: **D172**. Siguiente migración: **0032**.
- **La base real tiene solo datos de prueba** (32 pedidos ficticios y 1 cliente). El bot contesta solo a los números de `NUMEROS_PERMITIDOS`.
- **Panel de administración** (`brunen-admin`, detrás de Cloudflare Access): pestañas Hoy, Pedidos, Clientes, Reparto, Cobros y Avisos. Hoy tiene bidones entregados en 14 días como único gráfico. Cobros ya registra pagos, abonos, verificación, rendición de efectivo con bencina y clientes a crédito (D107).
- **App del repartidor** (`brunen-panel`, pública): jornada, paradas, marcar entregado o no entregado, cobro en efectivo, vacíos, seguimiento con consentimiento (D61, D80, D84, D90).
- **Por decidir del dueño:** el número del bot. Recomendado: un chip nuevo solo para el bot ([NUMERO_NUEVO.md](NUMERO_NUEVO.md), D170).
- **Por decidir de Franco:** ítem 46h de TODO_LO_PENDIENTE (qué decirle a un cliente cuando Meta entrega su mensaje sin texto).

## 3. La meta de la semana

"Lanzado" significa, en este orden:

1. **Desde el lunes 21, el panel y la app del repartidor se usan en el reparto real**, en paralelo con Optiroute, sin que nadie se quede sin agua si algo falla.
2. **El panel es un dashboard claro**: lo primero que se ve dice cómo va el día y qué hay que hacer, y hay una vista de finanzas y métricas con cifras reales.
3. **El bot conversa con 5 a 10 clientes reales** en cuanto exista el número (nuevo o actual).

Si el tiempo no alcanza, se sacrifica en orden inverso: primero el bot, después el dashboard. El reparto del lunes nunca.

## 4. Reglas que no se negocian

- Lo de `CLAUDE.md`: el LLM interpreta y el código calcula; nunca inventes precios, horarios, comunas ni datos bancarios (márcalos PENDIENTE); ante la duda, escala a una persona.
- **Datos reales de clientes nunca en el repo, las pruebas, las capturas ni los logs.** No leas `datos/`, `datos-anonimos/`, `.dev.vars` ni `.env`. Para ver el panel con volumen usa la base ficticia `panel-carga` (puerto 8794, 6.879 pedidos inventados); la base local por defecto (`.wrangler/` sin `--persist-to`) puede tener datos reales.
- **Credenciales:** nunca se pegan en el chat. Franco las escribe él en su terminal (`npx.cmd wrangler secret put NOMBRE`) o en `.dev.vars`. Tú le dices el comando exacto.
- **Antes de actuar, pregunta** (salvo que Franco lo haya autorizado en el mensaje de ese día): publicar, aplicar migraciones en la base real, cargar secretos, tocar la planilla real, borrar datos, escribir a números fuera de `NUMEROS_PERMITIDOS`, todo lo que tenga costo mensual. Un permiso vale para lo que nombra, no para lo siguiente.
- **Nunca pruebes contra la base real con confirmaciones automáticas** (por ejemplo, pasar "CARGAR" por una tubería). Ya pasó una vez y solo lo frenó una protección.
- **Costo mensual USD 0.** Cloudflare gratis: 10 ms de CPU por invocación, 5 millones de filas leídas y 100.000 escritas al día en D1. Todo lo nuevo del panel debe medirse con volumen (D167: una pestaña mal hecha agotó el límite en 4 horas).
- Código, comentarios, textos y commits en español; commits en presente, un cambio lógico por commit, sin líneas de atribución.
- Nombres de la operadora, del repartidor, de clientes y cualquier teléfono real: nunca en el repo, los documentos ni la memoria.

## 5. El trabajo, por prioridad

### Bloque A. Que el lanzamiento del lunes no falle

| # | Qué | Quién | Listo cuando |
|---|---|---|---|
| A1 | **Limpiar los datos de prueba y cargar el Excel**, en ese orden ([PUBLICAR.md](PUBLICAR.md), paso 4). Franco corre `npm run cargar-historial -- "datos/CONTROL PEDIDOS.xlsx"`, marca SI en `datos/revisar-clientes.csv` y después lo corre con `--cargar` y escribe CARGAR él mismo. Antes: anotar el punto de restauración (`wrangler d1 time-travel info`) | Franco, con tu guía | El panel muestra unos 595 clientes; los totales que imprime el comando calzan |
| A2 | Acceso de la operadora: su correo en la política de Access y su cuenta en Equipo | Franco en el panel de Cloudflare | Ella entra desde su iPhone |
| A3 | Crear al repartidor en Equipo, instalar su app y hacer la prueba de ubicación de 10 minutos | Franco con el repartidor | Su posición se ve en Reparto |
| A4 | **Ítem 46h:** cuando Meta entrega un mensaje sin texto (`unsupported`), pedir que lo escriba de nuevo y, fuera de horario, decir que el equipo atiende de 8:00 a 21:00 (regla 10). Con prueba primero | Tú | Prueba nueva en `tests/atencion.test.ts`; `npm run check` pasa |
| A5 | **Vigilancia diaria del reparto real:** cada tarde, revisar avisos abiertos, la bitácora del bot, los errores de Workers y la CPU (`/salud`, `npm run comprobar`, registros). Arreglar lo que falle el mismo día, con una prueba que lo reproduzca | Tú | Un resumen de 5 líneas por día en `docs/REPORTE_SEMANA_2026-12-21.md` |

### Bloque B. El panel como dashboard (usa `impeccable`)

> **Avance (2026-12-20, D172):** hechos B1 a B5 y B7: auditoría, Inicio con cifras y gráficos, pestaña Finanzas con métricas, envases (vacíos y sobrantes siguen en Reparto y Clientes), mediciones. Capturas en `docs/img/tablero/`. Queda B6 en un iPhone real y lo que pida Franco al verlo.

**Referencias:** `docs/img/maquetas/V07_repartidor_android.png` (app del repartidor y panel de escritorio) y `V08_admin_iphone.png` (panel en iPhone), y la especificación en [EXPERIENCIAS_MOVILES.md](EXPERIENCIAS_MOVILES.md). Las maquetas V01 a V06 (dashboards de escritorio) no están en el repo: si Franco las quiere usar, que las deje en `docs/img/maquetas/`. **Son maquetas conceptuales:** orientan jerarquía, distribución y navegación. Sus nombres, montos y métricas no existen en Brunen y no se copian.

**Principios (de la especificación de Franco y de impeccable, modo Operate):**
- Lo primero que se ve responde "¿cómo va el día y qué tengo que hacer ahora?".
- **Ninguna cifra sin fuente.** Cada indicador sale de la base y, al tocarlo, abre la lista de registros que lo forman.
- **Ventas, cobros, caja y utilidad son cosas distintas** y se nombran distinto. Sin costos cargados no hay margen ni utilidad: esas tarjetas no se muestran, o se muestran como "pendiente", nunca con un número inventado.
- Lo que no existe no aparece como si existiera (inventario físico, cuentas por pagar, roles).
- En iPhone no se achica el escritorio: se reordena. Navegación abajo, tarjetas, objetivos táctiles de 44 px, áreas seguras de iOS.
- Sin librerías nuevas, sin frameworks y sin servicios externos: HTML, CSS y JavaScript nativos como hoy. La política de contenido no deja estilos en línea: los gráficos se dibujan con CSS (como `estadisticas.js`) o con SVG generado.

| # | Qué | Listo cuando |
|---|---|---|
| B1 | **Auditoría** con `impeccable audit` y `critique` del panel actual en el navegador (`panel-carga`, escritorio y 390 px). Lista de problemas priorizada | Documento corto con capturas |
| B2 | **Inicio como centro de operaciones:** tarjetas de pedidos de hoy, por confirmar, en reparto, entregados, no entregados, bidones de hoy por tamaño y por cobrar; avance de la ruta con la última ubicación y su antigüedad; alertas (avisos abiertos, reclamos, comprobantes por revisar); próximas entregas | Cada tarjeta abre su lista; con 6.879 pedidos, una carga lee menos de 5.000 filas |
| B3 | **Pestaña Finanzas** (o una sección dentro de Cobros): ventas entregadas, cobrado, verificado, por cobrar, efectivo rendido y bencina, por día, semana y mes, por forma de pago y por tipo de cliente; descarga en CSV. Cada cifra con su definición en una línea | Los totales calzan con una consulta SQL escrita a mano en una prueba |
| B4 | **Métricas:** bidones por día, semana y mes y por tamaño; por comuna; clientes activos, nuevos y que dejaron de pedir; pedidos confirmados solos por el bot y los que revisó una persona; mensajes del mes contra los 1.000 gratis | Igual que B3 |
| B5 | **Envases**, solo con lo que existe: vacíos por retirar, vacíos que deben los clientes y sobrantes del día (D72, D108, D160). Inventario físico de la planta: pendiente, porque no hay datos | Rotulado como corresponde |
| B6 | **Pasada iPhone:** navegación abajo (Hoy, Pedidos, Reparto, Finanzas, Más), formularios cortos, estados de carga, error y vacío | Capturas a 390 px sin texto cortado ni desborde |
| B7 | **Medir y cuidar el plan gratis:** cada endpoint nuevo medido con `.wrangler/medir/` (filas leídas y CPU); agregados en SQL con índices, nunca traer todos los pedidos al Worker; caché cuando el dato cambie poco | Tabla de mediciones en DECISIONES |

Los permisos: hoy todo el que entra por Access ve todo. Las finanzas para todos es aceptable mientras solo entren el dueño, Franco y la operadora; anótalo como pendiente (ítem 44, roles) y no lo construyas sin que Franco lo pida.

### Bloque C. El bot con clientes reales (cuando haya número)

| # | Qué | Quién |
|---|---|---|
| C1 | Si el dueño elige un número nuevo: `npm run registrar-numero` con el chip (llega un código por SMS) y cambiar `WHATSAPP_PHONE_NUMBER_ID` | Franco con tu guía |
| C2 | Publicar el aviso de privacidad (`PRIVACIDAD_*` en `wrangler.panel.toml`) y encender la línea para clientes nuevos (`PAGINA_PRIVACIDAD`). Necesita el RUT y el correo de contacto del dueño | Tú, con su sí |
| C3 | Lista del piloto en `NUMEROS_PERMITIDOS` (reemplaza la lista entera: pide todos los números) | Franco |
| C4 | Una semana de piloto con 5 a 10 clientes conocidos; cada mensaje mal entendido va, anonimizado, a `tests/mensajes.json` | Tú |
| C5 | En paralelo: verificación de la empresa en Meta y, si se sigue con el número actual, App Review ([TECH_PROVIDER.md](TECH_PROVIDER.md)) | Dueño con Franco |

### Bloque D. Calidad

- Después de cada bloque grande: `/code-review high` sobre lo nuevo y `/security-review` si tocaste el panel, la API o los secretos.
- Antes de publicar: `npm run check`, `wrangler deploy --dry-run` de los tres Workers y, después, `npm run comprobar`.
- Al publicar: anota en DECISIONES y en el reporte las versiones nuevas y las anteriores (para `wrangler rollback`) y el punto de restauración de la base si hubo migración.

## 6. Lo que necesitas de Franco

| Para qué | Qué | Cómo, sin exponerlo |
|---|---|---|
| A1 | Correr el comando del Excel y marcar SI | Él en su terminal; tú no abres `datos/` |
| A2 | El correo de la operadora | Lo escribe él en el panel de Cloudflare (Zero Trust ▸ Access ▸ la aplicación ▸ la política) o te lo da para que le indiques dónde |
| C1 | El chip y el código SMS | Él escribe el código cuando el comando lo pida |
| C2 | RUT de la empresa y correo de contacto | No son secretos: pueden ir en `wrangler.panel.toml` con el sí del dueño |
| C3 | Los números del piloto | Él los carga con `npx.cmd wrangler secret put NUMEROS_PERMITIDOS` |
| Telegram (opcional) | Token del bot de BotFather | Él lo carga con `wrangler secret put`; jamás en el chat |
| Cloudflare por API (opcional) | Un token con permiso de Access para que tú edites políticas | Solo si él lo prefiere; se guarda en `.dev.vars` y se borra después |

## 7. Cómo trabajar

- **Una etapa a la vez.** Antes de código grande, plan corto en pocas líneas. Elige y llama la skill que calce (`impeccable` para el panel, `test-driven-development` para lógica, `systematic-debugging` ante un fallo, `cloudflare:workers-best-practices` para el Worker, `verification-before-completion` antes de decir "listo"). Al cerrar, di en una línea cuáles usaste.
- **Pruebas primero** para toda lógica (consultas de métricas, totales de finanzas). Los totales se comprueban contra una consulta escrita a mano.
- **Mira lo que construyes:** levanta `panel-carga` con `preview_start`, revisa consola y red, y toma capturas en escritorio y a 390 px. Mándale a Franco las capturas importantes con `SendUserFile`.
- **Sin subagentes** salvo que Franco los pida (plan Pro).
- Mantén la lista de tareas de la app y cierra cada turno con el resumen.

## 8. Plan día por día

| Día | Mañana | Tarde |
|---|---|---|
| Lun 21 | A1 con Franco (limpiar, cargar el Excel); estar atento al primer reparto | A5: revisar el día; arreglar lo urgente |
| Mar 22 | B1 auditoría; B2 Inicio | A5 |
| Mié 23 | B3 Finanzas | A5; publicar B2 si Franco dice sí |
| Jue 24 | B4 Métricas y B5 Envases | A5; publicar B3 y B4 |
| Vie 25 | Feriado: sin reparto. B6 pasada iPhone y B7 mediciones | Revisión de código y seguridad de lo nuevo |
| Sáb 26 | Bloque C si hay número; si no, A4 y pendientes de la lista | Publicar lo listo |
| Dom 27 | Cierre de la semana: reporte, documentos y lo que sigue | — |

## 9. Terminado, para esta semana

- [ ] Tres días de reparto real llevados con el panel y la app.
- [ ] El Inicio del panel responde "cómo va el día" sin abrir otra pestaña, en computador y en iPhone.
- [ ] Finanzas y métricas con cifras que calzan con la base, cada una con su definición.
- [ ] Nada nuevo pasa del plan gratis de Cloudflare con el historial cargado (medido).
- [ ] `npm run check` pasa, `npm run comprobar` 9 de 9 y los documentos al día (DECISIONES, PENDIENTES, ETAPAS, TODO_LO_PENDIENTE, conocimiento_brunen).

## 10. Al cerrar cada día

Escribe en `docs/REPORTE_SEMANA_2026-12-21.md`: qué se hizo, qué falló y cómo se arregló, qué quedó publicado (con versiones), qué no se pudo comprobar y qué necesitas de Franco mañana. Actualiza la memoria `proxima-sesion` y corre `npm run paquete`.
