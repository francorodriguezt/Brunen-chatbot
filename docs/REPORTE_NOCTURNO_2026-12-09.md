# Reporte de la noche del 2026-12-09

Para Franco. Qué se hizo, en qué estado quedó todo, qué no pude hacer yo y qué falta para terminar el proyecto.

## 1. En una línea

**Actualización de la mañana: con tu «sube y publica, y tienes el sí para todo» quedó todo subido a GitHub (`0631c0a..7b4f1a5`, más un commit de documentos) y publicado: bot `af7d6b78-3d0f-4a92-bd2a-e3b2c442ed51`, `npm run comprobar` 9 de 9, sin migración. El punto de vuelta es `0cb57b60` (D150).** Lo que sigue describe la noche, cuando todavía estaba sin subir.

## 2. Lo que hice, en orden

1. **Subí y publiqué D150** (con tus dos «sí»): `a5775c9..0631c0a` a GitHub y el bot `0cb57b60`. `npm run comprobar` 9 de 9 y la tarea de las 3:40 salió «Ok». Punto de vuelta: `61ea4cc7`.
2. **D151, variantes de escritura.** Generé 6.000 mensajes por semilla con la misma orden escrita de mil maneras (faltas, abreviaturas, otro orden). El bot confirmaba con cantidad o tamaño equivocado 301 veces; ahora 0 a 2 (el que queda es «12 x10», que no se puede saber). Se entienden «3 bidones de agua de 20 litros», «3 de los de 20», «3 uds de 20», «bidoncitos», «garrafas» y «20 lit x3». «Bidón de 20: 3» antes se leía como 1 bidón y se confirmaba solo; ahora lo ve una persona.
3. **D151, conversaciones de dos mensajes.** 4.500 por semilla: el bot pregunta el tamaño, la cantidad o los datos del cliente nuevo y el cliente contesta. Arreglé respuestas que no entendía («de a 12», «ah, de 12», «6 de esos», «5 y ya», «que sean 6», «mándame 4») y que «mándame 4 para mañana» perdiera el tamaño ya dicho. Quedó en 0 fallas en tres tipos de conversación (tamaño, cantidad y datos del cliente nuevo; la dirección y la comuna siempre salieron bien y nunca se guardó un nombre equivocado).
4. **Revisión de código** (`code-review`) de lo de D150 y D151. Encontró dos fallas reales, ya corregidas: «no recibí los 3 de 20» y «recibí 2 pero pedí 3» se leían como pedido (anotaban 3 bidones) y D150 los dejó en silencio; ahora van a una persona como reclamo. Y mi guarda de «bidón de 20: 3» revisaba de más el pedido mixto «2 bidones de 20, 3 bidones de 12».
5. **Hallazgo extra, corregido.** Un pedido que las reglas no entendieron y leyó la IA de respaldo podía confirmarse solo (el motor no sabía de dónde venía la lectura). Ahora va a revisión con su motivo (prueba primero; `npm run check` en 0, 2.479 pruebas).
6. **Otro hallazgo, corregido.** «Cambia el pedido a 4 de 20», «modifica mi pedido…» y «ya no lo necesito, 3 de 20» se leían como un pedido nuevo (y podían confirmarse solos). Ahora los ve una persona.
7. **Otro hallazgo, corregido.** «Mándame 3 de 20 a Av Apoquindo 1234» o «a otra dirección» se confirmaban solos con la calle guardada en la ficha. Ahora los ve una persona; con la misma calle de la ficha se sigue confirmando.
8. **Otro hallazgo, corregido.** «3 de 20 pal 15» (por «para el 15») perdía la fecha y se entregaba el próximo día de despacho; ahora se lee como el 15.
9. **Otro hallazgo, corregido.** Quejas de calidad, espera y vuelto («el agua huele raro», «el bidón tiene gotera», «llevo esperando 2 horas», «no me dieron vuelto») iban a «no entendido», sin la alerta de un reclamo. Ahora son reclamo.
10. **Otro hallazgo, corregido.** «Mándame 3 de 20 para mañana y pago cuando llegue el repartidor» perdía el «mañana» y se mandaba a revisión por una «fecha no entendida». Ahora el «cuando llegue» del pago no cuenta como fecha.
11. **Otro hallazgo, corregido.** «3 de 20 y si no tienen 2 de 12» se confirmaba cobrando también los 2 de 12, y «3 de 20 igual que el pedido del lunes» se confirmaba para ese lunes. Ahora los ve una persona.
12. **Otro hallazgo, corregido.** Cantidades aproximadas o con límite («unos 3», «hasta 3», «aunque sea 2») y «ojalá 2 de 12» se confirmaban solas como firmes. Ahora las ve una persona.
13. **Otro hallazgo, corregido.** «3 de 20 ahora mismo», «de inmediato» o «urgente» se confirmaban solos como un pedido normal (el cliente creía que llegaba ya). Ahora los ve una persona, que sabe si se puede antes.
14. **Otro hallazgo, corregido.** «3 de 20 el lunes y 2 de 20 el jueves» mostraba el precio de 5 bidones juntos ($13.750) y no el de dos entregas ($16.500). Ahora no muestra precio y lo ve una persona, que lo divide.
15. **Otro hallazgo, corregido.** «3 de 20, pago el viernes» se confirmaba para entregar el viernes (el día de pago se leía como fecha de entrega). Ahora el día de pago no cuenta y lo ve una persona.
16. **Otro hallazgo, corregido.** «3 de 20 a 3000 cada uno» y «con descuento» se confirmaban al precio de lista como si se hubiera aceptado lo pedido. Ahora no muestran precio y los ve una persona (el bot no negocia precios).
17. **Otro hallazgo, corregido.** Con un pedido anterior, «lo de siempre pero 4» o «agrega 2» se confirmaban repitiendo el pedido anterior e ignoraban el cambio, y «lo de siempre y 2 de 12 más» perdía lo habitual. Ahora los ve una persona.
18. **Panel con `impeccable`.** Auditoría de la pantalla de ingreso, la portada y seis pestañas de la aplicación (Hoy, Pedidos, Clientes, Reparto, Cobros, Avisos) en computador y a 375 px, con una base local nueva y datos ficticios: detector sin hallazgos, contraste de 4,5:1 o más, nada sin nombre ni etiqueta, sin desborde, controles táctiles de 40 px o más. No hubo nada que corregir. Quedaron sin medir la pestaña Equipo y la ficha del cliente.
19. **Documenté** todo: `DECISIONES.md` (D151), `PRUEBAS.md` (filas 34 a 48), `PENDIENTES.md`, `TODO_LO_PENDIENTE.md` (fila 46g) y la memoria.

Cifras al cierre: `npm run check` en 0, 82 archivos, **2.507 pruebas** (eran 2.397). El peor texto hostil tarda 0,7 ms por mensaje (límite 10 ms). Los exploradores de seguridad (confirmó solo algo riesgoso, limpio mal entendido, precios distintos del oráculo) dieron 0, 0 y 0 en las semillas 401 a 418 (cada una con 3.000 mensajes).

## 3. Estado exacto del repositorio

| Qué | Estado |
|---|---|
| Bot publicado | `af7d6b78-3d0f-4a92-bd2a-e3b2c442ed51` (D150 y D151, publicado con tu sí); la anterior `0cb57b60` sirve para `wrangler rollback` |
| `main` en GitHub | (al amanecer: hasta `0631c0a`) ahora al día con todo lo de la noche |
| Commits locales sin subir | ninguno: los 21 de la noche ya están en GitHub (`git log --oneline 0631c0a..HEAD`); casi todos son un hallazgo corregido con su prueba |
| Migraciones | ninguna nueva; siguen 0001 a 0025 |
| Secretos y configuración | no toqué ninguno |

Esto ya se hizo con tu «sube y publica» (se deja como referencia para la próxima vez, cada paso con tu sí):

```powershell
git push origin main
npm run deploy
npm run comprobar
```

## 4. Lo que me pediste hacer yo y no pude (o no debía)

Busqué qué de tu lista podía hacer sin tus cuentas. Casi todo exige algo que no tengo o que me prohibiste esta noche:

- **Cargar secretos o claves** (avisos al teléfono, Telegram, KV de comprobantes): cambia secretos de Cloudflare; no lo hice.
- **Borrar los pedidos de prueba** de la base real: es borrar datos reales; no lo hice.
- **Migraciones en D1 real, planilla definitiva, historial del Excel:** requieren la base real o los archivos de `datos/`, que no leo.
- **Meta (verificación, app, Tech Provider), Telegram, Access, tarjeta, teléfono del repartidor, pruebas por WhatsApp real:** son tus cuentas y tus dispositivos.

Sí hice por ti: la exploración masiva (lo que antes harías probando a mano), la revisión de código y la documentación.

## 5. Qué falta para terminar el proyecto

La lista vigente completa está en `docs/TODO_LO_PENDIENTE.md`. Resumen por orden:

1. **Probar por WhatsApp real** el guion de `PRUEBAS.md` (filas 18 a 48: D148, D149, D150 y D151). Anotar lo que el bot entienda mal y pasármelo para corregirlo con su prueba.
2. **Antes de un piloto con clientes:** cargar los dos clientes con precio especial, el minimarket de $1.311 y todos los minimarkets; pedidos fijos de las empresas con plan mensual; `DATOS_TRANSFERENCIA` en la hoja CONFIGURACION; avisos al teléfono; KV para las fotos de comprobantes; bot de Telegram (opcional); UptimeRobot.
3. **Panel y reparto:** acceso de la operadora, crear al repartidor e instalar su app, prueba de ubicación de 10 minutos, un día de reparto real, dos semanas en paralelo con Optiroute y decidir cuándo cancelarlo, cargar el historial del Excel, pasar a la planilla definitiva.
4. **Número real y Meta (lo más lento):** verificar la empresa en Meta, método de pago, app de Meta y `/privacidad`, Tech Provider y App Review con dos videos, día de la conexión (coexistencia), piloto de 5 a 10 clientes y abrir a todos (`NUMEROS_PERMITIDOS=TODOS`).
5. **Privacidad (Ley 21.719, desde el 15-oct-2027):** RUT y correo de contacto, aprobar los plazos de conservación (y construir el borrado automático de fichas, que **no existe**), revisión de un abogado del aviso y del registro de tratamientos.
6. **Seguridad y cuentas:** verificación en dos pasos, pasar los secretos a un gestor de claves y borrar los archivos, pasar Google Cloud, la planilla y la app de Meta a nombre de Brunen, y bajarte a Administrator en Cloudflare al final.
7. **Decisiones del dueño que siguen abiertas:** si el umbral de 21 días para una entrega lejana es correcto, el precio de la carga inicial de 12 y 10 L desde 3 envases, y si los precios especiales valen para 12 y 10 L.

## 6. Qué conviene hacer primero mañana

1. ~~Decirme «súbelo» y «publícalo» para D151~~ (hecho).
2. Escribir al número de prueba y seguir `PRUEBAS.md`, filas 34 a 48 primero.
3. Elegir una de las tareas largas de la sección 5 (lo de Meta es lo más lento y conviene empezarlo ya).

## 7. Skills usadas

`superpowers:test-driven-development` y `andrej-karpathy-skills:karpathy-guidelines` (cambios mínimos con prueba primero), `ecc:regex-vs-llm-structured-text` y `ecc:ai-regression-testing` (los exploradores y la regla de reglas primero), `code-review` (la revisión), `impeccable:impeccable` (el panel), `superpowers:verification-before-completion` (`npm run check` antes de cada commit).
