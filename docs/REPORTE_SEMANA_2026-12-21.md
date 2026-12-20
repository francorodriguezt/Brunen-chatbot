# Reporte de la semana del lanzamiento (21 al 27 de diciembre de 2026)

Una entrada por día, como pide [SUPER_PROMPT.md](SUPER_PROMPT.md). Lo más nuevo, arriba.

## Domingo 20 (víspera)

**Hecho**
- El **super prompt** de la semana: [SUPER_PROMPT.md](SUPER_PROMPT.md).
- **El panel como tablero (D172)**, con Impeccable y las maquetas V07 y V08: barra lateral azul en el computador; barra azul arriba y pestañas abajo con íconos en el teléfono; en Hoy, cuatro cifras que se tocan, la lista de tareas y dos gráficos; la pestaña Cobros pasa a ser **Finanzas**, con un resumen del período (vendido, cobrado, verificado, falta cobrar, deuda de clientes, desgloses, caja, clientes, bot) y la descarga en Excel. Capturas en `docs/img/tablero/`.
- **"¿Cuánto es?" (D174):** un cliente conocido con pedido recibe su total en vez de la tabla de precios.
- `PRODUCT.md` y `DESIGN.md` (lo que Impeccable necesita para seguir diseñando igual).

**Publicado:** administración `33dc0218` y pública `c8c0d435`; después, el bot `44da5262` (antes `5feee08f`) con D173 y luego `452ed8ca` con D174: un mensaje que WhatsApp entrega sin contenido recibe "¿Nos lo escribes de nuevo?" y lo que ve una persona dice el horario de noche (para volver atrás: `4b5f8675` y `cb303c1d`, con `npx wrangler rollback <versión> -c wrangler.panel.toml --env admin` o `--env=""`). Sin migración. El bot no cambió. `npm run check`: 2.729 pruebas. `npm run comprobar`: 9 de 9.

**Versiones al cerrar el día:** administración `e5e90607`, pública `4adc3704` (con la barra azul en la app del repartidor), bot `452ed8ca`.

**Falló y se arregló**
- **Una regresión mía, publicada unos 30 minutos:** la clase `.cifras` del tablero también pintaba en grilla las cifras chicas de Reparto, del mapa y de las estadísticas. Se renombró a `.tablero-cifras` y se volvió a publicar (administración `afe5c5ba`, pública `80444740`). Domingo en la noche: nadie usaba el panel.
- En la pantalla de ingreso del repartidor, el botón «Ir a la administración» tenía el texto pegado a la izquierda en pantallas táctiles: corregido en la misma publicación.
- Las finanzas del año leían 55.640 filas por apertura (con 6.879 pedidos inventados): se juntaron las consultas en una pasada y bajó a 15.879. El mes, de 18.008 a 5.314.
- En el panel local, un minuto con un `import` faltante dio un error 500; se arregló antes de publicar.

**Sin comprobar**
- El tablero en un iPhone y un Android reales (solo en el navegador con tamaño de teléfono).
- Con datos reales: la base real tiene 32 pedidos de prueba.

**Para mañana, de Franco:** limpiar los datos de prueba y cargar el Excel (bloque A1 del super prompt); dar acceso a la operadora; abrir el panel en el teléfono y contarme qué no se entiende.
