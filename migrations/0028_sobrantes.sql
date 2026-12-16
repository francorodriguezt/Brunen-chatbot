-- Bidones llenos que quedaron en el furgón al terminar el día (D160): "saca 60, sobran 5, al día siguiente saca 55".
-- Los anota una persona en el panel, por tamaño; un día sin fila es un día que nadie anotó (no es lo mismo que cero).
CREATE TABLE sobrantes (
  fecha TEXT PRIMARY KEY,          -- día de reparto, YYYY-MM-DD
  de_20l INTEGER NOT NULL DEFAULT 0 CHECK (de_20l BETWEEN 0 AND 500),
  de_12l INTEGER NOT NULL DEFAULT 0 CHECK (de_12l BETWEEN 0 AND 500),
  de_10l INTEGER NOT NULL DEFAULT 0 CHECK (de_10l BETWEEN 0 AND 500),
  anotado_por TEXT NOT NULL,
  anotado_en INTEGER NOT NULL
);
