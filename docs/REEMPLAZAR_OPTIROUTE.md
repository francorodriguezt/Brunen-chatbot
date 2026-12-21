# Reemplazar Optiroute con el panel propio

Pedido de Franco (2026-12-21): es lo que más le interesa. Investigación del mismo día; las fuentes van al final.

## Lo que ya tenemos
Ruta con viajes de hasta 65 bidones, recarga en dos plantas, horario de cada cliente, publicación, mapa en el panel y en la app, posición del repartidor en vivo, hora de llegada, enlace de seguimiento, incidencias y foto de entrega.

## La diferencia real con Optiroute
**Las distancias.** Hoy se estiman en línea recta por 1,3. No ve el Mapocho, las autopistas, los cerros ni los sentidos de las calles. Eso cambia el orden de las paradas y las horas de llegada.

## Opciones

| Opción | Costo | Problema |
|---|---|---|
| VROOM + OSRM o Valhalla propios (código abierto) | Un servidor, unos US$5 a 10 al mes | Hay que mantenerlo; no cabe en Cloudflare |
| openrouteservice (API) | Gratis: 500 matrices y 2.000 rutas al día | Los puntos de los clientes salen a un tercero; revisar uso comercial. El dominio antiguo cerró: ahora es api.heigit.org |
| Google Routes, Mapbox, HERE | Tienen cupo gratis y después cobran | Tarjeta, costo y datos afuera |
| OptimoRoute u otro servicio | Desde unos US$35 por repartidor al mes | Es cambiar un pago por otro |
| **Tiempos de calle propios, calculados una vez** | **Cero** | Trabajo de programación, una sola vez |

## Elegida: tiempos de calle propios
1. Bajar una vez las calles de las 12 comunas de OpenStreetMap (datos abiertos, con atribución).
2. En el computador, calcular cuánto se demora ir entre una grilla de puntos (unos 1.500, cada 400 metros) respetando sentidos y velocidades.
3. Guardar esa tabla (2 a 3 MB) en Cloudflare KV. El panel la usa para ordenar la ruta y estimar llegadas; un punto toma el de la grilla más cercano.
4. Sin internet externo, sin costo, sin mandar direcciones a nadie. Se rehace una o dos veces al año.
5. Con los días reales de reparto se ajusta la velocidad por zona y hora (punto 81).

## Fuentes
- https://github.com/VROOM-Project/vroom
- https://openrouteservice.org/plans/ y https://ask.openrouteservice.org/t/reducing-the-quota-of-deprecated-api-api-openrouteservice-org/8013
- https://pyvrp.org/setup/why_pyvrp.html
- https://www.shipday.com/post/8-best-delivery-software-for-water-delivery-in-2026-ranked-for-independent-water-delivery-operators
