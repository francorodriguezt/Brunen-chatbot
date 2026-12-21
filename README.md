# Brunen Chatbot

[![CI](https://github.com/francorodriguezt/Brunen-chatbot/actions/workflows/check.yml/badge.svg)](https://github.com/francorodriguezt/Brunen-chatbot/actions/workflows/check.yml)

Bot de WhatsApp que recibe pedidos de bidones de agua de Brunen SpA, calcula el precio y la fecha de entrega, y deriva a una persona lo que no debe manejar. Cloudflare Workers + TypeScript, con costo objetivo de USD 0 al mes.

*English: a WhatsApp ordering assistant for a small Chilean water-delivery business, built on Cloudflare Workers and TypeScript. Deployed in test mode; no paid infrastructure.*

## El problema
Brunen vende por WhatsApp el 100 % de sus pedidos: una persona recibe cada mensaje, lo agenda, lo anota a mano y arma la ruta del día, con 15 a 20 clientes diarios. El bot busca quitarle esa carga repetitiva sin quitarle el control: el bot registra y propone, y una persona confirma.

## Estado
| Etapa | Qué incluye | Estado |
|---|---|---|
| 0 | Precios, despacho, firma del webhook y pruebas | Lista |
| 1 | Worker desplegado y conectado a la API de WhatsApp de Meta | Lista |
| 2 | Deduplicación por mensaje en la base D1 y feriados | Lista |
| 3 | Intérprete de mensajes: reglas y respaldo con IA (Groq) | Lista |
| 4 | Flujo de pedido: cliente, precio, fecha, memoria de la conversación, registro en D1. Confirma solo los pedidos seguros | En producción solo para números de prueba; falta conectar el número de la empresa para abrirlo a clientes |
| 5 | Panel de administración y avisos urgentes | Publicado detrás de Cloudflare Access, como tablero, con finanzas y notificaciones al teléfono (Telegram se descartó, D187) |
| 6 | Comprobantes, audio y lista del día para el repartidor | Lista: audios transcritos, lista del día y foto del comprobante en el panel |
| 7 | Producción y piloto con clientes | Pendiente: número de la empresa, aviso de privacidad aprobado y un día de prueba |
| P | Plataforma de reparto propia: ruta optimizada con viajes y recargas, app del repartidor que funciona sin señal, seguimiento con consentimiento y hora de llegada | Publicada; falta probarla en un día real |

Hoy el bot atiende solo a los números de prueba: anota el pedido de punta a punta, responde una sola vez y, si es un cliente nuevo, le pide el nombre, la dirección y, si es departamento, el edificio. Cómo conversa con los clientes está en [docs/CONVERSACIONES.md](docs/CONVERSACIONES.md) y el detalle y los criterios de cada etapa en [docs/ETAPAS.md](docs/ETAPAS.md).

## Cómo funciona
```mermaid
flowchart LR
  A[Cliente en WhatsApp] --> B[API de Meta]
  B --> C[Worker de Cloudflare en /webhook]
  C --> D{Firma HMAC válida}
  D -- No --> E[401, se descarta]
  D -- Sí --> F[200 inmediato a Meta]
  F --> G[Segundo plano: sin duplicados, intérprete reglas + IA]
  G --> H[Ficha del cliente, precio, fecha y respuesta única]
  H --> I[Pedido y aviso en D1, que ve el panel]
```

## El panel
El día de un vistazo y las finanzas del mes, con datos de demostración (todo ficticio). Cómo se usa: [docs/GUIA_PANEL.md](docs/GUIA_PANEL.md).

| Hoy | Finanzas |
|---|---|
| ![Tablero del día: cifras, tareas y gráficos](docs/img/tablero/hoy-computador.png) | ![Finanzas del mes: vendido, cobrado y por cobrar](docs/img/tablero/finanzas-computador.png) |

## Decisiones que vale la pena mirar
- **Webhook seguro:** valida `X-Hub-Signature-256` (HMAC-SHA256 con comparación en tiempo constante), responde 200 de inmediato y procesa con `ctx.waitUntil`, porque Meta reintenta si tarda.
- **El LLM extrae, el código calcula:** precios, tramos, corte horario y feriados son funciones deterministas con pruebas, en zona horaria `America/Santiago`. La IA solo entra cuando las reglas no entienden, con un tope diario, validando todo lo que devuelve y sin recibir nombres ni teléfonos.
- **Lo dudoso no se le promete al cliente:** si el precio depende de algo pendiente, la tabla de precios tiene errores o la fecha no es segura, el pedido se anota igual, una persona recibe los motivos y al cliente se le dice que se lo confirman.
- **Ningún mensaje se pierde en silencio:** el webhook responde 200 y atiende en segundo plano, así que si ese trabajo se corta Meta no reintenta. Cada mensaje se anota al llegar y se marca al terminar; una tarea programada cada 5 minutos busca los que nunca terminaron y deja un aviso con el teléfono para que una persona responda. Cada mañana revisa además que el token de WhatsApp y la planilla sigan funcionando.
- **Presupuesto de mensajes:** WhatsApp regala 1.000 mensajes de servicio al mes por número. El diseño apunta a 1 mensaje por pedido, junta los mensajes seguidos del cliente y no responde a un simple "gracias".
- **Plan gratuito de Cloudflare:** 10 ms de CPU por solicitud. Las lecturas de la planilla se guardan en memoria, el token de Google se pide una sola vez y el flujo lee solo lo que cada mensaje necesita.
- **Panel de administración con acceso cerrado por defecto:** es un Worker aparte, detrás de Cloudflare Access, sin ningún secreto de WhatsApp ni de Google. Comprueba en cada solicitud el token de Access (firma RS256, emisor, audiencia y vencimiento) y, si falta configuración, no sirve nada. Las escrituras exigen una cabecera propia y el mismo origen, la política de contenido solo permite scripts propios y lo que escribe un cliente se muestra siempre como texto, nunca como HTML. Cada cambio lleva la versión del pedido que la persona estaba viendo, para que dos personas no se pisen; lo que se busca (nombres, teléfonos) viaja en el cuerpo de la solicitud y no en la dirección; y lo que escribe un cliente no puede terminar como fórmula en el Excel del reparto. La consulta que se repite cada pocos segundos usa solo índices, y una prueba lo vigila para no pasar el límite gratuito de lecturas de D1.
- **Datos personales:** los teléfonos se enmascaran en los logs, los secretos viven solo en `.dev.vars` o en `wrangler secret`, la IA corre con retención de datos cero y los datos reales de clientes no entran al repositorio.
- Las 180 decisiones, con su motivo y su fuente, están en [docs/DECISIONES.md](docs/DECISIONES.md).

## Calidad
- Más de 2.800 pruebas automáticas con Vitest: los casos de precios del negocio, mensajes de ejemplo para el intérprete, conversaciones completas de punta a punta y la seguridad del panel (tokens falsificados, vencidos o de otra aplicación).
- Las pruebas de la base de datos corren el SQL de verdad sobre SQLite con las migraciones reales, no sobre un doble.
- TypeScript en modo estricto, Prettier y ESLint, y CI en GitHub Actions (`npm run check` en cada push).
- Seguridad del repositorio: CodeQL, Dependabot, detección de claves al subir, acciones fijadas a un commit y la rama `main` protegida.
- `npm run probar-bot` conversa con el bot en la terminal con la misma lógica que atiende WhatsApp, sin enviar nada. Qué falta para las pruebas reales: [docs/PRUEBAS.md](docs/PRUEBAS.md).
- Scripts para validar la configuración y simular un mensaje firmado como Meta, sin depender de Meta.
- `npm run comprobar` revisa en producción, después de cada publicación, que todo responda como debe (sin cambiar nada).
- `npm run paquete` arma (y después actualiza) una carpeta con los documentos del proyecto ordenados, para tenerlos a mano o subirlos al Proyecto; la carpeta trae un `Actualizar paquete.bat` para ponerla al día con doble clic.
- `npm run medir-bot` mide cuánto entiende el bot con chats reales exportados de WhatsApp, en el computador, sin red y con los datos personales ocultos (D96).
- Cómo avisar de una falla de seguridad: [SECURITY.md](SECURITY.md).

## Estructura
| Carpeta | Contenido |
|---|---|
| `src/` | Worker, firma, WhatsApp, deduplicación, intérprete y respaldo con IA, precios, fechas y despacho, lectura de la planilla, motor del flujo de pedido, pedidos y avisos en D1, reparto del día, el vigía de mensajes sin atender y el Worker del panel (`src/panel/`) |
| `panel/` | Pantalla del panel: HTML, CSS y JavaScript sin dependencias |
| `tests/` | Pruebas, mensajes de ejemplo (`mensajes.json`) y ayudas compartidas |
| `migrations/` | Esquema de la base D1 |
| `scripts/` | `verificar-config`, `simular-mensaje`, `preparar-planilla` y los datos ficticios para ver el panel en local |
| `docs/` | Conocimiento del negocio, decisiones, etapas, pendientes, conversaciones de ejemplo, guía del panel y guía de desarrollo |

Para correrlo, probarlo y desplegarlo: [docs/DESARROLLO.md](docs/DESARROLLO.md).

## Autor
Franco Rodríguez Torres, para Brunen SpA. Licencia [MIT](LICENSE).
