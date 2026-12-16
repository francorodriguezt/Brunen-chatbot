# Plan para terminar en diciembre

Escrito el 2026-12-16. Las fechas son una propuesta: muévelas, pero no cambies el orden.

## Qué se puede terminar en diciembre y qué no

| Parte | ¿En diciembre? | Por qué |
|---|---|---|
| **Panel y app del repartidor en el trabajo diario** | Sí | Ya están publicados y no dependen de Meta. La operadora anota los pedidos a mano ("Nuevo pedido") mientras el bot no contesta en el número real |
| **Bot contestando a clientes reales** | Solo si Meta responde rápido | Meta puede tardar hasta 14 días hábiles en verificar la empresa ([VERIFICACION_META.md](VERIFICACION_META.md)). Enviada el 17 de diciembre, eso llega cerca del 8 de enero, y después viene la revisión de la app |

Por eso la meta de diciembre es: **el panel y la app en uso todos los días, y el trámite de Meta enviado**. El bot se abre cuando Meta apruebe, sin nada más que construir.

## Semana 1: del 16 al 19 de diciembre (preparar)

| Cuándo | Qué | Quién | Tiempo |
|---|---|---|---|
| Mié 16 | Mandar al dueño y a la operadora los mensajes de más abajo | Franco | 5 min |
| Jue 17 | **Enviar la verificación de la empresa en Meta.** Es lo único que no se puede apurar después | Dueño con Franco | 1 h, con los documentos a mano |
| Jue 17 | Dar acceso a la operadora (Cloudflare Access y Equipo) y activar los avisos en su teléfono | Franco con la operadora | 20 min |
| Vie 18 | Crear al repartidor en Equipo, instalar su app y hacer la prueba de ubicación de 10 minutos | Franco con el repartidor | 30 min |
| Vie 18 | Cargar los precios especiales y marcar los minimarkets en sus fichas. Sin eso se les cobra de más | Franco y la operadora | 30 min |
| Sáb 19 | **Ensayo con gente:** la operadora anota 5 pedidos ficticios, publica la ruta y el repartidor los marca desde su casa | Los tres | 40 min |

## Semana 2: del 21 al 24 de diciembre (en paralelo)

| Cuándo | Qué | Quién |
|---|---|---|
| Lun 21, antes de empezar | Borrar los datos de prueba: `npm run limpiar-pruebas` muestra qué se borra y los pasos | Franco con Claude |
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

El modo copiloto, las promociones, los roles distintos en el panel, el mapa dentro de la app del repartidor y cargar el historial del Excel. Ninguno impide trabajar, y cada uno se decide mejor después de unas semanas de uso.

## Mensajes listos para copiar

**Para el dueño:**

> Hola! El sistema ya está listo para probarlo con el reparto real. Para partir la próxima semana necesito de ti:
> 1. Enviar juntos la verificación de la empresa en Meta. Se necesita un documento de la empresa vigente (e-RUT, patente o escritura). Demora hasta 14 días hábiles, por eso conviene hacerlo mañana.
> 2. Los teléfonos de los dos clientes con precio especial y la lista de los minimarkets.
> 3. La carga inicial del bidón de 10 L, ¿es $4.000 o $4.500?
> 4. La web dice 18 comunas y nosotros usamos 12. ¿Cuáles valen?
> 5. ¿Usas listas de difusión en el WhatsApp de Brunen? Al conectar el bot dejan de funcionar.

**Para la operadora:**

> Hola! La próxima semana queremos probar el sistema nuevo con el reparto real, sin dejar lo de siempre por si algo falla. Necesito:
> 1. Tu correo, para darte acceso, y 20 minutos para mostrártelo y activar los avisos en tu teléfono.
> 2. Qué empresas tienen pedido fijo, qué reciben y cada cuántos días.
> 3. El sábado, 40 minutos para ensayarlo con pedidos inventados.
