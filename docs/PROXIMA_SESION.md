# Próxima sesión (escrito el 2026-12-01)

Estado: **publicado todo hasta D120** el 2026-11-30 a las 17:43 (bot `695a904c`, administración `7f5451fd`, pública `b4736546`; `npm run comprobar` 9 de 9; `/privacidad` y `/conectar` apagadas). Punto de restauración de esa publicación: `0000168f-00000000-00005133-accfb0a2b72776e463ee58ad8d2920e0`. La base real está vacía.

En `main`, **sin publicar**: D121 a D125 y D130 a D141. Sin pull requests abiertos ni avisos de seguridad.

El detalle: [TODO_LO_PENDIENTE.md](TODO_LO_PENDIENTE.md), [DIVISION_TRABAJO.md](DIVISION_TRABAJO.md) y, para probar, [PRUEBAS.md](PRUEBAS.md).

## 1. Primero

1. [ ] **Publicar** (con permiso): anotar el punto de restauración, aplicar las migraciones `0023` y `0024`, publicar administración, pública y bot, y `npm run comprobar`.
2. [ ] Desde el 2026-12-01: ver en la planilla `RESPALDO_PAGOS` y `RESPALDO_RENDICIONES` (y, ya publicado D136, `RESPALDO_PEDIDOS_FIJOS` y `RESPALDO_DIAS_SIN_REPARTO`) y que **Equipo > Respaldo** muestra las copias de la noche (empiezan a las 3:00). Con la base vacía, solo con el encabezado es normal.
3. [ ] Mirar en la analítica la CPU del bot (antes de D120: 8 ms de mediana y 14 en el 10 % peor; el límite gratis es 10), también entre las 3:00 y las 4:00.
4. [ ] Contestar las 7 preguntas de los chats (TODO_LO_PENDIENTE, sección 4) y pegar en el Proyecto el mensaje de [DIVISION_TRABAJO.md](DIVISION_TRABAJO.md).
5. [ ] Agregar la fila `DATOS_TRANSFERENCIA` en la hoja CONFIGURACION real (la escribe una persona).
6. [ ] Probar por WhatsApp con el guion de [PRUEBAS.md](PRUEBAS.md).
7. [ ] Avisos al teléfono: claves, secretos y prueba en el iPhone (con permiso).
8. [ ] Contar qué comentó el dueño sobre el panel y la guía, y mirar el panel publicado (Cobros, Avisos y Equipo).

## 2. Panel y reparto (Franco)

- [ ] Confirmar que el dueño recibió la [guía](instructivo/Guia_panel_Brunen.pdf) (no está en el repositorio), que entró con el correo de Brunen y creó su cuenta.
- [ ] Sumar el correo de la operadora al acceso (Zero Trust → Access controls → Policies) y que cree su cuenta.
- [ ] Crear al repartidor en **Equipo** e instalar la app en su Android (batería de Chrome sin restricciones).
- [ ] Prueba de ubicación de 10 minutos y mandar la captura.
- [ ] Un día de prueba en paralelo con Optiroute.

## 3. Meta

- [ ] Verificación de la empresa: pasos en [VERIFICACION_META.md](VERIFICACION_META.md). Falta saber si el Centro de seguridad dice "Iniciar verificación" o "No apta".
- [ ] En brunen.cl: agregar razón social, dirección y política de privacidad.
- [ ] Método de pago en Meta.
- [ ] El día de la conexión del número: [TECH_PROVIDER.md](TECH_PROVIDER.md). No está probado contra Meta real.

## 4. Otras cosas

- [ ] **Telegram no está cargado** en el bot publicado: los avisos urgentes quedan solo en el panel. Las notificaciones en el iPhone ya están construidas (punto 1.7).
- [ ] Comparar Workers AI con Groq: `npm run comparar-ia` (D114).
- [ ] Pasar los secretos a un gestor de claves y borrar los archivos.
- [ ] Cuenta gratis de UptimeRobot que revise `/salud`.
- [ ] Cargar el historial del Excel cuando prueben o cerca del lanzamiento (después de la `0023`).
- [ ] Opcional: pedir a GitHub Support que borre los commits antiguos (todavía se ven desde el PR 1).

## 5. Para preguntar al dueño (Franco decide cuáles)

1. El formulario de brunen.cl lista **18 comunas** y el bot usa 12 (sobran La Granja, San Miguel, La Cisterna, La Florida, Independencia y Conchalí). ¿Cuáles valen?
2. La portada dice envío **"de 24 a 48 hrs"** y el bot promete el mismo día hasta las 9:00. ¿Cuál se corrige?
3. Precios que faltan: carga inicial de 10 L, de 12 y 10 L desde 3 envases, especiales de 12 y 10 L, y si la mayorista es por envase (preguntas 13 a 16).
4. Aprobar el aviso de privacidad y el registro de tratamientos, dar el RUT y el correo de contacto (pregunta 20). El aviso no promete borrar fichas solo: si quiere plazos, primero hay que construir ese borrado.
5. Aprobar los textos nuevos del bot (pregunta 45 y el recordatorio de vacíos de D110).
6. ¿El teléfono del repartidor es de la empresa o personal? (pregunta 31).
