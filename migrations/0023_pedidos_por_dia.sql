-- El panel, el reparto y la tarea programada filtran los pedidos por el día de entrega: el confirmado o, si no hay, el
-- propuesto. Sin este índice cada pantalla recorría la tabla entera, y con el historial cargado "Hoy" (que se vuelve a
-- pedir cada minuto) agotaba en pocas horas las 5 millones de filas leídas al día del plan gratis (D122).
-- La expresión tiene que ser exactamente la misma que usan las consultas para que SQLite lo aproveche.
CREATE INDEX IF NOT EXISTS idx_pedidos_dia ON pedidos (COALESCE(fecha_confirmada, fecha_entrega));
