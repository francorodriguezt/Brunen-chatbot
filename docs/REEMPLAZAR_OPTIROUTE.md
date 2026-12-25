# Reemplazar Optiroute con el panel propio

Pedido de Franco (2026-12-21): es lo que más le interesa. Investigación del mismo día; las fuentes van al final.

## Lo que ya tenemos
Ruta con viajes de hasta 65 bidones, recarga en dos plantas, horario de cada cliente, publicación, mapa en el panel y en la app, posición del repartidor en vivo, hora de llegada, enlace de seguimiento, incidencias y foto de entrega.

## La diferencia real con Optiroute
**Las distancias.** Hasta el 2026-12-21 se estimaban en línea recta por 1,3. No veía el Mapocho, las autopistas, los cerros ni los sentidos de las calles. **Resuelto el mismo día (D204):** ahora se mide por las calles.

## Opciones

| Opción | Costo | Problema |
|---|---|---|
| VROOM + OSRM o Valhalla propios (código abierto) | Un servidor, unos US$5 a 10 al mes | Hay que mantenerlo; no cabe en Cloudflare |
| openrouteservice (API) | Gratis: 500 matrices y 2.000 rutas al día | Los puntos de los clientes salen a un tercero; revisar uso comercial. El dominio antiguo cerró: ahora es api.heigit.org |
| Google Routes, Mapbox, HERE | Tienen cupo gratis y después cobran | Tarjeta, costo y datos afuera |
| OptimoRoute u otro servicio | Desde unos US$35 por repartidor al mes | Es cambiar un pago por otro |
| **Tiempos de calle propios, calculados una vez** | **Cero** | Trabajo de programación, una sola vez |

## Elegida y construida: tiempos de calle propios
1. Las calles de las 12 comunas se bajaron una vez de OpenStreetMap (datos abiertos, con atribución).
2. En el computador se calculó cuánto se demora ir entre 2.438 zonas de unos 450 metros, respetando sentidos y velocidades.
3. La tabla (unos 12 MB) vive en la base D1. El panel la usa para ordenar la ruta y estimar llegadas.
4. Sin internet externo, sin costo, sin mandar direcciones a nadie.
5. El mapa dibuja el recorrido por las calles, en el panel y en la app del repartidor.

En 120 días simulados, el orden nuevo demora 2,4 % menos y las horas de llegada dejan de quedarse cortas en 13 %.

## Qué falta para dejar Optiroute
1. **Un día real en paralelo:** la misma lista en los dos, y comparar orden, horas y kilómetros. No cancelar Optiroute antes.
2. **Ajustar la velocidad** con los recorridos del repartidor (hoy 28 km/h de media, una estimación). El cierre del día ya muestra «Horas reales y calculadas» (D212): con dos o tres días se ve cuánto ajustar.
3. **Saber qué se paga y qué se usa** de Optiroute (preguntado a Felipe el 2026-12-21).
4. **Rehacer la tabla una o dos veces al año:** los cuatro pasos están en [DESARROLLO.md](DESARROLLO.md). Probado el 2026-12-21: rehecha desde cero sale idéntica.

Lo que Optiroute hace y esto no: tráfico del momento y varios vehículos a la vez. Con un furgón no hace falta lo segundo.

## Fuentes
- https://github.com/VROOM-Project/vroom
- https://openrouteservice.org/plans/ y https://ask.openrouteservice.org/t/reducing-the-quota-of-deprecated-api-api-openrouteservice-org/8013
- https://pyvrp.org/setup/why_pyvrp.html
- https://www.shipday.com/post/8-best-delivery-software-for-water-delivery-in-2026-ranked-for-independent-water-delivery-operators
