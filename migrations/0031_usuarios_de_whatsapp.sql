-- Clientes con nombre de usuario de WhatsApp (D169). Desde 2026 un cliente puede ocultar su teléfono: Meta manda entonces
-- un identificador propio de cada negocio (BSUID, por ejemplo "CL.134912…") en vez del número. Aquí queda a qué teléfono
-- corresponde, solo cuando WhatsApp lo confirmó: el cliente lo compartió con el botón, o un aviso trajo los dos a la vez.
-- Un teléfono escrito a mano nunca entra: podría ser el de otra persona. Se borra con los datos del cliente (D87).
-- Solo agrega una tabla. Sin ella el bot funciona igual, pero le vuelve a pedir el teléfono a quien lo tiene oculto.
CREATE TABLE IF NOT EXISTS usuarios_whatsapp (
  usuario TEXT PRIMARY KEY,
  telefono TEXT NOT NULL,
  visto_en INTEGER NOT NULL
);
