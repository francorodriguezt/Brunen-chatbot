# Cola de trabajo (para retomar sin Franco)

Escrita el 2026-12-20 a las 20:45, cuando el límite de uso iba en 91 %. Una sesión nueva (o la tarea programada) empieza por aquí, después de leer `CLAUDE.md`, [SUPER_PROMPT.md](SUPER_PROMPT.md) y [REPORTE_SEMANA_2026-12-21.md](REPORTE_SEMANA_2026-12-21.md).

**Permiso de Franco (2026-12-20):** trabajar con todos los permisos hasta el lunes 21 a las 16:00, incluido subir a GitHub y publicar en Cloudflare, siempre con `npm run check` antes y `npm run comprobar` después, y anotando las versiones para volver atrás. Después de esa hora, volver a pedir permiso. Nunca: tocar la base real con escrituras, escribirle a clientes o a números fuera de la lista, leer `datos/` ni secretos.

**Datos para probar:** solo la base ficticia (preview `panel-carga`, puerto 8794). Sus cuentas están en `.wrangler/medir/LEEME.txt` (fuera de git).

## En orden

0. ✅ Cerrado el 2026-12-21, junto con los puntos 1 a 3 (D175 y D179); falta publicar la administración y la pública. Lo que decía: **primero, cerrar lo que quedó en la carpeta sin commit (D175):** mirar en `panel-carga` las tarjetas de Pedidos, Clientes, Reparto y Equipo, y Finanzas; después commit, subir y publicar la administración. La tarea programada del 20 a las 23:44 no pudo levantar el preview ni hacer el commit: las dos cosas pidieron una aprobación en persona.

1. **Las otras pestañas con el aspecto nuevo** (Impeccable, `critique` y `polish`): Pedidos, Clientes, Reparto y Avisos a 390 px y en computador. Solo arreglos chicos y seguros (espaciado, contraste, textos cortados, estados vacíos), sin tocar la lógica. Ojo: `.cifras` es una clase de `estilos.css` que usan Reparto, el mapa y las estadísticas; la del tablero se llama `.tablero-cifras`.
2. **App del repartidor según V07:** la cabecera "Ruta de hoy" con el avance destacado ("5 de 12") y una barra de avance, sobre todo con CSS. `tests/cola-repartidor.test.mjs` y `npm run check` tienen que pasar. Probar con el repartidor ficticio.
3. **Documentos:** lo que cambie, en `GUIA_PANEL.md`, `DECISIONES.md` (D175 ya está usada por el panel; desde D176 numera la sesión del bot: mirar la última antes de escribir otra) y el reporte de la semana.
4. **Lunes 21 desde las 14:00 (tarea aparte):** revisión de solo lectura del primer día real: `npm run comprobar`, avisos abiertos y errores (con `/tmp/sql.sh` o `wrangler d1 execute --remote` solo con SELECT, sin mostrar nombres ni teléfonos). Anotar en el reporte qué falló y qué hay que arreglar.

## Al cerrar cada bloque

Commit en español, en presente, un cambio por commit; subir; publicar si cambió algo visible; anotar versiones en el reporte y en la memoria `proxima-sesion`; correr `npm run paquete`.
