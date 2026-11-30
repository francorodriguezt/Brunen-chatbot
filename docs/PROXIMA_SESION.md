# Próxima sesión (escrito el 2026-11-27)

Estado: **publicado D107 a D115 y D117** (migraciones 0019 a 0022; `npm run comprobar` 9 de 9; 1.782 pruebas en verde). La base real está vacía y hay una cuenta de administrador. El detalle sigue en [PASOS_FRANCO.md](PASOS_FRANCO.md), [PREGUNTAS_ABIERTAS.md](PREGUNTAS_ABIERTAS.md) y [LO_QUE_FALTA.md](LO_QUE_FALTA.md).

## 1. Primero

1. [ ] Agregar la fila `DATOS_TRANSFERENCIA` en la hoja CONFIGURACION real (la escribe una persona).
2. [x] (Hecho el 2026-11-29.) Revisar y unir el [PR 9, Tech Provider](https://github.com/francorodriguezt/Brunen-chatbot/pull/9): agrega páginas públicas y toca la conexión del número.
3. [ ] Avisos al teléfono: `npm run generar-vapid`, cargar las claves y probar en el iPhone.
4. [ ] Entrar al panel publicado y mirar las pestañas Cobros, Avisos y Equipo (aquí solo se probó en la copia local).

## 2. Panel y reparto (Franco)

- [ ] Enviar al dueño la [guía](instructivo/Guia_panel_Brunen.pdf) (ya está publicado lo que describe; no está en el repositorio). Entra con el correo de Brunen y crea su cuenta.
- [ ] Sumar el correo de la operadora al acceso (Zero Trust → Access controls → Policies) y que cree su cuenta.
- [ ] Crear al repartidor en **Equipo** e instalar la app en su Android (batería de Chrome sin restricciones).
- [ ] Prueba de ubicación de 10 minutos y mandar la captura.
- [ ] Un día de prueba en paralelo con Optiroute.

## 3. Meta

- [ ] Verificación de la empresa: pasos en [VERIFICACION_META.md](VERIFICACION_META.md). Falta saber si el Centro de seguridad dice "Iniciar verificación" o "No apta".
- [ ] En brunen.cl: agregar razón social, dirección y política de privacidad.
- [ ] Método de pago en Meta.

## 4. Detalles vistos y sin arreglar

- La app del repartidor escribe "16 de 20 L y 1 de 12 L y 1 de 10 L" (sobra una "y").
- Sin revisar: modo oscuro, lector de pantalla y el panel con miles de registros.

## 5. Otras cosas

- [ ] **Telegram no está cargado** en el bot publicado: los avisos urgentes quedan solo en el panel y la foto de un comprobante no se ve ahí. Las notificaciones en el iPhone ya están construidas; falta configurarlas (punto 1.3).
- [ ] Comparar Workers AI con Groq: `npm run comparar-ia` (D114).
- [ ] Pasar los secretos a un gestor de claves y borrar los archivos.
- [ ] Cuenta gratis de UptimeRobot que revise `/salud`.
- [ ] Cargar el historial del Excel cuando prueben o cerca del lanzamiento.
- [ ] Opcional: pedir a GitHub Support que borre los commits antiguos (todavía se ven desde el PR 1).

## 6. Para preguntar al dueño (Franco decide cuáles)

1. El formulario de brunen.cl lista **18 comunas** y el bot usa 12 (sobran La Granja, San Miguel, La Cisterna, La Florida, Independencia y Conchalí). ¿Cuáles valen?
2. La portada dice envío **"de 24 a 48 hrs"** y el bot promete el mismo día hasta las 9:00. ¿Cuál se corrige?
3. Precios que faltan: carga inicial de 10 L, de 12 y 10 L desde 3 envases, especiales de 12 y 10 L, y si la mayorista es por envase (preguntas 13 a 16).
4. Aprobar el aviso de privacidad y sus plazos, y dar el RUT y el correo de contacto (pregunta 20).
5. Aprobar los textos nuevos del bot (pregunta 45 y el recordatorio de vacíos de D110).
6. ¿El teléfono del repartidor es de la empresa o personal? (pregunta 31).
