# Reporte nocturno — 2026-12-08 (D148)

Trabajo hecho mientras Franco dormía, de ~06:40 a ~08:10. La sesión se cortó por el límite de uso, así que **quedó sin subir y sin publicar**.

## Actualización de las 11:10 (el límite de uso se reinició)

Se sumaron 3 commits (ahora son **25 sin subir**): el arreglo de «¿cuánto cuesta la carga inicial?» (`9079e37`: recibe la explicación de los envases, sin precios, en vez de la tabla de recarga) y la documentación de D148, `PRUEBAS.md` (filas 24 a 26) y `PENDIENTES.md` con los últimos cambios. `npm run check` volvió a pasar (código 0, 82 archivos, 2.305 pruebas). **Ya no están pendientes** la documentación atrasada ni el detalle de la carga inicial. **Siguen pendientes:** `git push`, publicar el bot, `npm run comprobar`, `npm run paquete` y las pruebas por WhatsApp real.

## Estado en una mirada

- **Todo está en 22 commits locales sobre `main`** (de `70043a5` a `30ffcb0`). Nada subido a GitHub.
- **Producción no cambió:** bot `51fe6f72` (la anterior, para volver atrás, es `3223cca1`), admin `2c766a5e`, público `e6ce56e6`. Migraciones 0001–0025 aplicadas; la base real sigue vacía. El bot responde solo a los números de prueba.
- Último `npm run check` (antes de escribir este reporte): formato, lint, tipos, typecheck y **82 archivos / 2.305 pruebas en verde**. Después de eso solo se agregó este documento.

## Qué se hizo (todo con prueba primero, un cambio por commit)

Pulido del intérprete y del motor para que un mensaje real mal leído no pierda un pedido ni confirme de más (D148):

1. **Otro lugar (D137):** "para la oficina", "a la bodega", "donde mi mamá", "la casa de un amigo" van a revisión con motivo (no se promete precio ni fecha), aunque el mensaje diga también la comuna. Lista cerrada de lugares y parentescos.
2. **Mudanza, cantidad por elegir y algo que no es un bidón** van a revisión. Lo mismo la cantidad corregida en el mismo mensaje ("no quiero 2, quiero 3") y una entrega a más de 21 días.
3. **Fechas vagas** ("la semana del 14", rangos) no se calculan: se avisa y lo ve una persona. Se quitó "quincena" de esa lista: casi siempre es cuándo paga ("2 de 20, pago a la quincena" ya se confirma).
4. **Pedido + vacíos sin coma** ("hola 2 de 20 los vacíos los dejé en conserjería", "3 de 20 pago efectivo vacíos en conserjería") sigue siendo pedido, con la nota de vacíos, y no un aviso de devolución.
5. **Cliente nuevo:** "hola 4 de 20 Av Grecia 1234 Peñalolén" ya no toma "4 de 20 Av Grecia…" como dirección (el bot pide nombre y dirección), y se quita el "vivo en" / "mi dirección es" de la dirección.
6. **Pruebas nuevas:** mensajes al azar en jerga chilena (el bot nunca falla ni confirma de más), textos hostiles de rendimiento (tope de 50 ms en prueba; el plan limita 10 ms de CPU), tipos de mensaje no soportados (video, contacto, botón).
7. **Documentos y herramientas:** D147 (recordatorio de skills), prettier 3.10.2, comprobante 60 días en KV (46c), nombre de la ficha en el aviso de envases.

Revisión de seguridad del panel: sin hallazgos abiertos.

## Sondeo de preguntas frecuentes (simulador, cliente con ficha)

Responde bien: precios, "¿tienen de 10 litros?", cobertura por comuna, horario, "¿hay mínimo?", retornables, cuánto salen N bidones, datos de transferencia. Pasan a una persona con aviso, como corresponde: "¿puedo pagar con tarjeta?", "¿tienen factura?", "¿dónde están?", "¿tienen dispensadores?", "¿venden vasos?", "¿tienen agua con gas?", "¿cómo funciona?".

Tres detalles que vi (el primero se arregló a las 11:05, commit `9079e37`; los otros dos quedan):

- "¿Cuánto cuesta la carga inicial?" recibe la tabla normal de precios, que **no incluye** la carga inicial. Puede confundir. Por D110 sobre la carga inicial no se dan precios (los confirma una persona): debería recibir la explicación sin precios y derivar.
- "¿A nombre de quién transfiero?" responde con los datos (bien), pero antepone "¡Anotado! Pagas por transferencia", que suena raro en una pregunta.
- "¿Hay descuento por cantidad?" pasa a una persona; podría contestar con los tramos de la tabla.

## Lo que NO hice y por qué

- **No subí a GitHub ni publiqué**: se acabó el uso, y `git push` y `wrangler deploy` piden tu OK (CLAUDE.md y tus instrucciones).
- **No toqué** secretos, VAPID, Telegram, KV, Meta, la planilla real ni D1 real. No envié mensajes a clientes. No agregué ningún costo.
- **No construí "confirmar solo si pide su tamaño habitual" (46e, ítem 5):** habría que inventar una regla de negocio. Memo abajo.
- **No tomé P18** (varias direcciones por ficha, migración 0026): necesita tu decisión.
- **`npm run paquete`** no lo corrí (la documentación de los últimos cambios quedó al día a las 11:10).

## Memo para decidir (46e, ítem 5): confirmar solo con el tamaño habitual

Hoy (D103) si el cliente no dice el tamaño, el bot supone el del último pedido, pero **siempre lo manda a revisión**. Para que lo confirme solo hay que fijar la regla. Propuesta, para que la corrijas:

- "Habitual" = el tamaño más repetido en sus últimos 3 pedidos, con al menos 2 iguales (no solo el último).
- Excluir empresas, mayoristas y clientes con alguna condición especial.
- Interruptor nuevo en CONFIGURACION, **apagado por defecto**, para probarlo con calma.

## Solo tú puedes

- Probar por WhatsApp real las filas 18–23 de `docs/PRUEBAS.md`.
- Las preguntas C1–C7 al dueño y la operadora; confirmar los 21 días; la fila `DATOS_TRANSFERENCIA`; decidir 46e (ítem 5, "disculpen la demora", tope diario de pedidos) y P18.
- Meta / Tech Provider, seguridad (2FA, gestor de secretos), bot de Telegram, claves VAPID, KV de fotos de comprobantes (para publicar admin y público), pruebas en iPhone.

## Cómo seguir (en este orden)

1. `git log --oneline origin/main..HEAD` (deben ser 25 commits) y `npm run check`.
2. Autorizar `git push`.
3. Publicar **solo el bot** con el script de `package.json` que corresponda (`npm run deploy*`; pide confirmación). Si algo falla: `wrangler rollback` a `51fe6f72`.
4. `npm run comprobar` (se esperan 9/9).
5. Una vez publicado, corregir la línea de versión publicada en `docs/PRUEBAS.md`.
6. Probar por WhatsApp real las filas 18 a 26 de `docs/PRUEBAS.md`.

Skills usadas: `test-driven-development` y `verification-before-completion`.
