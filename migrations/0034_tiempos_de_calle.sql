-- Cuánto se demora ir por las calles entre zonas de la ciudad (D204). Son datos públicos, calculados una vez en el
-- computador con las calles de OpenStreetMap (scripts/calles/): no tienen nada de clientes.
-- Una fila por zona (cuadrícula de unos 450 metros). `hacia` lleva dos caracteres por cada zona de destino, en el orden de
-- `celda`: cuántos minutos por kilómetro y cuánto rodeo. Con la tabla vacía, todo se estima en línea recta, como antes.

CREATE TABLE IF NOT EXISTS tiempos_de_calle (
  celda INTEGER PRIMARY KEY,
  hacia TEXT NOT NULL
);

-- Una sola fila: las zonas que hay, en orden, para no leer la tabla entera.
CREATE TABLE IF NOT EXISTS zonas_de_calle (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  celdas TEXT NOT NULL,
  calculado_en TEXT NOT NULL
);
