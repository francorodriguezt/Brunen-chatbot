# Aviso de privacidad — PUBLICADO (2026-12-29)

> **Borrador para revisión (2026-11-25, D85).** Lo redactó el equipo de desarrollo con lo que el sistema hace hoy. **No es asesoría legal**: lo aprueba el dueño y conviene que lo revise un abogado antes de publicarlo. Lo marcado **[PENDIENTE]** lo decide el dueño. Lo marcado **(recomendado)** lo propuso el desarrollo el 2026-11-27 y falta que el dueño lo apruebe.
>
> Contexto legal (verificar antes de publicar): hoy rige la Ley 19.628 sobre protección de la vida privada; la Ley 21.719, que la reemplaza en gran parte, rige desde el **15 de octubre de 2027** (Ley 21.855, D82). Este texto apunta a cumplir la nueva desde ya.

---

## 1. Texto para los clientes

**Cómo cuidamos tus datos en Brunen**

**Quiénes somos.** Brunen SpA, RUT [PENDIENTE], Pudahuel, Santiago. Para cualquier consulta sobre tus datos, escríbenos por este mismo WhatsApp o al correo [PENDIENTE: correo de contacto de Brunen].

**Qué datos guardamos**
- Tu nombre, tu teléfono y tu dirección de entrega (comuna, y edificio y departamento si corresponde).
- Tus pedidos: qué pediste, cuándo, el precio, cómo pagaste y si pediste boleta o factura.
- Lo que nos escribes por WhatsApp para hacer o cambiar un pedido.
- Los comprobantes de pago que nos envías.
- A veces, una foto de los bidones entregados, sin personas, por si hay dudas con la entrega. Se borra sola a los 30 días. (D199)
- Los audios que nos mandas: se pasan a texto para que una persona los atienda.
- La ubicación, solo si tú nos la compartes por WhatsApp.

**Para qué los usamos**
- Tomar, confirmar y entregar tus pedidos, y llevar el control de los bidones.
- Cobrar y emitir tu boleta o factura.
- Recordar tu dirección para que no tengas que escribirla cada vez.
- Responder tus reclamos y consultas, por ejemplo "¿cuándo llega mi pedido?".

No usamos tus datos para otra cosa. [PENDIENTE: si algún día se envían promociones, decir aquí que se pedirá permiso antes.]

**Por qué podemos usarlos.** Porque los necesitamos para atender el pedido que tú nos haces, y para cumplir con obligaciones tributarias (boletas y facturas). [PENDIENTE: confirmar con un abogado.]

**Con quién los compartimos.** No vendemos ni regalamos tus datos. Usamos estos servicios para funcionar, que los procesan por encargo nuestro:
- **Meta (WhatsApp):** los mensajes que nos envías y te respondemos.
- **Cloudflare:** los servidores y la base de datos donde se guardan tus pedidos y, por un tiempo, tus comprobantes de pago. También pasa tus audios a texto; no guarda el audio.
- **Google:** una planilla con la configuración y una copia de respaldo de los pedidos y de las fichas de clientes.
- **Groq:** solo cuando el sistema no entiende un mensaje, recibe el texto de ese mensaje, sin tu nombre ni tu teléfono, y no lo guarda.

Estos servicios pueden guardar los datos fuera de Chile.

**Cuánto tiempo los guardamos**
- Lo que escribiste en un aviso o reclamo: 90 días.
- La conversación en curso con el sistema: 12 horas.
- Tu último pedido, para ofrecerte "lo de siempre": 6 meses desde ese pedido.
- Tus pedidos: 6 años, porque respaldan boletas y facturas **(recomendado)**.
- Tu ficha de cliente (nombre, teléfonos, direcciones): hasta que nos pidas borrarla.
- Los comprobantes de pago: quedan en los chats privados de Brunen hasta que nos pidas borrarlos. La copia que guarda nuestro sistema para revisarlos se borra sola a los 60 días. (D132)
- Las copias de seguridad: 7 días en la base de datos; en la planilla de respaldo, lo mismo que tus pedidos **(recomendado)**.

**Tus derechos.** Puedes pedirnos ver qué datos tuyos tenemos, corregirlos, que los borremos, que dejemos de usarlos o que te los entreguemos para llevarlos a otro lado. Escríbenos por WhatsApp o al correo de arriba. Acusaremos recibo y te responderemos dentro de 30 días corridos; si el caso lo exige, podemos extender el plazo una vez por otros 30 (Ley 21.719, artículo 11). Si borras tus datos, no podremos recordar tu dirección ni tus pedidos anteriores. Las boletas y facturas emitidas se guardan el tiempo que exige la ley.

**Cómo los protegemos.** Solo las personas de Brunen que atienden pedidos pueden ver tus datos, con su usuario y clave. Los registros técnicos no guardan tu nombre ni tu dirección, y tu teléfono aparece tapado.

**Cambios.** Si cambiamos este aviso, publicaremos la nueva versión con su fecha. Versión del [PENDIENTE: fecha de publicación].

---

## 2. Versión corta para WhatsApp

Para no gastar mensajes (un solo mensaje por pedido), irían dos líneas al final de la **primera** respuesta a un cliente nuevo, cuando se le piden nombre y dirección:

> Usamos tus datos solo para tus pedidos. Más información: [PENDIENTE: enlace al aviso].

**Hecho (D116, 2026-11-27):** el aviso se publica en la dirección pública (`/privacidad` en `brunen-panel`, texto en `panel/privacidad.html`) cuando se completan `PRIVACIDAD_PUBLICADA`, `PRIVACIDAD_RUT`, `PRIVACIDAD_CORREO` y `PRIVACIDAD_FECHA` en `wrangler.panel.toml`; mientras falte alguna, la página no existe. Si cambia el texto de la §1, cambiar también esa plantilla y la fecha. **Aprobado por el dueño y publicado el 2026-12-29 (D214)**, sin pedir permiso a los clientes: el aviso informa. Las solicitudes las responde el dueño. La línea corta de arriba va cuando haya bot (hoy no hay, D214).

---

## 3. Registro de tratamientos (uso interno)

> Desde D134 el registro completo (responsable, bases de licitud, encargados, transferencias y medidas de seguridad) está en [REGISTRO_TRATAMIENTOS.md](REGISTRO_TRATAMIENTOS.md). Esta tabla queda como resumen; si difieren, vale aquel.

Lo que pide la Ley 21.719 como "registro": qué datos, para qué, dónde y por cuánto tiempo. Plazos tomados del código el 2026-11-25.

| Datos | Para qué | Dónde | Quién los ve | Plazo |
|---|---|---|---|---|
| Ficha del cliente: nombre, teléfonos, direcciones, tipo | Atender y entregar pedidos | D1 (`clientes`, `telefonos_cliente`, `direcciones_cliente`); copia nocturna en Google Sheets | Dueño, operadora (panel); repartidor solo los de su ruta | 2 años sin pedir **(recomendado)** |
| Pedidos e historial de cambios | Entregar, cobrar, boleta o factura | D1 (`pedidos`, `historial_pedidos`); copia cada 30 min en Google Sheets | Dueño, operadora; repartidor solo los de hoy | 6 años **(recomendado)** |
| Texto de avisos y reclamos | Que una persona atienda | D1 (`avisos`) | Dueño, operadora | 90 días (el aviso queda, sin el texto) |
| Conversación en curso y mensajes por agrupar | Entender mensajes seguidos | D1 (`conversaciones`, `mensajes_pendientes`) | Nadie: los usa el sistema | 12 horas y 1 hora |
| Último pedido por teléfono | Ofrecer "lo de siempre" | D1 (`ultimos_pedidos`) | Nadie: los usa el sistema | 6 meses desde ese pedido |
| Mensajes ya procesados (identificador y teléfono) | No responder dos veces | D1 (`mensajes_procesados`) | Nadie | 7 días |
| Comprobantes de pago (foto o PDF) | Verificar pagos | Cloudflare KV (panel, D132) | Administradores del panel | 60 días en el panel, se borran solos (D132); en el chat, hasta que el cliente pida borrarlos |
| Foto de la entrega (opcional) | Responder dudas sobre una entrega | Cloudflare KV (panel, D199) | Administradores del panel | 30 días, se borra sola |
| Audios | Que la operadora sepa de qué se trata | Se transcriben en Cloudflare; no se guardan | Dueño, operadora (el texto) | Como los avisos |
| Ubicación que comparte el cliente | Punto de la dirección en el mapa | D1 (`puntos`) | Dueño, operadora, repartidor | Mientras exista la dirección |
| Cuentas del panel (RUT, nombre, huella de la clave) | Entrar al panel | D1 (`usuarios`, `sesiones`) | Administradores | Mientras la cuenta exista |
| Ubicación del repartidor (con su consentimiento) | Mapa del reparto y hora de llegada | D1 (`posiciones`, `jornadas`) | Dueño, operadora | 3 días; se borra al retirar el consentimiento o desactivar la cuenta (D84) |
| Registros técnicos | Encontrar fallas | Cloudflare (Workers Logs) | Quien administra Cloudflare | 3 días; teléfono tapado, sin nombre ni dirección |
| Copia de la base | Recuperarse de un error | Cloudflare D1 (Time Travel) | Quien administra Cloudflare | 7 días |

---

## 4. Lo que el sistema todavía no hace y el aviso promete

Antes de publicar el aviso hay que construir o decidir:
1. ~~**Borrar a un cliente a pedido**~~: hecho (D87). En su ficha, "Borrar sus datos": borra lo que lo identifica y deja sus pedidos sin datos personales. Su fila en RESPALDO_PEDIDOS y en la hoja CLIENTES las borra una persona: el panel dice cuáles.
2. **Plazo automático para pedidos, fichas y comprobantes**, cuando el dueño lo fije. Hasta que exista, el aviso no promete borrar fichas por inactividad ni comprobantes por antigüedad (corregido el 2026-11-29).
3. ~~**Entregarle sus datos a un cliente** que los pida~~: hecho (D171). En su ficha, "Descargar sus datos".
4. **Quién responde** las solicitudes y en qué plazo.

## 5. Para el dueño: decisiones

- [ ] RUT y correo de contacto que van en el aviso.
- [ ] Aprobar los plazos recomendados: pedidos 6 años (el SII pide guardar 6 años la documentación tributaria, [preguntas frecuentes del SII](https://www.sii.cl/preguntas_frecuentes/declaracion_renta/001_140_4628.htm)), fichas 2 años sin pedir, comprobantes 1 año. El borrado automático de fichas y comprobantes **no está construido**: si los aprueba, se construye antes de escribirlo en el aviso.
- [ ] Si habrá promociones (el aviso tendría que decir que se pide permiso antes).
- [ ] Quién responde las solicitudes de los clientes.
- [ ] Revisión por un abogado antes de publicarlo.

El aviso para el repartidor sobre su ubicación ya está en su app y se acepta ahí (D80).
