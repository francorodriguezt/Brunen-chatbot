# Próxima sesión (escrito el 2026-12-01, después de publicar)

**Actualización (2026-12-21, 23:30):** publicado hasta D206 (bot `842f9613`, administración `0f8ac005`, pública `6dce3f24`; migración `0034`). **Empezar por** el comienzo de [TODO_LO_PENDIENTE.md](TODO_LO_PENDIENTE.md) y [REEMPLAZAR_OPTIROUTE.md](REEMPLAZAR_OPTIROUTE.md): el siguiente paso es un día de reparto real en paralelo con Optiroute.

**Antes (2026-12-20, 20:45):** publicado D172 a D174: el panel como tablero, el mensaje sin contenido y "¿cuánto es?" (administración `e5e90607`, pública `4adc3704`, bot `452ed8ca`; antes de esa noche `4b5f8675`, `cb303c1d` y `5feee08f`; sin migración). **Empezar por** [SUPER_PROMPT.md](SUPER_PROMPT.md) y [REPORTE_SEMANA_2026-12-21.md](REPORTE_SEMANA_2026-12-21.md). Siguiente decisión libre: D175; siguiente migración: 0032.

**Antes (2026-12-17, 00:30):** publicado hasta D171, con las migraciones 0030 y 0031 (bot `5feee08f`, administración `4b5f8675`, pública `cb303c1d`; `npm run comprobar` 9 de 9; punto de restauración previo `0000297a-00000000-00005144-47274e5ed163f69e58962f01d5c4465e`). **Empezar por** [PLAN_DICIEMBRE.md](PLAN_DICIEMBRE.md) y [NUMERO_NUEVO.md](NUMERO_NUEVO.md): el dueño tiene que elegir el número del bot. Siguiente decisión libre: D172; siguiente migración: 0032.

**Antes (2026-12-16, 02:30):** publicado hasta D166 (bot `8fb19b19`, administración `648e2bd2`, pública `3b58ae9f`).

**Antes (2026-12-16, 01:40):** publicado todo hasta D163, con las migraciones 0027 a 0029 (bot `5de6c756`, administración `f319775a`, pública `8a0a8677`). **Empezar por** [REPORTE_2026-12-16.md](REPORTE_2026-12-16.md). Lo de abajo son estados anteriores.

**Actualización (2026-12-10, madrugada):** publicado todo hasta D156 (bot `04a9ba44`, administración `c306aab0`, pública `4c94341c`; `npm run comprobar` 9 de 9). **Empezar por** [REPORTE_2026-12-09_AVISOS.md](REPORTE_2026-12-09_AVISOS.md): qué falta que hagas tú (activar y probar los avisos, probar el bot por WhatsApp, iniciar la verificación en Meta) y qué quedó para revisar (que GitHub corra solo el monitoreo). Lo de abajo son estados anteriores.

**Actualización (2026-12-08, tarde):** el pulido del bot de la noche (D148, con D146) se subió a GitHub (25 commits, `11075b4..77b90ea`) y el bot se **publicó**: versión `85e644ef` (la anterior, `51fe6f72`, es el punto de vuelta con `wrangler rollback`); sin migración; `npm run comprobar` 9 de 9. La administración (`2c766a5e`) y la pública (`e6ce56e6`) no cambiaron. Sigue: **probar por WhatsApp real** las filas 18 a 26 de [PRUEBAS.md](PRUEBAS.md) y tus decisiones del ítem 46e de TODO_LO_PENDIENTE. Informe de la noche: [REPORTE_NOCTURNO_2026-12-08.md](REPORTE_NOCTURNO_2026-12-08.md).

**Actualización (2026-12-07, tarde):** la auditoría integral (D145, [ESTADO_AUDITORIA_Y_MEJORAS.md](ESTADO_AUDITORIA_Y_MEJORAS.md)) se subió a GitHub (`66634b8`, CI en verde) y se **publicó todo**: migración `0025` en la base real (un índice de avisos por teléfono), administración `2c766a5e`, pública `e6ce56e6` y bot `3223cca1`; `npm run comprobar` 9 de 9. Punto de restauración anterior a la migración: `00001e5b-00000000-0000513a-af26da2313c98f2c0fc68b5e68e220b0`. Los PR 25 y 26 quedaron unidos. Sigue: **probar por WhatsApp** y tus decisiones del ítem 46e.

**Actualización (2026-12-04, tarde):** el bot se publicó con el PR 24 (P16, D143) y las 4 fallas graves corregidas (C18, D128): versión `f34060f1`. Sigue: **probar por WhatsApp** y tus decisiones del ítem 46e de TODO_LO_PENDIENTE. El reparto entre este computador y el Proyecto está en [DIVISION_TRABAJO.md](DIVISION_TRABAJO.md).

**Actualización (noche):** el bot se publicó de nuevo con D126 (confirma solo lo seguro, emojis, pago y cancelación) y D127 (revisión del flujo con mensajes de clientes): versión `c07a66a8`, sin migración, `comprobar` 9 de 9. Lo siguiente es **probarlo por WhatsApp**.

Estado anterior: **publicado todo hasta D141** con las migraciones 0001 a 0024 (bot `f15547b5`, administración `e1ac05a4`, pública `6e73e21e`; `npm run comprobar` 9 de 9; `/privacidad` y `/conectar` apagadas). La base real está vacía. Sin pull requests abiertos.

Para volver atrás: punto de restauración `000016f2-00000000-00005134-138795043ed8916f8f182d823e52a244`; versiones anteriores: bot `695a904c`, administración `7f5451fd`, pública `b4736546`.

El detalle: [TODO_LO_PENDIENTE.md](TODO_LO_PENDIENTE.md) (lista completa), [DIVISION_TRABAJO.md](DIVISION_TRABAJO.md) (mensajes para el Proyecto) y [PRUEBAS.md](PRUEBAS.md).

**La carpeta con todos los documentos** está en `Documentos\Brunen-paquete`. Para ponerla al día después de cada avance: doble clic en `Actualizar paquete.bat` (o `npm run paquete`).

## 1. Primero

1. [x] El **mensaje 1** al Proyecto está hecho: entregó el PR 23 (documentos, D142) y quedó unido. Falta decidir sus 5 puntos (TODO_LO_PENDIENTE, ítem 46c).
2. [ ] Agregar la fila `DATOS_TRANSFERENCIA` en la hoja CONFIGURACION real (la escribe una persona).
3. [ ] Probar por WhatsApp con el guion de [PRUEBAS.md](PRUEBAS.md) y anotar lo que el bot entienda mal.
4. [ ] Ver en la planilla las copias nocturnas (`RESPALDO_PAGOS`, `RESPALDO_RENDICIONES`, `RESPALDO_PEDIDOS_FIJOS`, `RESPALDO_DIAS_SIN_REPARTO`) y que **Equipo > Respaldo** las muestre. Con la base vacía, solo el encabezado es normal.
5. [ ] Mirar en la analítica la CPU del bot (límite 10 ms), también entre las 3:00 y las 4:00.
6. [ ] Contestar las 7 preguntas de los chats y pegar el **mensaje 2** en el Proyecto.
7. [ ] Contar qué comentó el dueño sobre el panel y la guía.

## 2. Después

- Panel y reparto: acceso de la operadora, crear al repartidor, prueba de ubicación y un día de prueba en paralelo con Optiroute (TODO_LO_PENDIENTE, sección 3).
- Meta, que es lo más lento: verificación de la empresa, método de pago y datos en brunen.cl (sección 4).
- Antes del piloto: cargar los precios especiales y los minimarkets (sección 2).
- Con permiso: avisos al teléfono y foto de los comprobantes.
