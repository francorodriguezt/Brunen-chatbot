# Todo lo pendiente (lista única y completa)

## Para terminar: lo que falta, en orden

**Cierre del 2026-12-31 (último día de trabajo de Franco en esta etapa).** Revisado en producción, solo leyendo: las 9 comprobaciones (`npm run comprobar`) bien, el monitoreo de GitHub bien, las copias de la noche a la planilla sin errores y los feriados de 2027 (17) ya copiados en la base, incluido el 1 de enero. Nuevo: «Nuevo pedido» sugiere el precio de la ficha (D215). En la base real siguen **46 pedidos y 77 avisos de las pruebas de diciembre**: dos de esos pedidos están confirmados para el **5 y el 6 de enero**, y esos días, a las 10:30, dejarán el aviso «nadie tocó Iniciar ruta» (como pasó el 30). Lo que sigue, en orden:
1. **Integrar los 3 PR de Dependabot** (37: CodeQL; 38: TypeScript y wrangler; 39: minimatch). Pasaron todas las revisiones. Desde GitHub: abrir cada uno ▸ Merge. El 39 puede quedar en conflicto después del 38: Dependabot lo rehace solo o se cierra. Después, publicar para que producción use el wrangler nuevo. *Tú*
2. **Limpiar las pruebas antes del 5 de enero** (`npm run limpiar-pruebas`, con tu permiso) y borrar a mano esas filas de las hojas `RESPALDO_…` ([RESPALDO.md](RESPALDO.md)), incluidas las de los 12 ejemplos del 24, que ya no están en la base. El punto de vuelta de los ejemplos (Time Travel) vence el 2027-01-05. *Aquí, con tu permiso*
3. Acceso de la operadora en Cloudflare Access (punto 2 de abajo). *Tú*
4. Cargar el Excel ([PUBLICAR.md](PUBLICAR.md), paso 4), después de limpiar. Desde ahí el panel ya sugiere el precio de cada ficha (D215). *Tú*
5. Repartidor habitual, la segunda semana de enero (punto 3). *Tú y él*
6. Lo que mandará el dueño (sección E) y las cuentas de la sección D. *Dueño*

**2026-12-29 (D214): el dueño respondió en persona. Por ahora sin bot:** los clientes siguen escribiendo al número de siempre y los atiende una persona; se usan el panel y la app del repartidor, y Optiroute sigue. La parte B queda en pausa. Revisado el 2026-12-22 contra la base real (solo conteos), hasta D208; D209 (motivo de los vacíos que faltan) publicado el 2026-12-25. **El código no bloquea el lanzamiento.** En la base real hay 46 pedidos de prueba, 1 administrador, 1 repartidor (quien reparte de vez en cuando), ningún pedido del Excel y ningún teléfono con avisos. Las copias de la noche del 22 a la planilla, ya con Brunen como dueño, salieron sin errores.

**A. Usar el panel y la app en el reparto (se puede hoy)**
1. Limpiar los datos de prueba y cargar el Excel ([PUBLICAR.md](PUBLICAR.md), paso 4). *Tú*
2. Dar acceso a la operadora: su correo (lo dio el dueño en el chat del 2026-12-29) en la política de Access de `brunen-admin` (Zero Trust ▸ Access ▸ Applications ▸ la de brunen-admin ▸ Policies ▸ Include ▸ Emails). Después ella abre el panel, recibe el código en su correo y elige su RUT y su clave. *Tú y ella*
3. Repartidor habitual (Android, celular de la empresa, con datos en toda la ruta): crearlo en Equipo, instalar su app y probar la ubicación 10 minutos. Puede la segunda semana de enero (D214). Quien reparte de vez en cuando (iPhone) ya tiene cuenta y vio la app el 2026-12-22 (D208). *Tú y él*
4. Activar los avisos en cada teléfono: Equipo ▸ Avisos en este teléfono. *Cada uno*
5. Un día de reparto real con Optiroute en paralelo: la misma lista en los dos, y anotar el orden, los kilómetros y a qué hora llegó a cada parada. Lo que falle se corrige aquí. *Todos*
6. Con los recorridos de esos días, ajustar la velocidad de las calles (hoy 28 km/h de media, una estimación). El cierre del día ya compara lo real con lo calculado (D212). *Aquí*
7. ~~Dos semanas así y recién ahí cancelar Optiroute~~ El dueño lo sigue usando por ahora (plan anual de unos $180.000, D214); el panel arma la lista para copiarla ahí ([REEMPLAZAR_OPTIROUTE.md](REEMPLAZAR_OPTIROUTE.md)). *Dueño*

**B. Abrir el bot a clientes: en pausa (D214, el dueño eligió seguir sin bot por ahora)**
8. Elegir el número, cuando el dueño quiera abrir el bot: nuevo solo para el bot (recomendado) o el actual ([NUMERO_NUEVO.md](NUMERO_NUEVO.md)). *Dueño*
9. ✅ Aviso de privacidad aprobado y publicado en `/privacidad` el 2026-12-29, sin pedir permiso a los clientes (D214). Las solicitudes las responde el dueño. *—*
10. Piloto de 5 a 10 clientes durante una semana, y después abrir a todos. *Tú*

**C. Probar lo nuevo del 21 de diciembre**
11. En el teléfono de un repartidor, lo que no se alcanzó a probar el 2026-12-22: la pantalla encendida (D207), publicar la ruta desde el panel (D208), la foto de entrega (D199) y pedir el motivo de los vacíos que faltan (D209). «Iniciar ruta» ya se probó en un iPhone el 2026-12-24: llegó la ubicación. *Tú y él*
12. ✅ El 31 se reparte como un jueves normal (dueño, D214): no se marca nada. *—*
13. "Pausar el bot" (D206): está probado con datos inventados. Probarlo una vez en el panel real, escribiendo al número de prueba, y volver a encenderlo. *Tú*
14. Antes de vender a otras plantas: decidir si el repositorio pasa a privado o lleva una licencia ([OTRA_EMPRESA.md](OTRA_EMPRESA.md)). *Tú*

**D. Que nada dependa de una sola persona** (detalle en [CUENTAS.md](CUENTAS.md))
15. Verificación en dos pasos en la cuenta de Google de Brunen: sin ella Google no deja entrar a la consola donde vive el permiso del bot para leer la planilla. *Dueño*
16. Verificación en dos pasos en la cuenta de Google de quien programa, que edita la planilla. *Tú*
17. Meta, en pausa mientras no haya bot (D214): agregar un segundo administrador (hoy hay uno solo), completar razón social, dirección y teléfono, y exigir la verificación en dos pasos. *Tú y el dueño*
18. Groq: ver con qué correo está la cuenta. Si es personal, crear la clave desde el correo de Brunen. *Tú*
19. Cloudflare: la tarjeta y la dirección de cobro son personales. Cambiarlas antes de pagar cualquier plan. *Dueño*

**E. Lo que dijo que mandará el dueño (2026-12-29)**
20. El Excel de las empresas con plan mensual y la condición de cada una, para cargar sus pedidos fijos. *Dueño*
21. Si los 1.300 kg de carga del furgón incluyen al conductor: con 65 bidones de 20 L ya van 1.300 kg de agua (D214). *Dueño*

---

Lista completa, al 2026-12-17. **Esta es la lista vigente.** Reúne lo que seguía abierto en `LO_QUE_FALTA.md`, `PENDIENTES.md`, `PREGUNTAS_ABIERTAS.md`, `MEJORAS.md`, `ETAPAS.md`, `AVISO_PRIVACIDAD.md`, `REGISTRO_TRATAMIENTOS.md`, `TECH_PROVIDER.md` y `LO_QUE_DICEN_LOS_CHATS.md`; lo que esos documentos antiguos marcan como pendiente y no está aquí, ya está hecho. Entre paréntesis, el número de `LO_QUE_FALTA.md`.

**Estado:** publicado hasta D206 (2026-12-21) con las migraciones 0001 a 0034. La auditoría del 21 de diciembre está en [AUDITORIA_2026-12-21.md](AUDITORIA_2026-12-21.md). El orden y las fechas están en [PLAN_DICIEMBRE.md](PLAN_DICIEMBRE.md). La base real tiene solo datos de prueba (32 pedidos ficticios). El bot contesta solo a números de prueba. Fase: **7, producción y piloto**.

Quién: **Tú** = Franco · **Dueño** · **Operadora** · **Aquí** = este computador (Claude, con tu permiso) · **Proyecto** = pull requests.

---

## 1. Empezar a probar (ahora)
| # | Qué | Quién |
|---|---|---|
| 1 | ✅ 2026-12-21: guion de [PRUEBAS.md](PRUEBAS.md) hecho en el bot real por WhatsApp (textos, una foto y un audio; el audio se transcribió bien). Faltan solo la ubicación (WhatsApp Web no la manda) y el pedido antes de las 9:00 | Tú, si quieres |
| 2 | ✅ Fila `DATOS_TRANSFERENCIA` en la hoja CONFIGURACION: el bot ya la usa (visto por WhatsApp el 2026-12-16) | — |
| 3 | Si prueban más personas (máximo 5): agregarlas en Meta y en `NUMEROS_PERMITIDOS` | Tú |
| 4 | ✅ Lo que el bot entendió mal en las pruebas quedó corregido (D198, D200). Sigue abierto para lo que aparezca con clientes | Tú → Aquí |

## 2. Antes de un piloto con clientes reales
| # | Qué | Quién |
|---|---|---|
| 5 | **Precios propios, minimarkets y pedidos fijos:** ya no se cargan a mano. `npm run cargar-historial` los saca del Excel y se aprueban con SI en una hoja (D168) | Tú / Operadora |
| 6 | Pedidos fijos de las empresas con plan mensual: van en la misma hoja del punto 5 (56) | Operadora |
| 7 | Avisos al teléfono (D152): ✅ claves cargadas y publicado. **Falta en cada teléfono:** Equipo ▸ Activar en este dispositivo ▸ Mandar una prueba (iPhone: primero el panel en la pantalla de inicio) y las filas de PRUEBAS.md "Avisos al teléfono" (86) | Tú / Operadora |
| 8 | Foto de los comprobantes en el panel: ✅ activada el 2026-12-09. Falta mandar una foto al número de prueba y abrirla con "Ver comprobante" | Tú |
| 9 | ~~Bot de Telegram~~ **descartado el 2026-12-21** (D187): las incidencias llegan al panel y desde ahí se responde con un mensaje listo (D183, D184) | — |
| 10 | Monitoreo: ✅ el bot y la administración se vigilan entre sí cada 10 minutos (D158). ✅ GitHub corre solo desde el 2026-12-10, pero una o dos veces al día y no cada media hora (D153). **Pendiente:** revisar que lleguen los correos de GitHub Actions; UptimeRobot es opcional (5) | Tú / Aquí |
| 11 | Borrar los pedidos de prueba antes de abrir (6). La herramienta está lista (D162): `npm run limpiar-pruebas` cuenta y prepara el SQL, sin borrar. Al 2026-12-16: 32 pedidos y 50 avisos, de las pruebas y del sistema | Aquí con permiso |
| 11b | **Decidir el modo copiloto (D157):** con el número real, el bot lee y anota sin escribirle a nadie, y se mide si acierta. Pasos en [ETAPAS.md](ETAPAS.md) | Dueño / Tú |

## 3. Usar el panel y la app (reparto)
| # | Qué | Quién |
|---|---|---|
| 12 | Acceso de la operadora: su correo en la política de Access y su cuenta en el panel (16, 17) | Tú / Operadora |
| 13 | Crear al repartidor en Equipo e instalar su app (Chrome → pantalla de inicio, ubicación, batería sin restricciones) (18, 19) | Tú |
| 14 | Prueba de ubicación de 10 minutos y mandar la captura (20) | Tú / repartidor |
| 15 | Instalar el panel en un teléfono real (Equipo ▸ "El panel en este teléfono") y ver que Access no pida el código cada vez (D141) | Tú |
| 16 | Mandar la guía al dueño, recoger sus comentarios y revisarla con la operadora (23); mirar juntos el panel ya publicado (Cobros, Avisos, Equipo) y aplicar lo que comenten | Tú → Aquí |
| 17 | Un día de reparto real y contar qué falló (22) | Tú / Operadora / repartidor |
| 18 | Dos semanas en paralelo con Optiroute y decidir cuándo cancelarlo (24, 104) | Dueño / Tú |
| 19 | Cargar el historial del Excel con `--cargar`, **después** de limpiar los datos de prueba ([PUBLICAR.md](PUBLICAR.md), paso 4) (21) | Tú |
| 20 | Pasar a la planilla definitiva: copiarla, `npm run preparar-planilla`, cambiar `GOOGLE_SHEET_ID` y revisar quién puede editarla (117) | Tú → Aquí |

## 4. Número real y Meta (lo más lento: empezar ya)
**Primero, que el dueño elija el número del bot (D170): [NUMERO_NUEVO.md](NUMERO_NUEVO.md).** Con un número nuevo, los puntos 21 a 26 dejan de bloquear el piloto.

Pasos completos en [TECH_PROVIDER.md](TECH_PROVIDER.md) y [VERIFICACION_META.md](VERIFICACION_META.md).

| # | Qué | Quién |
|---|---|---|
| 21 | Saber si usan listas de difusión o grupos en el número (la coexistencia desactiva las listas y no sincroniza los grupos) | Dueño |
| 22 | En brunen.cl: razón social, dirección y política de privacidad | Dueño / Tú |
| 23 | Verificar la empresa en Meta (12). Los datos de fuentes secundarias ya se confirmaron en la documentación oficial (D155) | Dueño / Tú |
| 24 | Método de pago en Meta, antes de abrir a todos: sin él solo se entregan los 1.000 mensajes gratis del mes (D155) | Dueño |
| 25 | App de Meta, publicar `/privacidad`, Tech Provider y App Review con dos videos | Tú → Aquí |
| 26 | Día de la conexión: activar `/conectar`, conectar y apagarlo; confirmar que la coexistencia funciona en Chile | Tú → Aquí |
| 27 | Piloto de 5 a 10 clientes (necesita el número real: el de prueba admite 5) | Tú |
| 28 | Abrir a todos: `NUMEROS_PERMITIDOS=TODOS` | Tú → Aquí |

## 5. Privacidad y legal (Ley 21.719, desde el 15-oct-2027)
| # | Qué | Quién |
|---|---|---|
| 29 | RUT, correo de contacto y quién responde las solicitudes de los clientes (4) | Dueño |
| 30 | ✅ Plazos aprobados por delegación (D187): pedidos 6 años, fichas 2 sin pedir, comprobantes 1. Las fichas no se borran solas: un aviso las muestra y decide una persona (P21) | — |
| 31 | ~~Grupo de Telegram~~ descartado. Promociones: por ahora no (D187) | — |
| 32 | Revisión de un abogado del aviso y del [registro de tratamientos](REGISTRO_TRATAMIENTOS.md), incluidas las transferencias fuera de Chile (115) | Dueño |

## 6. Seguridad y cuentas
| # | Qué | Quién |
|---|---|---|
| 33 | GitHub Support: borrar las referencias del PR 1. Hay que entrar con tu cuenta; el texto está listo en [PASOS_FRANCO.md](PASOS_FRANCO.md) | Tú |
| 34 | Verificación en dos pasos. ✅ Cloudflare: encendida en las dos cuentas. **❌ Tu cuenta de Google (edita la planilla): apagada, revisado el 2026-12-21. ❌ La de Brunen: apagada también, y por eso Google le bloquea la consola. ❌ Meta no la exige a nadie.** Falta por mirar GitHub | Tú / Dueño |
| 35 | ✅ 2026-12-21: la planilla **sí** estaba abierta a cualquiera con el enlace. Quedó en "Restringido"; sin cuenta responde 401 (D201) | — |
| 36 | Pasar `Documentos\Brunen-secretos` a un gestor de claves y borrar los archivos; lo mismo con la clave JSON de Google (13, 14) | Tú |
| 37 | ✅ La planilla (traspasada el 2026-12-21), Google Cloud, Cloudflare y el negocio de Meta ya son de Brunen (113). Faltan la clave de Groq y un segundo administrador en Meta: [CUENTAS.md](CUENTAS.md) | Tú / Dueño |
| 38 | ✅ Facturación revisada el 2026-12-21: sin facturas, todo en planes gratis (hay una tarjeta tuya registrada, sin cobros). Bajarte a Administrator queda para después del lanzamiento: hoy hacen falta tus permisos, y Brunen ya es Superadministrador | Tú |
| 39 | Dominio propio para el panel (50, 111). Cloudflare exige que el dominio esté en la cuenta como zona activa (https://developers.cloudflare.com/workers/configuration/routing/custom-domains/): con brunen.cl, cambiar sus servidores de nombre a Cloudflare (gratis) **copiando antes los registros de la web y del correo**, agregar `panel.brunen.cl` al Worker y a Access. La alternativa es un dominio nuevo, con costo | Dueño / Aquí |

## 7. Preguntas, respondidas
Decididas el 2026-12-21 con la autorización de Franco y del dueño (D187). Las que dicen **Dato** las tiene que contar alguien del negocio; ninguna frena el lanzamiento.

**Lo que muestran los chats** (detalle en [LO_QUE_DICEN_LOS_CHATS.md](LO_QUE_DICEN_LOS_CHATS.md))
- C1. ✅ **No.** Cuesta un mensaje por pedido y el cliente ya puede seguirlo con el enlace. Si hace falta, está el mensaje listo "Lo dejamos en conserjería".
- C2. ✅ **130 bidones de 20 L** (dos furgones). Más que eso lo confirma una persona (D185; `TOPE_BIDONES_DIA`).
- C3. ✅ **Sí**, aproximado y solo el día del reparto con la ruta publicada (D185).
- C4. ✅ **No es fija:** lo decide el repartidor según los envases que tenga. Tiene el motivo "No dejó los vacíos" (D185).
- C5. ✅ El catálogo es solo retornable. Si piden desechables, lo ve una persona, como hoy.
- C6. ✅ **Una persona**, con el mensaje listo "Queda un pago pendiente" (D183).
- C7. ✅ **Sí**, en la ficha, y la ruta lo respeta (D185, D186).

**Dueño**
- D1. ✅ Valen las **12** del bot. **Falta corregir la web** (tú o quien la administre).
- D2. ✅ Sigue el corte de las 9:00, confirmado el 2026-11-27. "24 a 48 hrs" sirve como plazo máximo: la web puede quedar igual.
- D3. ✅ 10 L: **$4.500** (respuesta directa del dueño). Desde 3 envases de 12 o 10 L, el valor lo da una persona.
- D4. ✅ La carga mayorista es **por envase** (así cobró el equipo en un chat). Los precios especiales valen para 20 L; en otro tamaño confirma una persona.
- D5. ✅ Aprobados por delegación, incluidos los de D181 a D185.
- D6. ✅ Está bien: es mejor no cobrar un vacío que no se sabe si debe.
- D7. ✅ A quien pregunta: "en la mañana" o "en la tarde", y una ventana solo si es la próxima parada.
- D8. ✅ **De la empresa** (dueño, 2026-12-29, D214). La ubicación sigue con su consentimiento y solo durante la jornada.
- D9. ✅ Plan anual de unos **$180.000** (D214). Por ahora se sigue usando.
- D10. Los sobrantes quedan en el furgón y se descuentan al día siguiente (D160); la carga va sin margen. ✅ Carga máxima **1.300 kg**; el dueño eligió dejar 65 bidones de 20 L por viaje (D214). Falta saber si incluye al conductor.
- D11. ✅ La columna `Credito` no se usa: el crédito va en la ficha (D107). A un bloqueado lo atiende una persona.
- D12. ✅ Sin promociones por ahora.
- D13. ✅ Parte en 5 minutos y la app mide el tiempo real con cada entrega.

**Operadora**
- O1. ✅ Telegram descartado (D187).
- O2. ✅ «plan» es un cliente con plan mensual; «abono» y «debe» se ignoran (dueño, D214).
- O3. ✅ Seis opciones en la app: furgón, accidente, emergencia, atraso, sin bidones y otro (D184). Se ajustan con el uso.
- O4. **Dato:** sirve para medir cuánto tiempo ahorra el panel. No frena nada.

## 8. Construcción pendiente (no bloquea las pruebas)
| # | Qué | Depende de | Quién |
|---|---|---|---|
| 40 | ✅ Respuestas de los chats aplicadas y horario del cliente en la ruta (D185, D186) | — | — |
| 41 | Dónde cortar viajes y recargar (79) y tiempo entre paradas por zona y hora (81). Necesita recorridos reales: la app los empieza a medir el primer día de reparto | Día de prueba | Proyecto |
| 42 | ✅ Mapa en la app del repartidor (D189). ✅ Distancia real de calle (77): hecha con una tabla propia, sin mandar direcciones a nadie (D204) | — | — |
| 43 | ✅ Incidencias sin parada, desde la app del repartidor (D184) | — | — |
| 44 | Roles de operadora y despacho en el panel (33, 101). **No hacen falta por ahora (2026-12-21):** la contabilidad la llevan el dueño y la operadora (D83), así que los tres que entran necesitan ver Finanzas. Se retoma si entra otra persona | — | — |
| 45 | ✅ Promociones: cerrado, no se hacen por ahora (D12, D187) | — | — |
| 46 | Bot, según lo que muestren las pruebas: ~~"¿cuánto es?" después de pedir (decir el total)~~ hecho el 2026-12-20 (D174); "plan mensual" de un cliente nuevo (¿solo derivar?); "mejor que sean 3" hoy va a una persona (esas tres ya terminan en una persona y se dejan así hasta que las pida un cliente real); ~~varias fotos seguidas reciben una respuesta cada una~~ (D177). ~~"para la oficina 2 de 20" (lugar antes de la cantidad) no se detecta~~ hecho el 2026-12-08 (D148), junto con "a la oficina", "en la bodega", "la casa de mi mamá" y "donde mi mamá" (también si el mensaje dice la comuna), la mudanza dentro del pedido, la cantidad por elegir o corregida ("2 o 3", "no quiero 2, quiero 3"), lo que no es un bidón (dispensador, vasos…), una entrega a más de 21 días (**el dueño debe confirmar los 21 días**) y más formas de fecha vaga ("la semana del 14"); falta sumar los lugares que no están en esas listas cuando aparezcan en chats reales ("al colegio", "donde la señora Ana"). ~~Los huecos de D148 ("2 de 20, si puedes 3", "viernes o sábado")~~ cerrados el 2026-12-08 (D149, publicado: bot `61ea4cc7`), junto con cuatro hallazgos de la revisión del código de la noche («al local» de un minimarket, «5 o 6» de vacíos, «el dispensador ya está instalado» y el pedido tras la frase de vacíos sin coma) | Pruebas | Aquí |
| 46e | **Lo que dejó P16 (PR 24, D143, unido y publicado el 2026-12-04)** medido con los 6 chats reales: de 64 mensajes de clientes, las reglas entienden 54 (84 %) y el flujo completo 57 (89 %); con los mensajes reales el bot habría confirmado solo **1 de 21 pedidos**, porque 20 de 21 no dicen el tamaño. **Graves (C18, ✅ hechas el 2026-12-04, D128):** (1) "para hoy" confirma solo aunque la agenda esté llena; (2) un cliente nuevo que da empresa y dirección en el primer mensaje igual las repite; (3) con vacíos que no dejó se le promete el día; (4) "pequeños" pregunta 20, 12 o 10. **Para que decidas:** ~~(5) confirmar solo cuando el tamaño es el de siempre~~ (D176); (6) hecho en el bot (D178), falta el nombre corto por dirección; ~~(7)~~ (D176). Decía: (5) confirmar solo cuando el tamaño es el de siempre (mira los últimos pedidos); (6) varias direcciones por ficha, con un nombre corto, porque un restaurante con sucursales tuvo 8 de 9 pedidos en revisión (reabre D137; es la tarea P18 del Proyecto, con la migración `0030`: hasta la `0029` ya se usaron); (7) "disculpen la demora" como cierre, no como saludo; (8) un tope de pedidos por día (pregunta C2) para saber cuándo la agenda está llena. En la descripción del PR 24 están también las 10 situaciones que más se repiten y hoy van a una persona | Tus decisiones | Aquí (C18, C19, C20) y Proyecto (P18) |
| 46f | **D150 (2026-12-09), subido a GitHub y publicado el 2026-12-09 (bot `0cb57b60`; la anterior, `61ea4cc7`):** el bot ya manda a revisión dos fechas distintas, un lugar después de la fecha, reclamos dichos a la chilena, «somos una empresa» y hablar con duda, y no anota como pedido cotizar, pagar, recibir, devolver, agradecer, preguntar la hora ni dejar sin efecto. ~~Falta probar las filas 29 a 33~~ revisadas en el simulador el 2026-12-21, todas bien (D200). Quedan ambiguas a propósito 9 plantillas (3 preguntas hipotéticas y 6 acuses de recibo): ver D150 | Prueba en WhatsApp real | Proyecto |
| 46g | **D151 (2026-12-09), subido a GitHub y publicado el 2026-12-09 (bot `af7d6b78-3d0f-4a92-bd2a-e3b2c442ed51`; punto de vuelta `0cb57b60`):** variantes de escritura, «bidón de 20: 3» a revisión, respuestas cortas a las preguntas del bot y «no recibí…» como reclamo. ~~Probar las filas 34 a 48~~ revisadas en el simulador el 2026-12-21; la 36 se corrigió (D200). Quedan sin entender, sin anotar mal: «10lts: 8», «20 litros, 4 garrafones», «d20» (se esperan chats reales) | Tú → Aquí |
| 46h | ✅ **Mensajes que llegan sin texto** (D173, 2026-12-20): el bot pide escribirlo de nuevo y deja el aviso; los demás tipos que ve una persona dicen el horario del equipo de noche | — | Aquí |
| 46d | **D126 (pedido de Franco, 2026-12-01), publicado el 2026-12-01 (noche):** el bot confirma solo lo seguro, pregunta cómo pagar en el mismo mensaje, pregunta el motivo al cancelar y responde con emojis. Falta: que el dueño lo apruebe (cambia la regla de que la operadora confirma) y verlo en WhatsApp real; ~~publicar~~ hecho; ~~regenerar `CONVERSACIONES.md` y completar `GUIA_PANEL.md`~~ (hecho en P17, D144); ~~que el bot anote solo el "transfiero" o "efectivo" que conteste el cliente~~ (ya lo hace desde D127: `formaDePago` en `src/atencion.ts`) | Franco / Proyecto | Aquí / Proyecto |
| 46c | Cinco cosas que el Proyecto anotó en P15 y no corrigió (**(1) y (2) arregladas en D127; (3) y (4) el 2026-12-08 (D148); queda 5, que se deja así a propósito**): (1) ~~`src/precios.ts` anota "supuesto PENDIENTE" en el pedido mezclado~~ hecho; (2) ~~"mejor no" mientras el bot espera la dirección~~ hecho; (3) ~~`conocimiento_brunen.md` §9.9 y §10 dicen que el comprobante va a Telegram y no se guarda~~ corregido: desde D132 la foto se guarda 60 días (si hay KV); (4) ~~el aviso "♻️ Envases" de "¿ya vienen? tengo 2 vacíos" sale sin el nombre del cliente~~ ahora lleva el nombre de la ficha; (5) con la hoja CLIENTES caída, sin ficha en la base y sin un pedido anterior, a un cliente de siempre se le pide nombre y dirección como a uno nuevo: es lo esperado con el diseño actual (D57: sin la hoja el bot no promete nada y una persona lo revisa; con ficha o con un pedido anterior ya reutiliza sus datos), no se cambia | Pruebas | Aquí |
| 46b | ~~Espejo en la hoja PEDIDOS~~ no se hace: RESPALDO_PEDIDOS ya se copia cada 30 minutos y el panel descarga el Excel | — | — |
| 47 | ~~Borrado automático de fichas según el plazo aprobado~~ No se borran solas (D187): aviso mensual y filtro en Clientes, hecho (D190) | 30 | Proyecto |
| 48 | ~~IA con contexto~~ no hace falta por ahora: las charlas simuladas se resolvieron con reglas (D181) | — | — |
| 49 | ✅ `changes = 0` de D1 confirmado; `compatibility_date` al 2026-12-01, probada y publicada (D201). ESLint para TypeScript, cuando acepte TS 7 | — | — |
| 50 | ✅ Hecho el 2026-12-01 (PR 23, D142): guía del panel, conversaciones de ejemplo y documentos antiguos marcados como históricos | — | Proyecto |

**Visión de largo plazo (D83):** libro de envases (99), gastos desde el celular (100), panel de análisis (102), asistentes de IA (103), ~~control de sobrantes (105)~~ hecho (D160), ~~resumen diario (106)~~ hecho para copiar (D161), ~~link de seguimiento (107)~~ hecho (D163), falta verlo en un día real, portal para empresas (108), foto como prueba de entrega (109), dos rutas (110).

## 9. Vigilar y mantener
| # | Qué | Quién |
|---|---|---|
| 51 | ✅ Medido el 2026-12-21: los mensajes gastaban 20 a 65 ms de CPU (el plan gratis da 10; ninguno se cortó). Con D202 bajaron a 23-42 y la tarea programada de 21-39 a 7. Siguió en el 58 | Aquí |
| 52 | ✅ 2026-12-21: 17 mil filas leídas al día de 5 millones y mil escritas de 100 mil. Volver a mirar la primera semana con el historial real | Aquí |
| 53 | ✅ Ensayada el 2026-12-09 con datos ficticios: de las hojas a una D1 local con `npm run restaurar-respaldo` y `wrangler`, todo volvió igual | Aquí |
| 54 | ✅ `npm run comparar-ia` ya corre sin claves. Workers AI contesta 42 de 42 (antes 36) y usa el mismo modelo que Groq: sirve de respaldo (D201) | — |
| 55 | Después de cada publicación, `npm run comprobar` (118); al cambiar PRECIOS, igualar `src/precios.ts` (119) | Aquí |
| 56 | ✅ 2026-12-21: `RESPALDO_PEDIDOS` al día y sin errores; el vigía revisa el token cada mañana. Con coexistencia, abrir WhatsApp Business cada 14 días (121) | Tú |
| 57 | Feriados 2028 antes del 31-12-2027 (120): esperar el calendario oficial, porque algunos se mueven. El vigía avisa si faltan | Tú / Aquí |
| 58 | ✅ **CPU por mensaje (D206):** consultas a la base juntas y copia de la planilla. De 23-42 ms a 7-27. Lo que queda es de Cloudflare, no del código. **Vigilar:** si algún día aparece "Exceeded CPU" o un aviso de mensaje sin atender, la salida es Workers Paid, US$5 al mes (lo decide el dueño) | Aquí |
| 59 | **Copia a la planilla con su dueño nuevo:** se traspasó el 2026-12-21 a las 21:00 y leerla funciona. Escribir se comprueba con las copias de las 3:00: si alguna se atrasa, el panel deja un aviso | Aquí |
| 60 | **Tabla de calles (D204):** rehacerla una o dos veces al año, porque cambian calles y sentidos; toma unos 15 minutos (pasos en [DESARROLLO.md](DESARROLLO.md)). Si la base se crea de nuevo, hay que cargarla: no viene en el respaldo ([RESPALDO.md](RESPALDO.md)). Sin ella la ruta funciona, en línea recta | Aquí |

## Para el Proyecto
El mensaje para copiar está al final de [DIVISION_TRABAJO.md](DIVISION_TRABAJO.md).
