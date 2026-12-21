# Registro de tratamientos de datos personales (borrador)

Brunen SpA · uso interno · borrador del 2026-11-30 (D134). **No es asesoría legal: revisarlo con un abogado antes de
darlo por bueno.** Lo aprueba el dueño.

## Para qué sirve

La Ley 21.719 rige desde el **15 de octubre de 2027** (Ley 21.855, D82). Su artículo 14 ter obliga al responsable a
mantener a disposición del público, entre otras cosas, qué datos trata, de quiénes, para qué, con qué base, a quién se
los comunica, si salen de Chile, cuánto tiempo los guarda y cómo los protege
([texto de la ley](https://www.bcn.cl/leychile/navegar?idNorma=1209272), revisado el 2026-11-30). La ley no fija un
formato de "registro", pero sin este inventario no se puede escribir ni mantener al día el aviso de privacidad
([AVISO_PRIVACIDAD.md](AVISO_PRIVACIDAD.md), publicado en `/privacidad`), ni responder una solicitud de un cliente.

Este documento reemplaza y amplía la tabla de la §3 de AVISO_PRIVACIDAD.md. Se actualiza cada vez que el sistema
empieza a guardar un dato nuevo o cambia un plazo (lo revisa quien escribe la decisión en DECISIONES.md).

## 1. Responsable

| | |
|---|---|
| Responsable | Brunen SpA, Pudahuel, Santiago |
| RUT | PENDIENTE (variable `PRIVACIDAD_RUT`) |
| Contacto para solicitudes | PENDIENTE (variable `PRIVACIDAD_CORREO`) y el mismo WhatsApp del negocio |
| Quién responde las solicitudes | PENDIENTE: lo decide el dueño (AVISO_PRIVACIDAD §5) |
| Plazo de respuesta | 30 días corridos, prorrogable una vez por 30 (art. 11) |

## 2. Personas cuyos datos se tratan

1. **Clientes y personas que escriben** al WhatsApp de Brunen (hogares, minimarkets, empresas).
2. **Personas del equipo** con cuenta en el panel o en la app del repartidor (dueño, operadora, repartidores).
3. **Contactos de empresas clientes** (nombre y teléfono de quien pide).

No se tratan datos sensibles (salud, origen, ideología, etc.) ni datos de menores a propósito. Si un cliente los
escribe en un mensaje, quedan solo en el texto del aviso y se borran a los 90 días.

## 3. Tratamientos

Plazos tomados del código el 2026-11-30. "Recomendado" = el dueño todavía no lo aprueba y **el borrado automático no
existe**: hasta entonces el dato queda hasta que el cliente pida borrarlo (ficha ▸ "Borrar sus datos", D87).

| # | Tratamiento | Datos | Para qué | Base de licitud | Dónde | Quién los ve | Plazo |
|---|---|---|---|---|---|---|---|
| 1 | Ficha del cliente | Nombre, teléfonos, identificador de usuario de WhatsApp si oculta su número (D169), direcciones y comuna, tipo de cliente, precio especial, vacíos que debe, bloqueo, notas | Atender y entregar pedidos; recordar la dirección | Ejecución del contrato que pide el cliente | D1 (`clientes`, `telefonos_cliente`, `direcciones_cliente`); copia nocturna en la planilla (`RESPALDO_CLIENTES`) y hoja `CLIENTES` | Dueño, operadora; el repartidor solo los de su ruta | 2 años sin pedir **(recomendado)** |
| 2 | Pedidos e historial | Teléfono, nombre, dirección, bidones, precio, fecha, estado, notas para el repartidor, quién cambió qué | Entregar, cobrar, boleta o factura | Contrato y obligación tributaria | D1 (`pedidos`, `historial_pedidos`, `pedidos_fijos`); copia cada 30 min en la planilla (`RESPALDO_PEDIDOS`) y los fijos cada noche (`RESPALDO_PEDIDOS_FIJOS`) | Dueño, operadora; repartidor solo los de hoy | 6 años **(recomendado, SII)** |
| 3 | Pagos y rendiciones | Monto, forma de pago, pedido, quién lo informó; efectivo rendido por el repartidor | Cobrar y cuadrar la caja | Contrato y obligación tributaria | D1 (`pagos`, `rendiciones`); copia nocturna (`RESPALDO_PAGOS`, `RESPALDO_RENDICIONES`) | Dueño, operadora | Como los pedidos |
| 4 | Comprobantes de pago | Foto o PDF de la transferencia (nombre, banco, RUT y cuenta de quien paga) | Verificar el pago | Contrato | Cloudflare KV (D132); el chat de WhatsApp | Administradores del panel | **60 días** en el panel, se borran solos (D132); en el chat, hasta que el cliente pida borrarlos |
| 4b | Foto de la entrega (opcional, D199) | Los bidones o la puerta donde quedaron; se pide no fotografiar personas. El teléfono le quita la ubicación | Responder si el cliente dice que no llegó | Contrato | Cloudflare KV, espacio aparte del de los comprobantes | Administradores del panel | **30 días**, se borra sola; antes, si el cliente pide borrar sus datos |
| 5 | Avisos y reclamos | Teléfono, nombre, resumen y lo que escribió el cliente | Que una persona atienda | Contrato; interés legítimo en atender reclamos | D1 (`avisos`) | Dueño, operadora | El texto, 90 días; el aviso queda sin él |
| 6 | Audios | Voz del cliente → texto | Que la operadora sepa de qué se trata | Contrato | Se transcribe en Cloudflare Workers AI; el audio no se guarda | Dueño, operadora (el texto) | Como los avisos |
| 7 | Memoria de la conversación | Teléfono, mensajes por agrupar, pedido a medias, último pedido | Entender mensajes seguidos; ofrecer "lo de siempre" | Contrato | D1 (`conversaciones`, `mensajes_pendientes`, `ultimos_pedidos`, `conversaciones_tomadas`) | Nadie: los usa el sistema | 12 horas, 1 hora y 6 meses |
| 8 | Mensajes ya procesados | Identificador del mensaje y teléfono | No responder dos veces | Interés legítimo (que el servicio funcione) | D1 (`mensajes_procesados`) | Nadie | 7 días |
| 9 | Interpretación de respaldo | Solo el texto de un mensaje que el sistema no entendió, sin nombre ni teléfono | Entender el pedido | Contrato | Groq (EE. UU.); no lo guarda por defecto | Nadie | No se guarda |
| 10 | Ubicación del cliente | Punto (latitud y longitud) de su dirección, si lo comparte | Mapa y navegación del repartidor | Contrato | D1 (`puntos`) | Dueño, operadora, repartidor | Mientras exista la dirección |
| 11 | Cuentas del panel y de la app | RUT, nombre, correo, huella de la clave, sesiones, intentos de ingreso | Que solo entre el equipo | Contrato de trabajo; interés legítimo (seguridad) | D1 (`usuarios`, `sesiones`, `intentos_de_ingreso`) | Administradores | Mientras exista la cuenta |
| 12 | Ubicación del repartidor | Posición durante la jornada | Mapa del reparto y hora de llegada | **Consentimiento** (D80), que puede retirar | D1 (`posiciones`, `jornadas`, `consentimientos_ubicacion`) | Dueño, operadora | 3 días; se borra al retirar el consentimiento (D84) |
| 13 | Avisos al teléfono | Dirección de envío del navegador y correo de quien los activó | Avisos urgentes (D115) | Interés legítimo (operar) | D1 (`suscripciones_push`) | Nadie | Hasta que se desactiven o fallen 10 veces |
| 14 | Registros técnicos | Teléfono tapado, sin nombre ni dirección | Encontrar fallas | Interés legítimo (seguridad) | Cloudflare Workers Logs | Quien administra Cloudflare | 3 días |
| 15 | Copia de la base | Todo lo de D1 | Recuperarse de un error | Interés legítimo (continuidad) | Cloudflare D1 Time Travel | Quien administra Cloudflare | 7 días |

No hay decisiones automatizadas con efectos para el cliente: el bot propone y una persona confirma (principio 2 del
proyecto). El bot no hace perfiles ni envía publicidad.

## 4. Encargados y destinatarios

Ninguno compra ni recibe los datos para sus propios fines. Todos son servicios que los procesan por encargo de Brunen.

| Servicio | Qué recibe | Dónde guarda | Transferencia internacional |
|---|---|---|---|
| Meta (WhatsApp Cloud API) | Los mensajes con el cliente | EE. UU. y otros | Sí |
| Cloudflare (Workers, D1, KV, Workers AI) | Base de datos, fotos de comprobantes, audios por transcribir, registros | Red mundial de Cloudflare | Sí |
| Google (Sheets) | Configuración, precios, feriados, copia de respaldo de pedidos, fichas, pagos y rendiciones | EE. UU. y otros | Sí |
| Groq | Solo el texto de un mensaje no entendido, sin nombre ni teléfono | EE. UU. | Sí |
| Apple, Google, Mozilla, Microsoft (avisos push) | Un aviso cifrado que no pueden leer (D115) | Varios | Sí, pero sin datos legibles |

PENDIENTE (con abogado): para cada transferencia, si el país tiene nivel adecuado según la Agencia o qué garantías la
justifican (art. 14 ter, letra h). Hasta que la Agencia publique su lista, lo prudente es que el aviso diga que los
datos pueden guardarse fuera de Chile (ya lo dice) y revisar los términos de tratamiento de datos de cada servicio.

## 5. Medidas de seguridad

- Panel de administración detrás de Cloudflare Access y, además, con RUT y clave de cada persona (D34, D51).
- Comprobantes solo para administradores; se borran solos (D132).
- El webhook valida la firma de Meta en cada mensaje; los secretos viven en Cloudflare, nunca en el código.
- Registros con el teléfono tapado y sin nombres ni direcciones.
- Al LLM de respaldo va solo el texto del mensaje.
- Avisos al teléfono cifrados de punta a punta y sin datos del cliente (D115).
- Borrar a un cliente a pedido (D87) y respaldo con restauración probada (D66, D118, D120).
- Revisión automática del código: pruebas, `npm audit`, CodeQL y Dependabot (D133).

## 6. Lo que falta para que este registro sea verdad

1. El dueño aprueba los plazos "recomendados" (fichas 2 años, pedidos 6 años) y se construye el borrado automático.
2. ~~Entregarle sus datos a un cliente que los pida (portabilidad)~~: hecho (D171), en su ficha, "Descargar sus datos".
3. Completar responsable, RUT, contacto y quién responde (§1).
4. Revisión por un abogado, en especial las bases de licitud y las transferencias internacionales.
5. Al publicar un cambio que guarde un dato nuevo, sumar aquí su fila.
