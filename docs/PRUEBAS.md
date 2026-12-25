# Cómo empezar a probar

Foto al 2026-12-09, con todo publicado. Todo lo de aquí usa datos inventados o de prueba. Lo que pide permiso (publicar, aplicar migraciones, cargar secretos, tocar la planilla) lo dice cada paso.

**En una línea:** sin nada se prueba con `npm run probar-bot`. Para probar por WhatsApp faltan dos cosas: escribir "hola" desde un número permitido y poner los datos de transferencia.

---

## Nivel 1: en el computador (sin permisos y sin WhatsApp)

**El bot.** Conversa en la terminal con la misma lógica que atiende WhatsApp. No envía nada ni gasta mensajes.

```powershell
npm.cmd run probar-bot
```

Dentro: `/cliente` (alguien con ficha y un vacío pendiente), `/nuevo`, `/reiniciar`, `/salir`.

**El guion completo de una vez** (como si fuera el martes 1 de diciembre a las 8:00):

```powershell
npm.cmd run probar-bot -- --hora 2026-12-01T08:00 "hola" "/cliente" "2 de 20" "gracias" "no me ha llegado" "/nuevo" "cuanto salen 3 de 20?" "si" "Prueba Uno, Calle Falsa 123, Nunoa" "/nuevo" "se me acabo el agua" "hacen entregas en maipu?" "a que hora reparten el sabado?" "como les pago?" "necesito factura" "el bidon llego roto"
```

**El panel**, con pedidos ficticios y sin tocar la base real:

```powershell
npm.cmd run datos-locales
```

```powershell
npm.cmd run dev:panel -- --var PANEL_DEV_CORREO:tu@correo.test --var PANEL_SECRETO:solo-para-probar-en-mi-computador-0123456789
```

Luego abre http://localhost:8787. La primera vez pide crear una cuenta: usa un RUT de prueba válido (por ejemplo `11.111.111-1`) y una clave de 4 dígitos que no sea obvia. Esas dos variables sirven solo en tu computador; nunca van a Cloudflare.

---

## Nivel 2: por WhatsApp, con el número de prueba

| # | Qué falta | Quién | Cómo |
|---|---|---|---|
| 1 | **Escribir "hola"** al número de prueba desde tu celular | Cada probador | WhatsApp solo deja contestar con texto libre dentro de las 24 horas desde tu último mensaje. |
| 2 | **Datos de transferencia** | Una persona | Fila `DATOS_TRANSFERENCIA` en la hoja CONFIGURACION. Sin ella, "¿cómo pago?" pasa a una persona. |
| 3 | **Sumar probadores** (opcional, hasta 5 números) | Tú | Dos pasos, abajo. |

**Sumar probadores:**

1. En Meta (developers.facebook.com → tu app → WhatsApp → API Setup), agrega el número en la lista de destinatarios ("To"). A ese celular le llega un código que hay que ingresar. Meta permite como máximo 5 ([documentación](https://developers.facebook.com/documentation/business-messaging/whatsapp/get-started), revisada el 2026-11-30).
2. Carga la lista completa de números permitidos, separados por comas y con el código de país (por ejemplo `569XXXXXXXX,569YYYYYYYY`). El comando **reemplaza** el valor anterior: incluye también el tuyo.

```powershell
npx.cmd wrangler secret put NUMEROS_PERMITIDOS
```

**Opcional, no bloquea las pruebas:**

| Qué | Para qué | Cómo |
|---|---|---|
| Acceso de la operadora | Que ella vea el panel | Su correo en la política de Access y su cuenta en el panel (pasos 4 y 5 de [PASOS_FRANCO.md](PASOS_FRANCO.md)). |
| Avisos al teléfono | Enterarse de un reclamo sin tener el panel abierto | Claves nuevas y publicar (con permiso). |
| ~~Telegram~~ | Descartado (D187): lo urgente llega como notificación al teléfono | — |
| Foto de los comprobantes en el panel | Revisar transferencias | Crear el espacio de KV, descomentar su bloque y publicar (con permiso). |

### Guion por WhatsApp

Las respuestas de la tabla son las de la versión publicada el 2026-12-09 (bot `af7d6b78-3d0f-4a92-bd2a-e3b2c442ed51`, D148 a D151; la anterior, `0cb57b60`, es el punto de vuelta). El bot tarda unos 10 segundos: espera por si llegan más mensajes seguidos y contesta una sola vez. Manda un mensaje y espera la respuesta antes del siguiente.

| # | Manda | Deberías recibir | En el panel |
|---|---|---|---|
| 1 | `hola` | Saludo y la pregunta de cuántos y de qué litros | Nada |
| 2 | `cuanto salen 3 de 20?` | $9.900 y "¿Te los anoto?" | Nada |
| 3 | `si` | Si tu número **no tiene ficha**: "Anotamos tu pedido" y te pide nombre y dirección (lo confirma una persona). Si **ya tiene ficha**: "¡Listo! ✅ Tu pedido quedó confirmado", con el día en que llega, el horario de despacho, la dirección y cómo pagar con los datos de transferencia (D126) | Sin ficha: un pedido por confirmar. Con ficha: un pedido **Confirmado** por "bot" |
| 4 | `Prueba Uno, Calle Falsa 123, Ñuñoa` (solo si te la pidió) | Gracias por la dirección | El pedido queda con dirección |
| 5 | `cuando llega?` | En qué está tu pedido | Nada |
| 6 | 👍 | Nada (así no gasta mensajes) | Nada |
| 7 | `hacen entregas en maipu?` | Que no, y la lista de comunas | Nada |
| 8 | `a que hora reparten el sabado?` | Los horarios | Nada |
| 9 | `como les pago?` | Los datos de transferencia | Nada (si falta la fila, un aviso) |
| 10 | `necesito factura` | Que una persona responderá | Aviso de factura |
| 11 | `quiero cancelar mi pedido` | "¿Me cuentas por qué quieres cancelar tu pedido?" (D126) | Aviso para revisar el pedido |
| 11b | `es que ya no lo necesito` (después de la pregunta anterior) | "Gracias por contarnos 🙏. Una persona del equipo gestiona tu cancelación" | Otro aviso con el motivo |
| 12 | `no me ha llegado` | Disculpa y que se contactarán | Aviso urgente de reclamo |
| 13 | Una foto (de cualquier cosa, no un comprobante real) | "Recibimos tu imagen. Una persona del equipo la revisará." | Aviso de posible comprobante |
| 14 | Un audio | Nada: los audios los atiende una persona | Aviso con el texto del audio |
| 15 | Tu ubicación | Gracias | El punto queda en la dirección o hay un aviso |
| 16 | `2 de 20` después de las 9:00 (también de noche: el bot atiende 24/7) | Entrega el siguiente día de despacho, sin hablar de horario de atención | Un pedido para ese día |
| 17 | Un segundo `2 de 20` el mismo día que tu pedido confirmado | "Anotamos tu pedido… Lo estamos revisando" (no dice "confirmado") | Un pedido **por confirmar** con el aviso de repetido |
| 18 | Con ficha: `para la oficina 2 de 20`, `mándame 2 de 20 a la oficina`, `2 de 20 en la bodega`, `2 de 20 para la casa de mi mamá` o `2 de 20 donde mi mamá` (también con la comuna: `2 de 20 a la oficina, Ñuñoa`) | "Anotamos tu pedido… Lo estamos revisando": no dice "confirmado" ni "Entrega en" (D137, D148) | Un pedido **por confirmar** con la nota "puede no ser la dirección de su ficha". Con `2 de 20 para el cumple`, `2 de 20 en conserjería`, `2 de 20 en mi casa` o `2 de 20 para Ñuñoa` (tu comuna) sí se confirma: una fecha, una indicación, tu casa o tu comuna no son otro lugar |
| 19 | Con ficha, antes de las 9:00 de un día de despacho: `2 de 20` (o `2 de 20 para hoy`) | "Entrega estimada: hoy…" y "Confirmamos si alcanzamos para hoy" (D128) | Un pedido para hoy **por confirmar**: la operadora revisa que la agenda alcance |
| 20 | Con ficha: `2 de 20, me cambié a Calle Nueva 456` | "Anotamos tu pedido… Lo estamos revisando": no dice "Entrega en:" con tu dirección vieja (D148) | Un pedido **por confirmar** con el motivo "Avisa que cambió de dirección" |
| 21 | Con ficha: `2 o 3 de 20`, `de 2 a 3 de 20` o `no quiero 2 de 20, quiero 3` | "Anotamos tu pedido… Lo estamos revisando" (D148) | Un pedido **por confirmar** con el motivo "confirma cuántos quiere" |
| 22 | Con ficha: `2 de 20 y un dispensador` | Anota los 2 bidones y lo deja en revisión (D148) | **Por confirmar**: "También mencionó «dispensador», que no es un bidón" |
| 23 | Con ficha: `2 de 20 para el 15 de enero` (una entrega a más de 21 días) o `2 de 20 para la semana del 14` | "Anotamos tu pedido… Lo estamos revisando"; con la semana, "La fecha de entrega te la confirmamos a la brevedad" (D148) | **Por confirmar**: "Entrega para una fecha lejana" o "No se entendió la fecha". Con `2 de 20 para el viernes` sí se confirma |
| 24 | Con ficha: `hola 2 de 20 los vacíos los dejé en conserjería` o `3 de 20 pago efectivo vacíos en conserjería` | "Anotamos tu pedido…" con la nota de los vacíos y "Lo estamos revisando": no lo toma por una devolución de envases (D148) | Un pedido **por confirmar** con "También habló de vacíos para retirar: revisa cuántos" |
| 25 | Número sin ficha: `hola 4 de 20 Av Grecia 1234 Peñalolén` | "Anotamos tu pedido de 4 bidones de 20 L" y te pide tu nombre y tu dirección con comuna; no dice "Entrega en: 4 de 20…" (D148) | Un pedido de **cliente nuevo** por confirmar. Con `hola 4 de 20, Av Grecia 1234 Peñalolén` (con coma) sí toma la dirección |
| 26 | Con ficha: `cuanto cuesta la carga inicial?` | "Los bidones son retornables…" y "una persona te confirma el valor", sin precios ni la tabla de recarga (D110, D148) | Nada: no deja aviso (queda abierto si debería, ver D148) |
| 27 | Con ficha: `2 de 20, si puedes 3` o `2 de 20 para el viernes o sábado` (D149, publicado el 2026-12-08) | "Anotamos tu pedido… Lo estamos revisando" (D149) | Un pedido **por confirmar** con el motivo "confirma cuántos quiere" o "Dejó el día por elegir". Con `si puedes, 2 de 20` sí se confirma solo |
| 28 | Número de un minimarket con ficha `mayorista`: `5 de 20 al local` (D149, publicado el 2026-12-08) | Se confirma como cualquier pedido seguro: no lo toma por "otro lugar" (D149). Con `5 de 20 al local de mi hermano` sí queda en revisión | Sin el motivo "Pidió para …" |
| 29 | Con ficha: `quiero 2 de 20 para mañana para el 15 de enero` (D150, publicado el 2026-12-09) | "Anotamos tu pedido… Lo estamos revisando" | Un pedido **por confirmar** con el motivo "Mencionó más de una fecha". Con `para el viernes 11 de diciembre` (un solo día) sí se confirma solo |
| 30 | Con ficha: `quiero 6 de 20 para el viernes para la casa de mi mamá` (D150, publicado el 2026-12-09) | "Anotamos tu pedido… Lo estamos revisando" | El motivo "Pidió para casa de mi mama": ya no pierde el lugar cuando va después de la fecha |
| 31 | Con ficha: `quiero 3 de 20 y la vez pasada llegó menos de lo pedido` (D150, publicado el 2026-12-09) | Se deriva como un reclamo: lo atiende una persona, no se anota un pedido confirmado | Un aviso de reclamo (y la notificación al teléfono, si está activada) |
| 32 | Con ficha: `quiero 3 de 20, somos una empresa` o `no sé si pedir 3 de 20` (D150, publicado el 2026-12-09) | "Anotamos tu pedido… Lo estamos revisando" | Un pedido **por confirmar** con el motivo "Dice que es una empresa…" o "Habló con duda" |
| 33 | Con ficha: `pagué 3 de 20 ayer` o `ya recibí los 3 de 20` (D150, publicado el 2026-12-09) | No anota un pedido nuevo: lo toma como pago o como cierre | Ningún pedido nuevo (un pago queda como aviso de pago) |
| 34 | Con ficha: `quiero 3 bidones de agua de 20 litros`, `3 de los de 20` o `quiero 3 uds de 20` (D151, publicado) | "Anotamos tu pedido de 3 bidones de 20 L" | Un pedido de 3 de 20 L, que se confirma solo si todo lo demás es seguro |
| 35 | Con ficha: `quiero bidón de 20: 3` (D151, publicado) | "Anotamos tu pedido… Lo estamos revisando" | El motivo "Puso un número después del tamaño"; no se confirma solo con 1 bidón |
| 36 | Con ficha y sin pedir siempre lo mismo: `quiero 3 bidones` y contestar `de a 12` (si siempre pide de 20, lo anota de 20 y un "de a 12" después lo vuelve a revisión, D200); después `quiero bidones de 12` y contestar `mándame 4 para mañana` (D151, publicado) | Pregunta el tamaño o la cantidad una sola vez y anota 3 de 12 L y 4 de 12 L | La respuesta no vuelve a preguntar el tamaño que ya dijiste |
| 37 | Con ficha: `no recibí los 3 de 20` o `recibí 2 de 20 pero pedí 3` (D151, publicado) | Se deriva como un reclamo: lo atiende una persona | Ningún pedido nuevo; un aviso de reclamo en el panel |
| 38 | Con ficha: un mensaje que las reglas no entienden pero la IA sí, por ejemplo `necesito aguita pal finde, 2 de las grandes` (D151, publicado) | "Anotamos tu pedido… Lo estamos revisando" | El motivo "Las reglas no entendieron el mensaje y lo leyó la IA"; no se confirma solo |
| 39 | Con un pedido ya hecho: `cambia el pedido a 4 de 20` o `ya no lo necesito, 3 de 20` (D151, publicado) | Lo atiende una persona: no se anota otro pedido encima | Un aviso de cambio en el panel y ningún pedido nuevo |
| 40 | Con ficha: `mándame 3 de 20 a Av Apoquindo 1234` (una calle que no es la de tu ficha) o `quiero 3 de 20 pero a otra dirección` (D151, publicado) | "Anotamos tu pedido… Lo estamos revisando", sin decir «Entrega en» tu calle de siempre | El motivo "Escribió otra calle o dijo otra dirección"; no se confirma solo. Con la calle de tu ficha sí se confirma |
| 41 | Escribe `el agua huele raro` o `llevo esperando 2 horas` (D151, publicado) | Se deriva como un reclamo: lo atiende una persona | Un aviso de reclamo (urgente) en el panel y, si están activadas, la notificación al teléfono |
| 42 | Con ficha: `3 de 20 y si no tienen 2 de 12`, o `3 de 20 igual que el pedido del lunes` (D151, publicado) | "Anotamos tu pedido… Lo estamos revisando" | El motivo "alternativa condicional" o "Nombra un pedido anterior"; no se confirma solo ni se cobran los 2 de 12 como firmes |
| 43 | Con ficha: `unos 3 de 20`, `hasta 3 de 20` o `3 de 20 y ojalá 2 de 12` (D151, publicado) | "Anotamos tu pedido… Lo estamos revisando" | El motivo "La cantidad es aproximada…" o "alternativa condicional"; no se confirma solo |
| 44 | Con ficha: `3 de 20 ahora mismo`, `necesito urgente 3 de 20` o `3 de 20 lo antes posible` (D151, publicado) | "Anotamos tu pedido… Lo estamos revisando" | El motivo "Lo pidió urgente…"; no se confirma solo y la fecha propuesta es el siguiente día de despacho |
| 45 | Con ficha: `3 de 20 el lunes y 2 de 20 el jueves` (D151, publicado) | "Anotamos tu pedido… El valor te lo confirmamos" (sin precio) | El motivo "Mencionó más de una fecha"; no se confirma solo y no muestra el precio de 5 bidones |
| 46 | Con ficha: `3 de 20, pago el viernes` o `3 de 20 y te pago el lunes` (D151, publicado) | "Anotamos tu pedido… Entrega estimada: <siguiente día de despacho>" | El motivo "Nombró un día de pago"; no se confirma solo y la entrega no cae en el día de pago |
| 47 | Con ficha: `3 de 20 a 3000 cada uno` o `3 de 20 con descuento` (D151, publicado) | "Anotamos tu pedido… El valor te lo confirmamos" (sin precio) | El motivo "Pidió otro precio o un descuento"; no se confirma solo y el bot no promete el precio pedido |
| 48 | Con un pedido anterior: `lo de siempre pero 4` o `lo de siempre y 2 de 12 más` (D151, publicado) | "Recibimos tu mensaje. Una persona del equipo te responderá" / "Anotamos tu pedido… Lo estamos revisando" | No repite el pedido anterior ignorando el cambio; `lo de siempre` a secas o `para el viernes` sí se confirma solo |
| 49 | `gracias!! ya llegó` o `ya los recibí, muchas gracias` (D164, publicado) | No responde y no deja aviso | |
| 50 | Con un pedido de hoy marcado "No se pudo" por el repartidor: `¿a qué hora llega?` (D164, publicado) | "😕 Hoy no pudimos entregarte tu pedido. Una persona del equipo te escribe…" y un aviso en el panel | |
| 51 | En la app de Meta ▸ WhatsApp ▸ Configuración ▸ botón **Test** del campo `messages`, caso "el usuario tiene nombre de usuario y el teléfono no está disponible" (D169) | Con la lista de prueba: no responde ni deja aviso. Abierto a todos: un botón para compartir el teléfono y un aviso en el panel | |
| 52 | En la ficha de un cliente, **Descargar sus datos** (D171) | Un archivo que abre Excel, con sus datos, direcciones y pedidos | |
| 53 | Con ficha: `2 de 20 para mañana` y después `y agrégame uno de 12`, `cuánto es?` y `el timbre está malo` (D181) | El agregado sale para mañana; "Tienes 2 pedidos anotados" con sus valores; "Anotado para el repartidor" | Dos pedidos para el mismo día, el segundo por confirmar, y la nota en el último |
| 54 | Con ficha: `me cambié de casa` y después `2 para el jueves` (D181) | "Anotamos tu pedido…", sin "Entrega en" | Por confirmar, con el motivo de la mudanza |
| 55 | `cómo les pago?` (D182). Copia los datos y pégalos en la app de tu banco | Los datos van al final, solos y entre dos líneas | |
| 56 | En la app del repartidor: **Tengo un problema con el reparto** ▸ Falló el furgón (D184) | "Listo: la oficina ya lo ve en el panel" | Un aviso rojo con "Avisar a los que faltan", que abre el chat de cada cliente |
| 57 | En la ficha de un cliente, **Recibe hasta las 11:00**, y después Reparto ▸ Ruta eficiente (D185, D186) | | El horario sale en la parada y ese cliente queda entre los primeros |
| 58 | En la app del repartidor, al marcar **Entregado**, toca **Agregar foto** y saca una (D199) | "Foto lista ✓" | En Reparto y en el pedido aparece **Ver la foto de la entrega**. Sin señal, la foto espera en el teléfono y sale sola |
| 59 | Escribe **¿reparten el 24?** y después **¿trabajan el 25?** (D198) | Sí para el jueves 24; el 25 es feriado y ofrece el sábado 26 | Sin avisos nuevos |
| 60 | Pide, escribe **cancela** y después **no, sí lo quiero** (D198) | "Entonces no cancelamos tu pedido" | Un aviso "Se arrepintió de cancelar" y el pedido en Por confirmar |

Después de un rato, tu número ya tiene ficha, pero sin tipo de cliente: el bot todavía lo trata como nuevo. En **Pedidos ▸ Por confirmar**, toca "Hogar" en la tarjeta (D159). Repite `2 de 20` y debería mostrar el precio y "Entrega en: …".

### Link de seguimiento (D163)

Con un pedido **Confirmado para hoy**, escribe `¿cuándo llega?`. La respuesta debe terminar con "Síguelo aquí:" y un enlace. Ábrelo en el teléfono: dice en qué va el pedido, sin nombre ni dirección. Si en Reparto publicas la ruta y marcas entregas, la página cambia sola en un minuto.

### Si el bot no contesta

1. ¿Tu número está en la lista de Meta **y** en `NUMEROS_PERMITIDOS`?
2. ¿Le escribiste en las últimas 24 horas?
3. En el panel, pestaña Avisos: ¿dice que el token de WhatsApp venció o que la planilla falla?
4. Mira los registros en vivo mientras mandas otro mensaje:

```powershell
npx.cmd wrangler tail
```

---

## Nivel 3: un día de reparto completo

1. La operadora entra al panel (necesita su acceso y su cuenta).
2. En **Equipo**, crear al repartidor; él instala la app en su teléfono y acepta compartir la ubicación.
3. Crear 3 o 4 pedidos de prueba para hoy (por WhatsApp o con **Nuevo pedido**), con direcciones reales de las comunas que atienden pero sin datos de clientes. Para mostrar la app a alguien basta con `npm run ejemplos -- cargar`: 12 pedidos inventados, sin teléfono, para el día en que se van a mostrar (D210).
4. Confirmarlos, armar y publicar la ruta en **Reparto**.
5. El repartidor toca **Iniciar ruta**, marca entregas, un faltante de vacíos (la app pide el motivo, D209) y un cliente ausente.
6. Desde WhatsApp, preguntar `cuando llega?` mientras la ruta está en curso.
7. **Terminar jornada** y revisar el cierre del día y los cobros.

Antes de abrir a clientes, borrar los pedidos de prueba (con permiso). Los de ejemplo se quitan aparte, con todo lo que dejaron: `npm run ejemplos -- quitar` (D210).

---

## Avisos al teléfono y foto del comprobante (D152, D132)

En el teléfono de quien va a recibirlos. En iPhone, primero agrega el panel a la pantalla de inicio y ábrelo desde ese ícono.

| # | Qué hacer | Qué debe pasar |
|---|---|---|
| A1 | Equipo ▸ "Activar en este dispositivo" ▸ Permitir ▸ "Mandar una prueba" | Llega "Brunen: prueba de avisos" |
| A2 | Con el panel cerrado, escribir al bot `el agua huele raro` | Llega "Brunen: reclamo de un cliente"; al tocarla abre **Avisos** |
| A3 | Con un número sin ficha, escribir `3 de 20` | Llega "Brunen: pedido por confirmar"; al tocarla abre **Pedidos**, y el ícono muestra un número |
| A4 | Mandar al bot una foto cualquiera | Llega "Brunen: pago por revisar"; en Avisos, "Ver comprobante" muestra la foto |
| A5 | Desmarcar la casilla "Avisarme también…" y repetir A3 | No llega nada; un reclamo (A2) sí llega |
| A6 | En un día de reparto real, con la casilla marcada: que a las 10:30 nadie haya tocado "Iniciar ruta" (D154) | Llega "Brunen: revisa el reparto", una sola vez; al tocarla abre **Avisos** |

Si no llega: revisa que el teléfono no tenga silenciadas las notificaciones del panel y anota qué dice el recuadro "Avisos en este teléfono".

---

## Antes del piloto con clientes reales

El plan acordado es un piloto de 5 a 10 clientes antes de abrir a todos. Dos cosas:
- El número de prueba de Meta admite 5 destinatarios como máximo: un piloto más grande necesita el número de Brunen ya conectado ([TECH_PROVIDER.md](TECH_PROVIDER.md)).
- Cargar antes los dos clientes con precio especial y los minimarkets (precio mayorista), o el bot les cotizará el precio normal.

---


## Cuando algo falle

Anota qué mandaste, qué contestó y a qué hora. Si el bot entendió mal, el mensaje se agrega (sin datos personales) a `tests/mensajes.json` y se corrige con su prueba.
