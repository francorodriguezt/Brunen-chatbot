# Respaldo de la base (D66, D118, D120)

Los pedidos, los clientes y los cobros viven en la base D1 de Cloudflare. Para no depender solo de ella hay varias copias,
de la más automática a la más manual.

| Copia | Qué guarda | Cada cuánto | Dónde |
|---|---|---|---|
| Google Sheets, hoja `RESPALDO_PEDIDOS` | Cada pedido nuevo o que cambió, con todos sus datos | Cada 30 minutos | La planilla de Brunen |
| Google Sheets, hoja `RESPALDO_CLIENTES` | Las fichas: nombre, teléfonos, dirección vigente, notas y condiciones (precio especial, vacíos que debe, bloqueo, crédito) | Cada noche, desde las 3:00 | La planilla de Brunen |
| Google Sheets, hojas `RESPALDO_PAGOS` y `RESPALDO_RENDICIONES` | Cada pago anotado y cada rendición del día | Cada noche, después de las fichas | La planilla de Brunen |
| Excel desde el panel | Todos los pedidos, en su estado actual | Cuando alguien lo descarga | El computador de quien lo baja |
| Time Travel de Cloudflare | La base completa, minuto a minuto | Siempre | Cloudflare, 7 días hacia atrás |

## Cómo leer `RESPALDO_PEDIDOS`
- Es un registro: nunca se borra ni se reescribe una fila. Cada vez que un pedido cambia (se confirma, se entrega, se
  edita) se agrega una fila nueva al final con su estado de ese momento.
- **El estado vigente de un pedido es su última fila.** Para ver un pedido, filtra la columna `ID_Pedido`.
- Las columnas del final (`Lineas_JSON`, `…_Unix`, `Cliente_Id`) son para reconstruir la base: no hace falta mirarlas.
- No borres filas ni cambies el nombre de la hoja o de las columnas: el respaldo sigue escribiendo ahí.
- Se escribe "tal cual": un nombre que empieza con "=" queda como texto, no como fórmula.

## Las copias de cada noche (fichas, pagos y rendiciones)
- Se hacen **por tandas** de 400 registros, una cada 5 minutos entre las 3:00 y las 9:00, para no pasarse de la CPU del
  plan gratis (D120). Con pocos datos terminan en 15 minutos; con 20.000 pagos, antes de las 7:30.
- Mientras se están haciendo (o si una se cortó), la hoja tiene arriba lo de esta noche y abajo lo de la anterior, y
  puede haber alguna fila repetida. Se puede restaurar igual: las repetidas se ignoran.

## Si algo falla
- Si el respaldo de pedidos no se actualiza en un día y hay pedidos esperando, o si una copia nocturna lleva más de un
  día sin completarse, la revisión de las 7:30 deja un aviso urgente (panel y Telegram). Los datos siguen a salvo en la
  base; el respaldo retoma solo desde donde quedó.
- En el panel, pestaña **Equipo > Respaldo**, se ve la última copia completa de cada hoja y el último error.

## Cómo restaurar
Solo si la base se perdió o se dañó. Antes, si la base sigue viva, prueba con Time Travel (vuelve la base a un minuto
anterior): `npx wrangler d1 time-travel restore brunen-chatbot --timestamp=…`.

Hazlo **antes de volver a encender el bot**: si el bot ya creó fichas nuevas, las antiguas con el mismo teléfono no se
escriben encima y sus condiciones hay que ponerlas a mano.

1. Descarga el respaldo:
   - de la planilla: cada hoja `RESPALDO_…`, *Archivo > Descargar > Valores separados por comas (.csv)*; o
   - solo los pedidos, del panel: *Equipo > Descargar todos los pedidos (Excel)*.
   Usa los archivos **tal como se descargaron**: si los abres en Excel y los vuelves a guardar, Excel cambia las fechas y
   los números largos, y esas filas se descartan. Para mirarlos, abre una copia.
2. Arma el SQL. Imprime solo totales, sin datos de clientes:

   ```bash
   npm run restaurar-respaldo -- "clientes.csv" "pedidos.csv" "pagos.csv" "rendiciones.csv"
   ```

3. Revisa los totales. Antes de tocar la base real, anota un punto de restauración:

   ```bash
   npx.cmd wrangler d1 time-travel info brunen-chatbot
   ```

4. Aplica los SQL **en este orden** (el comando lo repite al terminar): fichas, pedidos, pagos, rendiciones.

   ```bash
   npx.cmd wrangler d1 execute brunen-chatbot --remote --file "ruta/restaurar-clientes.sql"
   npx.cmd wrangler d1 execute brunen-chatbot --remote --file "ruta/restaurar-pedidos.sql"
   npx.cmd wrangler d1 execute brunen-chatbot --remote --file "ruta/restaurar-pagos.sql"
   npx.cmd wrangler d1 execute brunen-chatbot --remote --file "ruta/restaurar-rendiciones.sql"
   ```

Lo que en la base está más nuevo que en el respaldo no se toca, y aplicarlo dos veces no duplica nada. Los archivos
`restaurar-….sql` y los `.csv` tienen datos de clientes: bórralos después y nunca los subas al repositorio.

## Qué no se respalda
- Las cuentas del panel y sus claves: por seguridad. Si se pierden, el administrador entra de nuevo con Cloudflare
  Access y crea las cuentas.
- Los avisos y el historial de cambios de cada pedido: sirven para el día a día, no para reconstruir.
- Los puntos del mapa: se vuelven a aprender con el GPS del repartidor o con un pin.
- **Los pedidos fijos y los días sin reparto:** hay que volver a anotarlos en el panel.
- Las direcciones anteriores de cada ficha (la copia lleva la vigente; las demás quedan escritas en sus pedidos).
