# Lo que dicen los chats y aún no está en el proyecto (P12, 2026-12-01)

Revisión de los 6 chats reales que Franco mandó el 2026-11-27 (D103), hecha fuera del repositorio. Aquí no hay nombres,
teléfonos, direcciones ni mensajes de clientes: todo está resumido con palabras propias. Lo marcado **¿Franco?** es dudoso
y no pasa a `conocimiento_brunen.md` hasta que él responda.

## 1. Cómo responde el equipo
- Contesta rápido: casi siempre en menos de un minuto y, a lo más, en un par de horas (también de noche).
- Tono corto y cercano, con saludo alargado y la fecha prometida en una frase. Ya está en el bot (D110).
- Suele mandar 2 o 3 mensajes seguidos (saludo, respuesta, agradecimiento). El bot manda uno solo por presupuesto (regla 13).
- Agradece un comprobante con un sticker o un agradecimiento corto.
- A veces avisa por escrito que el pedido quedó entregado. El bot no lo hace (regla 3). **¿Franco?** ¿Se quiere que la app del repartidor avise "entregado"? Costaría un mensaje por pedido, y fuera de las 24 h necesita plantilla.

## 2. Cuándo se entrega
- Pedido temprano para hoy: se acepta para hoy. Después de las 9:00: el siguiente día de despacho. Coincide con el corte (§6).
- "Cuando se pueda": se agenda para el día siguiente. El bot ya propone el siguiente día de despacho.
- **Un día con la agenda llena, un pedido de antes de las 9:00 se movió al día siguiente.** El bot no sabe si el día está lleno y promete hoy. **¿Franco?** ¿Hay un tope de pedidos o de bidones por día para que el bot proponga el día siguiente?

## 3. Qué hacen cuando preguntan la hora de llegada
- Dan una franja amplia, nunca una hora exacta: mañana o tarde, un rango de dos horas, y una vez una hora aproximada.
- El bot dice el estado (agendado, por confirmar, en el reparto de hoy y cuántas entregas quedan antes) y solo da una ventana cuando su parada es la siguiente (D78, D80). **¿Franco?** ¿Quieres que diga "en la mañana" o "en la tarde" según en qué mitad de la ruta publicada va su parada?
- Si el cliente pregunta y además dice algo de los vacíos, el equipo lo usa para coordinar. **Corregido (D137):** el bot contesta el estado y deja un aviso de envases.

## 4. Vacíos: una regla que no está escrita
- **Si el cliente no dejó los vacíos, no se le entregó y se reagendó**, porque había pocos envases para prestar. Otra vez el repartidor pasó, no estaban los vacíos y se retiraron al día siguiente.
- El conocimiento dice que casi siempre se entrega un vacío por bidón (regla 23) y que los pendientes se retiran al día siguiente (§5), pero no qué pasa si no hay vacíos. **¿Franco?** ¿"Sin vacíos no se entrega" vale siempre o solo cuando faltan envases? Si vale siempre, el bot podría decirlo en la respuesta del pedido y la app del repartidor podría ofrecer "reagendar: no dejó vacíos".
- El equipo recuerda en la mañana dejar los vacíos en conserjería. Mandarlo desde el sistema fuera de las 24 h exige plantilla (regla 12) y cuesta.

## 5. Precios y condiciones que aparecen
- Minimarket, 10 L con carga inicial: **$2.000 por envase con carga y $1.100 cada recarga**. Confirma que el $2.000 mayorista de §2 es **por envase** (la duda de $3.250 en 20 L sigue).
- Minimarket, 20 L: $1.250 por bidón. Coincide con §2.
- Un cliente preguntó por **bidones de 10 L desechables** y el equipo dijo que vería si había stock. **¿Franco?** ¿Brunen vende desechables? ¿De qué tamaño y a qué precio? Hoy el catálogo dice que todos son retornables (§2).
- Un local nuevo de un cliente pidió que le cobraran los envases (carga inicial) y mandó su razón social y RUT para la factura. **Corregido (D137):** pedir que cobren los envases con una cantidad se anota como pedido con carga inicial, para revisión.
- Empresas: después de cada entrega el equipo manda la factura en PDF por WhatsApp. Sigue en manos de una persona (principio 3).

## 6. Clientes con varios lugares
- Un cliente tiene varios locales y pide solo la cantidad y el nombre del local o la comuna. Otro pide unas veces para su casa y otras para su trabajo, y paga cada uno aparte.
- El bot entiende la cantidad cuando el lugar es una comuna (D103), pero responde "Entrega en: [dirección de la ficha]" aunque pida para otro lugar, y no entiende el nombre de un local que no es comuna. **Decidido por Franco (2026-12-01) y hecho (D137):** el pedido se anota para revisión con "Pidió para: …" y la respuesta no dice "Entrega en".

## 7. Cobros y saldos
- El equipo recuerda pagos pendientes varias veces; un cliente pagó en efectivo el pedido del día y por transferencia el anterior.
- Un cliente pidió su saldo (lo de hoy más lo anterior). Hoy "¿cuánto debo?" se contesta con **cómo pagar**, no con cuánto. **¿Franco?** ¿El bot dice el saldo de la ficha o siempre lo ve una persona? Recomiendo una persona hasta que los cobros estén al día en el panel.

## 8. Mensajes que inicia el negocio
- A clientes que piden seguido les pregunta si necesitan agua para el día siguiente, y si el repartidor anda cerca avisa que pasa ahora o recién la semana siguiente.
- Escribió a un cliente que abría un local nuevo para ofrecerle agua (marketing).
- Fuera de las 24 h todo eso exige plantillas y cuesta (marketing USD 0,0889 por mensaje, §14). Los pedidos fijos (D59) cubren parte sin escribirle al cliente.

## 9. Horario en que recibe el cliente
- Una empresa recuerda que recibe solo en una franja de la mañana. La plantilla de la plataforma de rutas tiene `ventana_inicio` y `ventana_termino`; la ficha no guarda nada parecido. **Corregido (D137):** el bot ya no contesta el horario de reparto a ese aviso; lo ve una persona. **¿Franco?** ¿Agregamos a la ficha "recibe de… a…" para que la ruta lo respete? Necesitaría la migración 0025.

## 10. Lo que el bot sigue sin entender, a propósito
Respuestas sueltas a lo que preguntó una persona (un "sí" con un número), frases cortadas, avisos sin contexto y los datos de un local nuevo que nadie pidió. Pasan por la IA de respaldo y, si no, a una persona.
