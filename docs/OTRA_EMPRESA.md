# Instalar el sistema en otra empresa

Para vender el sistema a otra planta de agua (o a un negocio que reparta algo parecido). Cada empresa va con su propia copia: su cuenta de Cloudflare, su base de datos y su número de WhatsApp. Así los datos de una nunca se mezclan con los de otra y cada una se queda dentro de los planes gratis.

## 1. Lo que se cambia

| Dónde | Qué |
|---|---|
| `src/negocio.ts` | Nombre, comunas con su centro, plantas, capacidad del furgón, hora de corte, horario de reparto, precios y carga inicial. **Es el único archivo de código que hay que tocar** en el bot y en los cálculos |
| Hojas PRECIOS, CONFIGURACION y FERIADOS | Precios vigentes, datos de transferencia, interruptores. Mandan sobre `src/negocio.ts` |
| `wrangler.toml` y `wrangler.panel.toml` | Identificadores de su base, sus dos espacios KV (comprobantes y fotos de entrega), su número y sus direcciones |
| `panel/*.html`, los dos `manifest.webmanifest` y `panel/iconos/` | El nombre que se ve en las pantallas y el ícono |
| `panel/admin/mensajes-listos.js` y `panel/admin/avisar-cliente.js` | El nombre en los mensajes que envía el equipo |
| `panel/privacidad.html` | Razón social, RUT y contacto de esa empresa |
| `docs/conocimiento_brunen.md` | Su propio documento de reglas: de ahí sale todo lo demás |

## 2. Lo que todavía está hecho a la medida de Brunen

- **Tres tamaños de bidón** (20, 12 y 10 litros) en el intérprete, la base y las pantallas. Una planta con otros tamaños pide trabajo de programación.
- **Dos plantas** (la de partida y una de recarga). Con una sola, se ponen las dos en el mismo punto.
- **Santiago:** las comunas que se reconocen son las 52 de la Región Metropolitana.
- **Reparto de lunes a sábado**, sin domingos ni feriados.
- **Un furgón y una ruta por día.**

## 3. Antes de vender

1. **El repositorio es público.** Cualquiera puede leer y copiar el código. Para venderlo conviene hacerlo privado o ponerle una licencia: lo decide Franco. En un repositorio privado gratuito, GitHub no incluye el análisis de seguridad automático (hay que confirmarlo al hacerlo).
2. **De quién es el sistema:** acordarlo por escrito con el dueño de Brunen, porque se construyó con las reglas y los datos de su negocio.
3. **Datos personales:** cada empresa responde por los de sus clientes (Ley 21.719, desde octubre de 2027). Quien le presta el servicio también tiene obligaciones: hace falta un contrato.
4. **Probarlo un mes en Brunen.** Es la mejor carta de venta y lo que muestra los errores que las pruebas no ven.

## 4. Referencias de precio de la competencia

Precios publicados, revisados el 2026-12-21: OptimoRoute desde unos US$35 por repartidor al mes, Track-POD US$49 por repartidor (mínimo US$147), Tookan US$39 al mes, Shipday gratis hasta 300 entregas y US$39 después. Los sistemas hechos solo para agua cotizan caso a caso. Ninguno de esos toma los pedidos por WhatsApp como este. Fuente: https://www.shipday.com/post/8-best-delivery-software-for-water-delivery-in-2026-ranked-for-independent-water-delivery-operators
