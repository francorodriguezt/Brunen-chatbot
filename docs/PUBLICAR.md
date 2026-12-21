# Publicar los cambios (bot, base y panel)

Cada paso se hace solo con el visto bueno de Franco. Las reglas de `.claude/settings.json` piden confirmación antes de subir a GitHub, desplegar o tocar la base real.

Antes de empezar, en el computador:

```bash
npm run check
```

## Paso 1. Subir los commits a GitHub

```bash
git push origin main
```

Antes de subir, revisar que el diff no tenga claves, teléfonos reales ni nombres de clientes. GitHub corre las pruebas solo (`.github/workflows/check.yml`).

## Paso 2. Punto de restauración y migraciones

```bash
npx.cmd wrangler d1 time-travel info brunen-chatbot
```

Anotar el *bookmark* que muestra: sirve para volver atrás hasta 7 días.

```bash
npx.cmd wrangler d1 migrations list brunen-chatbot --remote
```

Debe listar las que falten. Las `0007` a `0010` se aplicaron el 2026-11-12 y las `0011` a `0013` (repartidor, mapa y respaldo) el 2026-11-14. Revisado el 2026-11-18: faltan la `0014` (días sin reparto) y la `0015` (seguimiento del repartidor). Para aplicarlas:

```bash
npx.cmd wrangler d1 migrations apply brunen-chatbot --remote
```

Por qué va antes que el bot: las migraciones solo agregan tablas y columnas. El bot que está publicado sigue funcionando igual, y el bot nuevo necesita esas tablas (fichas y pedidos fijos).

## Paso 3. Desplegar el bot

```bash
npm run deploy
```

Comprobar:
- `/salud` responde `ok`.
- Un POST con firma falsa responde 401, y la verificación con un token falso responde 403.
- Desde un número de `NUMEROS_PERMITIDOS`, un pedido de prueba recibe una sola respuesta, con "Entrega en" si el número ya pidió antes.

El CPU ya se midió con los datos reales de Cloudflare desde el 29 de octubre: 447 invocaciones, 0 errores, 3,4 ms de CPU en la mitad de ellas y 26 ms en el 1 % más lento, sin ningún corte por límite. Repetir la medición una semana después de desplegar.

## Paso 4. Cargar el historial del Excel

1. En el computador de Franco (Claude no puede abrir `datos/`):

   ```bash
   npm run cargar-historial -- "datos/CONTROL PEDIDOS.xlsx"
   ```

   Muestra totales, sin nombres, y deja `datos/revisar-clientes.csv` con los precios propios, minimarkets y pedidos fijos que encontró (D168). Abrirla en Excel, escribir SI en lo que esté bien y guardar.
2. Con la base sin pedidos de prueba (`npm run limpiar-pruebas`), lo mismo agregando `--cargar`. El comando revisa que se pueda, anota el punto de vuelta, pide escribir CARGAR y comprueba el resultado. Son unas 50.000 de las 100.000 escrituras diarias gratis: una sola vez ese día. Al pasarse del límite, las consultas fallan hasta la medianoche UTC y el bot no podría guardar pedidos.
3. Si más adelante hay que traer pedidos que se siguieron anotando en el Excel, agregar `--hasta AAAA-MM-DD` con el último día que se anotó solo ahí, para no duplicar.

Por qué va después del bot: así ningún cliente reconocido por el historial recibe una respuesta sin el límite de un año, que protege los números reciclados.

## Paso 5. El panel (dos direcciones, opción 1 de D56)

Antes de este paso: las cuentas a nombre de Brunen y Zero Trust activado ([CUENTAS.md](CUENTAS.md)).

1. Cargar el secreto de las claves en las dos direcciones. Franco lo escribe en la terminal y nunca queda guardado en otro lado:

   ```bash
   npx.cmd wrangler secret put PANEL_SECRETO -c wrangler.panel.toml
   ```

   ```bash
   npx.cmd wrangler secret put PANEL_SECRETO -c wrangler.panel.toml --env admin
   ```

   Tiene que ser el mismo texto en las dos.
2. Desplegar la dirección de administración:

   ```bash
   npm run deploy:panel-admin
   ```

   Protegerla entera con Access (CUENTAS.md, sección 2, paso 4). Copiar el AUD tag y el dominio del equipo en `[env.admin.vars]` de `wrangler.panel.toml` y volver a desplegar.
3. En `[vars]` de `wrangler.panel.toml`, poner `PANEL_ADMIN_URL = "https://brunen-admin.<subdominio>.workers.dev"` y desplegar la dirección pública:

   ```bash
   npm run deploy:panel
   ```

4. Comprobar:
   - La portada pública abre sin pedir nada, y "Administrador" lleva a la otra dirección.
   - `/admin/api/pedidos` en la dirección pública responde 404.
   - La dirección de administración pide el código por correo y después el RUT y la clave.
   - El repartidor entra por la pública con su RUT y su clave.

## Antes de abrir el bot a todos los clientes

- Las notificaciones al teléfono activadas en el panel (Equipo): sin ellas, los avisos urgentes quedan solo en el panel. Telegram se descartó (D187).
- El panel publicado y en uso por la operadora.
- La coexistencia del número actual resuelta (D45, D46).

Cloudflare recomienda no dejar en `workers.dev` lo que es crítico para un negocio. Cuando el dueño quiera, el paso siguiente es un dominio propio (por ejemplo `app.brunen.cl`, opción 2 de D56).
