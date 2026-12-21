-- Foto opcional al entregar (D199): cuándo la mandó el repartidor. La foto va en Workers KV y se borra sola a los 30 días;
-- aquí queda solo la fecha, para saber si hay una que mostrar. Vacío = sin foto.

ALTER TABLE pedidos ADD COLUMN foto_entrega_en INTEGER;
