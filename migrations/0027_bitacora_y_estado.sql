-- Bitácora del bot (D157): lo que escribió el cliente, lo que entendió el bot y lo que respondió (o habría respondido, si
-- solo estaba leyendo: modo copiloto). Sirve para medir si contesta bien antes y después de abrirlo. Se borra sola a los 30 días.
CREATE TABLE bitacora_bot (
  id INTEGER PRIMARY KEY,
  wamid TEXT NOT NULL UNIQUE,
  creado_en INTEGER NOT NULL,
  telefono TEXT NOT NULL,
  texto TEXT NOT NULL,
  intencion TEXT NOT NULL DEFAULT '',
  respuesta TEXT,                                -- NULL = el bot no contesta ese mensaje
  enviada INTEGER NOT NULL DEFAULT 1,            -- 0 = el bot solo leía: la respuesta no se envió
  con_ia INTEGER NOT NULL DEFAULT 0,
  id_pedido TEXT,
  veredicto TEXT NOT NULL DEFAULT '' CHECK (veredicto IN ('', 'bien', 'mal')),
  nota TEXT NOT NULL DEFAULT '',
  revisado_por TEXT,
  revisado_en INTEGER
);
CREATE INDEX idx_bitacora_bot_creado ON bitacora_bot (creado_en);
CREATE INDEX idx_bitacora_bot_telefono ON bitacora_bot (telefono);

-- Estado de cada parte del sistema (D158). El bot anota aquí su latido en cada vuelta de su tarea programada; la
-- administración lo mira para avisar si el bot se detuvo.
CREATE TABLE estado_sistema (
  clave TEXT PRIMARY KEY,
  valor TEXT NOT NULL,
  actualizado_en INTEGER NOT NULL
);
