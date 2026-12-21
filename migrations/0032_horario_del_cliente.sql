-- Horario en que recibe cada cliente (D185): "recibe de 9:00 a 13:00". Lo escribe la oficina en su ficha y el repartidor lo ve
-- junto a las notas de la parada. Vacío = a cualquier hora del reparto. Sin estas columnas todo funciona como antes.

ALTER TABLE clientes ADD COLUMN recibe_desde TEXT NOT NULL DEFAULT ''; -- HH:MM
ALTER TABLE clientes ADD COLUMN recibe_hasta TEXT NOT NULL DEFAULT ''; -- HH:MM
