-- Fotos de los comprobantes en el panel (D132). La foto vive en Workers KV (espacio COMPROBANTES) y se borra sola al
-- cumplir su plazo; aquí queda solo hasta cuándo está, para que el panel muestre el botón "Ver comprobante".
-- NULL = el aviso no tiene foto guardada (no era un comprobante, o el bot no tenía KV o no pudo guardarla).
ALTER TABLE avisos ADD COLUMN comprobante_hasta INTEGER;
