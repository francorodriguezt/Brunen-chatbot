# Auditoría completa (21 de diciembre de 2026)

La pidió Franco: revisar todo el proyecto, buscar qué falta y qué se puede mejorar, y dejarlo cerca de poder venderse a otras plantas de agua. Se actualiza a medida que avanza. Decisiones desde la D194.

## Hallazgos

| # | Qué | Gravedad | Estado |
|---|---|---|---|
| 1 | Un mensaje con un `*` y miles de espacios hacía trabajar al bot 508 ms (el plan gratis da 10): Cloudflare lo habría cortado sin responder. Venía de una regla de D181 y lo marcó el analizador de GitHub | Alta | ✅ Corregido (menos de 2 ms), con cinco textos hostiles nuevos en las pruebas |
| 2 | La hoja de revisión del historial se comprobaba y se escribía en dos pasos: en teoría podía pisar una con marcas | Baja | ✅ Se crea en un solo paso |

## Qué se revisó
- GitHub: 0 secretos expuestos, 0 dependencias con fallas conocidas, checks en verde.
- Seguridad del código: ninguna pantalla arma HTML con texto de un cliente, las consultas a la base llevan sus datos como parámetros, las 18 rutas que escriben comprueban su origen, el ingreso se bloquea al quinto intento y los registros nunca muestran un teléfono completo.

## Plan de la auditoría (en orden)
1. ✅ Alertas de GitHub, secretos, dependencias y patrones de seguridad.
2. Recorrer el panel sección por sección (Hoy, Pedidos, Clientes, Reparto, Finanzas, Avisos, Bot, Equipo) y la app del repartidor, en computador y a 390 px, con la base ficticia `panel-carga`: textos cortados, contraste, pasos de más, estados vacíos y de error.
3. Buscar en internet: cambios de Meta y Cloudflare que nos afecten, y qué ofrecen los sistemas de reparto de agua que se venden hoy.
4. Bot: otra ronda de charlas largas (`.wrangler/medir/charlas.mjs`), con mayoristas, empresas y clientes nuevos.
5. **Para venderlo:** juntar en un solo archivo (`src/negocio.ts`) lo que cambia de un negocio a otro (nombre, web, comunas con su centro, plantas, capacidad del furgón, horarios, corte, precios, carga inicial) y que las pantallas tomen el nombre de ahí. Hoy está repartido en 38 archivos. Sin cambiar cómo funciona Brunen: las pruebas actuales tienen que pasar igual. Con una guía para instalarlo en otra empresa.
6. Documentos: hay 47 en `docs/`; marcar o juntar los que ya son historia.
7. Publicar solo con `bash .wrangler/publicar.sh "mensaje" bot admin publica`, que se detiene si algo falla.

## Para que decida Franco
- Unir los pull requests 29 y 30 (actualizaciones de librerías, con sus pruebas en verde): el control automático no me dejó hacerlo.

## Avance (21 de diciembre, 16:35)
- ✅ Recorrido el panel completo (en computador y a 390 px) y la app del repartidor: lo encontrado y corregido está en D195 y D196.
- ✅ Internet: ni Meta ni Cloudflare cambiaron algo que nos afecte (D194).
- **Contra lo que se vende hoy** (comparación de Shipday, actualizada en noviembre de 2026: https://www.shipday.com/post/8-best-delivery-software-for-water-delivery-in-2026-ranked-for-independent-water-delivery-operators):

| Función | Los demás | Brunen |
|---|---|---|
| Pedidos por WhatsApp que se anotan solos | Casi ninguno | ✅ |
| Rutas, recargas del furgón y horario del cliente | Sí, desde unos US$35 por repartidor al mes | ✅ |
| Pedidos fijos | Sí | ✅ |
| Control de envases | Solo los hechos para agua | ✅ |
| Seguimiento para el cliente | Sí | ✅ (enlace sin instalar nada) |
| **Foto como prueba de entrega** | **Los 8** | ✅ desde el 21 de diciembre (D199) |
| Pago en línea y factura automática | Los hechos para agua | ❌ tiene costo o trámite: decide el dueño |
| Que el cliente pause o mueva su pedido fijo solo | Los hechos para agua | ❌ hoy lo pide por WhatsApp |

## Lo que sigue
1. ✅ `src/negocio.ts`: hecho (D197), con la guía `docs/OTRA_EMPRESA.md`. Falta que las pantallas del panel también tomen el nombre de ahí.
2. ✅ Foto opcional al entregar, que funciona también sin señal y se borra sola (D199).
3. ✅ Otra ronda de charlas largas con el bot: 31 pruebas nuevas (D198).

## Ronda de 30 charlas nuevas (16:55)
Se simulan con `node .wrangler/medir/charlas.mjs .wrangler/medir/charlas-4.json` (base inventada). Lo que hay que corregir, primero lo más grave:

1. "Cancela" y después "ya perdona, sí los quiero": el bot contesta que gestiona la cancelación. Tiene que entender que se arrepintió.
2. "2 para mañana pero después de las 3 porque trabajo": no anota el pedido.
3. "¿Van a repartir el 24?", "¿trabajan el 25?": no contesta, y es la pregunta de esta semana.
4. "¿Cuánto vale el primero si no tengo envase?": muestra la tabla de recargas, que no es lo que va a pagar.
5. "El agua tiene gusto raro", "no tocaron el timbre": son reclamos y quedan como "no entendido".
6. "¿Para hoy se puede?" justo después de pedir: vuelve a preguntar cuántos bidones.
7. "Me llamo Pedro" después de dar la dirección: no lo anota.
8. "Una docena de 20": no entiende la cantidad.
9. "Borren mi número": pide borrar sus datos y el aviso no lo dice.
10. "Quiero 3 todos los miércoles": es un pedido fijo y el aviso no lo dice.
11. "Feliz Navidad": contesta "una persona te responderá" y deja un aviso.

Causas ya ubicadas: "2 para mañana" solo se entiende si el mensaje no dice nada más (sumarle la hora o un "porque" lo rompe); "¿trabajan el 25?" contesta con la entrega más cercana sin decir que ese día es feriado; y después de "cancela" cualquier texto se toma como el motivo.

## Cierre del día (21 de diciembre, 18:45)
Publicado y comprobado en producción (`npm run comprobar`: 9 de 9):

| Qué | Decisión |
|---|---|
| Un mensaje armado a propósito ya no atasca al bot | D194 |
| Panel: botón Equipo visible, "Completar" antes de confirmar sin dirección, Finanzas más corta | D195 |
| App del repartidor: cada entrega lista en una línea | D196 |
| Los datos del negocio en un solo archivo, y la guía para instalarlo en otra empresa | D197 |
| 11 fallas del bot que mostraron las charlas, con 31 pruebas nuevas | D198 |
| Foto opcional al entregar | D199 |

**Probado en el bot real por WhatsApp:** "¿van a repartir el 24?" → sí; "¿trabajan el 25?" y "¿en Navidad reparten?" → "El viernes 25 de diciembre es feriado", y ofrece el sábado 26.

**Lo que queda para una persona:**
- Unir los pull requests 29 y 30 (actualizaciones de librerías).
- Probar la foto con la cámara del teléfono del repartidor.
- Si el 24 o el 31 no se va a repartir, o se reparte menos horas, marcarlo en Reparto ▸ Días sin reparto: el bot dice lo que diga el panel.
- Decidir si el repositorio pasa a privado o lleva una licencia antes de venderlo (`docs/OTRA_EMPRESA.md`).
