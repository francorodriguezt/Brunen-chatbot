# Todo lo pendiente para dejar el proyecto al 100%

Foto al 2026-11-27. Reúne `LO_QUE_FALTA.md`, `PENDIENTES.md`, `PREGUNTAS_ABIERTAS.md` y `PROXIMA_SESION.md`, sin lo ya resuelto. Entre paréntesis, el número de `LO_QUE_FALTA.md` cuando existe.

**Estado:** publicado hasta D115 y D117 (migraciones 0001 a 0022). D116 y D118 unidos a `main` el 2026-11-29, sin publicar. 1.837 pruebas en verde. La base real está vacía. El bot contesta solo a números de prueba.

## 0. Lo último que hizo el Proyecto

- Su última entrega es el [PR 9, Brunen como su propio Tech Provider](https://github.com/francorodriguezt/Brunen-chatbot/pull/9) (D116), del 2026-11-27 a la 01:28 de Chile. No hay ramas ni PR posteriores.
- Con eso **entregó los 8 puntos** del mensaje que se le pegó (PR 2 al 9). Los PR 2 a 8 ya están unidos y publicados.
- El PR 9 pasa sus pruebas, pero **choca con `main`** en `DECISIONES.md` y `PENDIENTES.md` (solo documentos).
- En GitHub no dejó preguntas ni comentarios. Su conversación no se puede leer desde este computador: si preguntó algo en el chat, solo se ve en la pestaña Proyectos.
- Dejó dos cosas por confirmar: una duda sobre vacíos (sección 4, punto 7) y lo que no pudo probar contra Meta (`docs/TECH_PROVIDER.md`, dentro del PR 9).

---

## 1. Se trabaja AQUÍ (este computador)

Necesita Cloudflare, la base real, el navegador o publicar. Cada publicación o cambio real pide tu permiso.

### 1.1 Ahora
- [x] Revisar el PR 9, resolver el choque, correr las pruebas y unirlo (hecho el 2026-11-29).
- [x] Respaldo con cobros, rendiciones y condiciones de clientes (D118).
- [ ] Publicar D116 y D118 (con tu permiso).
- [ ] Bajar el uso de CPU de la tarea programada del bot (pasa de los 10 ms gratis).
- [ ] Comprobar en la planilla real que se crean `RESPALDO_PAGOS` y `RESPALDO_RENDICIONES`.
- [ ] Avisos al teléfono: generar las claves (`npm run generar-vapid`), cargarlas, publicar y probar en un iPhone (86).
- [ ] Revisar contigo el panel publicado (Cobros, Avisos, Equipo): solo se probó en la copia local.
- [ ] Aplicar lo que comente el dueño sobre el panel y actualizar la guía.
- [ ] Comparar Workers AI con Groq (`npm run comparar-ia`); necesita tus claves en `.dev.vars` (66).

### 1.2 Cuando esté lo tuyo o lo del dueño
- [ ] Sumar el correo de la operadora a la política de acceso (16).
- [ ] Publicar `/privacidad` cuando haya aprobación, RUT y correo (4).
- [ ] Activar `/conectar` solo el día de la conexión del número y apagarlo después (1).
- [ ] Pasar a la planilla definitiva: copiarla, `npm run preparar-planilla`, cambiar `GOOGLE_SHEET_ID` (117).
- [ ] Cargar el historial del Excel (21).
- [ ] Borrar los pedidos de prueba que queden antes de abrir (6).
- [ ] Abrir el bot a todos (necesita el cambio de la sección 2.1) y publicar.
- [ ] Medir el CPU otra vez después de bajarlo.
- [ ] Ensayar de nuevo la restauración del respaldo, ahora que hay tablas de cobros.

### 1.3 Orden y cierre
- [ ] Subir al repositorio este archivo, `PROXIMA_SESION.md` y `VERIFICACION_META.md`.
- [ ] Marcar en `PENDIENTES.md` y `PREGUNTAS_ABIERTAS.md` lo ya respondido.
- [x] `GUIA_PANEL.md` incluye lo de D116 a D118.

---

## 2. Lo trabaja el PROYECTO (código y documentos, por pull request)

### 2.1 Necesario antes de abrir a clientes
- [ ] Una forma explícita de "abrir a todos" en `NUMEROS_PERMITIDOS` (7). Hoy la lista vacía significa nadie, y no se construyó.
- [ ] Ver la foto del comprobante en el panel: hoy solo llega a Telegram, que no está configurado.
- [ ] Revisar que ningún texto del bot prometa avisos que nadie recibe.
- [ ] Borrador del registro de tratamientos y plazos de conservación (115).
- [ ] Plan B escrito si el bot o el panel se caen (revisar si `INCIDENTES.md` ya lo cubre).

### 2.2 Calidad del código
- [ ] Quitar de `telegram.ts` los botones Confirmar y Cambiar (91).
- [ ] Sumar `npm audit`, CodeQL y Dependabot a GitHub (94).
- [ ] Subir wrangler y la `compatibility_date` (92).
- [ ] Tipos de `Env` con `wrangler types` (93).
- [ ] Prettier y ESLint (95).
- [ ] Separar `panel/admin/app.js` (3.053 líneas) en módulos con pruebas de pantalla (89).
- [ ] La app del repartidor escribe "16 de 20 L y 1 de 12 L y 1 de 10 L" (sobra una "y").
- [ ] Revisar modo oscuro, lector de pantalla y el panel con miles de registros.

### 2.3 Ruta, reparto y pantallas (no esperan a nadie)
- [ ] Avisar al repartidor si la ruta cambia sin volver a publicarse; confirmar antes cuánto cubre D102 (78).
- [ ] Elegir en conjunto dónde cortar viajes y recargar (79).
- [ ] Horarios de clientes como condición de la ruta (80).
- [ ] Tiempo entre paradas por zona y hora (81).
- [ ] Mapa dentro de la app del repartidor (82).
- [ ] Estado "En curso" en una parada (83).
- [ ] Navegación abajo en el teléfono (84), notch y tablas anchas (85).
- [ ] Panel de administración instalable en el celular (87).
- [ ] Acotar por fecha "Cerrados" y "Todos" (88).
- [ ] Espejo nocturno de pedidos en la planilla (96).
- [ ] Confirmar el `changes = 0` de D1 (97).

### 2.4 Espera una respuesta
- [ ] Roles de operadora y despacho en el panel (33, 101): decides si ahora.
- [ ] Incidencias sin parada en la app del repartidor (73): falta la lista del dueño y la operadora.
- [ ] Promociones (75): hay propuesta en la investigación; falta el sí del dueño.
- [ ] Distancia real de calle (77): después del día de prueba.
- [ ] IA con contexto (65): solo si la medición lo pide.
- [ ] Más mensajes reales en `tests/mensajes.json` (62): cada vez que lleguen chats.

### 2.5 Visión de largo plazo
- [ ] Libro de envases (99) y control de sobrantes del furgón (105).
- [ ] Gastos desde el celular (100).
- [ ] Panel de análisis (102) y asistentes de IA (103).
- [ ] Resumen diario (106), link de seguimiento (107), portal para empresas (108), foto como prueba de entrega (109), dos rutas (110).

---

## 3. Lo haces TÚ (Franco)

### Panel y reparto
- [ ] Mandar la guía al dueño y recoger sus comentarios (15).
- [ ] Cuenta de la operadora (17), crear al repartidor (18) e instalar su app (19).
- [ ] Prueba de ubicación de 10 minutos (20).
- [ ] Un día de prueba real (22) y dos semanas en paralelo con Optiroute (104).
- [ ] Revisar la guía con la operadora (23).

### Meta y número (lo más lento)
- [ ] Verificar la empresa (con el dueño): `VERIFICACION_META.md` (12).
- [ ] Método de pago en Meta (con el dueño).
- [ ] En brunen.cl: razón social, dirección y política de privacidad.
- [ ] App de Meta, App Review con dos videos y día de la conexión: `TECH_PROVIDER.md`.

### Datos y cuentas
- [ ] Fila `DATOS_TRANSFERENCIA` en la hoja CONFIGURACION (42).
- [ ] UptimeRobot apuntando a `/salud` (5).
- [ ] Secreto del panel y clave de Google al gestor de claves (13, 14).
- [ ] Pasar a nombre de Brunen Google Cloud, la planilla y la app de Meta (113).
- [ ] Bajarte a Administrator en Cloudflare al final (112) y revisar los correos de facturación (25).
- [ ] Dominio propio para el panel (50, 111).
- [ ] Historial del Excel: correr la simulación cuando tengas el archivo (21).
- [ ] Más chats para medir el bot (61).
- [ ] Opcional: pedir a GitHub Support que borre los commits antiguos.

### Se repite cada cierto tiempo
- [ ] Con coexistencia, abrir la app de WhatsApp Business cada 14 días (121).
- [ ] Renovar el token de WhatsApp si el vigía avisa (122).
- [ ] Mirar que `RESPALDO_PEDIDOS` se siga llenando (123).
- [ ] Feriados 2028 antes del 31-12-2027 (120).

---

## 4. Preguntas para el dueño y la operadora (tú decides cuáles pasar)

**Dueño**
1. La web lista 18 comunas y el bot usa 12. ¿Cuáles valen?
2. La web dice envío "de 24 a 48 hrs" y el bot promete el mismo día. ¿Cuál se corrige?
3. Carga inicial de 10 L: ¿$4.000 o $4.500? ¿Y de 12 y 10 L desde 3 envases?
4. Precios especiales: ¿valen para 12 y 10 L? ¿La carga mayorista es por envase?
5. Aviso de privacidad y plazos: ¿aprueba? Dar RUT y correo de contacto.
6. ¿Aprueba los textos nuevos del bot (cotización, "Entrega en", recordatorio de vacíos)?
7. En la primera entrega de un cliente no se anota deuda de vacíos. ¿Está bien, también para clientes antiguos sin historial cargado?
8. Hora de llegada: ¿a quién se le avisa y con cuánto margen?
9. ¿El teléfono del repartidor es de la empresa o personal?
10. Optiroute: nombre, plan, costo y qué funciones usan.
11. Peso máximo del furgón, qué pasa con los sobrantes y si la carga lleva margen.

**Operadora**
1. Empresas con plan mensual: cuáles, qué reciben y cada cuánto (56).
2. Qué significan "plan", "abono", "debe" y `Credito`, y qué controlan las hojas extra del Excel (57).
3. Qué incidencias pasan en el reparto (60).
4. Cuánto tiempo le toma hoy el proceso (59).

---

## 5. Cuándo está al 100%

1. El número real conectado y el bot abierto a todos.
2. Los avisos urgentes llegan a un teléfono y alguien los atiende.
3. La operadora y el repartidor usan el panel y la app a diario, sin Optiroute.
4. Precios, comunas y plazos confirmados, e iguales en el bot y en la web.
5. Privacidad publicada, cuentas a nombre de Brunen y monitoreo activo.

## Mensaje para pegar en el Proyecto

> Parte desde la última versión de `main`. Los PR 2 a 8 ya están unidos y publicados (D117 corrige dos fallas: léela). El PR 9 queda en revisión: no lo toques. Construye en pull requests separados, en este orden: (1) una forma explícita de "abrir a todos" en `NUMEROS_PERMITIDOS`, sin que una lista vacía signifique todos; (2) ver la foto de los comprobantes en el panel, con acceso solo de administrador y plazo de borrado, sin costo mensual; (3) quitar los botones sin uso de Telegram, sumar `npm audit`, CodeQL y Dependabot y subir wrangler; (4) borrador del registro de tratamientos y un plan B escrito si el bot se cae; (5) la "y" repetida en la app del repartidor y acotar por fecha "Cerrados" y "Todos". No uses el nombre de la operadora. No publiques nada. Si algo necesita una decisión mía, pregúntamelo antes de construir.
