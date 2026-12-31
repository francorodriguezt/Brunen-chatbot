# Conocimiento del proyecto — Chatbot Brunen SpA
Fuente de verdad del negocio. Se actualiza al cierre de cada sesión.
Última actualización: 2026-12-31

> Datos sensibles (cuenta bancaria, teléfono de la operadora, teléfonos de clientes) NO se guardan en este repo:
> viven en la hoja CONFIGURACION / CLIENTES de la planilla. Aquí solo se indica dónde están.

---

## 1. Negocio
- Empresa: Brunen SpA · Pudahuel, Santiago. Giro: captación, tratamiento y distribución de agua.
- Web: www.brunen.cl · Instagram: @brunenlife
- Venta hoy: 100% por WhatsApp. Una persona recibe el pedido, lo agenda, recibe el comprobante y se despacha.
- Volumen: 15 a 20 clientes por día; **máximo ~50 solicitudes diarias**. Más ~20 empresas con plan mensual.
- Operación: 1 vehículo y 1 repartidor, más uno de emergencia. Falla operativa cada ~2 meses (se avisa a los clientes).
- Rutas: Excel + app "Optiroute" (PENDIENTE confirmar si es OptimoRoute), con plan anual de unos $180.000. Se sigue usando por ahora (dueño, 2026-12-29, D214).

## 2. Catálogo y precios (todos los bidones son retornables)
| Producto | Cantidad | Precio |
|---|---|---|
| Bidón 20 L | 1 | $4.500 |
| Bidón 20 L | 2 a 3 | $3.300 c/u |
| Bidón 20 L | 4 o más | $2.750 c/u |
| Bidón 12 L | 1 | $2.500 |
| Bidón 12 L | 2 o más | $2.400 c/u |
| Bidón 10 L | cualquiera | $2.200 c/u |
| Carga inicial (cliente sin envase) | 1 envase con carga | $5.500 |
| Carga inicial | 2 envases con carga | $10.000 |
| Mayorista (minimarket) | por bidón | $1.250 |

- Despacho gratis e incluido. Los precios no cambian por zona ni temporada.
- Respuestas del dueño (2026-10-29): carga inicial de 20 L, desde 3 envases a $5.000 cada uno (precio promocional vigente). Carga inicial de 12 L y 10 L: 1 envase $4.500, 2 envases $8.000.
- Mayorista (respuesta del dueño, 2026-10-29): recarga de 12 L y 10 L a $1.100 cada una; carga inicial mayorista de 20 L a $3.250 y de 12 L y 10 L a $2.000. Es por envase: así cobró el equipo en un chat real (D187).
- Carga inicial de 12 L y 10 L desde 3 envases: sin precio definido; el valor lo da una persona (D187).
- Los precios especiales ($3.500 y $3.000) valen solo para 20 L: en 12 L y 10 L esos dos clientes pagan el precio de lista (dueño, 2026-12-29, D214).

## 3. Orden de cálculo del precio (lo hace `src/precios.ts`, no el LLM)
1. Cliente con precio especial en CLIENTES → ese precio por bidón de 20 L. En 12 L y 10 L, un cliente de hogar paga el precio de lista (D214); un minimarket o una empresa con precio propio lo revisa una persona.
2. Mayorista → recarga a $1.250 por bidón de 20 L y a $1.100 por bidón de 12 L o 10 L; carga inicial a $3.250 (20 L) o $2.000 (12 L y 10 L).
3. Si no, tramos por tipo y cantidad.
4. Si el cliente no indicó el tipo de bidón, el bot pregunta, salvo que pida siempre el mismo (regla 37 de la sección 9).
5. Cliente nuevo sin envase → ofrecer carga inicial.
6. Pedidos mezclados: cada tipo por separado; los tramos NO se suman entre tipos (confirmado por el dueño el 2026-10-29: 1 de 20 L y 1 de 12 L se cobran $4.500 y $2.500).
7. Empresa con plan mensual → cada empresa tiene su propia condición: siempre se deriva a la operadora; el bot cotiza con tramos solo como referencia (confirmado por el dueño el 2026-10-29).
8. Al anotar un pedido a mano, el panel sugiere el precio con estas mismas reglas, leyendo la ficha del cliente: su precio especial, el mayorista o la lista. Una empresa se escribe a mano (D215).

## 4. Clientes con condiciones especiales
- Dos clientes con precio especial por bidón de 20 L ($3.500 y $3.000). Teléfonos PENDIENTES (se cargan en CLIENTES, no aquí).
- Mayoristas: todo minimarket paga precio mayorista (Franco, 2026-11-27). Un cliente minimarket tiene un precio propio de $1.311 por bidón (no se sabe por qué); se carga como precio especial en su ficha (D104).
- Las condiciones de cada cliente (tipo, precio especial, vacíos que debe, bloqueo) se cambian en la ficha del panel; la hoja CLIENTES queda de respaldo (D104). "Hogar" en una ficha no tapa lo que diga la hoja, y con la hoja caída no se promete precio (D105).
- ~20 empresas con plan mensual: condiciones PENDIENTES; el bot registra y escala.
- Casi todos los clientes piden la misma cantidad; varían los días.
- Algunos clientes piden aviso de hora aproximada de entrega.
- Fichas sin pedidos: no se borran solas (D187). Cada mes un aviso dice cuántas llevan más de 2 años sin pedir y una persona decide en Clientes (D190).

## 5. Envases
- Control manual de envases por devolver; no se cobra; se retiran al día siguiente.
- El bot anota para el repartidor cuando el cliente tiene envases pendientes.
- Los envases son de Brunen. Lo que se paga en una carga inicial es una venta, no una garantía que se devuelve (Franco, 2026-11-25, D83).

## 6. Horarios, cobertura y entregas
- Despacho: lunes a viernes 10:00–18:00 · sábado 10:00–15:00 · domingos y festivos no.
- Corte: pedidos **hasta las 9:00 (inclusive)** salen el mismo día; posteriores, el siguiente día de despacho (lunes a sábado sin festivos). Implementado en `src/despacho.ts`. Confirmado el 2026-11-27: la entrega el mismo día sigue.
- Salida del repartidor: puede variar; se toma las 10:00 (Franco, 2026-11-27).
- Comunas (12): Ñuñoa, Macul, San Joaquín, Peñalolén, Santiago Centro, Providencia, Las Condes, Vitacura, Lo Barnechea, Recoleta, Huechuraba, La Reina.
- brunen.cl muestra además Estación Central, Independencia, Pedro Aguirre Cerda, Quinta Normal y San Miguel; el dueño eligió dejar las 12 (2026-12-29, D214): esas cinco, y las de planes de empresa, las ve una persona. La página la administran el dueño y la operadora.
- Cliente ausente: se llama; si no puede recibir, se reagenda al día siguiente.
- Reclamos: respuesta inmediata, solución al día siguiente; bidón defectuoso se cambia sin costo.

## 7. Pagos
- Transferencia (datos en hoja CONFIGURACION) o efectivo en la entrega.
- Puede ser antes o después de la entrega. El bot nunca bloquea un pedido por falta de pago.
- El bot da los datos de transferencia (Franco, 2026-11-27, respuesta 42): los lee de la variable `DATOS_TRANSFERENCIA` de la hoja CONFIGURACION; si está vacía, lo atiende una persona (D109).
- No hay mínimo de pedido (Franco, 2026-11-27, respuesta 43): el bot lo dice si le preguntan (D109).

## 8. Personas
- Solicitudes de los clientes sobre sus datos (ver, corregir, borrar): las responde el dueño (2026-12-29, D214).
- Operadora: atención de 8:00 a 21:00 (teléfono en CONFIGURACION). Confirma los pedidos dudosos (el bot confirma solo los seguros, D126) y atiende reclamos, facturas y pagos a proveedores.
- Dueño: hermano de Franco. Decide número, precios y condiciones.
- Contabilidad y gastos: los lleva el dueño con la operadora (2026-11-25, D83).
- El día a día del sistema (panel, avisos, contingencias) lo llevan el dueño y la operadora; Franco lo desarrolla y decide el proyecto (D83).

## 9. Reglas del bot
1. Registra y calcula, y **confirma solo lo seguro** (Franco, 2026-12-01, D126): cliente conocido con dirección en zona, precio y fecha seguros y nada que revisar. Lo dudoso (cliente nuevo, empresa, otro lugar, un aviso de mudanza, una cantidad por elegir o corregida, algo que no es un bidón, hoja caída, precio o fecha en duda, una entrega a más de 21 días (PENDIENTE: que el dueño confirme los 21), un pedido para hoy porque no se sabe si la agenda alcanza (D128), otro pedido ese día) lo confirma la operadora. El interruptor `CONFIRMAR_SOLO` de la hoja CONFIGURACION lo apaga (SI por defecto).
2. Reclamos, facturas y pagos a proveedores: derivar de inmediato con contexto.
3. No avisa automáticamente cuando el pedido sale a despacho.
4. Cliente nuevo: se anota el pedido y el bot le pide su nombre y su dirección con comuna y, si es departamento, el edificio y el número (D37). No se le promete precio ni fecha; una persona confirma el pedido y las condiciones de envases (carga inicial).
5. Cliente con envases pendientes: anotar para el repartidor.
6. Fuera de zona: informar comunas y registrar con estado `Fuera_de_zona`.
7. Festivo o pedido posterior a las 9:00: proponer el siguiente día de despacho.
8. Audio: el bot no responde. Los audios los responde siempre la operadora (dueño, 2026-10-29); el bot lo transcribe (Workers AI, D68) y deja el texto en un aviso del panel.
9. Imagen o PDF: posible comprobante → queda un aviso en el panel con la foto, que se guarda 60 días en Workers KV y se borra sola (D132; sin KV el aviso dice "míralo en su chat"). Una persona lo revisa y marca el pago.
10. **El bot atiende 24/7** (D126): anota pedidos a cualquier hora, para el día de despacho más cercano (corte de las 9:00). Solo lo que espera a una persona (reclamo, factura, cancelación, cliente nuevo) agrega, fuera del horario de la operadora, que el equipo atiende de 8:00 a 21:00.
11. Contingencia: "Pausar el bot" en el panel (pantalla Bot) lo detiene desde el mensaje siguiente; `BOT_ACTIVO = NO` en la hoja también lo apaga y `ESTADO_SERVICIO = reducido` agrega `MENSAJE_EXCEPCION`. Un cambio en la hoja tarda hasta 7 minutos en aplicarse (D206).
12. Mensajes que inicia el negocio fuera de la ventana de 24 h requieren plantillas aprobadas por Meta.
13. **Un solo mensaje saliente por pedido** (presupuesto de mensajes gratis). Aprobado por el dueño el 2026-10-29 (opción A: la operadora escribe solo si algo cambia).
14. Cliente bloqueado: lo atiende una persona y el pedido no se anota (dueño, 2026-10-29). Facturas, boletas y empresas con plan mensual: siempre una persona.
15. Número compartido con la app (D46): si una persona le escribe a un cliente desde la app, el bot no le responde durante una hora (configurable) y, si el cliente quedó sin respuesta, deja un aviso en el panel.
16. Dirección en la respuesta (D55): cuando el bot conoce la dirección del cliente, la respuesta del pedido dice "Entrega en: …" e invita a escribir la nueva si cambió; ese mensaje llega a una persona. No muestra lo que va entre paréntesis (D57).
17. Si la hoja CLIENTES no se puede leer, el pedido se anota igual, sin prometer precio, y lo revisa una persona (D57). El cliente también se reconoce por su ficha en la base.
18. Pedidos fijos (D59): un cliente que recibe lo mismo cada cierta cantidad de días tiene su pedido creado dos días antes, pendiente de confirmar y sin precio. Al cliente no se le escribe.
19. Días sin reparto (D74): los marca una persona en el panel con un motivo; el bot no los ofrece y le explica el motivo al cliente. Un pedido fijo que cae ese día pasa al siguiente.
20. Pedido repetido (D76): si el cliente ya tiene otro pedido sin entregar para ese día, el nuevo se anota igual y queda marcado para que una persona vea si es el mismo o se suma.
21. Ubicación (D77): la que comparte el cliente queda como el punto de su dirección (no pisa un pin manual ni el GPS del repartidor). Se le agradece en un mensaje.
22. "¿Cuándo llega?" (D78, D80, D185): si quedan entregas antes, dice "en la mañana", "cerca del mediodía" o "en la tarde", aproximado; con un pedido vivo, el bot dice en qué está (agendado, por confirmar, en el reparto de hoy y cuántas entregas quedan antes si la ruta está publicada, o entregado). Solo si su parada es la siguiente da una ventana aproximada ("entre las 12:05 y las 12:25"), nunca una hora exacta. "No me ha llegado" es un reclamo y lo ve una persona. El día del reparto la respuesta lleva un enlace donde el cliente sigue su pedido sin volver a escribir; no muestra datos suyos ni dónde está el repartidor (D163).
23. Vacíos (Franco, 2026-11-18, D72): casi siempre el cliente entrega un vacío por cada bidón que recibe; muy pocas veces entrega menos o más. "Vacíos extra" son los que debía de antes.
24. Seguimiento del repartidor (D80): con su consentimiento (lo dio, 2026-11-18), solo entre "Iniciar ruta" y "Terminar jornada", de 6:00 a 22:00 y con la app abierta. Las posiciones se borran a los 3 días o cuando retira el consentimiento.
25. Cotizar y dos cosas a la vez (D95): "¿cuánto salen 3 de 20?" recibe su precio y la oferta de anotarlo con un "sí"; si no hay un precio seguro, la tabla. Un pedido que además pregunta el horario o cómo pagar se anota y se contesta en la misma respuesta, y queda para revisión.
26. Preguntas frecuentes nuevas (D109, D110): "¿hay mínimo?" (no hay), "¿cómo pago?" (con los datos de la hoja, si están) y "¿son retornables?/¿qué es la carga inicial?/¿cuánto cuesta la carga inicial?" (sin precios: los confirma una persona; D148). La respuesta de un pedido de un cliente conocido recuerda dejar los vacíos listos (en conserjería si no estará).
27. Cómo escriben los clientes (D121): "recarga" o "agua" es un bidón. A un 👍, 🙏, "no gracias" o una despedida no se responde. Un mensaje que pide y además habla de vacíos es un pedido, con la nota de los vacíos. Lo que ya llegó, se debe o se paga no es un pedido. Mientras se espera la dirección, un cambio de idea, un reclamo o un pago van a una persona. "Se me acabó el agua" o "quiero ser cliente" reciben la pregunta de cuántos, y "no me ha llegado" es un reclamo (D123).
28. Tipo de cliente (D159): un cliente que ya pidió sigue contando como nuevo mientras su ficha no diga si es hogar, minimarket o empresa. El panel lo pregunta a un toque en "Por confirmar" y lo deja en la ficha.
29. Modo copiloto (D157, apagado): el bot puede leer a todos los clientes, anotar sus pedidos por confirmar y no escribirles nada, para medir si acierta antes de abrirlo. Encenderlo lo decide el dueño, con el aviso de privacidad publicado.
30. "El finde" no se toma como una fecha segura: el pedido va a una persona (D157). "Las grandes" o "los chicos" que no calzan con el tamaño que pide siempre ese cliente se preguntan.
31. Entrega que no se pudo (D164): si ese día el repartidor fue y no había nadie, o terminó la jornada sin entregar, a quien pregunta se le dice que hoy no se pudo y que una persona le escribe para coordinar; queda el aviso. Al día siguiente el panel muestra primero los pedidos que quedaron sin entregar (D165).
32. Feriados (D166): los pedidos fijos y el panel saltan los de la hoja FERIADOS, que el bot copia a la base una vez al día.
33. Teléfono oculto (D169): si un cliente usa un nombre de usuario de WhatsApp y no se ve su número, el bot le manda una vez un botón para compartirlo, guarda lo que escribió y deja un aviso. Al compartirlo, su pedido se toma solo. Un número escrito a mano no sirve, porque podría ser de otra persona.
34. Aviso de privacidad (D171, D214): aprobado por el dueño el 2026-12-29 y publicado en `/privacidad`. No se le pide permiso al cliente: se le informa. Cuando haya bot, el primer mensaje a un cliente nuevo termina con una línea y el enlace (hoy apagado).
35. Mensaje sin contenido (D173): si WhatsApp entrega un mensaje sin lo que escribió el cliente, el bot le pide escribirlo de nuevo y deja el aviso. Un video, un contacto u otro tipo que ve una persona recibe, fuera de 8:00 a 21:00, la línea del horario del equipo.
36. "¿Cuánto es?" (D174): a un cliente con ficha que no es empresa y tiene un pedido con precio, el bot le dice el total de ese pedido. Al cliente nuevo y a la empresa, no (reglas 4 y 7); "¿cuánto le debo?" lo ve una persona.
37. Tamaño de siempre (D176): si los últimos pedidos del cliente (tres o más, del último año) son todos de un tamaño, un pedido que no lo dice se anota de ese, con precio, y puede confirmarse solo; la respuesta dice el tamaño. Si no, se le pregunta o lo revisa una persona.
38. Varias fotos o archivos en 10 minutos reciben una sola respuesta; cada uno deja su aviso (D177).
39. Varias direcciones (D178): si el cliente nombra una comuna o un número de calle donde ya recibe, y es una sola, se usa esa. Si viene recibiendo en dos lugares y no dice en cuál, lo confirma una persona.
40. Respuestas automáticas (D180): si el mismo mensaje largo ya se contestó 3 veces en un día, o se le mandaron 60 respuestas a un número, el bot deja de escribirle, guarda igual lo que pida y deja un aviso.
41. Lo que sigue a un pedido (D181): "agrégame uno más" se anota para el mismo día del pedido que ya tiene y lo revisa una persona; una indicación ("el timbre está malo") va a las notas del repartidor; una corrección ("*4", "perdón, de 12") la ve una persona. Con varios pedidos, "¿cuánto es?" los muestra todos.
42. Mudanza (D181): si el cliente avisó que se cambió de casa, el bot no confirma solo sus pedidos ni le promete la dirección anterior hasta que una persona resuelva ese aviso (o pasen 30 días).
43. Día con número (D181): "lunes 11 de enero" es esa fecha. Si el día y el número no coinciden, lo ve una persona.
44. Datos de transferencia (D182): siempre al final del mensaje, solos y entre dos líneas, con el monto si el precio es seguro.
45. Mensajes listos (D183): ante una incidencia, el panel propone un mensaje y abre el chat del cliente con el texto escrito; lo envía una persona. Al confirmar un pedido que estaba en revisión se le avisa así.
46. Problema del reparto (D184): el repartidor lo avisa desde su app (furgón, accidente, emergencia, atraso, sin bidones u otro), llega urgente al panel y desde ahí se avisa a los clientes que faltan.
47. Tope del día (D185): sobre 130 bidones de 20 L en un día, el bot anota y confirma una persona (`TOPE_BIDONES_DIA`).
48. Horario del cliente (D185, D186): va en su ficha; lo ve el repartidor y la ruta lo respeta. Si no se alcanza, el mapa lo dice.
49. Vacíos (D185): sin vacíos no es seguro que se entregue; lo decide el repartidor según los envases que tenga para prestar.
50. Preguntas por un día (D198): a "¿reparten el 24?" o "¿trabajan en Navidad?" el bot contesta sí o no para ese día, con la hoja FERIADOS y los días sin reparto del panel. Un 24 o un 31 en que no se va a repartir hay que marcarlo en el panel.
51. Después de pedir (D198): si cancela y se arrepiente, no se sigue con la cancelación y una persona lo confirma de nuevo; "3 todos los miércoles" se anota una vez y una persona crea el pedido fijo; "borren mi número" lo hace una persona desde la ficha.
52. Foto de la entrega (D199): el repartidor puede dejar una, opcional, de los bidones o la puerta y sin personas. La ve la administración y se borra sola a los 30 días.
53. Vacíos que faltan (D209): si el repartidor retira menos de los que había, la app le pide por qué antes de confirmar; la diferencia queda como deuda del cliente (D108) y el motivo aparece en el cierre del día.

## 10. Arquitectura (actualizada 2026-10-28)
- Canal: WhatsApp Cloud API (Meta). Número: el dueño eligió el actual con coexistencia (2026-10-29). Según la documentación oficial de Meta (revisada el 2026-10-29), el alta de coexistencia pasa por un Tech Provider o Solution Partner y exige la app WhatsApp Business 2.24.17 o superior; confirmado el 2026-11-10 que no se puede hacer directo (D45): como el número se mantiene, hay que elegir entre un proveedor autorizado o que Brunen sea su propio Tech Provider; un número nuevo queda solo como último recurso. **Decidido el 2026-11-27 (respuesta 35, D116): Brunen es su propio Tech Provider** (pasos en `docs/TECH_PROVIDER.md`; la política de privacidad pública vive en `/privacidad`). **Por ahora sin bot (dueño, 2026-12-29, D214):** los clientes siguen escribiendo al número de siempre y los atiende una persona; se usan el panel y la app del repartidor. La elección del número (D170, `docs/NUMERO_NUEVO.md`) y los trámites de Meta quedan en pausa. Con coexistencia se desactivan las listas de difusión y hay que abrir la app al menos cada 14 días.
- Motor: código propio en **Cloudflare Workers + TypeScript** (plan gratuito). Reemplaza la idea inicial de n8n.
- Interpretación: parser por reglas + LLM de respaldo (Groq gratis). Gemini gratis descartado (usa los datos).
- Datos: los pedidos y los avisos viven en la base D1 de Cloudflare, junto con la memoria del bot (mensajes ya vistos, pedido a medias, último pedido); Google Sheets sigue para CLIENTES, PRECIOS, CONFIGURACION y FERIADOS (D32, D33). Respaldo de D1: Time Travel (7 días) y, desde el 2026-11-14, una copia en la misma planilla (hojas RESPALDO_PEDIDOS cada 30 minutos y RESPALDO_CLIENTES cada noche), la descarga en Excel desde el panel y un script para restaurar (D66, docs/RESPALDO.md). Desde D118 la copia de las fichas lleva sus condiciones y hay hojas RESPALDO_PAGOS y RESPALDO_RENDICIONES cada noche, copiadas por tandas desde las 3:00 (D120; publicado el 2026-11-30). Desde D136 también se copian cada noche los pedidos fijos y los días sin reparto (hojas RESPALDO_PEDIDOS_FIJOS y RESPALDO_DIAS_SIN_REPARTO).
- Panel de administración propio (un Worker aparte, detrás de Cloudflare Access: D34) para que la operadora y el dueño vean, confirmen y cambien pedidos y avisos. Telegram se descartó (D187). El panel avisa con notificaciones en el teléfono (D115, D152): reclamos, problemas del reparto y fallas a todos, y pedidos por confirmar, clientes esperando, comprobantes y entregas no hechas a quien lo deje marcado. Desde el 2026-11-10 el panel también arma el reparto del día, listo para copiar o descargar, y permite anotar a mano los pedidos que no llegan por el bot (D42).
- Comprobantes: el aviso queda en D1 y la foto en Workers KV por 60 días, que la administración ve con "Ver comprobante" (D132). Guardarlos en D1 (D30, D32) se descartó. Monitoreo: el bot y la administración se vigilan entre sí cada 10 minutos (D158); GitHub revisa desde fuera una o dos veces al día (está programado cada media hora, pero lo atrasa) y manda correo si falla (D153); UptimeRobot → `/salud` queda como opcional. Además, una tarea programada (el vigía, D43) deja un aviso si un mensaje quedó sin atender y revisa cada mañana el token de WhatsApp y la planilla.
- Flujo: webhook → validar firma → 200 inmediato → deduplicar → revisar `BOT_ACTIVO` → buscar cliente → según tipo:
  - Texto: juntar los mensajes seguidos → parser (→ LLM si hace falta) → pedido / pregunta frecuente / escalamiento. El pedido y su aviso quedan en D1. Lo dudoso se anota igual y se manda a revisión; al cliente no se le promete.
  - Imagen o PDF: posible comprobante → aviso en el panel con la foto (D132). Audio: se transcribe y queda como aviso, sin respuesta (D36, D68). Otro tipo (video, sticker): responde que una persona lo revisará y deja un aviso.

## 11. Google Sheets (un archivo)
> Desde D33 los pedidos y los avisos viven en D1 y el panel los lee y los cambia; las columnas de PEDIDOS de abajo quedan como formato de referencia y para un espejo futuro en la planilla.

- PEDIDOS: ID_Pedido, Fecha_Hora, Telefono, Nombre, Producto, Cantidad, Precio_Unitario, Total, Fecha_Entrega_Solicitada, Fecha_Entrega_Confirmada, Estado, Comuna, Direccion, Notas_Repartidor, Envases_A_Retirar, Confirmado_Por, Observaciones
- CLIENTES: Telefono (clave), Nombre, Direccion, Comuna, Tipo (normal/mayorista/empresa/especial), Precio_Especial_20L, Envases_Pendientes, Primera_Compra, Aviso_Hora, Credito (PENDIENTE: qué significa), Fecha_Ultimo_Pedido, Total_Pedidos, Notas, Estado (activo/bloqueado; PENDIENTE: qué hace el bot con bloqueados)
- PRECIOS (reemplaza a PRODUCTOS): Tipo, Desde, Hasta, Precio
- PAGOS: ID_Pago, Fecha_Hora, Telefono, ID_Pedido, Monto, Banco_Origen, URL_Comprobante, Estado, Verificado_Por
- CONFIGURACION: Variable, Valor, Descripción
- FERIADOS: Fecha (YYYY-MM-DD), Nombre
- RUTA_DEL_DIA, DASHBOARD, ERRORES, MENSAJES_PROCESADOS (deduplicación por wamid)
- Estados de pedido: Pendiente_Confirmacion → Confirmado → En_Ruta → Entregado. Alternos: Reprogramado, Cancelado, Fuera_de_zona. Pago aparte: Sin_Pago, Pago_Recibido, Pago_Verificado, Pagara_Contra_Entrega.

## 12. Textos del bot
Ver borradores en la sección 12 del documento del proyecto. Regla: una sola respuesta por mensaje del cliente, cercana y breve. Textos y tono aprobados por el dueño el 2026-10-29, sin cambios.

## 13. Prioridades (dolores del dueño)
1. Dejar de cargar a mano los clientes en la base del día siguiente.
2. Entregar al repartidor la lista del día en formato copiable a la app de rutas.
3. Responder rápido cuando un cliente hace un pedido.

Lo que el dueño quiere ver en el panel (2026-10-29): pedidos por confirmar (confirmarlos o cambiarlos con un toque), lista del día para el repartidor ordenada por comuna y lista para copiar, clientes por comuna y en un mapa, bidones entregados por día, semana y mes, envases pendientes de retiro por cliente y comprobantes de pago por revisar. No pidió ventas en pesos, clientes que dejaron de pedir ni reclamos abiertos; Franco, que decide el proyecto (D83), pidió el 2026-12-20 un panel "como un dashboard" con métricas y finanzas: desde D172 la pestaña Finanzas muestra lo vendido, cobrado, verificado y lo que deben los clientes, sin utilidad ni margen porque no hay costos registrados. Usarán el panel la operadora y el dueño, más Franco para mantenerlo; los avisos urgentes llegan por el panel (D187).

## 14. Costos verificados (2026-10-27; fuentes en DECISIONES.md)
- WhatsApp: 1.000 mensajes de servicio gratis por número al mes; luego USD 0,02 c/u en Chile. Marketing USD 0,0889. Sin método de pago en Meta, los 1.000 gratis se entregan igual y los siguientes no (confirmado el 2026-12-10, D155).
- Con ~520 pedidos/mes y 1 mensaje por pedido: USD 0. Peor caso (50 pedidos diarios todos los días, ~1.300/mes): ~USD 6/mes.
- Cloudflare Workers gratis: 100.000 solicitudes/día, 10 ms de CPU por invocación.
- Groq gratis: no entrena ni retiene datos por defecto.
- Ley 21.719 de datos personales: rige desde el **15-oct-2027** (Ley 21.855, publicada el 2026-11-23; D82). Antes se esperaba el 1-dic-2026 (D45).

## 15. Turno de reparto (lo describió Franco el 2026-10-28; falta confirmarlo con el dueño y el repartidor)
1. El repartidor llega a la planta.
2. Le dicen cuántos bidones debe sacar para cuántos puntos; la cantidad de bidones puede variar de un punto a otro.
3. Reparte en cada punto y retira los bidones vacíos. Si faltan vacíos (por ejemplo, el cliente pidió 3 y solo tiene 2 para entregar), se debe avisar y justificar el faltante. Hecho (D209): la app pide el motivo antes de confirmar la entrega y la oficina lo ve en el cierre del día.
4. Al terminar de entregar, pasa una de dos cosas: le piden que vaya a dejar los vacíos y deje el furgón en la planta, o que se lleve el furgón y vaya al día siguiente a dejar los vacíos que quedaron en él.
- Idea de Franco: al empezar el día, generar la ruta de direcciones lo más óptima posible, "de más cerca a más lejos de la planta de agua y de vuelta".
- Hoy el panel (pestaña Reparto) arma la lista del día con la carga del furgón y los envases por retirar (D42), calcula la ruta más corta desde la planta, medida por las calles con una tabla propia que no manda direcciones a nadie (D204), con viajes de hasta 65 bidones y recargas en la planta o en Actum (D63, D67), y al publicarla guarda sus viajes (D86) y su versión: si se vuelve a publicar, la app del repartidor avisa del cambio hasta que lo confirma (D94). El repartidor la sigue en su app (D61), con su posición y la hora de llegada si da su consentimiento (D80). La app de rutas externa sigue en uso hasta probar el reemplazo en un día real (D49).
- El dueño (audios que le mandó a Franco, 2026-10-29): si el repartidor termina temprano, deja el furgón estacionado en el lugar del dueño (confirmar si es la planta); si termina cerca de las 18:00, carga al día siguiente. El dueño lleva el control de los bidones que sobran del turno y al día siguiente le dice cuántos sacar (ejemplo: saca 60, sobran 5, al día siguiente saca 55). Eso ya se hace en el panel, en Reparto (D160).
- Lo que más le interesa al dueño: tener el Excel de los pedidos listo y ordenado, subirlo a la plataforma, que el repartidor use la plataforma, que él y la operadora le hagan seguimiento desde ahí y que la plataforma le entregue punto por punto lo que debe repartir.
- Franco aclaró (2026-10-29): hoy usan Optiroute y con él ven punto por punto dónde va el repartidor, su ubicación en vivo y cuánto demora de un punto a otro. Lo que se busca es crear una plataforma propia que haga las mismas funciones: la ruta con los puntos de la forma más eficiente posible y el seguimiento en vivo del repartidor (D38).
- Franco pidió que el bot pregunte el nombre, la dirección y, si es un departamento, el edificio, (hecho, D37), y que dé una referencia de la hora de llegada según la programación de la ruta (por diseñar con la plataforma propia, D38).
- Plantas (Franco, 2026-11-12): la ruta parte y termina en la planta de Padre Orellana 1989, Santiago. La planta Actum (Isabel La Católica 5019, Las Condes) es la recarga a mitad de ruta cuando hacen falta más bidones.
- Optiroute: plan anual de unos $180.000 y se sigue usando (D214). PENDIENTE: nombre exacto (¿es OptimoRoute?) y qué funciones usan; el archivo que suben hoy y quién lo arma; si los sobrantes siempre quedan en el furgón y si la carga lleva margen; qué pasa con un vacío que falta después de justificarlo; a quién se le da la hora de llegada y por qué canal.

## 16. Segundo cuestionario al dueño y a la operadora (2026-11-10, lo recogió Franco)
Confirmado:
- El historial de pedidos vive en un Excel con: fecha de entrega, nombre, dirección, comuna, teléfono, tipo de cliente (hogar, minimarket o empresa), cantidad, tamaño (10, 12 o 20 L), precio, tipo de pago, si pide factura y estado del pago (pagado o pendiente). Falta revisar el archivo real: puede haber cantidad y tamaño duplicados o mezclados.
- Un cliente puede cambiar de dirección. Hoy se recupera buscando su último pedido. Debe conservarse el historial de direcciones y no asignar una antigua si hay duda de cuál vale.
- Del Excel principal sale otro Excel que se importa a la plataforma de rutas; su exportación trae datos que sobran, se limpia a mano, se pasa a Word y se le envía al repartidor una instrucción por vez.
- El furgón carga como máximo 65 bidones **de 20 L**; los de 12 L y 10 L no se cuentan (Franco, 2026-11-27, D111). Si el pedido del día supera eso, se usa una segunda planta (Actum, en Las Condes). La carga máxima del furgón es 1.300 kg (dueño, 2026-12-29): 65 bidones de 20 L son 1.300 kg solo de agua, y el dueño eligió dejar 65 por viaje (D214). PENDIENTE: si los 1.300 kg incluyen al conductor.
- Jornada: el repartidor retira el furgón donde se guarda, carga en la planta, reparte, vuelve a la planta a dejar los vacíos y devuelve el furgón.
- El dueño quiere ver la ubicación del repartidor en vivo, con los puntos entregados y pendientes. Avisos urgentes: por el panel y sus notificaciones (Telegram se descartó, D187). La operadora usará el panel en computador y celular. La cuenta administrativa será el correo de Brunen.
- Carga inicial (texto original): "10L: 4000 · 12L: 4500 y 2X8000". La promoción de 2 por $8.000 va escrita junto a los 12 L.
- El Excel del día siguiente se va armando el mismo día (el día anterior al reparto).
- La hoja del repartidor que arman hoy trae, por parada: nombre, dirección con comuna, teléfono, pedido ("15 de 20lts") y forma de pago; si paga en efectivo, el monto a cobrar. No trae el tipo de cliente, y debería.
- Cuando la ruta está lista se le avisa al repartidor, que la inicia desde la aplicación de la plataforma de rutas en su celular; desde ahí se ve en vivo dónde está y los puntos. El dueño necesita seguir viéndolo sí o sí, sobre todo para responderle a un cliente cuándo llega su pedido; Franco quiere que el bot pueda dar esa respuesta.
- Franco quiere hacer por su cuenta todo lo posible en Meta: la gestión y los documentos.

Contradicciones y huecos (por resolver antes de construir):
- Carga inicial de 10 L: el cuestionario dice $4.000; el dueño dijo $4.500 para 12 L y 10 L (2026-10-29), y así está en `src/precios.ts`. No se cambia hasta confirmar.
- Tipos de cliente: el Excel usa hogar, minimarket y empresa; el sistema usa normal, mayorista, empresa y especial. Hogar es normal y minimarket es mayorista (confirmado por Franco el 2026-11-27, D104). "Especial" es una condición de precio, no un tipo.
- La tabla de pedidos no guarda tipo de pago, estado de pago ni si pide factura, que el Excel sí tiene.
- Dirección de inicio y fin de la ruta: el negocio figura en Pudahuel y el cuestionario habla de otra planta.
- Rastreo (2026-11-11): el repartidor usa hoy la aplicación de la plataforma de rutas y ahí se le ve en vivo. Franco quiere dejar esa plataforma (D49): el seguimiento propio será "en la medida que se pueda" y la plataforma no se cancela hasta haber probado el reemplazo.
- El Word (aclarado por Franco el 2026-11-11): no se le envía un Word al repartidor. Del Excel que exporta la plataforma se saca lo importante de cada parada y se ordena en un Word; desde ahí la operadora le escribe al repartidor por WhatsApp, un mensaje por parada, numerados en el orden de la ruta (la más eficiente en tiempo). El repartidor se guía por esos mensajes; la aplicación de la plataforma sirve sobre todo para verlo en vivo. Lo que Franco quiere: que el sistema deje esos mensajes listos para enviar o, si se puede, que los envíe.
- La plataforma de rutas no tiene API (lo confirmó Franco el 2026-11-11): los pedidos entran por archivo y la ruta sale por archivo.
- Cómo se arma el reparto de mañana (Franco, 2026-11-11): con los pedidos que van llegando hoy más los que ya estaban agendados para ese día (alguien pide el lunes para el miércoles). Falta aclarar si eso deja sin efecto el corte de las 9:00 con entrega el mismo día de la sección 6.
- Teléfonos: el repartidor habitual usa **Android** (Franco, 2026-11-17; todavía no se prueba la app en él); el dueño y la operadora, **iPhone**. Quien reparte de vez en cuando usa **iPhone** (visto el 2026-12-22) y ya tiene su cuenta. El celular del repartidor habitual es de la empresa y tiene datos móviles en toda la ruta; puede ver la app la segunda semana de enero (dueño, 2026-12-29, D214). En iPhone, los avisos del panel con la app cerrada exigen instalarla en la pantalla de inicio.
- El dueño desconfía de poner su tarjeta en Cloudflare (2026-11-17). Zero Trust gratis pide un medio de pago aunque no cobre (documentación oficial, revisada el 2026-11-17).

## 17. Lo que muestran los archivos reales (2026-11-11; solo totales, calculados con el anonimizador, D47)
**Excel de control de pedidos** (hoja PEDIDOS, 6.865 filas, de diciembre de 2024 a diciembre de 2026; algunas fechas son erróneas o futuras):
- Columnas: Fecha, Cliente, Dirección, Comuna, Contacto (es el teléfono), Tipo de cliente, Pedido (la cantidad), "20L - 12L" (el tamaño), Monto, Forma de pago, Boleta - Factura, Estado, N° de factura, Comentarios e Importante. Tiene además otras hojas (dueño, 2026-12-29, D214): CONTROL EFECTIVO (el efectivo que recibe el repartidor y lo que se descuenta de bencina, para cuadrar lo que entrega al final de la semana), CONTROL BIDONES (los bidones que se llenan y se pagan cada semana), CUOTAS (las cuotas pendientes del furgón) y DETALLE HOTEL (no se usa). En la forma de pago, «plan» es un cliente con plan mensual (arriendo de dispensadores y una cantidad de bidones al mes); «abono» y «debe» se ignoran.
- Una fila por pedido, con un solo tamaño. Los pedidos mezclados son raros (3 casos de mismo cliente y mismo día con tamaños distintos).
- 653 clientes y 595 teléfonos. 90 clientes cambiaron de dirección (14 %). 61 teléfonos aparecen con más de un nombre y 19 nombres con más de un teléfono: la identidad del cliente no puede ser solo el teléfono ni solo el nombre. El 99 % de los teléfonos viene con 11 dígitos (569 más 8).
- Tamaño: 20 L el 95 % de las filas (6.501), 12 L 209, 10 L 136. Cantidad por pedido: mediana 4, máximo 50. El tamaño se escribe de más de 15 formas ("20Lts", "20lts", "12 y 20"...).
- Forma de pago: transferencia 73 %, efectivo 19 %, Redcompra 4 %, Webpay 3 %, y unos pocos "plan", "abono", "debe". La columna trae montos y palabras mezclados.
- Volumen: unas 14 filas por día (máximo 30), de lunes a sábado. **Los bidones por día tienen mediana 67 y máximo 180: en 267 de 504 días se pasa de los 65 que caben en el furgón.** Recargar y hacer más de una carga en el día es lo normal, no la excepción.
- Faltan datos: 178 filas sin monto, 30 sin teléfono, 20 con fecha ilegible, y la mayoría de las facturas sin completar (78 % vacío en Boleta - Factura).

**Plantilla de importación de la plataforma de rutas** (17 columnas): nombre, dirección, departamento, extra, comuna, correo, teléfono, demanda, referencia_pedido, proveedor, habilidades, latitud, longitud, ventana_inicio, ventana_termino, tiempo_entrega, prioridad. "demanda" parece ser la cantidad de bidones. Hoy se suben nombre, dirección, departamento, comuna, teléfono y demanda; el resto va vacío.

**Formato del Word del repartidor**, por parada, en cuatro líneas: número y nombre; dirección con comuna y notas (portería, departamento); teléfono; cantidad ("15 de 20lts") y, si paga en efectivo, el monto ("*efectivo 4.500*"). Se escribe a mano, y a veces falta el teléfono.
