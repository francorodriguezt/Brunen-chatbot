# Todo lo pendiente para dejar el proyecto al 100%

Foto al 2026-12-01. Reúne `LO_QUE_FALTA.md`, `PENDIENTES.md`, `PREGUNTAS_ABIERTAS.md` y `PROXIMA_SESION.md`, sin lo ya resuelto. Entre paréntesis, el número de `LO_QUE_FALTA.md` cuando existe.

**Estado:** publicado todo hasta D120 (migraciones 0001 a 0022). En `main`, **sin publicar**: D121 a D125 y D130 a D141. Todas las pruebas en verde, 0 vulnerabilidades y 0 avisos de seguridad en GitHub. La base real está vacía. El bot contesta solo a números de prueba.

**Para empezar a probar:** [PRUEBAS.md](PRUEBAS.md).

## 0. Lo último que se hizo
- Unidos todos los pull requests del Proyecto: P1 a P6b, P8 a P10 y P12 (revisados, D125). No queda ninguno abierto.
- Revisión de seguridad y endurecimiento de GitHub y Cloudflare (D124); ramas viejas borradas.
- Aquí: el bot entiende muchas más formas de escribir (D121, D123), índice por día de entrega (D122), simulador `npm run probar-bot` y guía de pruebas.

---

## 1. Se trabaja AQUÍ (este computador)

Necesita Cloudflare, la base real, el navegador o publicar. Cada publicación o cambio real pide tu permiso.

### 1.1 Ahora
- [ ] **Publicar lo que está en `main`:** punto de restauración, migraciones `0023` y `0024`, administración, pública, bot y `npm run comprobar`.
- [ ] Desde el 2026-12-01: comprobar en la planilla que las copias nocturnas quedan completas (tras publicar, también `RESPALDO_PEDIDOS_FIJOS` y `RESPALDO_DIAS_SIN_REPARTO`).
- [ ] Mirar en la analítica la CPU del bot (antes de publicar D120: 8 ms de mediana y 14 en el 10 % peor; el límite gratis es 10).
- [ ] Avisos al teléfono: generar claves, cargarlas, publicar y probar en un iPhone (86). La clave privada no se muestra en el chat.
- [ ] Foto de comprobantes: crear el espacio de KV, descomentar su bloque en `wrangler.toml` y `wrangler.panel.toml`, publicar.
- [ ] Revisar contigo el panel publicado (Cobros, Avisos, Equipo).
- [ ] Explicarte cómo conectar el dominio brunen.cl al panel (pediste verlo más adelante, 50).
- [ ] Aplicar lo que comente el dueño sobre el panel y actualizar la guía.
- [ ] Comparar Workers AI con Groq (`npm run comparar-ia`); necesita tus claves en `.dev.vars` (66).

### 1.2 Cuando esté lo tuyo o lo del dueño
- [ ] Sumar el correo de la operadora a la política de acceso (16).
- [ ] Publicar `/privacidad` cuando haya aprobación, RUT y correo (4).
- [ ] Activar `/conectar` solo el día de la conexión del número y apagarlo después (1).
- [ ] Pasar a la planilla definitiva: copiarla, `npm run preparar-planilla`, cambiar `GOOGLE_SHEET_ID` (117).
- [ ] Cargar el historial del Excel (21), siempre después de aplicar la `0023`.
- [ ] Borrar los pedidos de prueba antes de abrir (6).
- [ ] Abrir el bot a todos: `NUMEROS_PERMITIDOS=TODOS` y publicar.
- [ ] Ensayar de nuevo la restauración del respaldo, ahora con cobros y pedidos fijos.

---

## 2. Lo trabaja el PROYECTO (código y documentos, por pull request)

### 2.1 Antes de abrir a clientes
- [x] **P12:** medición con los chats (80 %), correcciones y lo que dicen los chats: [LO_QUE_DICEN_LOS_CHATS.md](LO_QUE_DICEN_LOS_CHATS.md) (D137, D125). Faltan tus respuestas (sección 4).
- [x] Todo hecho: abrir con `TODOS` (D130), avisos que nadie recibe (D131), foto del comprobante (D132), registro de tratamientos y plan B (D134), copia de pedidos fijos y días sin reparto (D136).

### 2.2 Calidad del código
- [x] `compatibility_date` 2026-11-01 (92), tipos con `wrangler types` (93), Prettier y ESLint para JavaScript (95): D138.
- [x] `panel/admin/app.js` separado en 20 módulos con pruebas de pantalla (89): D139.
- [ ] ESLint para TypeScript, cuando typescript-eslint acepte TypeScript 7.

### 2.3 Ruta, reparto y pantallas (no esperan a nadie)
- [ ] Avisar al repartidor si la ruta cambia sin volver a publicarse; confirmar antes cuánto cubre D102 (78).
- [ ] Elegir en conjunto dónde cortar viajes y recargar (79).
- [ ] Horarios de clientes como condición de la ruta (80).
- [ ] Tiempo entre paradas por zona y hora (81).
- [ ] Mapa dentro de la app del repartidor (82).
- [x] Estado "En curso" en una parada (83). Hecho (D140): automático en la siguiente con la ruta iniciada.
- [x] Navegación abajo en el teléfono (84), notch y tablas anchas (85). Hecho (D140).
- [x] Panel de administración instalable en el celular (87). Hecho (D141); falta probarlo en un teléfono real.
- [ ] Espejo nocturno de pedidos en la planilla (96).
- [ ] Confirmar el `changes = 0` de D1 (97).

### 2.4 Espera una respuesta
- [ ] Roles de operadora y despacho en el panel (33, 101): decides si ahora.
- [ ] Incidencias sin parada en la app del repartidor (73): diste dos (falla del furgón y emergencia del repartidor, 60); falta saber si hay más.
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

### Para empezar a probar ([PRUEBAS.md](PRUEBAS.md))
- [ ] Dar permiso para publicar.
- [ ] Escribir "hola" al número de prueba desde tu celular.
- [ ] Que una persona agregue la fila `DATOS_TRANSFERENCIA` en la hoja CONFIGURACION (42).
- [ ] Si prueban más personas (máximo 5): agregarlas en Meta y en `NUMEROS_PERMITIDOS`.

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
- [ ] **Antes de que escriba un cliente real:** cargar las condiciones de los **dos clientes con precio especial** de 20 L ($3.500 y $3.000), del minimarket con precio propio ($1.311) y de **todos los minimarkets** (precio mayorista), en su ficha del panel o en la hoja CLIENTES, y comprobarlo. Sin eso, el bot les cotiza el precio normal. Los teléfonos no van al repositorio. Si se cambia de planilla (117), volver a revisarlo.
- [ ] Chats de WhatsApp: los mandaste al Proyecto el 27-11 (D103, D110); este computador no los tiene. Pegar en el Proyecto el mensaje nuevo (P12) y, si te los pide, volver a mandarle el zip (61).
- [ ] UptimeRobot apuntando a `/salud` (5).
- [ ] Secreto del panel y clave de Google al gestor de claves (13, 14).
- [ ] Pasar a nombre de Brunen Google Cloud, la planilla y la app de Meta (113).
- [ ] Bajarte a Administrator en Cloudflare al final (112) y revisar los correos de facturación (25).
- [ ] Dominio propio para el panel (50, 111).
- [ ] Historial del Excel: correr la simulación cuando tengas el archivo (21).
- [ ] Más chats para medir el bot (61): `npm run medir-bot`.


### Seguridad (D124)
- [ ] Pedir a GitHub Support que borre las referencias del PR 1: conserva commits de antes de la limpieza (D106).
- [ ] Verificación en dos pasos en el correo de Brunen y en tu correo (entran al panel y a la planilla) y en la cuenta de Meta.
- [ ] Confirmar que la planilla no está compartida con "cualquiera con el enlace".
- [ ] Pasar los archivos de la carpeta `Brunen-secretos` a un gestor de claves y borrarlos.
- [ ] Verificación en dos pasos en GitHub (confirmarlo).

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
5. Aviso de privacidad, registro de tratamientos y plazos: ¿aprueba? Dar RUT y correo de contacto.
6. ¿Aprueba los textos nuevos del bot (cotización, "Entrega en", recordatorio de vacíos)?
7. En la primera entrega de un cliente no se anota deuda de vacíos. ¿Está bien, también para clientes antiguos sin historial cargado?
8. Hora de llegada: ¿a quién se le avisa y con cuánto margen?
9. ¿El teléfono del repartidor es de la empresa o personal?
10. Optiroute: nombre, plan, costo y qué funciones usan.
11. Peso máximo del furgón, qué pasa con los sobrantes y si la carga lleva margen.

**Lo que muestran los chats (D137, para ti o el dueño; el detalle en [LO_QUE_DICEN_LOS_CHATS.md](LO_QUE_DICEN_LOS_CHATS.md))**
1. ¿La app del repartidor avisa "entregado" al cliente? (cuesta un mensaje por pedido)
2. ¿Hay un tope de pedidos o bidones por día, para que el bot proponga el día siguiente?
3. Si preguntan la hora, ¿decir "en la mañana" o "en la tarde" según la ruta?
4. "Sin vacíos no se entrega": ¿vale siempre o solo cuando faltan envases?
5. ¿Brunen vende bidones desechables? ¿De qué tamaño y a qué precio?
6. "¿Cuánto debo?": ¿el bot dice el saldo o lo ve siempre una persona? (recomiendo una persona)
7. ¿Anotar en la ficha desde qué hora hasta qué hora recibe cada cliente, para la ruta? (80)

**Operadora**
1. Empresas con plan mensual: cuáles, qué reciben y cada cuánto (56).
2. Qué significan "plan", "abono", "debe" y `Credito`, y qué controlan las hojas extra del Excel (57).
3. Qué incidencias pasan en el reparto (60).
4. Cuánto tiempo le toma hoy el proceso (59).

---

## 5. Qué falta por mejorar (no bloquea las pruebas)

**Bot**
- Casi todo lo aprendido es con frases inventadas y pocos chats: lo que más lo mejorará son los mensajes reales de las pruebas (`npm run medir-bot` con chats exportados).
- "¿Cuánto es?" justo después de pedir responde con la tabla de precios; podría decir el total del pedido recién hecho.
- "Mejor que sean 3" lo ve una persona. Cambiar solo un pedido pendiente es posible, pero es decidir que el bot modifique sin una persona.
- "Plan mensual" de un cliente sin ficha se anota como pedido por confirmar (igual lo revisa una persona). Falta decidir si debe solo derivarse.

**Panel**
- Con el historial cargado, la pestaña Clientes lee unas 15.000 filas por carga y Cobros todos los pagos. Está dentro del plan gratis, pero conviene revisarlo con datos reales.
- `app.js` es un solo archivo muy largo (2.2).
- Los avisos urgentes solo se ven en el panel mientras no haya notificaciones ni Telegram.

**Operación**
- Nadie recibe aviso si el sitio se cae hasta que haya UptimeRobot.
- La restauración del respaldo no se ha ensayado con las hojas nuevas.

---

## 6. Cuándo está al 100%

1. El número real conectado y el bot abierto a todos.
2. Los avisos urgentes llegan a un teléfono y alguien los atiende.
3. La operadora y el repartidor usan el panel y la app a diario, sin Optiroute.
4. Precios, comunas y plazos confirmados, e iguales en el bot y en la web.
5. Privacidad publicada, cuentas a nombre de Brunen y monitoreo activo.

## Mensaje para pegar en el Proyecto

Está al final de [DIVISION_TRABAJO.md](DIVISION_TRABAJO.md), para no tener dos versiones.
