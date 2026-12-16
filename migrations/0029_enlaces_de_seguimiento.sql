-- Link de seguimiento (D163): un código al azar por pedido, para que el cliente vea en qué va sin volver a escribir. No
-- guarda ningún dato suyo. Se borran a los 30 días, al crear otro.
CREATE TABLE enlaces_seguimiento (
  token TEXT PRIMARY KEY,
  pedido_id TEXT NOT NULL UNIQUE,
  creado_en INTEGER NOT NULL
);
