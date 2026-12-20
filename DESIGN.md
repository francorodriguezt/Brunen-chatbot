---
name: Brunen Panel
description: Tablero de operaciones y finanzas de un reparto de agua en bidones.
colors:
  agua: "#0b6cb0"
  agua-suave: "#e4f1fb"
  noche-lateral: "#0b2f4f"
  lateral-texto: "#b9cfe2"
  fondo-niebla: "#f3f7fb"
  superficie: "#ffffff"
  tinta: "#14202b"
  tinta-suave: "#566676"
  borde: "#d6e1eb"
  borde-control: "#8094a7"
  entregado: "#17794a"
  por-confirmar: "#7a5200"
  ambar-grafico: "#d99a14"
  problema: "#b3261e"
  barra-grafico: "#9cc6e6"
  barra-clara: "#d3e6f5"
typography:
  titulo-vista:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  cifra:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "2rem"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "-0.02em"
  titulo-tarjeta:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "1rem"
    fontWeight: 700
    lineHeight: 1.3
  cuerpo:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.45
  detalle:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "0.88rem"
    fontWeight: 400
    lineHeight: 1.4
  codigo:
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
    fontSize: "0.85rem"
    fontWeight: 400
    lineHeight: 1.45
rounded:
  control: "8px"
  boton: "10px"
  tarjeta: "14px"
  pastilla: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "14px"
  lg: "16px"
  xl: "28px"
components:
  boton-principal:
    backgroundColor: "{colors.agua}"
    textColor: "{colors.superficie}"
    rounded: "{rounded.boton}"
    padding: "9px 16px"
    height: "44px"
  boton:
    backgroundColor: "{colors.superficie}"
    textColor: "{colors.tinta}"
    rounded: "{rounded.boton}"
    padding: "9px 16px"
    height: "44px"
  cifra:
    backgroundColor: "{colors.superficie}"
    textColor: "{colors.tinta}"
    typography: "{typography.cifra}"
    rounded: "{rounded.tarjeta}"
    padding: "16px 18px"
  pestana-lateral-activa:
    backgroundColor: "{colors.agua}"
    textColor: "{colors.superficie}"
    rounded: "{rounded.boton}"
    padding: "11px 12px"
  segmento-activo:
    backgroundColor: "{colors.superficie}"
    textColor: "{colors.tinta}"
    rounded: "{rounded.control}"
    padding: "7px 14px"
---

# Design System: Brunen Panel

## Overview

El panel de administración de Brunen es un tablero de operaciones: la operadora y el dueño lo abren para saber cómo va el día y qué hay que hacer ahora. Sigue las maquetas V07 y V08 que pidió Franco (`docs/img/maquetas/`): una barra lateral azul profundo en el computador, una barra azul de la marca arriba y la navegación abajo en el teléfono, y tarjetas blancas sobre un fondo gris azulado. Es una pantalla de trabajo (modo Operate): la marca vive en el azul del agua y en los detalles, no en adornos.

La regla que manda sobre todas: **ninguna cifra sin fuente**. Cada número sale de la base y, cuando se toca, abre la lista de pedidos que lo forman. Lo que no existe (inventario físico, costos, utilidad) no se dibuja.

## Colors

### Primary
- **Agua** (`#0b6cb0`): la única acción y la selección. El botón principal, la pestaña activa, la barra de hoy en el gráfico y lo cobrado.

### Neutral
- **Noche lateral** (`#0b2f4f`) con texto **lateral** (`#b9cfe2`): la barra lateral del computador.
- **Fondo niebla** (`#f3f7fb`), **superficie** blanca, **tinta** (`#14202b`) y **tinta suave** (`#566676`) para lo secundario.

### Estados
- **Entregado** (`#17794a`), **por confirmar** (`#7a5200` en texto, `#d99a14` en el anillo), **problema** (`#b3261e`). Siempre van con su texto o su número: el color nunca es el único dato.

### Named Rules
**La regla del color que significa algo.** Una cifra en calma queda neutra; solo se tiñe cuando pide atención (ámbar) o hay un problema (rojo). Si todo tuviera color, nada lo tendría.

En modo oscuro el mismo sistema pasa a superficies azul tinta (`#16212c`) y un agua más clara (`#5fb4ee`); los valores viven en `panel/estilos.css` y `panel/admin/tablero.css`.

## Typography

Una sola familia, la del sistema (`system-ui`): es una pantalla de trabajo y en el iPhone se ve como iOS.

### Hierarchy
- **Título de vista** (1,75 rem, 700): el día o el nombre de la sección.
- **Cifra** (2 rem, 700, números tabulares; 1,6 rem en el teléfono).
- **Título de tarjeta** (1 rem, 700).
- **Cuerpo** (1 rem) y **detalle** (0,88 rem, tinta suave).
- **Código** (0,85 rem, monoespaciada, tinta suave): solo el identificador de un pedido (`P261028-3K7Q9`, clase `.id`), para leerlo y dictarlo letra por letra. No se usa para nada más.

### Named Rules
**La regla de los números alineados.** Montos, cantidades y ejes usan `font-variant-numeric: tabular-nums`, para que se comparen de un vistazo.

## Layout

- Computador (64 rem o más): barra lateral fija de 15 rem; el contenido hasta 82 rem de ancho. Cuatro cifras en fila; los gráficos en dos columnas (1,65 : 1) y los desgloses en tres.
- Tablet: pestañas arriba con ícono.
- Teléfono (520 px o menos): barra azul arriba, pestañas abajo con el ícono sobre el nombre, cifras de a dos, todo en una columna.
- Orden de Hoy: cifras, luego "Lo que hay que hacer", luego los gráficos. Primero lo que pide una acción.

## Elevation & Depth

Una sola sombra suave (`0 1px 2px` y `0 2px 8px` con 5–6 % de opacidad) bajo tarjetas y cifras, que desaparece en modo oscuro. La profundidad la marcan el borde de 1 px y el contraste entre el fondo niebla y la superficie.

## Shapes

Tarjetas y cifras con 14 px de radio, botones y pestañas con 10 px, segmentos con 8 px y barras de avance con extremos redondos. Los íconos son trazos de 2 px en una grilla de 24, dibujados para Brunen (`<symbol>` en `panel/admin/index.html`).

## Components

### Cifra
Tarjeta-botón con ícono en un círculo, título, número grande y detalle. Al tocarla abre su lista; sin acción se dibuja como `div`, nunca como botón deshabilitado.

### Gráfico de barras
SVG dibujado al ancho real de su espacio (12 unidades = 12 px), con dos guías punteadas. La barra de hoy va en agua; en Finanzas, lo cobrado es la parte sólida y lo que falta, la clara. Cada barra trae su detalle en `<title>`.

### Anillo de estados
Solo cuando hay pedidos: entregados, en reparto, por confirmar y no se pudo, con la leyenda y la cantidad al lado.

### Segmentos
Grupo de botones con `aria-pressed` sobre un fondo gris: Resumen / Cobros del día y el período de Finanzas.

### Navegación
Pestañas con ícono y nombre. En el computador, lateral con la activa en agua; en el teléfono, abajo con la activa marcada arriba.

## Do's and Don'ts

- **Do** sacar cada cifra de la base y que se pueda abrir.
- **Do** nombrar distinto lo vendido, lo cobrado, lo verificado y la deuda, con su definición a mano.
- **Do** dibujar los gráficos con SVG por atributos: la política de contenido no deja estilos en línea.
- **Don't** mostrar tendencias en porcentaje ni comparaciones que la base no respalde; la comparación honesta es "hace una semana: N".
- **Don't** mostrar utilidad, margen o inventario hasta que existan los datos.
- **Don't** usar emojis o caracteres como íconos: los íconos son los del sprite.
