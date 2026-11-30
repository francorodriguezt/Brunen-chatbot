# Próxima sesión (escrito el 2026-11-30)

Estado: **publicado hasta D115 y D117** (bot `634ff28a`, administración `44628b24`, pública `c2ecdb73`). En `main`, **sin publicar**: D116 (conexión del número y aviso de privacidad, con sus páginas apagadas), D118 (el respaldo copia cobros, rendiciones y condiciones de clientes), D119 (menos CPU en la tarea programada) y D120 (las copias nocturnas van por tandas). 1.851 pruebas en verde. Sin migraciones pendientes. La base real está vacía. El detalle sigue en [TODO_LO_PENDIENTE.md](TODO_LO_PENDIENTE.md) y [DIVISION_TRABAJO.md](DIVISION_TRABAJO.md).

## 1. Primero

1. [ ] **Decidir si se publica lo de `main`** (quedó preguntado). Pasos: punto de restauración, `npm run deploy:panel-admin`, `npm run deploy:panel`, `npm run deploy` y `npm run comprobar`.
2. [ ] Unas horas después de publicar: mirar en la analítica que la CPU del bot baje (hoy 8 ms de mediana y 14 en el 10 % peor; el límite gratis es 10; antes de D98 eran unos 4,5 y 8).
3. [ ] Al día siguiente de publicar: ver en la planilla que aparecieron `RESPALDO_PAGOS` y `RESPALDO_RENDICIONES` y que **Equipo > Respaldo** muestra las tres copias de la noche (empiezan a las 3:00). En la analítica, mirar la CPU entre las 3:00 y las 4:00.
4. [ ] Si no se ha hecho, pegar en el Proyecto el mensaje del final de [DIVISION_TRABAJO.md](DIVISION_TRABAJO.md).
5. [ ] Agregar la fila `DATOS_TRANSFERENCIA` en la hoja CONFIGURACION real (la escribe una persona).
6. [ ] Avisos al teléfono: claves, secretos y prueba en el iPhone (con permiso).
7. [ ] Contar qué comentó el dueño sobre el panel y la guía, y mirar el panel publicado (Cobros, Avisos y Equipo).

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

## 4. Detalles vistos y sin arreglar

- La app del repartidor escribe "16 de 20 L y 1 de 12 L y 1 de 10 L" (sobra una "y"); está en la lista del Proyecto.
- Los pedidos fijos y los días sin reparto no tienen copia en la planilla (solo base y Time Travel).
- Sin revisar: modo oscuro, lector de pantalla y el panel con miles de registros.

## 5. Otras cosas

- [ ] **Telegram no está cargado** en el bot publicado: los avisos urgentes quedan solo en el panel y la foto de un comprobante no se ve ahí. Las notificaciones en el iPhone ya están construidas (punto 1.6).
- [ ] Comparar Workers AI con Groq: `npm run comparar-ia` (D114).
- [ ] Pasar los secretos a un gestor de claves y borrar los archivos.
- [ ] Cuenta gratis de UptimeRobot que revise `/salud`.
- [ ] Cargar el historial del Excel cuando prueben o cerca del lanzamiento.
- [ ] Opcional: pedir a GitHub Support que borre los commits antiguos (todavía se ven desde el PR 1).

## 6. Para preguntar al dueño (Franco decide cuáles)

1. El formulario de brunen.cl lista **18 comunas** y el bot usa 12 (sobran La Granja, San Miguel, La Cisterna, La Florida, Independencia y Conchalí). ¿Cuáles valen?
2. La portada dice envío **"de 24 a 48 hrs"** y el bot promete el mismo día hasta las 9:00. ¿Cuál se corrige?
3. Precios que faltan: carga inicial de 10 L, de 12 y 10 L desde 3 envases, especiales de 12 y 10 L, y si la mayorista es por envase (preguntas 13 a 16).
4. Aprobar el aviso de privacidad, dar el RUT y el correo de contacto (pregunta 20). El aviso ya no promete borrar fichas ni comprobantes solos: si quiere plazos, primero hay que construir ese borrado.
5. Aprobar los textos nuevos del bot (pregunta 45 y el recordatorio de vacíos de D110).
6. ¿El teléfono del repartidor es de la empresa o personal? (pregunta 31).
