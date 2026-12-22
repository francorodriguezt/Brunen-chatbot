# Plan B: cómo seguir vendiendo si el bot o el panel se caen

Para el dueño y la operadora (D134). La parte técnica, para quien mantiene el sistema, está en
[INCIDENTES.md](INCIDENTES.md); las fallas que avisa el panel, en [GUIA_PANEL.md](GUIA_PANEL.md#si-algo-falla).

**La regla:** primero que ningún cliente quede sin respuesta y que el reparto salga; después se arregla. El bot ayuda,
pero Brunen vendió 100 % a mano por WhatsApp antes de tenerlo y puede volver a hacerlo por unos días sin perder nada.

## Lo que sigue funcionando aunque todo lo demás falle

- **La app WhatsApp Business del celular.** El número es el mismo para el bot y la app (coexistencia, D46): si el bot
  se cae, los mensajes siguen llegando a la app y se responden desde ahí, como antes.
- **El Excel de pedidos.** Al final de cada día, descarga los pedidos desde el panel (**Equipo ▸ Respaldo ▸ Descargar en
  Excel**) y guárdalo en el computador. Con esa copia se arma el reparto aunque el panel no abra.
- **La planilla de Google.** Tiene una copia de los pedidos (cada 30 minutos) y de las fichas, pagos y rendiciones (cada
  noche): hojas `RESPALDO_PEDIDOS`, `RESPALDO_CLIENTES`, `RESPALDO_PAGOS` y `RESPALDO_RENDICIONES`, más los pedidos
  fijos y los días sin reparto (`RESPALDO_PEDIDOS_FIJOS` y `RESPALDO_DIAS_SIN_REPARTO`).

## Qué hacer, según lo que se cayó

### 1. El bot no responde o responde mal
1. En el panel, abre **Hoy**, toca la fila del bot y después **Pausar el bot**. Deja de contestar desde el mensaje siguiente.
   Si el panel no abre: en la planilla, hoja CONFIGURACION, pon `BOT_ACTIVO` en `NO` (demora hasta 7 minutos).
2. Responde desde la app WhatsApp Business, como antes del bot: toma el pedido, confirma día y precio con la tabla de
   precios de la planilla.
3. Anota cada pedido en el panel con **Nuevo pedido** (si el panel funciona) o en la hoja de emergencia de abajo.
4. Avísale a Franco. Cuando esté arreglado, toca **Volver a encender el bot** (o vuelve `BOT_ACTIVO` a `SI`).

### 2. El panel no abre
1. Revisa tu internet. Si en otro equipo tampoco abre, es el panel.
2. Para el reparto de hoy: usa el Excel que descargaste ayer o la hoja `RESPALDO_PEDIDOS` de la planilla (filtra por
   la fecha de entrega). Arma la lista del repartidor a mano, como antes.
3. Los pedidos nuevos: anótalos en la hoja de emergencia. Cuando el panel vuelva, pásalos con **Nuevo pedido**.
4. Avísale a Franco.

### 3. La app del repartidor no abre o no carga la ruta
1. Mándale la lista por WhatsApp, un mensaje por parada en el orden de la ruta, como se hacía antes. Si el panel abre,
   **Reparto ▸ Copiar mensaje** en cada parada (o **Copiar lista**) los deja listos para pegar.
2. Que anote en papel lo entregado, lo cobrado en efectivo y los vacíos de cada parada. Al volver, se marca en el panel.

### 4. WhatsApp desconectó el número de la API (aviso urgente en el panel)
El bot no recibe ni responde nada, pero la app del celular sí. Atiende todo desde la app y avísale a Franco de
inmediato: hay que volver a conectar el número.

### 5. Se cayó WhatsApp entero (Meta)
No hay nada que hacer de nuestro lado: mira https://metastatus.com. Si dura más de unas horas y hay pedidos para hoy,
llama a los clientes del reparto desde el teléfono.

### 6. Falla del vehículo o del reparto (no del sistema)
En CONFIGURACION pon `ESTADO_SERVICIO` en `reducido` y escribe el aviso en `MENSAJE_EXCEPCION` (por ejemplo, "Hoy las
entregas pueden atrasarse"): el bot lo agrega a sus respuestas. Si un día entero no hay reparto, márcalo en el panel en
**Reparto ▸ Días sin reparto** con el motivo, y el bot deja de ofrecerlo.

## Hoja de emergencia

Si el panel no abre, anota cada pedido nuevo con estas columnas (una fila por pedido), en una hoja nueva de la
planilla o en papel:

| Fecha y hora | Teléfono | Nombre | Dirección y comuna | Bidones (cantidad y tamaño) | Día de entrega | Forma de pago | Notas |
|---|---|---|---|---|---|---|---|

Cuando el panel vuelva, pásalos con **Nuevo pedido** y borra la hoja (tiene datos de clientes).

## Cada cuánto practicarlo

Una vez antes de abrir el bot a todos los clientes y después cada tres meses: apagar el bot cinco minutos un día
tranquilo, atender un mensaje desde la app, anotarlo en el panel y volver a encenderlo. Así nadie tiene que aprenderlo
en medio de una falla.

## A quién avisar
- **Franco:** todo lo del sistema (bot, panel, app del repartidor, planilla).
- **El dueño:** si el bot va a estar apagado más de un día o si hay que avisar a los clientes de una falla del reparto.
