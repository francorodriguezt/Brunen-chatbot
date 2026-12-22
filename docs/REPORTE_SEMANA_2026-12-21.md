# Reporte de la semana del lanzamiento (21 al 27 de diciembre de 2026)

Una entrada por día, como pide [SUPER_PROMPT.md](SUPER_PROMPT.md). Lo más nuevo, arriba.

## Lunes 21, 23:30

**Hecho y publicado (D203 a D206).** La ruta se mide por las calles, con una tabla propia y sin costo. Panel y app del repartidor rediseñados. "Pausar el bot" desde el panel. Un mensaje gasta 7 a 27 ms de CPU (antes 23 a 42). La planilla quedó a nombre de Brunen.

**Revisión técnica de todo lo construido hoy.** Corregido: lecturas de la planilla que un mensaje compartía con otro, el formulario del repartidor que se borraba al volver la señal, la ruta que quedaba vieja al cambiar de parte, el encuadre del mapa, la lista de días sin reparto vacía al reabrir y la búsqueda cortada en 50 sin avisar. El guion que baja las calles pasó al repositorio: rehecha desde cero, la tabla sale idéntica.

**Sin comprobar:** la ruta contra un día real, la velocidad media (28 km/h es una estimación), "Pausar el bot" en el panel real y las copias a la planilla con su dueño nuevo (corren a las 3:00).

## Lunes 21, 14:00

**Hecho: lo que entregó el Proyecto (PR 31 a 36), revisado y publicado.** Telegram fuera del código (D188), mapa de hoy en la app del repartidor (D189), aviso mensual de fichas sin pedidos (D190), 33 charlas completas como pruebas (D191) y cuatro correcciones que esas charlas encontraron (D192, D193): un cambio o una cancelación recién después de confirmar vuelve a "Por confirmar", y el nombre que el cliente nuevo manda solo se anota.

**Publicado:** bot `25702998` (antes `85fcf89b`), administración `a9bba159` (antes `7656de3e`) y pública `769b2348` (antes `e93e9b76`), sin migraciones. 3.008 pruebas y `npm run comprobar` 9 de 9. El mapa del repartidor se vio en el navegador con ubicaciones inventadas y los archivos del mapa responden en la dirección pública.

**Sin comprobar:** el mapa en el Android del repartidor y con señal mala; el aviso de fichas sin pedidos sale recién los primeros días del mes. Quedan abiertos los PR 29 y 30 (actualizaciones de dependencias).

## Lunes 21, 09:30

**Hecho**
- **Datos de transferencia aparte (D182)**, al final del mensaje y con el monto. Visto en WhatsApp real.
- **Mensajes listos (D183):** 23 mensajes; en cada aviso, el botón propone el que corresponde y abre el chat.
- **El repartidor avisa un problema (D184)** y el panel ofrece avisar a los clientes que faltan.
- **Tope del día, horario del cliente y "en la mañana" (D185); la ruta respeta ese horario (D186).**
- **Las 24 preguntas abiertas (D187):** decididas, salvo cinco datos que tiene que contar alguien del negocio. Telegram, descartado.

**Falló y se arregló:** anoche desordené dos documentos (las reglas 40 a 43 y las filas 52 a 54). Corregido.

**Sin comprobar:** los mensajes listos en un iPhone y un Android reales, y pegar los datos en la app de un banco. El panel y la app del repartidor se probaron en el navegador con datos inventados.

## Lunes 21, 01:45

**Hecho: el bot en charlas completas (D181).** Un "¿cuánto es?" real contestó el total de otro pedido. Se simularon 58 conversaciones de varios turnos y se corrigieron unas 20 fallas; las graves: "lunes 11 de enero" iba al próximo lunes, una mudanza avisada no detenía la confirmación a la casa anterior y "¿el caballero de siempre viene?" creaba un pedido.

**Publicado:** bot `889828e2` (antes `4f822df1`, `d9f4c3c5` y `df5abf30`), sin migraciones. 2.922 pruebas; `npm run comprobar`, 9 de 9.

**Probado en WhatsApp real:** pedido sin tamaño (se confirma solo de 20 L), "¿cuánto es?" con varios pedidos, "y agrégame uno de 12", "el timbre está malo" y "gracias". La base real quedó con 34 pedidos, todos de prueba.

**Sin comprobar:** lo demás de D181 solo se vio en la simulación, sin la IA de respaldo y con clientes inventados.

## Lunes 21, 00:58 (publicación y revisión del Proyecto)

- **Publicado con el sí de Franco:** administración `d91fd4be` (antes `e5e90607`) y pública `d96ff55d` (antes `4adc3704`), con D175 y D179. `npm run comprobar`: 9 de 9.
- **Lo del Proyecto está aplicado:** 24 pull requests unidos. De sus notas "sin corregir", las del PR 25 se probaron contra el bot de hoy y las de los PR 23 y 24 se cruzaron con las decisiones. Queda una, el horario en que recibe cada cliente, que espera tu respuesta (C7).
- **Lo único que faltaba, hecho (D180):** el bot deja de contestar si entra en un ida y vuelta con una respuesta automática. **Falta publicar el bot** (hoy `df5abf30`).
- **Base real, solo conteos:** 32 pedidos de prueba, 1 administrador, 0 repartidores, 0 pedidos del Excel, 0 teléfonos con avisos, 52 avisos abiertos de las pruebas.
- La lista corta de lo que falta quedó arriba de [TODO_LO_PENDIENTE.md](TODO_LO_PENDIENTE.md).

## Lunes 21, 00:25 (el panel y la app del repartidor)

**Hecho y subido a GitHub; falta publicar** (2.807 pruebas; sin migración)
- **D175:** las tarjetas de Pedidos, Clientes, Reparto y Equipo vuelven a verse bien. Visto en pantalla, en computador y teléfono.
- **App del repartidor:** cabecera "Ruta de hoy" con el avance y su barra. Probado: marcar una entrega, un "no se pudo" y dos entregas sin señal que se enviaron al volver.
- **D179:** sin dirección no sale confirmado, "Elegir los N" deja fuera lo que hay que mirar, el mensaje pegado llena nombre y dirección, y las cifras de Hoy se actualizan al instante.
- Contraste de lo entregado, espacios dobles, tarjetas pegadas en "Cobros del día" y botones de Finanzas a 44 px en el teléfono.

**Recorrido probado con datos ficticios, de punta a punta:** pegar un mensaje, anotar, confirmar varios, repartir (con y sin señal), ver el aviso de cambio de ruta en la app, rendir el efectivo con bencina y revisar el aviso de una entrega fallida.

**Falló en la prueba y no era el código:** los pedidos ficticios `DEMO-*` no tenían un código con el formato real y el servidor los rechazaba. Ahora son `P261221-DEM01` en adelante y su ruta es del lunes 21.

**Publicado a las 00:52** (ver arriba). Al escribir esto seguían administración `e5e90607` y pública `4adc3704` (son también los puntos de vuelta): el modo automático frenó la publicación y la tiene que aprobar Franco.

**Sin comprobar:** en un iPhone y un Android reales.

## Lunes 21, 00:20 (el bot)

**Hecho y publicado** (bot `df5abf30`; antes `9a243929` y `452ed8ca`; sin migración; 2.792 pruebas; `npm run comprobar` 9 de 9)
- **Pedidos sin tamaño (D176):** quien pide siempre el mismo queda confirmado solo, y el bot entiende "me traes 3", "me puedes traer 3 mañana" o "4 para el jueves".
- **Varias fotos seguidas (D177):** una sola respuesta.
- **Clientes con varias direcciones (D178):** elige la de la comuna que nombran, y no confirma solo si no dicen cuál.

**Simulado** con 6.865 pedidos inventados: 120 clientes piden para el miércoles de cinco formas, casi todas sin decir el tamaño. 88 quedan confirmados solos; 11 son empresas y van a una persona; a 21, sin compras en el último año, el bot les pregunta qué necesitan. Las consultas nuevas usan índice: leen solo lo de ese cliente.

**Sin comprobar:** con historia real. Las tres reglas miran los pedidos anteriores del cliente, y la base todavía no tiene el Excel cargado. Tampoco se probó con un mensaje real de WhatsApp.

**Textos nuevos que falta que apruebe el dueño:** "Los anotamos de 20 L, como siempre. Si necesitas otro tamaño, escríbenos." y los de D173 y D174.

## Domingo 20, 23:44 (tarea programada, sin nadie en el computador)

**Hecho, sin commit, sin subir y sin publicar**
- **Una regresión del tablero (D175), publicada desde la tarde:** `tablero.css` redefinía `.datos`, la clase de los datos de cada tarjeta en Pedidos, Clientes, Reparto y Equipo. Según el código, esos datos se ven hoy en dos columnas fijas y más separados, en vez de seguidos en una línea. No falta información ni cambia ningún cálculo. La clase del tablero ahora se llama `.tablero-datos`.
- `tests/estilos-panel.test.mjs`: falla si el tablero vuelve a redefinir una clase de las otras pestañas. Se vio fallar antes del arreglo.
- `npm run check` pasó con el arreglo: 2.739 pruebas.

**No se pudo hacer**
- **Mirar el panel:** levantar `panel-carga` pide la aprobación de una persona y la tarea programada no la puede pedir. El error se encontró leyendo el código; el arreglo no se ha visto en pantalla. Por eso no se publicó.
- **Commit y subida:** el comando que los hacía también pidió aprobación. Los cambios están en la carpeta del proyecto.
- **Del punto 1**, la revisión visual de las cuatro pestañas. **El punto 2** (cabecera de la app del repartidor) no se empezó.

**Visto en el código, por revisar en pantalla:** las paradas ya entregadas se atenúan con opacidad (`.parada-entregado` en la app del repartidor y `.parada.hecha` en Reparto). Con eso el texto gris queda, según una estimación, bajo el contraste mínimo de 4,5:1.

**Publicado:** nada. Siguen administración `e5e90607`, pública `4adc3704` y bot `452ed8ca`.

**Para Franco:** abrir una sesión, aprobar `panel-carga`, mirar las tarjetas de esas cuatro pestañas y Finanzas, y con eso hacer el commit, subir y publicar la administración (`npm run deploy:panel-admin`; para volver atrás, `e5e90607`).

## Domingo 20 (víspera)

**Hecho**
- El **super prompt** de la semana: [SUPER_PROMPT.md](SUPER_PROMPT.md).
- **El panel como tablero (D172)**, con Impeccable y las maquetas V07 y V08: barra lateral azul en el computador; barra azul arriba y pestañas abajo con íconos en el teléfono; en Hoy, cuatro cifras que se tocan, la lista de tareas y dos gráficos; la pestaña Cobros pasa a ser **Finanzas**, con un resumen del período (vendido, cobrado, verificado, falta cobrar, deuda de clientes, desgloses, caja, clientes, bot) y la descarga en Excel. Capturas en `docs/img/tablero/`.
- **"¿Cuánto es?" (D174):** un cliente conocido con pedido recibe su total en vez de la tabla de precios.
- `PRODUCT.md` y `DESIGN.md` (lo que Impeccable necesita para seguir diseñando igual).

**Publicado:** administración `33dc0218` y pública `c8c0d435`; después, el bot `44da5262` (antes `5feee08f`) con D173 y luego `452ed8ca` con D174: un mensaje que WhatsApp entrega sin contenido recibe "¿Nos lo escribes de nuevo?" y lo que ve una persona dice el horario de noche (para volver atrás: `4b5f8675` y `cb303c1d`, con `npx wrangler rollback <versión> -c wrangler.panel.toml --env admin` o `--env=""`). Sin migración. El bot no cambió. `npm run check`: 2.729 pruebas. `npm run comprobar`: 9 de 9.

**Versiones al cerrar el día:** administración `e5e90607`, pública `4adc3704` (con la barra azul en la app del repartidor), bot `452ed8ca`.

**Falló y se arregló**
- **Una regresión mía, publicada unos 30 minutos:** la clase `.cifras` del tablero también pintaba en grilla las cifras chicas de Reparto, del mapa y de las estadísticas. Se renombró a `.tablero-cifras` y se volvió a publicar (administración `afe5c5ba`, pública `80444740`). Domingo en la noche: nadie usaba el panel.
- En la pantalla de ingreso del repartidor, el botón «Ir a la administración» tenía el texto pegado a la izquierda en pantallas táctiles: corregido en la misma publicación.
- Las finanzas del año leían 55.640 filas por apertura (con 6.879 pedidos inventados): se juntaron las consultas en una pasada y bajó a 15.879. El mes, de 18.008 a 5.314.
- En el panel local, un minuto con un `import` faltante dio un error 500; se arregló antes de publicar.

**Sin comprobar**
- El tablero en un iPhone y un Android reales (solo en el navegador con tamaño de teléfono).
- Con datos reales: la base real tiene 32 pedidos de prueba.

**Para mañana, de Franco:** limpiar los datos de prueba y cargar el Excel (bloque A1 del super prompt); dar acceso a la operadora; abrir el panel en el teléfono y contarme qué no se entiende.
