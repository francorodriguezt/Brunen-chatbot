# Lo que falta hacer para usar todo (actualizado 2026-11-26)

**Las preguntas y acciones pendientes, numeradas para responderlas una por una, están en [PREGUNTAS_ABIERTAS.md](PREGUNTAS_ABIERTAS.md).** **Publicado el 2026-11-26:** el arreglo de D87 y D90 a D97, con la migración 0017 en la base real (administración `c72a7d8f`, pública `483501b2`, bot `948e4dbf`; `npm run comprobar` 9 de 9). **Publicado también el 2026-11-27:** D107 a D115 y D117 con las migraciones 0019 a 0022 (administración `44628b24`, pública `c2ecdb73`, bot `634ff28a`; `npm run comprobar` 9 de 9; punto de restauración previo `00001271-00000012-00005130-ad83c11aaf093107c1d4442d87e5e560`). **Publicado el 2026-11-27:** D98 a D105 con la migración 0018 (administración `94785954`, pública `9e1f0429`, bot `11fc003b`).

Los que dicen "Claude" los hago yo cuando me des permiso; los demás son tuyos (o de Felipe), porque piden tu tarjeta, tus claves o el teléfono del repartidor.

## Hecho (2026-11-18 y 19)
- [x] **Zero Trust activado** (Franco). Nombre del equipo: `raspy-mode-40d3`.
- [x] **Ingreso con código por correo (One-time PIN)** agregado en Zero Trust → Integrations → Identity providers. La pantalla de ingreso ofrece "Cloudflare" o el código por correo.
- [x] **Migraciones `0014` y `0015`** aplicadas en la base real. Punto de restauración anterior: `0000095b-00000000-00005128-57804ff20383f37f9f22cb1693de81f6`.
- [x] **Bot publicado**, versión `d792c4c9`: `/salud` responde `ok`, firma falsa 401, token falso 403.
- [x] **2026-11-25: publicado lo de D84** (bot `d06e1e4d`, pública `6ff18283`, administración `61badb06`): la app del repartidor ya no pierde marcas y `/salud` revisa la base. Después de cada publicación se corre `npm run comprobar` (9 comprobaciones, D85).
- [x] **Secreto del panel** (`PANEL_SECRETO`) generado al azar y cargado en las dos direcciones sin mostrarse. Quedó una copia en un archivo de texto en tu computador, fuera del repositorio: **pásalo a tu gestor de claves y borra el archivo**.
- [x] **Administración publicada y protegida**: `https://brunen-admin.brunen-chatbot.workers.dev`, entera detrás de Access ("Todo el tráfico") con la política reutilizable **"Administradores del panel Brunen"** (hoy solo el correo de Brunen). El AUD tag y el dominio del equipo están en `wrangler.panel.toml`.
- [x] **Dirección pública publicada**: `https://brunen-panel.brunen-chatbot.workers.dev` (portada y app del repartidor). Comprobado: la portada abre (200), `/admin` manda a la administración, `/admin/api/pedidos` da 404, y la administración sin sesión manda al ingreso de Access.

## Ahora, en orden

| # | Qué | Quién | Paso a paso |
|---|---|---|---|
| 1 | Guardar el secreto del panel | Franco | Abre el archivo con el secreto del panel que quedó en tu computador (te dije su nombre en el chat), copia el texto a tu gestor de claves y **borra el archivo** (y vacía la papelera). |
| 2 | ~~Crear el bot de Telegram~~ | — | Ya no hace falta: Telegram se descartó (D187, D188). Los avisos urgentes llegan al panel y como notificación al teléfono (en el panel, **Equipo → El panel en este teléfono**). Si alguna vez cargaste esos secretos, bórralos: `npx.cmd wrangler secret delete TELEGRAM_BOT_TOKEN` y `npx.cmd wrangler secret delete TELEGRAM_CHAT_ID`. |
| 3 | Primera cuenta de administrador | Felipe (o Franco con el correo de Brunen) | 1. Abre `https://brunen-admin.brunen-chatbot.workers.dev`. 2. Escribe el correo de Brunen → **Send login code** → pega el código que llega al correo (o "Cloudflare" si ya tienes la sesión abierta). 3. La primera vez el panel pide elegir el RUT y una clave de 4 dígitos. |
| 4 | Sumar a la operadora (y a ti) | Franco, o Claude con el correo | 1. Zero Trust → **Access controls** → **Policies** → **Administradores del panel Brunen** → agregar su correo en "Emails" → guardar. 2. Ella entra igual que en el paso 3 con su correo. Si me pasas los correos, lo hago yo. |
| 5 | Crear al repartidor | Un administrador | En el panel: **Equipo → + Nuevo repartidor**: su nombre, su RUT y una clave que se le dice en persona. |
| 6 | Cargar el historial del Excel | Franco | Pasos al día en [PUBLICAR.md](PUBLICAR.md), paso 4 (D168): un comando que propone precios propios, minimarkets y pedidos fijos, una hoja para marcar SI, y el mismo comando con `--cargar`. |
| 7 | Instalar la app en el teléfono del repartidor (Android) | Repartidor, con Franco | 1. Abre `https://brunen-panel.brunen-chatbot.workers.dev` en **Chrome** → menú ⋮ → **Agregar a pantalla de inicio**. 2. Entra con su RUT y su clave y marca "Recordar este dispositivo". 3. Acepta el permiso de **ubicación** cuando la app lo pida. 4. Ajustes del teléfono → Apps → Chrome → Batería: **sin restricciones**. 5. En la tarjeta de la app, acepta compartir su ubicación durante la jornada. |
| 8 | Probar la ubicación (10 minutos) | Repartidor, con Franco | 1. En su app: **Probar la ubicación en este teléfono → Empezar**. 2. Usa Google Maps 2 minutos y vuelve. 3. Pantalla dividida (Maps arriba, la app abajo) 2 minutos. 4. Teléfono bloqueado 2 minutos. 5. Captura del registro y me la mandas. Con eso sabemos cuánto confiar en la posición en vivo (D79). |
| 9 | Un día de prueba real | La operadora, el repartidor y Franco | 1. La operadora confirma los pedidos en **Hoy** y publica la ruta en **Reparto**. 2. El repartidor toca **Iniciar ruta** y marca cada entrega. 3. La operadora mira el mapa y las horas estimadas. 4. Al final, **Terminar jornada** y revisan el cierre del día. 5. Me cuentas qué falló o qué molestó. |
| 10 | Decisiones de Felipe | Felipe | 1. El margen de hora que se le da al cliente (hoy ±10 min como mínimo). 2. Cuánto tiempo se guardan los pedidos y las fichas (lo pide el aviso de privacidad). 3. Más adelante: promociones y recordatorios a clientes frecuentes. |

Lo que pide permiso cada vez: aplicar migraciones, publicar (`deploy`), cargar secretos y tocar la planilla real. Los secretos los escribe Franco en su terminal: nunca se pegan en el chat.

## Antes de abrir el bot a todos los clientes
El bot hoy solo le contesta a los números de prueba (`NUMEROS_PERMITIDOS`). Abrirlo es cargar ese secreto con la palabra `TODOS` (D130: `npx wrangler secret put NUMEROS_PERMITIDOS`); vacío no le contesta a nadie. Antes de abrirlo falta:

| Qué | Por qué | Quién |
|---|---|---|
| **Coexistencia del número** (D45, D46) | Es el bloqueo más grande: el número actual solo se puede conectar a la API por un proveedor autorizado de Meta o con Brunen como su propio Tech Provider. | Felipe decide; Franco lo tramita |
| **Aviso de privacidad** (Ley 21.719; borrador en [AVISO_PRIVACIDAD.md](AVISO_PRIVACIDAD.md), D85) | La ley rige desde el **15 de octubre de 2027** (Ley 21.855, D82): hay que decirle al cliente qué datos se guardan y para qué. Conviene tenerlo antes de abrir a todos. | Claude redacta el borrador; Felipe lo aprueba |
| **Monitoreo de `/salud`** | Para enterarse si el bot se cae. Cuenta gratis de UptimeRobot con aviso al correo. Desde D84, `/salud` también avisa si la base no responde. | Franco |
| **Borrar los pedidos de prueba** de la base real | Que no se mezclen con los de verdad en el panel ni en las cuentas del día. | Claude, con tu permiso |
| **Correos de facturación** en el correo de Brunen | La verificación en dos pasos ya está activa en las dos cuentas de Cloudflare; falta revisar los correos de facturación ([CUENTAS.md](CUENTAS.md)). | Felipe y Franco |
| **La operadora** | Que active los avisos en su teléfono (desde el panel) y que su nombre y horario estén en el repositorio público. | Franco le pregunta |

## Mejoras que propongo (las hago yo)
1. **Borrador del aviso de privacidad**: la ley rige desde el 15-oct-2027 (D82); conviene tenerlo antes de abrir a todos.
2. ~~Cerrar los pendientes del seguimiento (D80)~~: hecho el 2026-11-25 (D84 y D86). También se corrigió la cola de la app del repartidor, que podía perder marcas. Los viajes guardados (D86) están publicados: migración 0016 aplicada en la base real (punto de restauración previo `0000113b-00000000-0000512f-2e911b278248b9fbaf1c1437e2bed7d4`) y publicado: pública `47d2375a`, administración `cae8abe0`.
3. **Que el bot lea las fichas de la base** en vez de la hoja CLIENTES: una sola fuente de clientes, la misma que ve el panel.
4. ~~**Una comprobación automática después de publicar** (`npm run comprobar`)~~ Hecho (D85): revisa sola `/salud`, la firma falsa, que la pública no muestre la administración, etc., en vez de hacerlo a mano cada vez.

## ¿Hace falta otro servidor (Supabase, Vercel, Netlify)?
No. El servidor ya existe y es **Cloudflare Workers**: corre el código del bot y del panel y entrega los archivos de la app web (la portada, el panel y la app del repartidor). La base de datos es **Cloudflare D1** (cumple el papel que tendría Supabase). Usar otro servicio duplicaría lo que ya hace Cloudflare, sumaría cuentas, claves y un posible costo, y mandaría los datos de los clientes a otra empresa. Solo se pensaría en otro si se pasan los límites del plan gratis (100.000 solicitudes al día, 10 ms de CPU por solicitud, 5 millones de lecturas de D1 al día), que hoy quedan muy lejos.

Fuentes (revisadas el 2026-11-18): [proteger un Worker con Access](https://developers.cloudflare.com/workers/configuration/cloudflare-access/), [One-time PIN](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/one-time-pin/), [el ingreso por defecto ahora es Cloudflare](https://developers.cloudflare.com/changelog/post/2026-06-18-cloudflare-idp-default/), [dónde está el AUD tag](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/#get-your-aud-tag).

## Lo que solo puedes hacer tú (2026-12-21)

**1. Verificación en dos pasos de tu Google** (edita la planilla; el dueño tiene que hacer lo mismo con la cuenta de Google de Brunen, que hoy no puede entrar a su consola sin eso): https://myaccount.google.com/signinoptions/two-step-verification ▸ Activar. Pide tu clave y tu teléfono.

**2. Pedirle a GitHub que borre el PR 1.** Entra a https://support.github.com/request con tu cuenta, elige el repositorio `Brunen-chatbot` y pega esto:

> Hello. I rewrote the history of my repository francorodriguezt/Brunen-chatbot on 2026-11-27 to remove personal data (a person's name and an email address). The old commits are still reachable through pull request #1 (refs/pull/1/head). Please remove the cached views and the pull request refs for PR #1, and run garbage collection on the repository. Thank you.

**3. Claves en un gestor:** pasa los archivos de `Documentos\Brunen-secretos` y la clave JSON de Google a tu gestor de contraseñas y después borra los archivos.
