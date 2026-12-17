-- Índice para la pestaña Cobros con el historial cargado (D167). "Lo que deben los clientes" mira los pedidos entregados
-- que no están pagados: son pocos, pero sin este índice se leían todos los entregados de la historia (unas 7.000 filas
-- cada minuto con la pestaña abierta). Es parcial: solo guarda los que cumplen la condición, así que ocupa casi nada y un
-- pedido sale de él al quedar pagado. La condición tiene que estar escrita igual en la consulta (`saldos`, src/cobros.ts).
-- No cambia ningún dato: se puede aplicar sin riesgo y quitar con DROP INDEX. Sin él todo funciona, solo lee más.
-- El estado va adelante porque, sin él, SQLite prefería el índice de siempre (comprobado con EXPLAIN QUERY PLAN).
CREATE INDEX IF NOT EXISTS idx_pedidos_por_cobrar ON pedidos (estado, cliente_id)
  WHERE total IS NOT NULL AND estado_pago != 'pagado';
