-- Qué avisos recibe cada teléfono (D152): 1 = también los pedidos por confirmar, los clientes que esperan y las entregas
-- que no se pudieron hacer; 0 = solo los urgentes (reclamos y fallas del sistema).
ALTER TABLE suscripciones_push ADD COLUMN todos_los_avisos INTEGER NOT NULL DEFAULT 1;
