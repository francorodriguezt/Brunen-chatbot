# Reporte 2026-12-09: avisos al teléfono y pendientes

Pediste que el panel avise como el ERP de tu trabajo y que avanzara todo lo posible. Todo lo de abajo está **subido a GitHub y publicado** (`npm run comprobar` 9 de 9, 2.520 pruebas).

## Lo que quedó funcionando
| Qué | Detalle |
|---|---|
| Avisos al teléfono | Claves cargadas (antes faltaban y no llegaba nada). Avisan reclamos y fallas, y además pedidos por confirmar, clientes esperando, comprobantes y entregas que no se pudieron hacer |
| Elegir qué llega | Cada teléfono puede quedarse solo con reclamos y fallas |
| Número en el ícono | Cuántas cosas esperan |
| Tocar la notificación | Abre Pedidos o Avisos |
| Foto de comprobantes | Se guarda 60 días y se ve en Avisos ("Ver comprobante") |
| Monitoreo | GitHub revisa cada media hora y te manda un correo si algo se cae. Gratis |

Probado en un navegador de este computador, con el servicio real de notificaciones de Google. **No está probado en un iPhone ni en un Android.**

## Lo que tienes que hacer tú
1. En tu teléfono y en el de quien atiende: panel ▸ **Equipo ▸ Avisos en este teléfono ▸ Activar** ▸ Permitir ▸ **Mandar una prueba**. En iPhone, primero agrega el panel a la pantalla de inicio.
2. Seguir las filas A1 a A5 de [PRUEBAS.md](PRUEBAS.md).
3. Si algo no llega, anota qué dice el recuadro "Avisos en este teléfono" y pásamelo.

## Revisado sin novedad
- Las seis copias nocturnas corrieron el 9 de diciembre, sin errores.
- La restauración del respaldo se ensayó con datos ficticios: todo volvió igual.
- Una escritura que no cambia nada devuelve 0 en la base real (pendiente 97).
- CPU: en 3 días, 66 ejecuciones pasaron el límite de 10 ms del plan gratis (casi todas de la tarea programada) y todas terminaron bien; en las últimas 24 horas fue 1. Hay que volver a mirarlo con clientes reales.

## Lo que no hice
- **Borrar los 4 pedidos de prueba:** se hace antes de abrir y con tu confirmación.
- **Subir la `compatibility_date`:** hoy no aporta nada y puede cambiar el comportamiento.
- **Las decisiones del pendiente 46e** (confirmar solo con el tamaño de siempre, varias direcciones por ficha, tope de pedidos por día): son tuyas.
- **Dominio propio:** la explicación está en [TODO_LO_PENDIENTE.md](TODO_LO_PENDIENTE.md), fila 39.

## Lo que más acerca el lanzamiento
No es código: probar por WhatsApp y en teléfonos reales, cargar los precios especiales y minimarkets, e iniciar la verificación de Meta (es lo más lento).

## Después, de madrugada (2026-12-10)
Subido y publicado (bot `04a9ba44`, administración `c306aab0`, pública `4c94341c`; `npm run comprobar` 9 de 9, 2.523 pruebas, CI en verde, 0 alertas de código).
- **Revisión de los avisos (D154):** el reparto (ruta sin iniciar, repartidor sin señal) y el bloqueo de ingreso no sonaban en el teléfono; ahora sí. «No se pudo» repetido ya no suena dos veces, y tocar la casilla ya no activa los avisos.
- **Meta (D155):** confirmado en su documentación. El método de pago solo hace falta al pasar los 1.000 mensajes gratis del mes (antes teníamos que era obligatorio). `/conectar` sigue siendo válida.
- **Feriados (D156):** el 21 de junio y el 17 de septiembre de 2027 quedan confirmados por ley.
- **Seguridad:** cerrada la alerta de CodeQL sobre textos con muchos espacios.

**Quedó para después**
- **Monitoreo:** al 2026-12-10 01:31 (hora de Chile) GitHub todavía no había corrido solo la revisión de cada media hora. Mirar en Actions ▸ salud; si sigue sin correr, usar UptimeRobot o revisar el flujo.
- **CPU:** en los últimos 3 días ninguna ejecución del bot se cortó (mitad bajo 6,4 ms; 1 de cada 100 sobre 16 ms, el límite gratis es 10). Cada teléfono avisado suma cerca de 1,4 ms: volver a mirar con clientes reales y más teléfonos.
- `wrangler` 4.172.1 (subida menor, la puede proponer Dependabot) y la `compatibility_date` (después del lanzamiento).

## Si hay que volver atrás
Para deshacer solo lo de la madrugada (bot, administración y pública):

```powershell
npx.cmd wrangler rollback 7c992758-d884-425d-8f6d-20d799c60e73
```
```powershell
npx.cmd wrangler rollback f78c6b64-cfb9-4858-8319-e4ea986689f0 -c wrangler.panel.toml --env admin
```
```powershell
npx.cmd wrangler rollback 202863c4-5729-4820-9b4d-197e05cc3532 -c wrangler.panel.toml --env=""
```

Para volver a antes de todos estos avisos, estos otros. Bot, administración y pública, en ese orden. Vuelven al código de antes de estos cambios con los secretos de hoy (volver más atrás desharía también los números permitidos que agregamos).

```powershell
npx.cmd wrangler rollback d14e3983-06ed-4c72-96ed-7114bea85de1
```
```powershell
npx.cmd wrangler rollback 70b22029-2629-4317-b9d8-2742c70b3aa5 -c wrangler.panel.toml --env admin
```
```powershell
npx.cmd wrangler rollback 9f671d08-6217-46ff-8359-6d1b43fc4e22 -c wrangler.panel.toml --env=""
```
La migración `0026` solo agrega una columna: el código anterior funciona igual con ella.
