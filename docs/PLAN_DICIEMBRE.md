# Plan para terminar en diciembre

Escrito el 2026-12-16 y corregido esa misma noche (D167 a D171). Las fechas son una propuesta: muévelas, pero no cambies el orden.

## Qué se puede terminar en diciembre y qué no

| Parte | ¿En diciembre? | Por qué |
|---|---|---|
| **Panel y app del repartidor en el trabajo diario** | Sí | Ya están publicados y no dependen de Meta. La operadora anota los pedidos a mano ("Nuevo pedido") mientras el bot no contesta en el número real |
| **Bot contestando a clientes reales** | **Sí, si el dueño acepta un número nuevo para el bot** | Conectar el número actual depende de Meta y tiene un riesgo nuevo: a empresas en nuestro mismo caso no las deja, aun con todo aprobado. Un número nuevo no pide verificación ni revisión: [NUMERO_NUEVO.md](NUMERO_NUEVO.md) |

Por eso la meta de diciembre es: **el panel y la app en uso todos los días, y un piloto del bot con 5 a 10 clientes en un número nuevo**. El trámite de Meta se envía igual, en paralelo: sirve para los dos caminos.

## Semana 1: del 16 al 19 de diciembre (preparar)

| Cuándo | Qué | Quién | Tiempo |
|---|---|---|---|
| Mié 16 | Mandar al dueño y a la operadora los mensajes de más abajo | Franco | 5 min |
| Jue 17 | **El dueño elige el número del bot** ([NUMERO_NUEVO.md](NUMERO_NUEVO.md)) y, si es uno nuevo, compra el chip | Dueño | 15 min |
| Jue 17 | **Enviar la verificación de la empresa en Meta.** Es lo único que no se puede apurar después | Dueño con Franco | 1 h, con los documentos a mano |
| Jue 17 | Dar acceso a la operadora (Cloudflare Access y Equipo) y activar los avisos en su teléfono | Franco con la operadora | 20 min |
| Vie 18 | Crear al repartidor en Equipo, instalar su app y hacer la prueba de ubicación de 10 minutos | Franco con el repartidor | 30 min |
| Vie 18 | **Sacar del Excel los precios propios, minimarkets y pedidos fijos** con el comando de más abajo, y marcar SI en la hoja que deja. Todavía no toca la base | Franco y la operadora | 15 min |
| Sáb 19 | **Ensayo con gente:** la operadora anota 5 pedidos ficticios, publica la ruta y el repartidor los marca desde su casa | Los tres | 40 min |

### El comando del Excel

```powershell
npm run cargar-historial -- "datos/CONTROL PEDIDOS.xlsx"
```

Muestra totales que se pueden pegar en el chat (precios cobrados, carga inicial, comunas) y deja `datos/revisar-clientes.csv`. Se abre en Excel, se escribe **SI** en lo que esté bien y se guarda. El lunes se corre lo mismo agregando `--cargar`: pide escribir CARGAR y deja unos 595 clientes con su dirección, su tipo y sus precios. Así la operadora no parte de cero.

## Semana 2: del 21 al 24 de diciembre (en paralelo)

| Cuándo | Qué | Quién |
|---|---|---|
| Lun 21, antes de empezar | Borrar los datos de prueba (`npm run limpiar-pruebas`) y **después** cargar el Excel con `--cargar`. En ese orden: con clientes reales cargados, la limpieza ya no corre | Franco con Claude |
| Lun 21 al jue 24 | Reparto real con el panel y la app, **y además Optiroute como siempre**. Si algo falla, se sigue con lo de antes y nadie se queda sin agua | Operadora y repartidor |
| Cada tarde | Anotar qué costó o salió mal (una línea basta) y pasármelo | Operadora → Franco → Claude |

El viernes 25 es feriado: no hay reparto.

## Semana 3: del 28 al 31 de diciembre (cerrar)

| Cuándo | Qué | Quién |
|---|---|---|
| Lun 28 al mié 30 | Segunda tanda de reparto real, ya con lo corregido | Operadora y repartidor |
| Mié 30 | Decidir si la app reemplaza a Optiroute o si siguen juntas otra semana | Dueño |
| Jue 31 | Cierre: qué quedó en uso, qué espera a Meta y qué se deja para después | Franco con Claude |

## Cuando Meta apruebe (diciembre o enero)

1. Publicar el aviso de privacidad, con el RUT y el correo de contacto del dueño.
2. Revisión de la app de Meta, con los dos videos ([TECH_PROVIDER.md](TECH_PROVIDER.md)).
3. Conectar el número y probar con 5 a 10 clientes conocidos durante una semana.
4. Abrir a todos.

## Cómo saber que está terminado

- [ ] Tres días seguidos de reparto real llevados con el panel y la app, sin volver al método anterior.
- [ ] Al cierre, el efectivo y los vacíos del panel calzan con los reales.
- [ ] Ningún pedido confirmado queda en "De días anteriores" al terminar la semana.
- [ ] La operadora y el dueño reciben los avisos en su teléfono.
- [ ] Meta tiene la verificación enviada.

## Lo que se deja para después, a propósito

El modo copiloto, las promociones, los roles distintos en el panel, el mapa dentro de la app del repartidor y el borrado automático de fichas antiguas. Ninguno impide trabajar, y cada uno se decide mejor después de unas semanas de uso.

## Mensajes listos para copiar

**Para el dueño:**

> Hola! El sistema ya está listo para probarlo con el reparto real. Para partir la próxima semana necesito de ti:
> 1. **Un chip nuevo de prepago, sin WhatsApp, solo para el bot.** Conectar el número de siempre puede tardar semanas y a otras empresas Meta no las ha dejado. Con un número nuevo partimos con 5 o 10 clientes conocidos, y el de siempre sigue igual.
> 2. El RUT de la empresa y un correo de contacto, para publicar el aviso de privacidad. Te mando el texto para que lo apruebes.
> 3. Un documento vigente de la empresa (e-RUT, patente o escritura), para pedir juntos la verificación en Meta. Demora hasta 14 días hábiles.
> 4. La web dice 18 comunas y nosotros usamos 12. ¿Cuáles valen?

**Para la operadora:**

> Hola! La próxima semana queremos probar el sistema nuevo con el reparto real, sin dejar lo de siempre por si algo falla. Necesito:
> 1. Tu correo, para darte acceso, y 20 minutos para mostrártelo y activar los avisos en tu teléfono.
> 2. Revisar conmigo una lista corta que saca el sistema del Excel: quién tiene precio especial, qué negocios son minimarket y qué empresas tienen pedido fijo.
> 3. El sábado, 40 minutos para ensayarlo con pedidos inventados.
