-- La nota que deja el repartidor al entregar (D91, D209). Si faltan vacíos, ahí va el motivo, y la oficina lo ve en el
-- cierre del día sin abrir el historial de cada pedido. Vacío = sin nota.

ALTER TABLE pedidos ADD COLUMN nota_entrega TEXT NOT NULL DEFAULT '';
