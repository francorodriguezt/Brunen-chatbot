# El número del bot: dos caminos

Escrito el 2026-12-16 (D170), con la documentación oficial de Meta revisada ese día. **Lo decide el dueño.**

## Por qué hay que volver a mirarlo

El plan (D116) es conectar el número actual sin dejar la app WhatsApp Business ("coexistencia"), con Brunen como su propio Tech Provider. Al revisar cómo les ha ido a otros apareció un riesgo serio:

- Una empresa en **nuestro mismo caso** (su propia app y su propio número) terminó la verificación, tuvo la revisión aprobada y la app publicada, y **aun así no puede conectar**: Meta le responde que no puede incorporar clientes, y la página para ser Tech Provider falla con un error. Lo contó el 12 de diciembre de 2026 y otra persona confirmó lo mismo días después ([hilo 1](https://developers.facebook.com/community/threads/1699005674895013/)).
- Otra preguntó hace tres meses si eso está permitido cuando la app y el número son de la misma empresa. Meta no ha respondido ([hilo 2](https://developers.facebook.com/community/threads/1403894925145722/)).

Son dos casos en un foro, no un "no" de Meta. Pero si nos pasa lo mismo, lo sabremos recién después de semanas de trámites.

## Los dos caminos

| | A. Número actual (coexistencia) | B. Número nuevo, solo para el bot |
|---|---|---|
| Verificar la empresa | Obligatorio, hasta 14 días hábiles | No hace falta para empezar |
| Revisión de la app | Obligatoria (unas 24 horas en promedio) | No: Meta la exime a quien usa la API para su propio negocio ([fuente](https://developers.facebook.com/documentation/business-messaging/whatsapp/solution-providers/app-review)) |
| Ser Tech Provider | Obligatorio, y hoy esa página está fallando | No |
| Aviso de privacidad publicado | Sí | Sí: la app tiene que quedar publicada |
| Qué cambia para el cliente | Nada | Escribe a otro número para pedir |
| El número de siempre | Pierde las listas de difusión | **Sigue igual que hoy** |
| Costo | USD 0 | USD 0 al mes, más un chip de prepago que reciba un SMS |
| Cuándo podría atender clientes | Enero, si todo sale bien | Esta misma semana, con los datos del aviso de privacidad |

**Recomiendo B para el piloto, y seguir con A en paralelo.** El bot empieza a trabajar con clientes reales sin tocar el número del que vive el negocio; si algo sale mal, basta con dejar de mandar gente al número nuevo. Si después A resulta, se cambia con un comando.

## Cómo llegan los clientes al número nuevo

- En la app de siempre, **mensaje de bienvenida** (Herramientas para la empresa): "Para pedir bidones al tiro, escribe aquí: wa.me/<número nuevo>". Es gratis y lo manda la app sola.
- Para el piloto, la operadora le pasa ese enlace solo a 5 o 10 clientes conocidos.
- Cuando el bot deriva a una persona, ella contesta desde el número de siempre: el panel ya abre el chat del cliente ahí.

**Lo que hay que saber:** el número nuevo no se puede usar en la app de WhatsApp, así que nadie lee sus chats a mano. Todo lo que necesita una persona llega como aviso al panel.

## Pasos del camino B

| # | Qué | Quién | Tiempo |
|---|---|---|---|
| 1 | Elegir el número: un chip nuevo de prepago que reciba SMS y **que no tenga WhatsApp** | Dueño | 10 min |
| 2 | Dar el RUT de la empresa y un correo de contacto, y aprobar el aviso de privacidad | Dueño | 10 min |
| 3 | Publicar el aviso (`PRIVACIDAD_*` en `wrangler.panel.toml`) y la línea para clientes nuevos (`PAGINA_PRIVACIDAD` en `wrangler.toml`) | Claude, con permiso | — |
| 4 | En la app de Meta: poner la dirección del aviso en Configuración básica y pasar la app a **Live** | Franco | 5 min |
| 5 | En [WhatsApp Manager](https://business.facebook.com/wa/manage/home/) ▸ Números de teléfono ▸ Agregar: nombre "Brunen", el número, y el código que llega por SMS | Franco, con el chip a mano | 10 min |
| 6 | Conectar el número al bot (abajo) | Franco | 2 min |
| 7 | Escribirle "hola" desde un teléfono de prueba, y después agregar a los clientes del piloto en `NUMEROS_PERMITIDOS` | Franco y Claude | 10 min |

Paso 6:

```powershell
npm run registrar-numero -- --waba <identificador de la cuenta de WhatsApp>
```

El identificador sale en WhatsApp Manager o en API Setup. Pide un PIN de 6 números que eliges tú: guárdalo en tu gestor de claves. El comando registra el número, suscribe la app, comprueba que quede conectado y recién entonces cambia el número del bot. Si algo falla antes, el bot sigue como estaba.

## Límites de un número nuevo

- Contestarles a los clientes que escriben primero no tiene tope de personas. El tope de 250 al día es solo para mensajes que inicia la empresa, y el bot no inicia ninguno ([fuente](https://developers.facebook.com/documentation/business-messaging/whatsapp/messaging-limits)).
- Una empresa sin verificar puede tener hasta 2 números registrados ([fuente](https://developers.facebook.com/documentation/business-messaging/whatsapp/business-phone-numbers/phone-numbers)).
- Los 1.000 mensajes gratis al mes son por número.
- Los clientes con nombre de usuario de WhatsApp llegan sin su teléfono; el bot se lo pide con un botón (D169).

## Sin comprobar

- El camino B completo, porque todavía no hay un chip. El comando está probado con respuestas simuladas.
- Si el token actual sirve para el número nuevo. Debería, si el número se agrega a la **misma** cuenta de WhatsApp que el de prueba; si no, el comando lo dice y se genera otro.
