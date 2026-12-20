# Product

<!-- impeccable:product-schema 1 -->

> Escrito el 2026-12-20 sin entrevista: Franco pidió saltarse las rondas de preguntas de las skills. Todo sale de `CLAUDE.md`, `docs/conocimiento_brunen.md`, `docs/EXPERIENCIAS_MOVILES.md` y de su pedido de ese día. Lo marcado *(inferido)* falta confirmarlo con él.

## Platform

web

## Users

- **Operadora** (8:00 a 21:00, computador y iPhone): confirma pedidos dudosos, arma el reparto del día, revisa comprobantes y cobros, contesta reclamos. Usa el panel muchas veces al día, con WhatsApp abierto al lado.
- **Dueño** (iPhone, a ratos): quiere saber de un vistazo cómo va el día, cuánto se vendió y cobró, y qué necesita su atención.
- **Franco** (desarrollador): mantiene el sistema y decide el proyecto.
- **Repartidor** (Android, en la calle): usa su propia app, no el panel de administración.

## Product Purpose

Brunen SpA reparte bidones de agua en 12 comunas de Santiago, con 15 a 20 clientes por día y un furgón. El panel reemplaza el Excel y el reparto a mano: los pedidos llegan por el bot de WhatsApp o se anotan a mano, se confirman, se arma la ruta, el repartidor marca cada entrega y se rinde el efectivo. Éxito: que la operadora y el dueño dejen el Excel y que nadie se quede sin agua por un error del sistema.

## Positioning

Un sistema hecho para cómo trabaja Brunen: el bot registra y propone, una persona confirma lo dudoso, y todo cuesta USD 0 al mes (Cloudflare gratis).

## Operating Context

- El día empieza con el corte de las 9:00 y el reparto sale a las 10:00 (lunes a viernes hasta las 18:00, sábado hasta las 15:00).
- El furgón lleva hasta 65 bidones de 20 L; los días con más se recarga en la planta Actum.
- El efectivo se rinde cada día y a veces se paga bencina con él.
- La operadora atiende desde el computador y el iPhone; el dueño, sobre todo desde el iPhone.

## Capabilities and Constraints

- Cloudflare Workers + D1, HTML, CSS y JavaScript nativos, sin frameworks. La política de contenido prohíbe estilos en línea.
- Plan gratis: 10 ms de CPU por solicitud y 5 millones de filas leídas al día. Cada pantalla nueva se mide con el historial cargado (unos 7.000 pedidos).
- Estados de un pedido: Pendiente_Confirmacion → Confirmado → En_Ruta → Entregado; también Cancelado, Fuera_de_zona y "no se pudo entregar".
- Cobros: pendiente → informado → verificado. Ventas, cobros y caja son cosas distintas.
- No existen hoy: inventario físico de la planta, costos ni cuentas por pagar, ni roles distintos dentro del panel.

## Brand Commitments

- Nombre: **Brunen**. Color de marca: el azul del agua (`#0b6cb0`), una gota como símbolo (`panel/iconos`).
- Referencias visuales que Franco pidió seguir: maquetas V07 y V08 (`docs/img/maquetas/`), conceptuales: orientan jerarquía, navegación y componentes, no datos.
- Tono: español de Chile, cercano y claro, sin tecnicismos.

## Evidence on Hand

- Base de prueba con 6.879 pedidos inventados para ver el panel con volumen (`.wrangler/medir/`, preview `panel-carga`).
- No hay testimonios, logos de clientes ni cifras reales en el repo, y no se inventan.

## Product Principles

1. Ninguna cifra sin fuente: lo que se muestra sale de la base y se puede abrir.
2. Lo primero que se ve es lo que hay que hacer ahora.
3. Lo dudoso lo decide una persona; la pantalla se lo pone delante.
4. Lo que no existe no aparece como si existiera.
5. Gratis y liviano: nada que gaste el plan gratis o sume costo mensual.

## Accessibility & Inclusion

Contraste AA en modo claro y oscuro, objetivos táctiles de 44 px en el teléfono, todo usable con teclado *(inferido de las decisiones D140 y D145)*.
