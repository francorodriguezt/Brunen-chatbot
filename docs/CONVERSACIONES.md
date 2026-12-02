# Cómo conversa el bot

Ejemplos de conversaciones con **las respuestas que da hoy el bot**, para que el dueño y la operadora revisen el tono, las frases y las decisiones. No están escritas a mano: salen de ejecutar el motor del bot (`src/flujo.ts`, la misma lógica que atiende WhatsApp, como `npm run probar-bot`) con datos ficticios, sin red y sin IA (solo las reglas). Se sacaron con el código de `main` del 2026-12-01 (hasta D141), como si fuera el **miércoles 2 de diciembre de 2026 a las 10:00**, salvo donde se indica otra hora. Los textos viven en `src/textos.ts` y se ajustan en un solo lugar.

**El cliente de los ejemplos** (salvo que se diga otra cosa) es ficticio: "Ana Prueba", Calle Falsa 123, Ñuñoa, cliente de hogar con ficha, teléfono +56 9 1111 1111. Los datos de transferencia de la sección 5 también son inventados. El código del pedido (P261202-…) cambia en cada pedido real.

Qué mirar:
- ¿Las frases suenan como Brunen? ¿Algo que el bot dice no debería decirlo, o falta algo?
- Debajo de cada respuesta, en cursiva, lo que queda en el panel. Lo que una persona debe ver queda como **aviso** en la pestaña Avisos. Solo los urgentes (reclamos y fallas) llegan además como notificación al teléfono (D115) y por Telegram, cada uno si está configurado; hoy Telegram no lo está (D131).
- Cada respuesta es **un solo mensaje**, y a un "gracias" o un 👍 no se responde, para quedar bajo los 1.000 mensajes gratis al mes.

Lo que el bot **nunca** hace: confirmar un pedido (la operadora confirma), prometer un precio o una fecha dudosos, ni responder reclamos, facturas o cobranzas por su cuenta.

---

## 1. Un pedido de un cliente conocido

El bot calcula el precio, propone la entrega, dice a qué dirección va y recuerda dejar los vacíos listos (D55, D110).

**Cliente:** Hola, necesito 2 bidones de 20 para el viernes

**Bot:**
> Anotamos tu pedido:
> - 2 bidones de 20 L: $6.600
> Entrega estimada: viernes 4 de diciembre.
> Entrega en: Calle Falsa 123, Ñuñoa. Si cambiaste de dirección, escríbenos la nueva.
> Deja tus bidones vacíos listos para retirarlos al entregar (en conserjería si no vas a estar).
> Si algo cambia, te avisamos por aquí.

_Queda "Por confirmar" en el panel, con el aviso:_
> 🟢 Pedido nuevo · P261202-…
> Ana Prueba · +56 9 1111 1111
> 2 bidones de 20 L · Ñuñoa
> “Hola, necesito 2 bidones de 20 para el viernes”

Si el cliente debe un vacío de antes, la penúltima línea lo dice (en singular desde D123):

> Te queda 1 vacío por devolver: déjalo listo junto con los del cambio (en conserjería si no vas a estar).

## 2. El corte de las 9:00

Hasta las 9:00 (inclusive) sale el mismo día; después, el siguiente día de despacho. El mismo "2 de 20" a las **8:30**:

> Anotamos tu pedido:
> - 2 bidones de 20 L: $6.600
> Entrega estimada: hoy, miércoles 2 de diciembre.
> *(dirección y vacíos como en el ejemplo 1)*

A las 10:00, la misma frase dice "Entrega estimada: jueves 3 de diciembre."

## 3. Un pedido en dos mensajes

El cliente no dice el tamaño. El bot pregunta una vez y entiende la respuesta corta.

**Cliente:** quiero 4 bidones

**Bot:**
> ¿De cuántos litros son los bidones: 20, 12 o 10?

**Cliente:** de 20

**Bot:**
> Anotamos tu pedido:
> - 4 bidones de 20 L: $11.000
> Entrega estimada: jueves 3 de diciembre.
> Entrega en: Calle Falsa 123, Ñuñoa. Si cambiaste de dirección, escríbenos la nueva.
> Deja tus bidones vacíos listos para retirarlos al entregar (en conserjería si no vas a estar).
> Si algo cambia, te avisamos por aquí.

## 4. Pedido mezclado y "lo de siempre" en un feriado

Cada tamaño se cobra con su propio tramo; no se suman entre tamaños. El bot recuerda el último pedido.

**Cliente:** necesito 3 de 20 y 1 de 12

**Bot:**
> Anotamos tu pedido:
> - 3 bidones de 20 L: $9.900
> - 1 bidón de 12 L: $2.500
> Total: $12.400
> Entrega estimada: jueves 3 de diciembre.
> Entrega en: Calle Falsa 123, Ñuñoa. Si cambiaste de dirección, escríbenos la nueva.
> Deja tus bidones vacíos listos para retirarlos al entregar (en conserjería si no vas a estar).
> Si algo cambia, te avisamos por aquí.

**Cliente:** lo de siempre para el martes

**Bot:**
> Anotamos tu pedido:
> - 3 bidones de 20 L: $9.900
> - 1 bidón de 12 L: $2.500
> Total: $12.400
> Ese día es feriado y no despachamos; la entrega más cercana es el miércoles 9 de diciembre.
> Entrega en: Calle Falsa 123, Ñuñoa. Si cambiaste de dirección, escríbenos la nueva.
> Deja tus bidones vacíos listos para retirarlos al entregar (en conserjería si no vas a estar).
> Si algo cambia, te avisamos por aquí.

_(El martes 8 de diciembre es feriado en la lista de prueba; en el bot real los feriados salen de la hoja FERIADOS.)_

## 5. Un día en que no se despacha

**Domingo:**

**Cliente:** quiero 2 de 20 para el domingo

**Bot:**
> Anotamos tu pedido:
> - 2 bidones de 20 L: $6.600
> Los domingos no despachamos; la entrega más cercana es el lunes 7 de diciembre.
> *(dirección y vacíos como en el ejemplo 1)*

**Un día marcado "sin reparto" en el panel** (D74), aquí el jueves 3 con el motivo "mantención del furgón":

**Cliente:** quiero 2 de 20 para el jueves

**Bot:**
> Anotamos tu pedido:
> - 2 bidones de 20 L: $6.600
> El jueves 3 de diciembre no hay reparto (mantención del furgón); la entrega más cercana es el viernes 4 de diciembre.
> *(dirección y vacíos como en el ejemplo 1)*

## 6. Preguntas frecuentes

Las responde solo, sin molestar a la operadora.

**Cliente:** cuanto sale el bidon?

**Bot:**
> Estos son nuestros valores:
> - Bidón 20 L: 1: $4.500 · 2 a 3: $3.300 c/u · 4 o más: $2.750 c/u
> - Bidón 12 L: 1: $2.500 · 2 o más: $2.400 c/u
> - Bidón 10 L: $2.200 c/u
> El despacho es gratis.

**Cliente:** reparten los sabados? *(también "¿siguen repartiendo?", D123)*

**Bot:**
> Despachamos de lunes a viernes de 10:00 a 18:00 y los sábados de 10:00 a 15:00. No despachamos domingos ni festivos. Los pedidos hechos hasta las 9:00 salen el mismo día; los posteriores, el siguiente día de despacho.

**Cliente:** llegan a Maipú?

**Bot:**
> Por ahora no despachamos a Maipú. Atendemos: Ñuñoa, Macul, San Joaquín, Peñalolén, Santiago Centro, Providencia, Las Condes, Vitacura, Lo Barnechea, Recoleta, Huechuraba, La Reina.

**Cliente:** hay minimo de pedido? *(D109)*

**Bot:**
> No hay mínimo de pedido: puedes pedir desde 1 bidón. El despacho es gratis.

**Cliente:** son retornables los bidones? *(D110)*

**Bot:**
> Los bidones son retornables: al recargar entregas un vacío por cada bidón lleno que recibes, y los que queden pendientes los retiramos en la siguiente entrega. Si aún no tienes bidones, la primera vez se cobra la carga inicial (el envase con su carga) y una persona te confirma el valor.

**Cliente:** como se paga? *(también "¿cómo les pago?", D109 y D123)*

**Bot** (con la variable `DATOS_TRANSFERENCIA` llena en CONFIGURACION; aquí con datos inventados):
> Puedes pagar en efectivo al recibir o por transferencia, antes o después de la entrega.
> Datos para transferir:
> Banco Ficticio · Cuenta corriente 000000 · Brunen SpA · RUT 11.111.111-1 · pagos@ejemplo.cl
> Si transfieres, envíanos el comprobante por aquí.

Si esa variable está vacía, el bot no inventa datos: responde "Recibimos tu mensaje. Una persona del equipo te responderá en breve." y deja un aviso de pago ("Pregunta cómo pagar o por los datos de transferencia: la hoja CONFIGURACION no tiene DATOS_TRANSFERENCIA").

## 7. Cotizar y anotar con un "sí" (D95)

**Cliente:** cuanto salen 3 de 20?

**Bot:**
> 3 bidones de 20 L: $9.900 ($3.300 c/u).
> El despacho es gratis. ¿Te los anoto? Responde «sí».

**Cliente:** sí

**Bot:**
> Anotamos tu pedido:
> - 3 bidones de 20 L: $9.900
> Entrega estimada: jueves 3 de diciembre.
> *(dirección y vacíos como en el ejemplo 1)*

## 8. Un pedido con una pregunta

Se anota y se contesta en el mismo mensaje, y queda para revisión.

**Cliente:** quiero 2 de 20, ¿a qué hora pasan?

**Bot:**
> Anotamos tu pedido:
> - 2 bidones de 20 L: $6.600
> Entrega estimada: jueves 3 de diciembre.
> Entrega en: Calle Falsa 123, Ñuñoa. Si cambiaste de dirección, escríbenos la nueva.
> Repartimos entre las 10:00 y las 18:00 (los sábados hasta las 15:00); no podemos darte una hora exacta.
> Deja tus bidones vacíos listos para retirarlos al entregar (en conserjería si no vas a estar).
> Si algo cambia, te avisamos por aquí.

_Aviso:_
> 🟡 Pedido para revisar · P261202-…
> Ana Prueba · +56 9 1111 1111
> 2 bidones de 20 L · Ñuñoa
> ⚠ También preguntó por el horario: respóndele si hace falta.

## 9. Un cliente nuevo

Se anota el pedido, pero no se le promete precio ni fecha. El bot hace una sola pregunta para saber a dónde llevarlo (D37). El cliente nuevo de este ejemplo no tiene ficha.

**Cliente:** quiero 2 de 20

**Bot:**
> ¡Hola! Anotamos tu pedido de 2 bidones de 20 L. Para coordinar la entrega, ¿me dices tu nombre y tu dirección con comuna? Si es departamento, también el edificio y el número.

_Aviso "🆕 Cliente nuevo". El pedido lleva la observación "Cliente nuevo, sin ficha: el bot le pidió el nombre y la dirección; ofrecer la carga inicial si no tiene envases."_

**Cliente:** Juan Pérez, Los Leones 123, Providencia

**Bot:**
> Gracias, anotamos tu dirección. Una persona del equipo confirmará tu pedido.

_El pedido queda con el nombre, la dirección y la comuna ya llenos._

**Un departamento sin el nombre del edificio:**

**Cliente:** Ana Torres, Av. Irarrázaval 2345 depto 502, Ñuñoa

**Bot:**
> Gracias, anotamos tu dirección. ¿Cómo se llama el edificio? Una persona del equipo confirmará tu pedido.

**Cliente:** Torre Norte

**Bot:** _(no responde: queda "Edificio: Torre Norte" en las notas para el repartidor)_

**Si lo que contesta no parece una dirección:**

**Cliente:** mañana te digo

**Bot:**
> No alcancé a entender tu dirección. ¿Me la escribes con calle, número y comuna?

Si tampoco la entiende la segunda vez, responde "Recibimos tu mensaje. Una persona del equipo te responderá en breve." y lo deja a una persona.

**Mientras espera la dirección** (D121), un reclamo, un pago o un cambio de idea no se guardan como dirección:
- "el bidón llegó roto" recibe la respuesta de reclamo (ejemplo 13).
- "ya transferí" recibe la respuesta de pago (ejemplo 15).
- "ya no lo quiero" o "cancela el pedido": "Recibimos tu mensaje. Una persona del equipo te responderá en breve.", con el aviso "Quiere cancelar, cambiar o mover un pedido: revísalo en el panel y respóndele".

**Cuando vuelve a pedir** sin tener ficha todavía, el bot lo reconoce por su pedido anterior (D40) y no le pregunta otra vez, pero no promete el precio:

**Cliente:** quiero 3 de 20

**Bot:**
> Anotamos tu pedido:
> - 3 bidones de 20 L
> El valor te lo confirmamos a la brevedad.
> Entrega estimada: jueves 3 de diciembre.
> Entrega en: Los Leones 123, Providencia. Si cambiaste de dirección, escríbenos la nueva.
> Deja tus bidones vacíos listos para retirarlos al entregar (en conserjería si no vas a estar).
> Si algo cambia, te avisamos por aquí.

_Aviso "🟡 Pedido para revisar": "Sin ficha en CLIENTES (se conoce por su pedido P261125-…): confirmar el precio y el tipo de cliente." El pedido trae el precio sugerido y las notas del pedido anterior._

**"Quiero ser cliente"** o **"se me acabó el agua"** (D123) reciben la pregunta de cuántos:
> ¿Qué necesitas? Dime cuántos bidones y de cuántos litros (20, 12 o 10).

## 10. Una comuna que no se atiende

Se informa y se anota como "Fuera_de_zona". (Cliente de este ejemplo: ficha con comuna Maipú.)

**Cliente:** quiero 2 de 20

**Bot:**
> Por ahora no despachamos a Maipú. Atendemos: Ñuñoa, Macul, San Joaquín, Peñalolén, Santiago Centro, Providencia, Las Condes, Vitacura, Lo Barnechea, Recoleta, Huechuraba, La Reina. Dejamos anotado tu pedido por si más adelante llegamos a tu comuna.

_Aviso:_
> 📍 Fuera de zona · P261202-…
> Ana Prueba · +56 9 1111 1111
> 2 bidones de 20 L · Maipú

## 11. Precios especiales, mayoristas, empresas y bloqueados

**Cliente con precio especial ($3.500 por bidón de 20 L):**

**Cliente:** quiero 2 de 20

**Bot:**
> Anotamos tu pedido:
> - 2 bidones de 20 L: $7.000
> *(fecha, dirección y vacíos como en el ejemplo 1)*

**El mismo cliente pide 12 L** (el precio especial está definido solo para 20 L: decisión pendiente del dueño):

**Cliente:** quiero 2 de 12

**Bot:**
> Anotamos tu pedido:
> - 2 bidones de 12 L
> El valor te lo confirmamos a la brevedad.
> *(fecha, dirección y vacíos como en el ejemplo 1)*

_Aviso "🟡 Pedido para revisar": "⚠ Precio especial definido solo para 20 L; 12L se calculó con tramos (PENDIENTE)."_

**Mayorista (minimarket):**

**Cliente:** quiero 10 de 20

**Bot:**
> Anotamos tu pedido:
> - 10 bidones de 20 L: $12.500
> *(fecha, dirección y vacíos como en el ejemplo 1)*

**Empresa con plan mensual:** el mismo "quiero 10 de 20" recibe "El valor te lo confirmamos a la brevedad." en vez del precio, con el aviso "⚠ Empresa con plan mensual: condiciones pendientes, la operadora debe revisar el precio."

**Cliente bloqueado:** no se anota nada.
> Recibimos tu mensaje. Una persona del equipo te responderá en breve.

_Aviso "⚠️ Revisar": "Cliente bloqueado intenta hacer un pedido"._

## 12. Cómo escriben los clientes (D121, D123 y D137)

**"Recarga" es un bidón y una cantidad sin tamaño se pregunta:**

**Cliente:** mándenme 2 recargas *(o "manden 2 por favor")*

**Bot:**
> ¿De cuántos litros son los bidones: 20, 12 o 10?

**"Una recarga de 3"** ya no se cuenta como 4 (D137):

**Cliente:** una recarga de 3 bidones de 20

**Bot:**
> Anotamos tu pedido:
> - 3 bidones de 20 L: $9.900
> *(fecha, dirección y vacíos como en el ejemplo 1)*

**Un pedido que además habla de vacíos** es un pedido, con una nota:

**Cliente:** 2 de 20, tengo los vacíos listos

**Bot:**
> Anotamos tu pedido:
> - 2 bidones de 20 L: $6.600
> *(fecha, dirección y vacíos como en el ejemplo 1)*

_El pedido lleva la observación "También habló de vacíos para retirar: revisa cuántos."_

**Lo que le queda no se confunde con lo que pide:**

**Cliente:** me quedan 2 bidones, mándame 3 de 20

**Bot:**
> Anotamos tu pedido:
> - 3 bidones de 20 L: $9.900
> *(fecha, dirección y vacíos como en el ejemplo 1)*

Si no dice el tamaño ("me quedan 2 bidones, mándame 3 más"), el bot no adivina y pregunta: "¿Qué necesitas? Dime cuántos bidones y de cuántos litros (20, 12 o 10)."

**Lo que ya llegó o se paga no es un pedido:** "ayer me dejaron 3" o "paso a pagar las 3" reciben "Recibimos tu mensaje. Una persona del equipo te responderá en breve." y un aviso "❓ No entendí el mensaje" para que una persona lo lea. No se anota nada.

**Pide para otro lugar** (D137): el pedido se anota sin precio y **sin "Entrega en"**, para que una persona confirme dónde.

**Cliente:** 4 de 20 para la oficina

**Bot:**
> Anotamos tu pedido:
> - 4 bidones de 20 L
> El valor te lo confirmamos a la brevedad.
> Entrega estimada: jueves 3 de diciembre.
> Deja tus bidones vacíos listos para retirarlos al entregar (en conserjería si no vas a estar).
> Si algo cambia, te avisamos por aquí.

_Aviso "🟡 Pedido para revisar": "⚠ Pidió para "oficina", que puede no ser la dirección de su ficha: confirma dónde se entrega."_

**Nombra otra comuna que la de su ficha** (D137): se anota con su precio, sin "Entrega en", y queda para revisión.

**Cliente:** ¿me llevas 2 a Providencia?

**Bot:**
> ¿De cuántos litros son los bidones: 20, 12 o 10?

**Cliente:** de 20

**Bot:**
> Anotamos tu pedido:
> - 2 bidones de 20 L: $6.600
> Entrega estimada: jueves 3 de diciembre.
> Deja tus bidones vacíos listos para retirarlos al entregar (en conserjería si no vas a estar).
> Si algo cambia, te avisamos por aquí.

_Aviso "🟡 Pedido para revisar": "⚠ Pidió entrega en Providencia, distinta de la comuna de su ficha (Ñuñoa): confirmar la dirección."_

**Pide envases nuevos** (D137): es una carga inicial, sin precio prometido y sin el recordatorio de los vacíos.

**Cliente:** 3 bidones de 20, cóbrame los envases

**Bot:**
> Anotamos tu pedido:
> - 3 bidones de 20 L
> El valor te lo confirmamos a la brevedad.
> Entrega estimada: jueves 3 de diciembre.
> Entrega en: Calle Falsa 123, Ñuñoa. Si cambiaste de dirección, escríbenos la nueva.
> Si algo cambia, te avisamos por aquí.

_Aviso "🟡 Pedido para revisar": "⚠ Pide envases nuevos (carga inicial): confirmar cuántos y su precio."_

**Avisa a qué hora recibe** (D137): "recibo de 10 a 15" ya no recibe el horario del negocio. Responde "Recibimos tu mensaje. Una persona del equipo te responderá en breve." y queda un aviso para una persona.

**Quiere cancelar o mover un pedido** (D123): "suspendan mi pedido" o "no vengan mañana" reciben "Recibimos tu mensaje. Una persona del equipo te responderá en breve." con el aviso "⚠️ Revisar: Quiere cancelar, cambiar o mover un pedido: revísalo en el panel y respóndele".

**Cambió de dirección** (D123): "quiero cambiar mi dirección" recibe la misma respuesta, con el aviso "Avisa que cambió de dirección: corrígela en su último pedido y en su ficha de cliente".

**Saluda** ("aló", "¿hay alguien?"):
> ¡Hola Ana! Soy el asistente de Brunen. Cuéntame qué necesitas: ¿cuántos bidones y de cuántos litros (20, 12 o 10)?

## 13. Un reclamo

Siempre lo atiende una persona; el bot solo avisa y responde de inmediato. "No me ha llegado" también es un reclamo (D123).

**Cliente:** el bidón de ayer venía con el sello roto *(o "no me ha llegado")*

**Bot:**
> Lamentamos el inconveniente. Ya avisamos al equipo: te contactarán a la brevedad y lo resolvemos a más tardar mañana.

_Aviso urgente:_
> 🔴 Reclamo
> Ana Prueba · +56 9 1111 1111
> El cliente presenta un reclamo
> “el bidón de ayer venía con el sello roto”

**De noche** (a las 22:30), el mismo mensaje agrega el horario de atención:

> Lamentamos el inconveniente. Ya avisamos al equipo: te contactarán a la brevedad y lo resolvemos a más tardar mañana.
>
> Nuestro horario de atención es de 8:00 a 21:00: te respondemos apenas abramos.

Un pedido de noche se anota igual que de día, sin esa línea.

## 14. "¿Cuándo llega?" (D78, D80)

Con un pedido vivo, el bot dice en qué está. Nunca da una hora exacta.

| El pedido está… | El cliente pregunta | El bot responde |
|---|---|---|
| Por confirmar | ¿cuándo llega mi pedido? | Tu pedido para el jueves 3 de diciembre está anotado y una persona del equipo lo está confirmando. |
| Confirmado para hoy | ¿pasan hoy? | Tu pedido está agendado para el miércoles 2 de diciembre. Si algo cambia, te avisamos por aquí. |
| En el reparto de hoy, con la ruta publicada | ¿a qué hora llegan? | Tu pedido va en el reparto de hoy: antes del tuyo quedan 4 entregas. |
| Es la parada que sigue y el repartidor comparte su ubicación | ¿falta mucho? | Tu pedido va en camino: eres la próxima entrega y llegaría entre las 12:05 y las 12:25, aprox. |
| Entregado | ¿cuándo llega? | Según nuestro registro, tu pedido de hoy ya se entregó. Si no lo recibiste, escríbenos y lo revisamos de inmediato. |
| Sin pedido vivo | ¿cuándo llega? | *(el horario de reparto, como en el ejemplo 6)* |

Si además habla de los vacíos (D137), "¿ya vienen? tengo 2 vacíos" recibe la misma respuesta de estado y deja, sin mensaje extra, un aviso "♻️ Envases: Preguntó cuándo llega y habló de los vacíos: revisa si están listos".

## 15. Pagos, envases y agradecimientos

**Cliente:** ya transferí *(o "¿llegó mi transferencia?", D123)*

**Bot:**
> Recibimos tu aviso de pago, gracias. Lo revisamos y, si falta algo, te escribimos.

_Aviso "💳 Pago": "Avisa que pagó o transfirió"._

**Cliente:** tengo 3 bidones vacios para devolver

**Bot:**
> Anotado: retiramos 3 envases vacíos en tu próxima entrega.

_Aviso "♻️ Envases": "Tiene 3 envase(s) vacío(s) para retirar"._

**Cliente:** ok perfecto gracias *(o 👍, 🙏, "quedo atento", "nos vemos")*

**Bot:** _(no responde)_

## 16. El cliente desiste

No queda nada anotado.

**Cliente:** quiero 4 bidones

**Bot:**
> ¿De cuántos litros son los bidones: 20, 12 o 10?

**Cliente:** no gracias

**Bot:**
> Listo, no anoté nada. Cuando quieras, escríbeme.

## 17. Servicio reducido

Con `ESTADO_SERVICIO = reducido` en CONFIGURACION, el texto de `MENSAJE_EXCEPCION` se agrega al final de la respuesta (aquí, un texto de ejemplo):

> Anotamos tu pedido:
> - 2 bidones de 20 L: $6.600
> *(fecha, dirección y vacíos como en el ejemplo 1)*
> Si algo cambia, te avisamos por aquí.
>
> Hoy tenemos una falla en el furgón: las entregas pueden atrasarse.

## 18. Fotos, archivos, audios y ubicación

Estos no pasan por el motor de texto; las respuestas son las de `src/textos.ts` que usa `src/atencion.ts`.

| El cliente manda | El bot responde | En el panel |
|---|---|---|
| Una foto | Recibimos tu imagen. Una persona del equipo la revisará. | Aviso de pago con **Ver comprobante** (D132) |
| Un PDF u otro archivo | Recibimos tu archivo. Una persona del equipo lo revisará. | Aviso de pago con **Ver comprobante** si es PDF |
| Un audio | _(no responde: los audios los responde la operadora)_ | Aviso con el audio transcrito, si se pudo (D68) |
| Su ubicación | ¡Gracias! Guardamos tu ubicación para que el repartidor llegue directo. | Queda como el punto de su dirección (D77) |
| Un video o un sticker | Recibimos tu mensaje. Una persona del equipo te responderá en breve. | Aviso para revisar |

---

**Cómo volver a sacar estas respuestas:** `npm run probar-bot -- --hora 2026-12-02T10:00 "/cliente" "2 de 20"` (o sin mensajes, para conversar). El simulador usa a "Ana Prueba", ficticia, con 1 vacío por devolver; los casos de precio especial, mayorista, empresa, bloqueado, fuera de zona, día sin reparto y "¿cuándo llega?" se sacaron con el mismo motor cambiando esos datos de prueba.
