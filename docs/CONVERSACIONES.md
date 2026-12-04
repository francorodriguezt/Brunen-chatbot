# Cómo conversa el bot

Ejemplos de conversaciones con **las respuestas que da hoy el bot**, para que el dueño y la operadora revisen el tono, las frases y las decisiones. No están escritas a mano: salen de ejecutar el motor del bot (`src/flujo.ts`, la misma lógica que atiende WhatsApp, como `npm run probar-bot`) con datos ficticios, sin red y sin IA (solo las reglas). Se sacaron el 2026-12-04 con el código de `main` hasta D128 y D143 (incluye la confirmación automática de D126 y la revisión de D127), como si fuera el **miércoles 2 de diciembre de 2026 a las 10:00**, salvo donde se indica otra hora. Los textos viven en `src/textos.ts` y se ajustan en un solo lugar.

**El cliente de los ejemplos** (salvo que se diga otra cosa) es ficticio: "Ana Prueba", Calle Falsa 123, Ñuñoa, cliente de hogar con ficha y sin vacíos pendientes. Los datos de transferencia también son inventados. El código del pedido (P261202-…) cambia en cada pedido real.

Qué mirar:
- ¿Las frases suenan como Brunen? ¿Algo que el bot dice no debería decirlo, o falta algo?
- Debajo de cada respuesta, en cursiva, lo que queda en el panel: si el pedido quedó **Confirmado por "bot"** o **Por confirmar**, las **observaciones** (por qué hay que revisarlo), las **notas del repartidor** y los **avisos**. Solo los avisos urgentes (reclamos y fallas) llegan además como notificación al teléfono (D115) y por Telegram, cada uno si está configurado; hoy Telegram no lo está (D131).
- Cada respuesta es **un solo mensaje**, y a un "gracias" o un 👍 no se responde, para quedar bajo los 1.000 mensajes gratis al mes.

Lo que cambió desde la versión anterior (D142): **el bot confirma solo los pedidos seguros** (D126) y lo dice ("¡Listo Ana! ✅ Tu pedido quedó confirmado") con el día y el horario de despacho; todo lo dudoso sigue a una persona y al cliente se le dice "🔎 Lo estamos revisando". Pregunta cómo va a pagar, pregunta por qué cancela, y responde con emojis. Además: una fecha que no entiende ya no se confirma (D127), la hora pedida y las indicaciones quedan para el repartidor (D127), "¿para hoy se puede?" tiene respuesta (D127), una cantidad sola es un pedido (D143) y un pedido para hoy queda en revisión (D128).

Lo que el bot **nunca** hace: confirmar algo dudoso (un cliente nuevo, una fecha o una hora que no puede asegurar, un precio que no conoce, otro lugar de entrega), cancelar un pedido, ni responder reclamos, facturas o cobranzas por su cuenta.

---

## 1. Un pedido que el bot confirma solo

Un cliente con ficha, dirección en una comuna atendida, precio y fecha seguros y nada que revisar: el pedido queda **Confirmado por "bot"** y entra directo al reparto de ese día (D126). El mensaje dice el día y el horario de despacho, nunca una hora exacta, y en el mismo mensaje pregunta cómo va a pagar.

**Cliente:** Hola, necesito 2 bidones de 20 para el viernes

**Bot:**
> ¡Listo Ana! ✅ Tu pedido quedó confirmado:
> - 2 bidones de 20 L: $6.600
> 📅 Lo recibes viernes 4 de diciembre.
> 🕙 Despachamos entre las 10:00 y las 18:00 (no podemos dar una hora exacta).
> 📍 Entrega en: Calle Falsa 123, Ñuñoa. Si cambiaste de dirección, escríbenos la nueva.
> ♻️ Deja tus bidones vacíos listos para retirarlos al entregar (en conserjería si no vas a estar).
> ¿Cómo prefieres pagar? 💳 Puedes pagar en efectivo al recibir o por transferencia, antes o después de la entrega.
> Datos para transferir:
> Banco Ficticio · Cuenta corriente 000000 · Brunen SpA · RUT 11.111.111-1 · pagos@ejemplo.cl
> Si transfieres, envíanos el comprobante por aquí. 🧾
> Si algo cambia, te avisamos por aquí. 🙌

_Queda **Confirmado**, con "Confirmó: bot" en Más datos y en su Historial la línea "bot · estado: Por confirmar -> Confirmado (automático: todo seguro)". No sale en "Por confirmar": se ve en Pedidos ▸ Confirmados y en el Reparto del viernes. Observación: "Pidió "viernes"."_

En los demás ejemplos, *"(dirección, vacíos y pago como en el ejemplo 1)"* reemplaza las líneas 📍, ♻️, el bloque de pago y el cierre, que se repiten igual.

**Un sábado** el horario cambia:

**Cliente:** quiero 4 de 20 para el sábado

**Bot:**
> ¡Listo Ana! ✅ Tu pedido quedó confirmado:
> - 4 bidones de 20 L: $11.000
> 📅 Lo recibes sábado 5 de diciembre.
> 🕙 Despachamos entre las 10:00 y las 15:00 (no podemos dar una hora exacta).
> *(dirección, vacíos y pago como en el ejemplo 1)*

**Si debe un vacío de antes**, la línea ♻️ lo dice:
> ♻️ Te queda 1 vacío por devolver: déjalo listo junto con los del cambio (en conserjería si no vas a estar).

**Si ya tenía otro pedido para ese día** (D76), el pedido no se confirma solo y el mensaje que sale es el de revisión, para no decirle "confirmado" de algo que una persona tiene que mirar:
> 📝 Anotamos tu pedido:
> - 2 bidones de 20 L: $6.600
> 📅 Entrega estimada: viernes 4 de diciembre.
> *(dirección, vacíos y pago como en el ejemplo 1, pero antes del cierre:)*
> 🔎 Lo estamos revisando y te confirmamos por aquí.

_Queda "Por confirmar" con la observación "Ya tenía otro pedido para ese día: revisa si es el mismo o se suma."_

**Con `CONFIRMAR_SOLO` en NO** (hoja CONFIGURACION), el mismo "2 de 20 para el viernes" recibe esa misma versión "📝 Anotamos tu pedido … 🔎 Lo estamos revisando" y queda "Por confirmar", como antes de D126.

**"¿Me confirman el pedido?"** o **"¿cuándo llega?"** después de uno confirmado:
> ✅ Tu pedido está confirmado para el viernes 4 de diciembre.
> 🕙 Despachamos entre las 10:00 y las 18:00 (no podemos dar una hora exacta).
> Si algo cambia, te avisamos por aquí.

## 2. El pago

**Contesta la pregunta de cómo paga** (D127): se anota en su pedido sin molestar a una persona.

**Cliente:** efectivo

**Bot:**
> 💵 ¡Anotado! Pagas en efectivo al recibir. ¡Gracias!

**Cliente:** transfiero

**Bot:**
> 💳 ¡Anotado! Pagas por transferencia. Estos son los datos:
> Banco Ficticio · Cuenta corriente 000000 · Brunen SpA · RUT 11.111.111-1 · pagos@ejemplo.cl
> Envíanos el comprobante por aquí. 🧾

_El pedido queda con esa forma de pago y el historial dice "bot · forma de pago". Si el cliente no tiene ningún pedido sin entregar donde anotarlo, en vez de "¡Anotado!" recibe "Recibimos tu mensaje 🙌. Una persona del equipo te responderá en breve." y queda un aviso de pago (esto lo decide `src/atencion.ts` al guardar; no se ve en el simulador)._

**Si lo dice en el mismo pedido**, no se le pregunta:

**Cliente:** 2 de 20, pago en efectivo *(también "cancelo en efectivo": no es una cancelación)*

**Bot:**
> ¡Listo Ana! ✅ Tu pedido quedó confirmado:
> - 2 bidones de 20 L: $6.600
> 📅 Lo recibes jueves 3 de diciembre.
> 🕙 Despachamos entre las 10:00 y las 18:00 (no podemos dar una hora exacta).
> 📍 Entrega en: Calle Falsa 123, Ñuñoa. Si cambiaste de dirección, escríbenos la nueva.
> ♻️ Deja tus bidones vacíos listos para retirarlos al entregar (en conserjería si no vas a estar).
> 💵 Anotamos que pagas en efectivo al recibir.
> Si algo cambia, te avisamos por aquí. 🙌

**Avisa que pagó:**

**Cliente:** ya transferí *(también "Hola / Ok / Ya le transfiero / Si me faltó eso no le envié el total", D143: falta plata, no bidones)*

**Bot:**
> Recibimos tu aviso de pago 💳, gracias. Lo revisamos y, si falta algo, te escribimos.

_Aviso "💳 Pago": "Avisa que pagó o transfirió"._

**Pregunta cómo pagar:**

**Cliente:** como se paga?

**Bot** (con la variable `DATOS_TRANSFERENCIA` llena en CONFIGURACION):
> 💳 Puedes pagar en efectivo al recibir o por transferencia, antes o después de la entrega.
> Datos para transferir:
> Banco Ficticio · Cuenta corriente 000000 · Brunen SpA · RUT 11.111.111-1 · pagos@ejemplo.cl
> Si transfieres, envíanos el comprobante por aquí. 🧾

Si esa variable está vacía, el bot no inventa datos: responde "Recibimos tu mensaje 🙌. Una persona del equipo te responderá en breve." y deja el aviso de pago "Pregunta cómo pagar o por los datos de transferencia: la hoja CONFIGURACION no tiene DATOS_TRANSFERENCIA".

**Pregunta por tarjeta** (D127: el conocimiento solo habla de efectivo y transferencia):

**Cliente:** ¿puedo pagar con tarjeta?

**Bot:**
> 💳 Eso te lo confirma una persona del equipo y te responde por aquí.

_Aviso de pago: "Pregunta si puede pagar con tarjeta u otro medio: confirma si el repartidor lo acepta"._

## 3. La cancelación, con su pregunta

El bot **nunca cancela solo**: pregunta por qué y lo deja a una persona (D126).

**Cliente:** quiero cancelar mi pedido *(también "ya no lo quiero" o "suspendan mi pedido")*

**Bot:**
> Entiendo 😕. ¿Me cuentas por qué quieres cancelar tu pedido? Una persona del equipo lo gestiona contigo.

_Aviso "⚠️ Revisar": "Quiere cancelar su pedido: el bot le preguntó por qué; su respuesta llega como otro aviso. Revísalo en el panel y respóndele"._

**Cliente:** es que salgo de viaje

**Bot:**
> Gracias por contarnos 🙏. Una persona del equipo gestiona tu cancelación y te confirma por aquí.

_Otro aviso: "Dijo por qué quiere cancelar su pedido: «es que salgo de viaje». Gestiona la cancelación y respóndele"._

**Si ya dijo por qué**, no se le pregunta:

**Cliente:** cancela el pedido porque me voy de viaje

**Bot:**
> Gracias por contarnos 🙏. Una persona del equipo gestiona tu cancelación y te confirma por aquí.

**Mover un pedido no es cancelarlo:** "no vengan mañana" recibe "Recibimos tu mensaje 🙌. Una persona del equipo te responderá en breve." con el aviso "Quiere cambiar o mover un pedido: revísalo en el panel y respóndele".

## 4. Una fecha que no entiende

No se confirma ni se promete el día más próximo (D127): queda para revisión.

**Cliente:** 2 de 20 para la semana que viene *(también "para fin de mes", "en dos semanas", "después del 20")*

**Bot:**
> 📝 Anotamos tu pedido:
> - 2 bidones de 20 L: $6.600
> 📅 La fecha de entrega te la confirmamos a la brevedad.
> *(dirección, vacíos y pago como en el ejemplo 1, y antes del cierre:)*
> 🔎 Lo estamos revisando y te confirmamos por aquí.

_Queda "Por confirmar" con la observación "No se entendió la fecha que pidió ("semana que viene"): confirmar." La fecha que muestra el panel es solo la más próxima posible: cámbiala a la que corresponda._

**Una fecha clara sí se confirma sola:**

**Cliente:** 3 de 20 para el 9 de diciembre

**Bot:**
> ¡Listo Ana! ✅ Tu pedido quedó confirmado:
> - 3 bidones de 20 L: $9.900
> 📅 Lo recibes miércoles 9 de diciembre.
> 🕙 Despachamos entre las 10:00 y las 18:00 (no podemos dar una hora exacta).
> *(dirección, vacíos y pago como en el ejemplo 1)*

## 5. La hora que pide y lo que le dice al repartidor

**Una hora pedida** se anota para el repartidor y el pedido **no se confirma solo**: se despacha de 10:00 a 18:00 y no se promete una hora (D127).

**Cliente:** 2 de 20 en la tarde por favor *(también "después de las 5", "temprano" o "horario de 9 a 14:00 hrs", D143)*

**Bot:**
> 📝 Anotamos tu pedido:
> - 2 bidones de 20 L: $6.600
> 📅 Entrega estimada: jueves 3 de diciembre.
> 📍 Entrega en: Calle Falsa 123, Ñuñoa. Si cambiaste de dirección, escríbenos la nueva.
> 🕙 Anotamos tu preferencia de horario («en la tarde»): despachamos durante el día y no podemos asegurar una hora, pero la revisamos.
> *(vacíos y pago como en el ejemplo 1, y antes del cierre:)*
> 🔎 Lo estamos revisando y te confirmamos por aquí.

_Queda "Por confirmar". Notas del repartidor: "Pidió horario: «en la tarde»". Observación: "Pidió horario «en la tarde»: confirma si se puede (se despacha de 10:00 a 18:00)."_

**Una indicación para el repartidor** ("toquen el timbre", "déjenlo en conserjería", "llamen al llegar") queda en sus notas y **no impide confirmar**:

**Cliente:** 2 de 20 para el viernes, toquen el timbre

**Bot:**
> ¡Listo Ana! ✅ Tu pedido quedó confirmado:
> - 2 bidones de 20 L: $6.600
> 📅 Lo recibes viernes 4 de diciembre.
> 🕙 Despachamos entre las 10:00 y las 18:00 (no podemos dar una hora exacta).
> 📍 Entrega en: Calle Falsa 123, Ñuñoa. Si cambiaste de dirección, escríbenos la nueva.
> 🗒️ Anotamos tu indicación para el repartidor.
> *(vacíos y pago como en el ejemplo 1)*

_Notas del repartidor: "Cliente dice: «2 de 20 para el viernes, toquen el timbre»" (el mensaje completo, para que no se pierda nada)._

**Las dos cosas juntas:** "3 de 20 para el viernes, en la tarde, llamen al llegar" queda "Por confirmar" (por la hora) con las notas "Pidió horario: «en la tarde». Cliente dice: «3 de 20 para el viernes, en la tarde, llamen al llegar»", y la respuesta lleva las dos líneas, 🕙 y 🗒️.

**Un pedido que pregunta a qué hora pasan** se anota, se contesta en el mismo mensaje y queda para revisión (D95):

**Cliente:** quiero 2 de 20, ¿a qué hora pasan?

**Bot:**
> 📝 Anotamos tu pedido:
> - 2 bidones de 20 L: $6.600
> 📅 Entrega estimada: jueves 3 de diciembre.
> 📍 Entrega en: Calle Falsa 123, Ñuñoa. Si cambiaste de dirección, escríbenos la nueva.
> 🕙 Repartimos entre las 10:00 y las 18:00 (los sábados hasta las 15:00); no podemos darte una hora exacta.
> *(vacíos y pago como en el ejemplo 1, y antes del cierre:)*
> 🔎 Lo estamos revisando y te confirmamos por aquí.

_Observación: "También preguntó por el horario: respóndele si hace falta."_

## 6. "¿Para hoy se puede?"

Se contesta con el corte de las 9:00, los feriados y el horario de despacho (D127), sin molestar a una persona.

**Cliente:** para hoy se puede? *(a las 10:00; también "¿cuánto se demoran?" o "¿alcanzo?")*

**Bot:**
> 📅 Los pedidos hechos hasta las 9:00 salen el mismo día. Si pides ahora, la entrega más cercana es el jueves 3 de diciembre.
> 🕙 Despachamos entre las 10:00 y las 18:00 (no podemos dar una hora exacta).
> 💧 ¿Cuántos bidones necesitas y de cuántos litros (20, 12 o 10)?

**La misma pregunta a las 8:00:**

**Bot:**
> 📅 ¡Sí! Si pides ahora, te lo llevamos hoy, miércoles 2 de diciembre.
> 🕙 Despachamos entre las 10:00 y las 18:00 (no podemos dar una hora exacta).
> 💧 ¿Cuántos bidones necesitas y de cuántos litros (20, 12 o 10)?

**Un sábado a las 11:00**, la entrega más cercana que dice es el lunes 7 de diciembre.

**El pedido para hoy no se confirma solo** (D128): el bot no sabe si la agenda del día ya está llena. "2 de 20 porfa" a las **8:30**:

> 📝 Anotamos tu pedido:
> - 2 bidones de 20 L: $6.600
> 📅 Entrega estimada: hoy, miércoles 2 de diciembre.
> *(dirección, vacíos y pago como en el ejemplo 1, y antes del cierre:)*
> 🔎 Confirmamos si alcanzamos para hoy y te avisamos por aquí.

_Queda "Por confirmar" para hoy, con la observación "Entrega para hoy: confirma que la agenda alcanza."_

**"2 de 20 para hoy" a las 10:00**, cuando ya no alcanza:

> ¡Listo Ana! ✅ Tu pedido quedó confirmado:
> - 2 bidones de 20 L: $6.600
> 📅 Para ese día ya no alcanzamos; la entrega más cercana es jueves 3 de diciembre. Si no te sirve ese día, avísanos por aquí.
> 🕙 Despachamos entre las 10:00 y las 18:00 (no podemos dar una hora exacta).
> *(dirección, vacíos y pago como en el ejemplo 1)*

_Queda Confirmado por "bot" para el jueves, con la observación "Pidió "hoy" (no alcanza): se propuso otra fecha."_

## 7. Un número suelto

Es lo más común en los chats: el equipo pregunta "¿necesita agua para mañana?" y el cliente contesta solo la cantidad (D143). Nunca se confirma solo con el tamaño supuesto.

**Cliente:** 6 *(también "Hola, ya le aviso, 6 por ahora")*

**Bot:**
> 💧 ¿De cuántos litros son los bidones: 20, 12 o 10?

**Cliente:** de 20

**Bot:**
> ¡Listo Ana! ✅ Tu pedido quedó confirmado:
> - 6 bidones de 20 L: $16.500
> 📅 Lo recibes jueves 3 de diciembre.
> 🕙 Despachamos entre las 10:00 y las 18:00 (no podemos dar una hora exacta).
> *(dirección, vacíos y pago como en el ejemplo 1)*

**Si el bot recuerda su último pedido** (aquí, 4 de 20 L), supone ese tamaño, no pregunta y lo deja para revisión:

**Cliente:** 6

**Bot:**
> 📝 Anotamos tu pedido:
> - 6 bidones de 20 L
> El valor te lo confirmamos a la brevedad.
> 📅 Entrega estimada: jueves 3 de diciembre.
> *(dirección, vacíos y pago como en el ejemplo 1, y antes del cierre:)*
> 🔎 Lo estamos revisando y te confirmamos por aquí.

_Observación: "No dijo el tamaño: se anotó de 20 L, como su último pedido. Confírmalo." El pedido trae el precio sugerido ($16.500)._

**Con un nombre propio detrás**, "4 Los Aromos" se anota igual, sin "Entrega en", y la observación agrega "Pidió para "los aromos", que puede no ser la dirección de su ficha: confirma dónde se entrega."

**No cuentan como cantidad:** 10, 12 o 20 solos (pueden ser el tamaño), más de 50, horas o plata. "20" recibe "Recibimos tu mensaje 🙌. Una persona del equipo te responderá en breve." con el aviso "❓ No entendí el mensaje".

## 8. Un cliente nuevo

Se anota el pedido, pero no se le promete precio ni fecha: siempre lo confirma una persona (condiciones de la carga inicial). El cliente de este ejemplo no tiene ficha.

**Cliente:** quiero 2 de 20

**Bot:**
> ¡Hola! 👋 Anotamos tu pedido de 2 bidones de 20 L. Para coordinar la entrega, ¿me dices tu nombre y tu dirección con comuna 📍? Si es departamento, también el edificio y el número.

_Aviso "🆕 Cliente nuevo". Observación: "Cliente nuevo, sin ficha: el bot le pidió el nombre y la dirección; ofrecer la carga inicial si no tiene envases."_

**Cliente:** Juan Pérez, Los Leones 123, Providencia

**Bot:**
> Gracias, anotamos tu dirección 📍. Una persona del equipo confirmará tu pedido.

_El pedido queda con el nombre, la dirección y la comuna ya llenos, y otro aviso "Dio su nombre y su dirección · Providencia"._

**Un departamento sin el nombre del edificio:**

**Cliente:** Ana Torres, Av. Irarrázaval 2345 depto 502, Ñuñoa

**Bot:**
> Gracias, anotamos tu dirección 📍. ¿Cómo se llama el edificio? Una persona del equipo confirmará tu pedido.

**Cliente:** Torre Norte

**Bot:** _(no responde: queda "Edificio: Torre Norte" en las notas del repartidor)_

**Si da la dirección en el primer mensaje** (D128), no se le pide de nuevo:

**Cliente:** necesito 7 bidones de 20, empresa Ejemplo, Calle Falsa 277, las condes

**Bot:**
> ¡Hola! 👋 Anotamos tu pedido de 7 bidones de 20 L 📝.
> 📍 Entrega en: Calle Falsa 277, Las Condes. Si algo no está bien, escríbenos.
> Una persona del equipo lo confirma y te escribe si falta algún dato (por ejemplo tu nombre).

_Observación: "Cliente nuevo, sin ficha: dio su dirección en el primer mensaje; falta su nombre. Ofrecer la carga inicial si no tiene envases."_

**Si se arrepiente mientras se espera la dirección:**

**Cliente:** mejor no

**Bot:**
> Entiendo 😕. ¿Me cuentas por qué quieres cancelar tu pedido? Una persona del equipo lo gestiona contigo.

_Aviso: "Desistió del pedido mientras se esperaba su dirección: el bot le preguntó por qué. Revísalo en el panel y respóndele". El pedido ya anotado no se borra solo._

**"Quiero ser cliente"** o **"se me acabó el agua"** (D123):
> 💧 ¿Qué necesitas? Dime cuántos bidones y de cuántos litros (20, 12 o 10).

## 9. El faltante

Un bidón de menos, un pedido incompleto o el repartidor que no vino son **reclamos** (D127): los atiende una persona.

**Cliente:** me llegó 1 bidón menos *(también "el pedido llegó incompleto", "el repartidor no vino" o "me faltó 1 bidón y ya transferí")*

**Bot:**
> Lamentamos el inconveniente 🙏. Ya avisamos al equipo: te contactarán a la brevedad y lo resolvemos a más tardar mañana.

_Aviso urgente "🔴 Reclamo": "El cliente presenta un reclamo", con lo que escribió._

**De noche** (a las 22:30) agrega el horario del equipo (D126):
> Lamentamos el inconveniente 🙏. Ya avisamos al equipo: te contactarán a la brevedad y lo resolvemos a más tardar mañana.
>
> 🕗 Nuestro equipo atiende de 8:00 a 21:00: te respondemos apenas abramos.

Un pedido de noche se anota y se confirma igual que de día, sin esa línea.

**Lo que falta es plata, no bidones** (D143): "me faltó el total" es un aviso de pago (ejemplo 2), no un reclamo.

---

## 10. Días en que no se despacha

Si el día pedido no se puede, el bot propone el más cercano y lo confirma, con "Si no te sirve ese día, avísanos por aquí".

**Domingo:**

**Cliente:** quiero 2 de 20 para el domingo

**Bot:**
> ¡Listo Ana! ✅ Tu pedido quedó confirmado:
> - 2 bidones de 20 L: $6.600
> 📅 Los domingos no despachamos; la entrega más cercana es el lunes 7 de diciembre. Si no te sirve ese día, avísanos por aquí.
> 🕙 Despachamos entre las 10:00 y las 18:00 (no podemos dar una hora exacta).
> *(dirección, vacíos y pago como en el ejemplo 1)*

**Feriado** (el martes 8 de diciembre en la lista de prueba; en el bot real los feriados salen de la hoja FERIADOS). "Lo de siempre" repite su último pedido:

**Cliente:** lo de siempre para el martes

**Bot:**
> ¡Listo Ana! ✅ Tu pedido quedó confirmado:
> - 3 bidones de 20 L: $9.900
> - 1 bidón de 12 L: $2.500
> Total: $12.400
> 📅 Ese día es feriado y no despachamos; la entrega más cercana es el miércoles 9 de diciembre. Si no te sirve ese día, avísanos por aquí.
> 🕙 Despachamos entre las 10:00 y las 18:00 (no podemos dar una hora exacta).
> *(dirección, vacíos y pago como en el ejemplo 1)*

**Un día marcado "sin reparto" en el panel** (D74), aquí el jueves 3 con el motivo "mantención del furgón":

**Cliente:** quiero 2 de 20 para el jueves

**Bot:**
> ¡Listo Ana! ✅ Tu pedido quedó confirmado:
> - 2 bidones de 20 L: $6.600
> 📅 El jueves 3 de diciembre no hay reparto (mantención del furgón); la entrega más cercana es el viernes 4 de diciembre. Si no te sirve ese día, avísanos por aquí.
> 🕙 Despachamos entre las 10:00 y las 18:00 (no podemos dar una hora exacta).
> *(dirección, vacíos y pago como en el ejemplo 1)*

## 11. Pedido mezclado

Cada tamaño se cobra con su propio tramo; no se suman entre tamaños (confirmado por el dueño el 2026-10-29).

**Cliente:** necesito 3 de 20 y 1 de 12

**Bot:**
> ¡Listo Ana! ✅ Tu pedido quedó confirmado:
> - 3 bidones de 20 L: $9.900
> - 1 bidón de 12 L: $2.500
> Total: $12.400
> 📅 Lo recibes jueves 3 de diciembre.
> 🕙 Despachamos entre las 10:00 y las 18:00 (no podemos dar una hora exacta).
> *(dirección, vacíos y pago como en el ejemplo 1)*

## 12. Preguntas frecuentes

Las responde solo, sin molestar a una persona.

**Cliente:** cuanto sale el bidon?

**Bot:**
> 💰 Estos son nuestros valores:
> - Bidón 20 L: 1: $4.500 · 2 a 3: $3.300 c/u · 4 o más: $2.750 c/u
> - Bidón 12 L: 1: $2.500 · 2 o más: $2.400 c/u
> - Bidón 10 L: $2.200 c/u
> 🚚 El despacho es gratis.

**Cliente:** reparten los sabados? *(también "¿siguen repartiendo?" y "¿cuándo llega?" sin un pedido vivo)*

**Bot:**
> 🕙 Despachamos de lunes a viernes de 10:00 a 18:00 y los sábados de 10:00 a 15:00. No despachamos domingos ni festivos. Puedes pedir a cualquier hora: los pedidos hechos hasta las 9:00 salen el mismo día; los posteriores, el siguiente día de despacho.

**Cliente:** llegan a Maipú?

**Bot:**
> 📍 Por ahora no despachamos a Maipú. Atendemos: Ñuñoa, Macul, San Joaquín, Peñalolén, Santiago Centro, Providencia, Las Condes, Vitacura, Lo Barnechea, Recoleta, Huechuraba, La Reina.

**Cliente:** hay minimo de pedido?

**Bot:**
> No hay mínimo de pedido 👍: puedes pedir desde 1 bidón. El despacho es gratis 🚚.

**Cliente:** son retornables los bidones?

**Bot:**
> ♻️ Los bidones son retornables: al recargar entregas un vacío por cada bidón lleno que recibes, y los que queden pendientes los retiramos en la siguiente entrega. Si aún no tienes bidones, la primera vez se cobra la carga inicial (el envase con su carga) y una persona te confirma el valor.

**Cotizar y anotar con un "sí"** (D95):

**Cliente:** cuanto salen 3 de 20?

**Bot:**
> 3 bidones de 20 L: $9.900 ($3.300 c/u).
> 🚚 El despacho es gratis. ¿Te los anoto? Responde «sí».

**Cliente:** sí

**Bot:** _(la respuesta del ejemplo 1, con 3 bidones de 20 L: $9.900 para el jueves 3 de diciembre, confirmado por "bot")_

## 13. Una comuna que no se atiende

Se informa y se anota como "Fuera de zona". (Cliente de este ejemplo: ficha con comuna Maipú.)

**Cliente:** quiero 2 de 20

**Bot:**
> 📍 Por ahora no despachamos a Maipú. Atendemos: Ñuñoa, Macul, San Joaquín, Peñalolén, Santiago Centro, Providencia, Las Condes, Vitacura, Lo Barnechea, Recoleta, Huechuraba, La Reina. Dejamos anotado tu pedido por si más adelante llegamos a tu comuna.

_Aviso "📍 Fuera de zona". Nunca se confirma solo._

## 14. Precios especiales, mayoristas, empresas y bloqueados

**Cliente con precio especial ($3.500 por bidón de 20 L):** "quiero 2 de 20" se confirma solo con **$7.000**.

**El mismo cliente pide 12 L** (el precio especial está definido solo para 20 L: decisión pendiente del dueño):
> 📝 Anotamos tu pedido:
> - 2 bidones de 12 L
> El valor te lo confirmamos a la brevedad.
> 📅 Entrega estimada: jueves 3 de diciembre.
> *(dirección, vacíos y pago como en el ejemplo 1, y antes del cierre:)*
> 🔎 Lo estamos revisando y te confirmamos por aquí.

_Observación: "Precio especial definido solo para 20 L; 12L se calculó con tramos (PENDIENTE)."_

**Mayorista (minimarket):** "quiero 10 de 20" se confirma solo con **$12.500**.

**Empresa con plan mensual:** el mismo "quiero 10 de 20" recibe "El valor te lo confirmamos a la brevedad." y "🔎 Lo estamos revisando", con la observación "Empresa con plan mensual: condiciones pendientes, la operadora debe revisar el precio."

**Cliente bloqueado:** no se anota nada.
> Recibimos tu mensaje 🙌. Una persona del equipo te responderá en breve.

_Aviso "⚠️ Revisar": "Cliente bloqueado intenta hacer un pedido"._

## 15. Cómo escriben los clientes (D121, D123, D127, D128 y D137)

**"Recarga" es un bidón y una cantidad sin tamaño se pregunta:** "mándenme 2 recargas" recibe "💧 ¿De cuántos litros son los bidones: 20, 12 o 10?".

**"Pequeños" o "chicos"** (D128):
> 💧 ¿De 12 o de 10 litros son los bidones?

**"Una recarga de 3 bidones de 20"** son 3, no 4 (D137): se confirma solo con $9.900.

**Lo que le queda no se confunde con lo que pide:** "me quedan 2 bidones, mándame 3 de 20" se confirma solo con 3 bidones. Si no dice el tamaño ("me quedan 2 bidones, mándame 3 más"), pregunta: "💧 ¿Qué necesitas? Dime cuántos bidones y de cuántos litros (20, 12 o 10)."

**Un pedido que además habla de vacíos** es un pedido, pero **no se confirma solo** (hay que ver cuántos retirar):

**Cliente:** 2 de 20, tengo los vacíos listos

**Bot:**
> 📝 Anotamos tu pedido:
> - 2 bidones de 20 L: $6.600
> 📅 Entrega estimada: jueves 3 de diciembre.
> *(dirección, vacíos y pago como en el ejemplo 1, y antes del cierre:)*
> 🔎 Lo estamos revisando y te confirmamos por aquí.

_Observación: "También habló de vacíos para retirar: revisa cuántos."_

**Pide para otro lugar** (D137): "4 de 20 para la oficina" se anota sin precio y sin "Entrega en", con "🔎 Lo estamos revisando" y la observación "Pidió para "oficina", que puede no ser la dirección de su ficha: confirma dónde se entrega."

**Nombra otra comuna que la de su ficha** (D137): "¿me llevas 2 a Providencia?" pregunta el tamaño y, con "de 20", se anota con su precio, sin "Entrega en" y para revisión: "Pidió entrega en Providencia, distinta de la comuna de su ficha (Ñuñoa): confirmar la dirección."

**Pide envases nuevos** (D137): "3 bidones de 20, cóbrame los envases" es una carga inicial, sin precio prometido y sin el recordatorio de los vacíos: "Pide envases nuevos (carga inicial): confirmar cuántos y su precio."

**Lo que ya llegó, o a qué hora recibe:** "ayer me dejaron 3" o "recibo de 10 a 15" reciben "Recibimos tu mensaje 🙌. Una persona del equipo te responderá en breve." y un aviso "❓ No entendí el mensaje". No se anota nada.

**Cambió de dirección** (D127):
> 📍 ¡Gracias por avisar! Una persona del equipo actualiza tu dirección y te confirma por aquí.

_Aviso: "Avisa que cambió de dirección: corrígela en su último pedido y en su ficha de cliente"._

**No dejó los vacíos** (D128):

**Cliente:** no alcancé a dejar los vacíos

**Bot:**
> ♻️ Gracias por avisar. Sin los vacíos listos no podemos asegurar la entrega: lo revisamos y te confirmamos por aquí.

_Aviso "♻️ Envases": "Dice que no dejó los vacíos: sin ellos suelen reagendar; revisa si se entrega"._

**Tiene vacíos para devolver:**

**Cliente:** tengo 3 bidones vacios para devolver

**Bot:**
> ♻️ Anotado: retiramos 3 envases vacíos en tu próxima entrega.

**Saluda** ("aló", "¿hay alguien?"):
> ¡Hola Ana! 👋😊 Soy el asistente de Brunen 💧. Cuéntame qué necesitas: ¿cuántos bidones y de cuántos litros (20, 12 o 10)?

**Agradece** ("ok perfecto gracias", 👍, 🙏, "quedo atento", "gracias por el servicio"): _(no responde)_

**Desiste** antes de que se anote nada:

**Cliente:** quiero 4 bidones

**Bot:**
> 💧 ¿De cuántos litros son los bidones: 20, 12 o 10?

**Cliente:** no gracias

**Bot:**
> Listo, no anoté nada 👍. Cuando quieras, escríbeme.

## 16. Un reclamo

Siempre lo atiende una persona; el bot solo avisa y responde de inmediato (como el faltante del ejemplo 9).

**Cliente:** el bidón de ayer venía con el sello roto *(o "no me ha llegado", D123)*

**Bot:**
> Lamentamos el inconveniente 🙏. Ya avisamos al equipo: te contactarán a la brevedad y lo resolvemos a más tardar mañana.

## 17. "¿Cuándo llega?" (D78, D80, D126)

Con un pedido vivo, el bot dice en qué está. Nunca da una hora exacta.

| El pedido está… | El cliente pregunta | El bot responde |
|---|---|---|
| Por confirmar (en revisión) | ¿cuándo llega mi pedido? *(o "¿quedó agendado?")* | 📝 Tu pedido para el jueves 3 de diciembre está anotado; lo estamos revisando y te confirmamos por aquí. |
| Confirmado (por una persona o por el bot) | ¿pasan hoy? | ✅ Tu pedido está confirmado para el miércoles 2 de diciembre. 🕙 Despachamos entre las 10:00 y las 18:00 (no podemos dar una hora exacta). Si algo cambia, te avisamos por aquí. |
| En el reparto de hoy, con la ruta publicada | ¿a qué hora llegan? | 🚚 Tu pedido va en el reparto de hoy: antes del tuyo quedan 4 entregas. |
| Es la parada que sigue y el repartidor comparte su ubicación | ¿falta mucho? | 🚚 Tu pedido va en camino: eres la próxima entrega y llegaría entre las 12:20 y las 12:40, aprox. |
| Entregado | ¿cuándo llega? | ✅ Según nuestro registro, tu pedido de hoy ya se entregó. Si no lo recibiste, escríbenos y lo revisamos de inmediato. |
| Sin pedido vivo | ¿cuándo llega? | *(el horario de despacho, como en el ejemplo 12)* |

Si además habla de los vacíos (D137), "¿ya vienen? tengo 2 vacíos" recibe la misma respuesta de estado y deja, sin mensaje extra, un aviso "♻️ Envases: Preguntó cuándo llega y habló de los vacíos: revisa si están listos".

## 18. Servicio reducido

Con `ESTADO_SERVICIO = reducido` en CONFIGURACION, el texto de `MENSAJE_EXCEPCION` se agrega al final de la respuesta (aquí, un texto de ejemplo):

> ¡Listo Ana! ✅ Tu pedido quedó confirmado:
> - 2 bidones de 20 L: $6.600
> 📅 Lo recibes viernes 4 de diciembre.
> 🕙 Despachamos entre las 10:00 y las 18:00 (no podemos dar una hora exacta).
> *(dirección, vacíos y pago como en el ejemplo 1)*
>
> Hoy tenemos una falla en el furgón: las entregas pueden atrasarse.

## 19. Fotos, archivos, audios y ubicación

Estos no pasan por el motor de texto; las respuestas son las de `src/textos.ts` que usa `src/atencion.ts`.

| El cliente manda | El bot responde | En el panel |
|---|---|---|
| Una foto | Recibimos tu imagen 📸. Una persona del equipo la revisará. | Aviso de pago con **Ver comprobante** (D132) |
| Un PDF u otro archivo | Recibimos tu archivo 📎. Una persona del equipo lo revisará. | Aviso de pago con **Ver comprobante** si es PDF |
| Un audio | _(no responde: los audios los responde una persona)_ | Aviso con el audio transcrito, si se pudo (D68) |
| Su ubicación | ¡Gracias! 📍 Guardamos tu ubicación para que el repartidor llegue directo. | Queda como el punto de su dirección (D77) |
| Un video o un sticker | Recibimos tu mensaje 🙌. Una persona del equipo te responderá en breve. | Aviso para revisar |

---

**Cómo volver a sacar estas respuestas:** `npm run probar-bot -- --hora 2026-12-02T10:00 "/cliente" "2 de 20 para el viernes"` (o sin mensajes, para conversar). El simulador confirma solo como producción (`CONFIRMAR_SOLO` en SI) y usa a "Ana Prueba", ficticia, con 1 vacío por devolver: por eso su línea ♻️ dice "Te queda 1 vacío". Los casos sin vacíos pendientes, con `CONFIRMAR_SOLO` en NO, sin datos de transferencia, con el último pedido recordado, de precio especial, mayorista, empresa, bloqueado, fuera de zona, día sin reparto, servicio reducido y "¿cuándo llega?" se sacaron con el mismo motor (`atenderTexto` de `src/flujo.ts`) cambiando esos datos de prueba, sin tocar el código del bot. Lo que decide `src/atencion.ts` al guardar (otro pedido el mismo día, una forma de pago sin pedido donde anotarla) se describe a partir del código, porque el simulador no guarda en la base.
