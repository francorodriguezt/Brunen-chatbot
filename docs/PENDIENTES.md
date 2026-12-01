# Pendientes

Separados por quién decide o actúa. Franco decide lo que no es de dinero, de número ni de cómo se presenta Brunen; al dueño solo se le consulta lo muy importante, en un documento que Franco le envía ("Chatbot de WhatsApp de Brunen: lo que necesito de ti", en Claude Docs; no vive en este repositorio).

## Próxima sesión
ACTUALIZACIÓN 2026-12-01 (D141, P10, **sin publicar**): la administración se instala en el celular con su propio manifiesto (abre en `/admin/`) y Equipo explica cómo instalarla. Probar en un teléfono real; quien ya lo tenga en la pantalla de inicio, borrar el ícono y agregarlo de nuevo.
ACTUALIZACIÓN 2026-12-01 (D140, P9, **sin publicar**): "En curso" en la parada que sigue cuando el repartidor inició la ruta (app y panel), pestañas abajo en el teléfono, texto largo que ya no ensancha la pantalla y bordes del iPhone. Sin migración: publicar la administración y el panel del repartidor.
ACTUALIZACIÓN 2026-12-01 (D139, P6b, **sin publicar**): `panel/admin/app.js` separado en 20 módulos, con las mismas 20 pantallas antes y después (`npm run pantallas`). Sin migración: basta publicar la administración.
ACTUALIZACIÓN 2026-12-01 (D138, P6a, **sin publicar**): fecha de compatibilidad 2026-11-01, entorno comparado con `wrangler types`, Prettier en todo el código y ESLint en el JavaScript (los .ts, cuando typescript-eslint acepte TypeScript 7). Sin migración; al publicar, los dos Workers toman la fecha nueva.
ACTUALIZACIÓN 2026-11-30 (noche, **sin publicar**): D121 a D123, D130 a D136 y dos arreglos del panel están en `main` (2.057 pruebas). Para empezar a probar: [PRUEBAS.md](PRUEBAS.md). **Para publicar: aplicar antes las migraciones `0023` y `0024` (con permiso, anotando el punto de restauración).** La lista completa: [TODO_LO_PENDIENTE.md](TODO_LO_PENDIENTE.md).
ACTUALIZACIÓN 2026-11-30 (D121 y D122, sin publicar): el bot entiende más formas de escribir y no pierde pedidos que hablan de vacíos (`npm run probar-bot` para probarlo sin WhatsApp), e índice por día de entrega antes de cargar el historial. **Para publicar: aplicar antes la migración `0023_pedidos_por_dia` (con permiso, anotando el punto de restauración).**
ACTUALIZACIÓN 2026-11-30: **publicados D116, D118, D119 y D120** (bot `695a904c`, administración `7f5451fd`, pública `b4736546`; `npm run comprobar` 9 de 9; sin migración; punto de restauración previo `0000168f-00000000-00005133-accfb0a2b72776e463ee58ad8d2920e0`). Las líneas de abajo que dicen "sin publicar" de esas decisiones quedan superadas. Falta: desde el 2026-12-01 comprobar que las tres copias nocturnas quedan completas y mirar la CPU del bot en la analítica.
ACTUALIZACIÓN 2026-11-30 (D120): las copias nocturnas de fichas, pagos y rendiciones van **por tandas**, porque la copia entera de D118 se pasaba de la CPU gratis desde unos cientos de pagos.
ACTUALIZACIÓN 2026-11-29 (D116 y D118, sin publicar): **PR 9 unido** tras corregir cuatro fallas que habrían impedido conectar el número o prometido borrados que no existen, y **el respaldo ahora incluye cobros, rendiciones y condiciones de clientes**. Sin migración. Falta publicar (con permiso), comprobar en la planilla real que las hojas nuevas se crean, y decidir si los pedidos fijos y los días sin reparto también se copian.
**CPU de la tarea programada (D119, 2026-11-30, sin publicar):** corregido en `main`: la hoja se lee solo cuando un aviso del reparto puede salir o cerrarse. La causa era D98 (leerla en cada vuelta, firmando la clave de Google). **Después de publicar:** mirar en la analítica que la mediana vuelva a unos 4,5 ms.
ACTUALIZACIÓN 2026-11-27: **publicado D107 a D115 y D117** con las migraciones `0019` a `0022` (administración `44628b24`, pública `c2ecdb73`, bot `634ff28a`; `npm run comprobar` 9 de 9; punto de restauración previo `00001271-00000012-00005130-ad83c11aaf093107c1d4442d87e5e560`). Las líneas de abajo que dicen "sin publicar" de esas decisiones quedan superadas. Falta: la fila `DATOS_TRANSFERENCIA` en la hoja, las claves de los avisos al teléfono y revisar el PR 9 (Tech Provider).
ACTUALIZACIÓN 2026-11-27 (D116, sin publicar): **Brunen como su propio Tech Provider** (respuesta 35): política de privacidad pública en `/privacidad` (404 hasta que se completen `PRIVACIDAD_*`), página `/conectar` para el registro de Meta, comando local `npm run conectar-numero` y aviso urgente si Meta desconecta el número (`account_update`). Sin migración. **Lo hace Franco, con Felipe:** [TECH_PROVIDER.md](TECH_PROVIDER.md) (verificar la empresa, medio de pago, App Review, publicar la política una vez aprobada y el día de la conexión).
ACTUALIZACIÓN 2026-11-27 (D115, sin publicar): avisos urgentes como notificación en el teléfono (iPhone con el panel en la pantalla de inicio). **Antes de publicar: migración `0022_suscripciones_push`, `npm run generar-vapid`, cargar las claves en los dos Workers y probar con el botón "Mandar una prueba" (Equipo).** Telegram sigue igual.
ACTUALIZACIÓN 2026-11-27 (D113 y D114, sin publicar): contador de mensajes salientes con aviso a los 800 y Workers AI como respaldo de Groq. **Antes de publicar hay que aplicar la migración `0021_uso_mensajes_e_ia`.** Franco corre `npm run comparar-ia` para ver si Workers AI acierta como Groq.
ACTUALIZACIÓN 2026-11-27 (D111 y D112, sin publicar): el furgón cuenta solo los bidones de 20 L, la app del repartidor dice con claridad cuánto cobrar y la lista "por pedir" tiene el botón "Escribirle". Sin migración.
ACTUALIZACIÓN 2026-11-27 (D110, sin publicar): textos y preguntas frecuentes desde los chats reales: "¿son retornables?" / carga inicial, y el recordatorio de dejar los vacíos listos en la respuesta del pedido. Sin migración. Franco decide los textos guiándose por los chats; **si quiere, avisarle a Felipe que cambió la respuesta del pedido** (punto 10).
ACTUALIZACIÓN 2026-11-27 (D109, sin publicar): el bot da los datos de transferencia desde la hoja CONFIGURACION y dice que no hay mínimo. **Falta (Franco o el dueño): agregar la fila `DATOS_TRANSFERENCIA` en la hoja CONFIGURACION real.** Mientras no esté, el bot sigue derivando la pregunta a una persona. No hace falta migración.
ACTUALIZACIÓN 2026-11-27 (D108, sin publicar): **vacíos que faltan como deuda** (respuesta 53): al entregar, lo que falta pasa a la ficha y el próximo pedido lo retira. **Antes de publicar hay que aplicar la migración `0020_vacios_a_deuda`.**
ACTUALIZACIÓN 2026-11-27 (D107, sin publicar): **cobros** (respuesta 45): pagos por pedido, abonos, verificación, rendición del efectivo con bencina y clientes a crédito, en la pestaña nueva *Cobros*. **Antes de publicar hay que aplicar la migración `0019_cobros`.** Franco publica desde su computador.
ACTUALIZACIÓN 2026-11-27 (D106): historial de git reescrito sin el nombre de la operadora ni el correo personal. El Excel se carga cuando se pruebe o cerca del lanzamiento. Falta pasarle al Proyecto el mensaje de [DIVISION_TRABAJO.md](DIVISION_TRABAJO.md) y, si se quiere, pedir a GitHub que borre los commits viejos.
ACTUALIZACIÓN 2026-11-27: **publicados D98 a D105** con la migración 0018 (administración `94785954`, pública `9e1f0429`, bot `11fc003b`; `npm run comprobar` 9 de 9). Falta: reescribir el historial de git (nombre y correo en commits antiguos), el nombre exacto del Excel para cargar el historial y pasarle al Proyecto el mensaje de [DIVISION_TRABAJO.md](DIVISION_TRABAJO.md).
ACTUALIZACIÓN 2026-11-27 (D98–D104, sin publicar): alertas del reparto en el panel (sin señal a los 20 minutos, ruta no iniciada a las 10:30); "Avisar al cliente" al cancelar o cambiar un pedido; el comprobante se asocia al pedido sin pagar más antiguo; aviso de fecha en el editor; la app del repartidor avisa los cambios de ruta sin publicar; el bot entiende más (de 44 % a 77 % en los primeros chats reales); y clientes en un solo lugar: el bot cotiza con la ficha del panel (minimarket = mayorista, precio especial por ficha). **Falta:** aplicar la migración 0018 en la base real y publicar, con permiso de Franco.

ACTUALIZACIÓN 2026-11-26 (noche): **publicado** el arreglo de D87 y D90 a D97, con la migración 0017 en la base real (punto de restauración previo `0000122f-00000000-0000512f-a7bccb9f313f5206c3cd89086a0b6acd`): administración `c72a7d8f`, pública `483501b2`, bot `948e4dbf`; `npm run comprobar` 9 de 9.
**Las preguntas que faltan, numeradas para responderlas una por una: [PREGUNTAS_ABIERTAS.md](PREGUNTAS_ABIERTAS.md). Todo lo que falta hacer, en una sola lista: [LO_QUE_FALTA.md](LO_QUE_FALTA.md).**
ACTUALIZACIÓN 2026-11-26 (D87–D89): en la ficha de un cliente, "Borrar sus datos" (lo pide el aviso de privacidad), y la hora de los datos en la barra del panel; publicados (pública `64759a8c`, administración `c78a64b0`). La especificación móvil y sus maquetas, comparadas con lo que hay: [EXPERIENCIAS_MOVILES.md](EXPERIENCIAS_MOVILES.md). D90 y D91 (sin publicar): en la app del repartidor, la siguiente parada destacada, el avance, una línea de sincronización y una observación al entregar; y al borrar un cliente también se borran las notas del repartidor. D92 (sin publicar): en Hoy del panel, el repartidor con su última ubicación y las próximas entregas. D93 (sin publicar): lo guardado en el teléfono del repartidor vence, y una marca de hace más de 3 días se rechaza en vez de anotarse para hoy. D94 (sin publicar, necesita la migración 0017 en la base real): versiones de la ruta publicada; la app del repartidor avisa un cambio hasta que lo confirma y el panel dice si ya lo vio. D95 (sin publicar): el bot cotiza lo que preguntan y ofrece anotarlo, y contesta el horario o cómo pagar dentro de un pedido. D96: `npm run medir-bot` mide al bot con chats reales exportados de WhatsApp, en el computador y con los datos ocultos. **Para decidir:** [PROPUESTA_SIGUIENTES_PASOS.md](PROPUESTA_SIGUIENTES_PASOS.md) (clientes en un solo lugar y cobros).
ACTUALIZACIÓN 2026-11-25 (D82–D84): la Ley 21.719 rige desde el 15-oct-2027 (D82). Franco respondió: los envases son de Brunen, la carga inicial es venta, la contabilidad la llevan Felipe y la operadora, y la visión (asistentes de IA, roles, análisis, finanzas) es la meta de largo plazo (D83, plan en MEJORAS.md §7). Corregida la cola del repartidor, que podía perder marcas, y cerrado lo pendiente de D80 salvo los cortes de viaje; `/salud` revisa la base (D84). Commits subidos y **publicado** con permiso de Franco (bot `d06e1e4d`, pública `6ff18283`, administración `61badb06`). D85: `npm run comprobar` después de cada publicación y borrador del aviso de privacidad en [AVISO_PRIVACIDAD.md](AVISO_PRIVACIDAD.md) (lo aprueba el dueño). D86: los viajes quedan guardados al publicar la ruta; migración 0016 aplicada en la base real (punto de restauración previo `0000113b-00000000-0000512f-2e911b278248b9fbaf1c1437e2bed7d4`) y publicado: pública `47d2375a`, administración `cae8abe0`.
ACTUALIZACIÓN 2026-11-17: lista de trabajo ordenada (ruta, bot, panel) en [MEJORAS.md](MEJORAS.md).
ACTUALIZACIÓN 2026-11-14 (noche, publicado con permiso de Franco): migraciones `0011` a `0013` aplicadas en la base real (punto de restauración `000003ff-00000000-00005123-4d895ce639e77a77d07eb70abd7c7767`) y bot publicado (versión `f20a9da0`) con las mejoras del intérprete y el respaldo en Google Sheets. El panel sigue sin publicar: espera Zero Trust (tarjeta del dueño) y `PANEL_SECRETO`. En GitHub, la búsqueda de claves y el bloqueo al subir ya estaban activos; se activaron los avisos de dependencias vulnerables (0 abiertos). Guía de incidentes: [INCIDENTES.md](INCIDENTES.md).
ACTUALIZACIÓN 2026-11-14 (D66): respaldo en Google Sheets (pedidos cada 30 minutos, fichas cada noche), Excel desde el panel y `npm run restaurar-respaldo`. Ver [RESPALDO.md](RESPALDO.md).
ACTUALIZACIÓN 2026-11-14 (D65): en Reparto, los bidones entregados por día, semana y mes y los vacíos por retirar por cliente. Preguntar al dueño si "envases pendientes" es eso o el saldo de bidones que cada cliente tiene en su casa.
ACTUALIZACIÓN 2026-11-14 (D64): el bot entiende "2x20", días descartados, cancelaciones y cambios (van a la operadora), forma de pago y envases nuevos; pedido rápido pegando el mensaje de WhatsApp; cierre del día (efectivo y vacíos) en Reparto; "Copiar mensaje" por parada; pantalla encendida en la aplicación del repartidor. Probado en la base de prueba, sin publicar. Para el bot, sigue faltando lo más valioso: mensajes reales mal entendidos (anonimizados) para `tests/mensajes.json`.
ACTUALIZACIÓN 2026-11-14 (D63): fase C construida y probada en la base de prueba: ruta más corta con cargas y recargas, mapa en la pestaña Reparto, pines a mano, publicar el orden, y Navegar a coordenadas con el GPS del repartidor al entregar. Migraciones `0011` y `0012` sin aplicar en la base real. Falta: confirmar con el dueño la hora de salida y los minutos por parada (los tiempos son referenciales), probarlo con el teléfono del repartidor, y lo de antes (Zero Trust, Telegram, `PANEL_SECRETO`, historial).
ACTUALIZACIÓN 2026-11-12 (noche, D61): fase D construida y probada en la base de prueba (panel del repartidor, avance en Reparto), con la migración `0011` sin aplicar en la base real. Pedido de prueba `P261112-M219S` cancelado y su aviso resuelto. Plantas anotadas (Padre Orellana 1989 y Actum). Telegram: `node scripts/telegram-chat-id.mjs` encuentra el número del chat sin mostrar el token. Falta: Zero Trust (el dueño pone la tarjeta más tarde), migración `0011` y publicar el panel, el historial (simulación de Franco), la cuenta de OpenRouteService para ordenar la ruta.
ACTUALIZACIÓN 2026-11-12 (publicado): migraciones `0007` a `0010` aplicadas en la base real (punto de restauración previo: `00000213-00000000-00005121-b3a6589c994befc32bea20f27e2aa43e`) y bot desplegado (versión `3eb6e5c9`), todavía solo para `NUMEROS_PERMITIDOS`. Comprobado: `/salud` ok, firma falsa 401, token falso 403. Prueba real hecha a las 12:41 desde el número de Franco: una sola respuesta, lo reconoció por su pedido anterior ("Entrega en: …"), sin prometer precio, entrega el viernes; quedó el pedido `P261112-M219S` (de prueba) y su aviso de revisión. La tarea programada ya asocia pedidos a fichas en la base real. Falta: cargar el historial (paso 4 de [PUBLICAR.md](PUBLICAR.md), con la simulación previa que corre Franco); cuentas a nombre de Brunen y Zero Trust; publicar el panel.
ACTUALIZACIÓN 2026-11-12 (D57 a D60, revisión del proyecto completo): subidos los 14 commits anteriores. Corregido lo encontrado en la revisión (D57): el bot sigue tomando pedidos si Google falla, reconoce al cliente por su ficha, "lo de siempre" usa los pedidos guardados, los PDF cuentan como comprobante, reintenta un envío si Meta falla de su lado, y el panel abre los pedidos del historial. Nuevos: "Les toca pedir" (D58), pedidos fijos (D59, migración `0010`) y cargas de hasta 65 bidones en el reparto (D60). El panel puede vivir en dos direcciones (D56, opción 1). Publicar: [PUBLICAR.md](PUBLICAR.md); cuentas y Zero Trust: [CUENTAS.md](CUENTAS.md). Preguntas para el dueño y la operadora: sección más abajo. Sigue la fase C: ordenar la ruta (D60).
ACTUALIZACIÓN 2026-11-12 (D56, revisión completa): corregido lo encontrado (D56). Orden recomendado para publicar, cada paso con el visto bueno de Franco: (1) subir los commits a GitHub; (2) punto de restauración y migraciones `0007` a `0009` en la base real; (3) desplegar el bot (trae "Entrega en", el límite de un año para reconocer clientes y la asociación de pedidos a clientes); (4) cargar el historial (`datos/historial.sql`, regenerado después de la revisión); (5) el panel: elegir una de las tres opciones de D56 para Access, cargar `PANEL_SECRETO`, activar Zero Trust y desplegar. El bot va antes que el historial para que ningún cliente reconocido reciba un pedido sin ver la dirección. Después del despliegue: medir el CPU (sigue pendiente).
ACTUALIZACIÓN 2026-11-12 (D55): el bot muestra "Entrega en: …" en la respuesta del pedido cuando conoce la dirección; si el cliente responde con una nueva, llega como aviso claro al panel. Sin desplegar. Con esto ya se puede cargar el historial en la base real (con el visto bueno de Franco).
ACTUALIZACIÓN 2026-11-12 (fase B, tercera parte): listo el cargador del historial del Excel (D54): `npm run cargar-historial -- "<archivo>"` simula, `--generar` escribe `datos/historial.sql`. Probado en la base local (6.795 pedidos, 595 clientes, sin duplicados al repetir). Para la base real, con el visto bueno de Franco y en este orden: migraciones `0007` a `0009`, punto de restauración, y `npx.cmd wrangler d1 execute brunen-chatbot --remote --file datos/historial.sql`. Antes conviene que el bot muestre "Entrega en: …" (ver D54).
ACTUALIZACIÓN 2026-11-12 (fase B, segunda parte): pestaña Clientes en el panel, con fichas que se crean solas desde los pedidos, varios teléfonos por cliente, historial de direcciones y unir fichas repetidas (D53, migración `0009`, sin aplicar en la base real). Falta en la fase B: cargar el historial de 6.865 pedidos del Excel (con simulación previa) y que el bot lea las fichas en vez de la hoja CLIENTES.
ACTUALIZACIÓN 2026-11-11 (fase B, primera parte): los pedidos guardan forma y estado del pago, boleta o factura con su número, y tipo de cliente; se ven y se cambian en el panel (migración `0008`, sin aplicar en la base real). Siguen: clientes en D1 y carga del historial del Excel. Preguntas abiertas para el dueño y la operadora: qué controlan las hojas CONTROL EFECTIVO, CONTROL BIDONES, CUOTAS y DETALLE HOTEL; qué significan "plan", "abono" y "debe" en la forma de pago; cómo se anota un pedido con dos tamaños.
ACTUALIZACIÓN 2026-11-11 (tarde): Franco aprobó el diseño y eligió el ingreso con RUT y clave de 4 dígitos, con Cloudflare Access además para el administrador y el dispositivo recordado (D51). La fase A quedó construida y probada en local (1.215 pruebas), sin subir ni desplegar. Para publicarla faltan, con su aprobación: la migración `0007` en la base real, el secreto `PANEL_SECRETO`, Zero Trust activado y la aplicación de Access sobre `/admin` (pasos en `docs/ETAPAS.md`). Lo siguiente por construir: fase B (sin Excel).
Estado al 2026-11-11 (noche). El bot está desplegado (versión `c9169ae0`) y encendido solo para los números de prueba. El panel está construido y sin publicar. Hay commits locales sin subir a GitHub (desde `25a2a59`). La dirección vigente es D49: una aplicación propia con entrada de administrador y de repartidor, que reemplaza los Excel y la plataforma de rutas. Nada de D49 está construido.

Para Franco, en este orden:
1. Leer `docs/DISENO_PLATAFORMA.md` y aprobarlo o cambiarlo (fases A a G). Sin esa aprobación no se construye.
2. Decidir dos cosas del diseño: si las direcciones nuevas pueden enviarse a un servicio externo para ubicarlas en el mapa, y cuántos días se guardan las posiciones del repartidor.
3. Autorizar que se suban a GitHub los commits locales.
4. Pedir al dueño y a la operadora los archivos y las respuestas de la lista de abajo.
5. Activar Zero Trust Free en Cloudflare y crear el bot de Telegram: destraba publicar el panel.
6. Número de WhatsApp: elegir entre un proveedor autorizado (cotizar con las tres preguntas de D45) o que Brunen sea su propio Tech Provider (D48 describe los requisitos). Es el bloqueo más grande: sin esto el bot no atiende clientes reales.
7. Dos pruebas desde su número: dos pedidos seguidos (el segundo no debe pedir datos, D40) y el edificio («No tiene nombre, gracias» no debe recibir respuesta). De paso se mide el CPU con `wrangler tail`.

Para pedir al dueño y a la operadora:
- Archivos: el Excel histórico de pedidos (se analiza con `npm run anonimizar`, D47), una ruta exportada de la plataforma actual y su plantilla de importación.
- Celular del repartidor: Android o iPhone, propio o de la empresa, si tiene datos móviles en la ruta, y un correo para su acceso.
- Si el repartidor está de acuerdo con registrar su ubicación durante la jornada.
- Si sigue existiendo la entrega el mismo día para pedidos antes de las 9:00 (el bot hoy la promete).
- Carga inicial de 10 L: $4.000 (respuesta del 2026-11-10) o $4.500 (lo que tiene el bot).
- Si todo minimarket paga precio mayorista.
- Con más de 65 bidones: si se recarga a mitad de ruta o se parte desde la segunda planta, y si esa planta es propia.
- Cuántos bidones de 10 y de 12 L caben en el furgón.
- Dónde se anotan hoy los envases vacíos por retirar.
- Cuánto tiempo al día toma hoy todo el proceso (para medir el ahorro).

Cuando Franco apruebe el diseño, lo primero que se construye:
- Fase A: portada con dos entradas, roles por correo y la aplicación instalable.
- En el bot: mostrar "Entrega en: <dirección>" dentro del mismo mensaje cuando se reutiliza la dirección de un pedido anterior (hoy no se muestra y un cliente que se mudó no se entera).
- Si confirma el precio: carga inicial de 10 L en `src/precios.ts`, con despliegue.

Antes de abrir a clientes reales: aviso de privacidad (la ley rige desde el 15-oct-2027: la Ley 21.855 la movió al 15-oct-2027, D82), limpiar los pedidos de prueba de la base real (con el visto bueno de Franco), monitoreo de `/salud`, quién hace el respaldo semanal (D35), bajar el CPU bajo el límite del plan gratis y la guía `docs/GUIA_PANEL.md` revisada con la operadora.

## Decide Franco
Franco aceptó las recomendaciones el 2026-10-28 y delegó la del acceso al panel (D34); quedan abiertas las dos que dependen de la operadora.
- [x] **Acceso al panel:** Cloudflare Access (D34; Franco delegó la elección el 2026-10-28 en "lo mejor en lo práctico, la seguridad y el largo plazo"). Entra con un código al correo y no hay código propio de inicio de sesión. Cloudflare pide registrar un método de pago aunque no cobre (D33): ese paso es de Franco o del dueño (ver "Técnicos").
- [x] Qué es "muy urgente" para Telegram (D32). Recomendación: reclamos y fallas del sistema (token de WhatsApp vencido, Google o D1 caídos, hoja PRECIOS dañada, tope de la IA agotado). Todo lo demás, en el panel.
- [x] Acceso al panel (D32): Cloudflare Access (código por correo, sin programar; confirmar si pide tarjeta) o inicio de sesión con Google en el propio Worker. Recomendación: probar Access primero.
- [x] Datos del panel: D1 como fuente de verdad de pedidos, avisos y clientes, con la planilla como espejo (D32). Recomendación: sí.
- [x] Mapa: por comuna y con el punto exacto cuando el cliente comparte su ubicación por WhatsApp o la operadora lo marca; sin geocodificar direcciones con servicios externos (D32). Recomendación: sí.
- [x] Comprobantes de pago: guardarlos en D1 por 60 días y verlos en el panel (D30, D32). Recomendación: sí.
- [x] Audios: pedir al cliente que escriba (regla 8). Recomendación: sí, al inicio.
- [x] Cliente nuevo: se anota y una persona coordina dirección y envases, sin prometer precio ni fecha (hoy). Recomendación: dejarlo así.
- [x] Cantidad inusual: más de 20 bidones de un tipo va a revisión y no se le promete precio (`POLITICAS.cantidadInusual`). Recomendación: 20.
- [x] ¿El bot pregunta si hay envases vacíos para devolver? Recomendación: no preguntar; anotarlos cuando el cliente avise (ahorra mensajes).
- [x] Espera del agrupador de mensajes seguidos: 7 s (D27). Recomendación: 7 s y ajustar con uso real.
- [x] Texto del aviso de contingencia (`MENSAJE_EXCEPCION`) y tono de los textos (`docs/CONVERSACIONES.md`). Recomendación: aprobar el borrador y ajustar con lo que diga el dueño.
- [x] Licencia del repositorio público (por ejemplo MIT, o ninguna): hoy no tiene y, sin licencia, nadie puede reutilizar el código.
- [x] (Hecho, D106) Historial de git: ¿se reescribe para quitar el correo personal, el apellido de la operadora y los avisos de coautoría de los commits? Exige reescribir y forzar el push (D15); se decide después de la respuesta de la operadora (pregunta 14 del cuestionario).
- [ ] Preguntar a la operadora si acepta recibir los avisos urgentes por Telegram. (Su nombre ya no figura en el repositorio: Franco, 2026-11-27.)

## Decide el dueño (solo lo muy importante)
Respondió el cuestionario el 2026-10-29 (D36). Marcadas las que quedaron resueltas; en las demás, lo que falta:
- [ ] 1. Carga inicial: respondido (D36). Falta el precio de 3 o más envases en 12 L y 10 L.
- [ ] 2. Mayorista: respondido (D36; confirmar que $3.250 y $2.000 son por envase). Faltan los precios especiales ($3.500 y $3.000) para 12 L y 10 L.
- [x] 3. Los descuentos por cantidad son por tamaño (D36).
- [x] 4. Empresas con plan mensual: cada una tiene su condición y siempre se derivan a la operadora (D36).
- [ ] 5. Cliente bloqueado: lo atiende una persona y no se anota el pedido (D36). Falta qué significa `Credito` en su Excel y si al bloqueado se le contesta algo (hoy el bot le dice que una persona lo revisará).
- [x] 6. Facturas y boletas: siempre las atiende una persona (D36).
- [ ] 7. Número de WhatsApp: eligió el actual con coexistencia (D36). Falta confirmar que se pueda hacer (Meta exige un Tech Provider o Solution Partner) y qué prefiere si no se puede: un número nuevo solo para el bot u otra vía. Con coexistencia, si el bot cae se sigue atendiendo desde la app de siempre.
- [x] 8. Un solo mensaje del bot por pedido, opción A (D36).
- [x] 9. Sí, en los reclamos se promete "lo resolvemos a más tardar mañana" (D36).
- [x] 10. Tono de los textos: sin cambios (D36).
- [ ] 11. Qué quiere ver: respondido (D36). Usarán el panel la operadora, el dueño y Franco; falta el repartidor, que aparece en sus audios.
- [x] 12. Sí, quiere los avisos urgentes por Telegram (D36). Falta crear el bot y que abra el chat.

## Acciones del dueño
- [ ] Registrar un método de pago en Meta (lo exige aunque no se cobre dentro del cupo gratis).
- [ ] Verificar la empresa en Meta con los documentos de Brunen SpA (puede tardar de días a semanas).
- [ ] Pasar a Franco el Excel de clientes, los teléfonos de los dos clientes con precio especial y la lista de mayoristas. No subirlos al repositorio.
- [ ] Decir qué app de rutas usan (¿OptimoRoute?) y mandar un archivo de importación de ejemplo.
- [ ] Autorizar que los servicios queden a nombre de Brunen y dar acceso al correo contactobrunen@gmail.com (o pasar los códigos de verificación).
- [ ] Aprobar el aviso de privacidad (D116 ya lo muestra en `/privacidad` cuando se completen `PRIVACIDAD_*`; falta el RUT, el correo y la aprobación del dueño).

## Técnicos
- [ ] **La tabla de pasos para publicar y probar todo está en [PASOS_FRANCO.md](PASOS_FRANCO.md).**
- [ ] **Análisis del Prompt Maestro BRUNEN ERP 2.7 (2026-11-25); el defecto de la app del repartidor que encontró se corrigió en D84: [ANALISIS_PROMPT_MAESTRO.md](ANALISIS_PROMPT_MAESTRO.md).**
- [ ] **Resumen completo del proyecto (pasado, presente y futuro), listo para pegar en otra conversación: [PROMPT_PROYECTO.md](PROMPT_PROYECTO.md).**
- [x] (Hecho) **Antes de publicar lo del 2026-11-18 (D70–D80):** aplicar las migraciones `0014_dias_sin_reparto.sql` y `0015_seguimiento.sql` en la D1 real (`wrangler d1 migrations apply brunen-chatbot --remote`, con permiso de Franco y anotando el punto de restauración), y después publicar el bot y el panel. Si el panel se publica antes, carga igual (las lecturas de días sin reparto no lanzan), pero "Días sin reparto" no se puede usar hasta aplicarla.
- [ ] Cuando la hoja PRECIOS cambie, igualar `TABLA_PRECIOS` (`src/precios.ts`): el precio sugerido del panel sale de ahí (D71) y el vigía avisa una vez si son distintos.
- [x] Respaldo con IA activo: migración `0002` aplicada, `GROQ_API_KEY` cargada y probado con una llamada real (D24).
- [x] Fila `BOT_ACTIVO` = `SI` agregada en la hoja CONFIGURACION de la planilla de desarrollo.
- [x] Cuenta de Groq a nombre de Brunen, plan gratis sin tarjeta y retención de datos cero activada (D23).
- [x] Feriados nacionales 2026 y 2027 cargados en la hoja FERIADOS (D25).
- [x] Versión de la Graph API: v25.0 (D18).
- [x] Base D1 `brunen-chatbot` creada, migrada y activa (D20).
- [x] Token permanente (usuario del sistema `bot-brunen`, sin vencimiento) cargado en Cloudflare el 2026-10-28.
- [x] Flujo de pedido conectado al Worker y guardando en D1, detrás de `FLUJO_PEDIDO` (D33). Probado con SQLite real y con Meta, Google, Telegram y Groq simulados.
- [x] Panel, fase P1 (bandeja de pedidos y avisos): construido y probado en local (D33).
- [ ] Salida a prueba, cada paso con aprobación de Franco. Hecho el 2026-10-29: migraciones 0003 y 0004 aplicadas en la D1 real (con el punto de restauración anterior anotado) y bot desplegado con el flujo apagado (versión `55bb523b`; `/salud`, firma falsa y token falso comprobados). Hecho el 2026-10-30: `FLUJO_PEDIDO` encendido para los números de prueba (versión `b6713f21`). Primera prueba real (2026-10-30): el pedido, los datos y el edificio funcionaron de punta a punta; la respuesta «No tiene nombre, gracias» caía en «no entendido» y se corrigió: la corrección se desplegó el 2026-10-31 (versión `4c934673`; `/salud`, firma falsa y token falso comprobados). Falta: repetir esa prueba, desplegar el panel y activar Access (pasos en `docs/ETAPAS.md`).
- [x] (Hecho el 2026-11-18) Activar Zero Trust (plan Free, hasta 50 usuarios, sin costo) en la cuenta de Cloudflare: lo hace Franco en el panel de Cloudflare, incluido el método de pago; no se pueden escribir datos de pago desde aquí. Decidir con el dueño qué tarjeta se registra (la de Franco hoy, la de Brunen al traspasar la cuenta). Después, crear la aplicación de Access y pasar el dominio del equipo y el AUD tag (pasos en `docs/ETAPAS.md`, "Panel de administración").
- [ ] Respaldo de D1 (D35), antes de encender `FLUJO_PEDIDO` con clientes reales: **ensayado el 2026-11-01**. `wrangler d1 export brunen-chatbot --remote --output <archivo>.sql` exportó la base real (14,5 KiB) y el archivo se restauró en una base SQLite local con las mismas filas en las 9 tablas (pedidos 1, avisos 3, mensajes vistos 57...) y los 10 índices. Wrangler imprime un enlace de descarga temporal (vale una hora): no hay que pegarlo en ningún lado. Falta decidir quién lo hace cada semana y dónde se guarda el archivo (fuera del repositorio) y repetir el ensayo con datos de clientes reales antes de abrir.
- [ ] CPU (D31): medido el 2026-10-30 con 3 mensajes reales del bot (62, 25 y 34 ms, más 1 a 3 ms por cada aviso de estado de Meta). Todos terminaron "ok" pero superan los 10 ms del plan gratis. Investigar en qué se va (hipótesis: las consultas a D1 por mensaje, que se pueden agrupar con `batch`, y la lectura de las hojas) y vigilar el error 1102. Falta medir el panel y ajustar la espera del agrupador (D27) con más mensajes reales. Tras la revisión del 2026-11-01 (D39) el formateador de fechas se crea una sola vez por zona y el registro de cada lote en la hoja se puede apagar con `REGISTRO_PLANILLA = "NO"` en `wrangler.toml`: ambos cambios están desplegados desde el 2026-11-01 (versión `865d95df`; el registro en la hoja sigue encendido por defecto): falta medir con y sin, un mensaje a la vez, para saber cuánto pesa cada cosa antes de cambiar más. El 2026-11-10 ese registro quedó apagado (D44) y se agregó el vigía (D43), que avisa si un mensaje se corta por este o por otro motivo: falta desplegar y medir. Si la medición lo pide, lo siguiente es agrupar las escrituras a D1 de cada mensaje en una sola llamada (`batch`).
- [ ] Panel, fases P2 a P5. Hecha la primera parte de P2 (D42, 2026-11-10): reparto del día con copiar y descargar, pedidos a mano y búsqueda. De P2 falta la plataforma propia de reparto (D38) y ajustar las columnas al archivo de la app de rutas; P3 (clientes y mapa), P4 (estadísticas) y P5 (configuración) siguen sin empezar (ver `docs/ETAPAS.md`).
- [x] Precios nuevos del dueño (D36) en `src/precios.ts`, con pruebas primero (2026-10-29): la recarga mayorista de 12 L y 10 L ya se cotiza en el flujo. La carga inicial por tipo y la mayorista están calculadas y probadas, pero el bot todavía no las usa: a un cliente nuevo no se le promete precio. Lo que sigue sin respuesta va a revisión.
- [x] Audios (D36), hecho el 2026-10-29: el bot ya no responde y deja un aviso de tipo escalamiento para la operadora (`atencion.ts`, con prueba). `docs/CONVERSACIONES.md` no tenía ejemplo de audio.
- [x] (Decidido: Tech Provider propio, D116; el bot calla cuando una persona escribe desde la app, D46) Coexistencia (D36, D45): verificado el 2026-11-10 en la documentación de Meta que el alta exige un Solution Partner o un Tech Provider, así que Franco no puede hacerla directo. El número se mantiene (reiterado el 2026-11-10), así que falta elegir el proveedor (o que Brunen sea su propio Tech Provider) y construir el manejo de los ecos (`smb_message_echoes`): el bot no debe responder una conversación que la operadora ya tomó desde la app.
- [ ] Reparto (idea de Franco, 2026-10-28; el proceso está en `docs/conocimiento_brunen.md`, sección 15): ruta, carga por punto, vacíos por parada (avisando y justificando los faltantes) y cierre del turno (vacíos en la planta o en el furgón). Dirección de Franco (D38, 2026-10-29): la plataforma que usan hoy es Optiroute, donde ven punto por punto al repartidor, su ubicación en vivo y cuánto demora entre puntos, pero lo que se busca es crear una propia con las mismas funciones: la ruta con los puntos de la forma más eficiente posible y el seguimiento en vivo, más el control de los bidones que sobran de cada turno ("saco 60, sobran 5, al día siguiente saca 55"), los vacíos por parada con justificación de faltantes y la hora de llegada para el cliente. Es un proyecto aparte, con su propio diseño antes de construir (coordenadas, distancias, seguimiento en vivo y cómo entra el repartidor). Amplía la fase P2 del panel y no depende de Meta.
- [x] El bot pide nombre, dirección y edificio al cliente nuevo (D37, hecho el 2026-10-29, con pruebas primero). Falta que el dueño apruebe los textos nuevos (se cambian en `src/textos.ts`), incluir a los clientes con ficha pero sin dirección y la referencia de la hora de llegada, que sigue como propuesta y depende de la plataforma propia (D38).
- [x] Reconocer al cliente por sus pedidos (D40, hecho el 2026-11-01 a pedido de Franco, con pruebas primero; desplegado ese día, versión `16e04d3c`; falta probarlo con un mensaje real): un teléfono que no está en CLIENTES pero ya pidió por el bot usa los datos de su último pedido (no cancelado, con dirección) y no recibe otra vez la pregunta de nombre y dirección. Sin ficha no se le promete el precio: lo confirma la operadora. Falta decidir con el dueño si a estos clientes se les promete el precio y cómo pasan a la hoja CLIENTES.
- [x] Panel: la pantalla manda la versión del pedido que mostraba (`actualizadoEn`) al confirmar o editar, y el servidor rechaza el cambio si alguien lo modificó después (D42, 2026-11-10).
- [ ] Acotar por fecha las listas "Cerrados" y "Todos" del panel cuando haya miles de pedidos (D1 gratis: 5 millones de filas leídas al día; D33).
- [ ] Crear el bot de Telegram (@BotFather) solo para lo muy urgente y cargar `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` y el secreto del webhook (D29, D32). Lo hace Franco: no se pueden crear cuentas desde aquí.
- [ ] Clientes: importar el Excel desde el panel cuando exista esa pantalla; mientras tanto, 2 o 3 clientes de prueba en la hoja CLIENTES (tu número, un mayorista, uno fuera de zona) para probar el flujo. Sin fichas, todos los clientes son "nuevos".
- [ ] Traspasar a la cuenta de Brunen lo que hoy está a nombre de Franco: Cloudflare, Google Cloud/planilla y la app de Meta. Mientras tanto, invitar a contactobrunen@gmail.com como administrador de Cloudflare. Se hace completo en la Etapa 7.
- [ ] La clave JSON de Google quedó en el computador: guardarla en un lugar seguro fuera del proyecto o borrarla (ya está en Cloudflare y se puede generar otra).
- [ ] Renovar la hoja FERIADOS con los feriados de 2028 antes del 31 de diciembre de 2027 (el bot lo avisa con "feriados sin cargar") y confirmar el 21 de junio de 2027 cuando el Gobierno publique el calendario oficial.
- [ ] Mensajes reales de clientes, anonimizados, para ampliar `tests/mensajes.json`: es lo que más mejora el intérprete.
- [ ] Confirmar en la D1 remota que una escritura `INSERT ... ON CONFLICT ... WHERE` que no cambia nada devuelve `changes = 0` (D27). Prioridad baja.
- [ ] Revisar disponibilidad de coexistencia en Chile si el dueño la elige: la documentación oficial no lista países, hay que confirmarlo con el proveedor (D45).

## Antes de salir a producción (Etapa 7)
Datos de Meta tomados de fuentes secundarias el 2026-10-28: confirmar todo en la documentación oficial de Meta antes de actuar.
- [ ] **No abrir a clientes reales hasta que el panel y Telegram estén activos:** hoy el bot le dice a quien reclama «ya avisamos al equipo», pero el aviso queda en la base y nadie lo ve ni lo recibe (no hay panel desplegado ni bot de Telegram). Con los números de prueba no importa.
- [x] (Decidido: el actual, con coexistencia y Tech Provider propio, D116) Número definitivo. Lo más simple es un número nuevo solo para la API. La "coexistencia" (usar el mismo número en la app de WhatsApp Business y en la API) parece estar disponible en Chile, pero su alta pasa por un flujo de registro ("Embedded Signup") pensado para proveedores de tecnología: verificar si Franco puede hacerlo directo.
- [ ] Verificación de empresa en Meta y aprobación del nombre visible. Sin verificar, el límite es de unos 250 contactos nuevos por día iniciados por la empresa (los clientes que escriben primero no cuentan); con verificación sube. Puede tardar de días a semanas.
- [ ] Mensajes que inicia la empresa fuera de las 24 horas (por ejemplo, avisar la hora aproximada a los clientes con `Aviso_Hora`) exigen plantillas aprobadas por Meta y pueden cobrarse: decidir si se hacen.
- [ ] Monitoreo: cuenta gratuita de UptimeRobot (o similar) apuntando a `/salud`, con aviso por correo.
- [ ] Datos personales: la Ley 21.719 (rige desde el 15-oct-2027; la Ley 21.855 la movió al 15-oct-2027, D82) pide informar al cliente qué datos se guardan y para qué. Redactar un aviso breve de privacidad (qué se guarda, cuánto tiempo, que parte del texto pasa por Groq en EE. UU. con retención cero) y decidir cuándo se le muestra al cliente. El panel muestra datos personales: acceso solo para personas autorizadas.
- [ ] Planilla real: copiar la de desarrollo, correr `npm run preparar-planilla` con la clave de esa planilla, compartirla con la cuenta de servicio, cambiar `GOOGLE_SHEET_ID` y revisar los permisos de quién puede editarla.
- [ ] Copias de seguridad según D35 (los pedidos ya no están en la planilla) y quién tiene acceso a Cloudflare, Meta, Groq y Telegram.
- [ ] Plan B si el bot o el panel se caen: cómo responde una persona a los clientes y desde dónde. Con coexistencia sigue la app de WhatsApp Business de siempre; con un número solo para la API habría que verificar qué bandeja de Meta permite responder a mano. Definir cuándo se usa `BOT_ACTIVO = NO` y qué se le avisa al cliente. Pesa en la decisión 7 del dueño (número).

## Preguntas para el dueño y la operadora (2026-11-12): se hacen cuando hagan falta
Franco pidió guardarlas y que se le recuerden cuando una fase las necesite. Ordenadas por cuándo bloquean algo. La lista de 2026-10-29 (más abajo) sigue vigente; aquí está lo que de verdad falta.

**Antes de abrir el bot a todos los clientes**
- [x] (Respondido, D116) (Dueño) Coexistencia del número actual: proveedor autorizado o Brunen como su propio Tech Provider (D45, D46). Es el bloqueo más grande.
- [ ] (Dueño) Cuentas a nombre de Brunen: aceptar la invitación de Cloudflare con el correo de Brunen y poner la tarjeta de Brunen para Zero Trust Free, que no cobra ([CUENTAS.md](CUENTAS.md)).
- [ ] (Dueño) Avisarle que cambió el texto aprobado: la respuesta ahora dice "Entrega en: …" (D55) y no muestra lo que va entre paréntesis (D57).
- [ ] (la operadora) Si acepta recibir los avisos urgentes por Telegram y desde qué teléfono se crea el bot de Telegram.
- [ ] (Dueño) Precios: carga inicial de 10 L, ¿$4.000 o $4.500? Carga inicial de 12 L y 10 L desde 3 envases. Si los precios especiales valen para 12 L y 10 L. Si la carga inicial mayorista ($3.250 y $2.000) es por envase.
- [x] (Respondido: sí a ambas, D104) (Dueño) ¿"Minimarket" del Excel es "mayorista" en el precio? ¿"Hogar" es "normal"? Mientras no se confirme, el bot no les aplica precio mayorista a los minimarket.
- [x] (Respondido: sigue, 2026-11-27) (Ambos) El corte de las 9:00 con entrega el mismo día, ¿sigue? Hoy los pedidos del día se arman para el día siguiente.

**Para la ruta del día y el panel del repartidor (fases C y D)**
- [x] (Dueño) Plantas: la ruta parte y termina en Padre Orellana 1989 (Santiago); Actum (Isabel La Católica 5019, Las Condes) es la recarga a mitad de ruta (2026-11-12).
- [ ] (Ambos) Cuántos bidones de cada tamaño caben en el furgón (hoy se cuentan 65 sin importar el tamaño) y el peso máximo permitido.
- [ ] (Ambos) A qué hora sale el repartidor y cuántos minutos se demora en promedio en cada parada.
- [ ] (la operadora) Dónde se anotan hoy los vacíos que quedan por retirar y qué pasa con un vacío que falta después de justificarlo.
- [ ] (Dueño) El celular del repartidor (es Android, Franco 2026-11-17): si es de la empresa o propio, si tiene datos móviles y un correo. Su consentimiento para compartir la ubicación durante el turno (fase E): lo da (Franco, 2026-11-18); queda registrado en su app con fecha cuando se construya.

**Para los pedidos fijos y "les toca pedir" (D58, D59)**
- [ ] (la operadora) Qué empresas tienen plan mensual, qué reciben y cada cuánto, para cargar sus pedidos fijos.
- [x] (Hecho: botón "Escribirle", D112) (Dueño) Si quiere que a los clientes atrasados se les escriba. Desde la app WhatsApp Business lo hace una persona; si lo hiciera el bot, Meta lo cobra como plantilla.

**Cuando haya tiempo (fase G y orden del Excel)**
- [ ] (Ambos) Qué controlan las hojas CONTROL EFECTIVO, CONTROL BIDONES, CUOTAS y DETALLE HOTEL del Excel.
- [ ] (la operadora) Qué significan "plan", "abono" y "debe" en la forma de pago, y cómo se anota un pedido con dos tamaños.
- [ ] (Dueño) Qué significa `Credito` en CLIENTES y qué se le contesta a un cliente bloqueado.
- [ ] (Ambos) Cuánto tiempo al día les toma hoy el proceso (anotar, armar la ruta, escribirle al repartidor), para medir cuánto se ahorra.
- [ ] (Dueño) Dominio propio (por ejemplo `app.brunen.cl`): Cloudflare recomienda no dejar en `workers.dev` lo que es crítico para el negocio (D56, opción 2).
- [ ] (Dueño) Cuánto tiempo se guardan los pedidos y las fichas: lo pide el aviso de privacidad de la Ley 21.719.

## Información que falta o es ambigua (2026-10-29)
Segunda ronda: lo que falta después del cuestionario respondido y de los audios del dueño. Entre paréntesis, quién la tiene o decide.

**Dueño**
- [ ] Número (D45): se mantiene el actual. Falta saber cuánto se puede pagar al mes por un proveedor (o si se prefiere el camino largo de que Brunen sea su propio Tech Provider) y si hoy usan listas de difusión: la coexistencia las desactiva y exige abrir la app al menos cada 14 días.
- [ ] Reparto (D42): mirar la pestaña Reparto con datos de ejemplo y decir qué columnas le faltan o le sobran al archivo para subirlo a la app de rutas.
- [ ] Archivo que suben hoy a Optiroute (o su plantilla de importación), de un día real y sin datos de clientes: columnas, cómo se anotan los bidones de cada punto, los envases por retirar y cómo se ordena; quién lo arma y a qué hora queda listo.
- [ ] Optiroute hoy: nombre exacto o dirección web (¿es OptimoRoute?), qué plan tienen y cuánto pagan, y qué funciones usan todos los días (ruta, app del repartidor con GPS, seguimiento en vivo, avisos a clientes) y cuáles no. Es la lista de lo que la plataforma propia (D38) tiene que hacer.
- [ ] Hora de llegada para el cliente (`Aviso_Hora`): ¿a todos o solo a los que la piden? ¿La manda Optiroute por SMS o correo, o el bot por WhatsApp con un mensaje extra (gasta el cupo gratis y, fuera de las 24 horas, exige plantilla aprobada)?
- [ ] Sobrantes: confirmar que los bidones que sobran quedan en el furgón de un día para otro, si se cuentan por tamaño y si la carga de cada día lleva un margen "por si acaso".
- [ ] Furgón: si el lugar donde se estaciona es la planta, qué pasa con los vacíos cuando el repartidor termina tarde y si alguna vez se lleva el furgón a su casa.
- [ ] Vacíos que faltan en una entrega: después de justificar el faltante, ¿se retira al día siguiente, queda como saldo del cliente o se cobra? ¿Se espera un vacío por cada bidón entregado?
- [ ] Número: si la línea actual está en la app WhatsApp Business o en WhatsApp normal, quién la administra y en qué teléfono; qué prefiere si la coexistencia no se puede hacer; si usa listas de difusión o grupos con clientes (la coexistencia desactiva las listas y no sincroniza los grupos).
- [ ] Gestiones en Meta (método de pago y verificación de empresa) y las otras acciones del dueño: en qué estado están.
- [ ] Precios que faltan: carga inicial de 12 L y 10 L desde 3 envases; precios especiales para 12 L y 10 L; confirmar que la carga inicial mayorista ($3.250 y $2.000) es por envase.
- [ ] `Credito`: qué significa en su Excel; y si a un cliente bloqueado se le contesta algo.
- [ ] Nombre, dirección y edificio (D37, ya construido): aprobar los textos nuevos y que un cliente nuevo pase de 1 a 2 mensajes del bot (3 si hay que repetir la pregunta). ¿También a los clientes con ficha pero sin dirección?
- [ ] Costo: si un mes se pasan de 1.000 mensajes, el peor caso ronda USD 6 al mes. Confirmar que es aceptable.
- [ ] Excel de clientes y de pedidos anteriores: su formato, para importar las fichas y para "lo de siempre".
- [ ] Cuánto tiempo se guardan los pedidos y las fichas (lo pide el aviso de privacidad de la Ley 21.719).

**La operadora**
- [ ] Probar el panel con datos de ejemplo (bandeja, "Nuevo pedido" y Reparto), decir qué le falta o le sobra y revisar `docs/GUIA_PANEL.md`.
- [ ] Si acepta que su nombre y horario figuren en el repositorio público y recibir los avisos urgentes por Telegram.
- [ ] Cómo arma hoy el Excel del día (desde los chats, a mano), a qué hora, con qué columnas, y cómo anota los envases pendientes de cada cliente.
- [ ] Qué hace cuando un cliente no está o no tiene los vacíos, y cómo reagenda.
- [ ] Desde qué aparato usará el panel (computador o celular) y con qué correo entrará.

**Franco**
- [x] Coordenadas de los clientes (decidido en D63: pin a mano o GPS del repartidor al entregar, sin servicios externos). Antes: (D32: las direcciones no salen de Brunen). Las necesita la ruta propia (D38) y también el mapa del panel (P3). Opciones: guardar el punto exacto con el GPS del celular del repartidor o con la ubicación que comparta el cliente, o permitir un servicio externo de geocodificación para pasar cada dirección a un punto una sola vez. Decide Franco.
- [ ] Permisos del panel: hoy todos los que pasan por Access ven y cambian todo. El repartidor va a usar la plataforma propia (D38), así que hay que separar roles: él solo debería ver su ruta del día.
- [x] (Hecho, D99) Qué se le dice al cliente cuando la operadora cambia o cancela un pedido en el panel (hoy no se le escribe y cada mensaje cuenta en el cupo gratis).
- [x] (Hecho, D100) Comprobantes: a qué pedido se asocia la imagen cuando el cliente tiene varios sin pagar.
- [ ] Datos de Meta que vienen de fuentes secundarias (límite de unos 250 contactos nuevos al día, costos, países de la coexistencia): confirmarlos en la documentación oficial.

## Mejoras posibles
Ninguna bloquea la salida a prueba; van de más a menos útiles para el piloto.
- [x] Guía de uso del panel para la operadora, con "qué hacer si falla": `docs/GUIA_PANEL.md` (2026-11-10). Falta revisarla con la operadora.
- [x] Capturas del panel con datos ficticios en el README (2026-11-10).
- [x] Buscar pedidos por nombre, teléfono, dirección o número de pedido en el panel (D42, 2026-11-10).
- [x] (Hecho, D130) Abrir el bot a todos los números: `NUMEROS_PERMITIDOS = TODOS`. La lista vacía sigue siendo "a nadie", y abierto a todos sin el flujo de pedido encendido el bot no responde. Para el piloto se siguen agregando los teléfonos de los clientes invitados.
- [x] (Hecho, D133) Quitar de `telegram.ts` los botones Confirmar y Cambiar, que quedaron sin uso cuando la bandeja pasó al panel (D32).
- [ ] Bajar el CPU del bot pasando CLIENTES, PRECIOS, CONFIGURACION y FERIADOS de Google Sheets a D1 (D31 y D32: la firma del token de Google y las lecturas de las hojas son lo que más gasta). Llega con las fases P3 y P5.
- [ ] Espejo de PEDIDOS en la planilla cada noche, como segunda copia y para quien prefiera ver Excel durante la transición.
- [ ] Panel instalable en el celular ("Agregar a la pantalla de inicio") y botón "Salir".
- [ ] Pruebas automáticas de la pantalla (hoy se probó a mano en el navegador): sacar la lógica de `panel/app.js` a módulos que se puedan probar.
- [x] (Hecho, D133) Dependabot, CodeQL y `npm audit` en la revisión automática, y wrangler 4.169.1.
- [ ] Formateador y linter (hoy no hay): estilo uniforme con Prettier y ESLint.
- [x] (Hecho, D106) Reescribir el historial de git (correo personal y coautoría): ver "Decide Franco".
