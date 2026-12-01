BEGIN;

ALTER TABLE reservas
    ADD COLUMN IF NOT EXISTS monto_adelanto_externo_cobrado NUMERIC(10,2),
    DROP CONSTRAINT IF EXISTS chk_reservas_adelanto_externo_cobrado,
    ADD CONSTRAINT chk_reservas_adelanto_externo_cobrado CHECK (
        monto_adelanto_externo_cobrado IS NULL
        OR (origen = 'EXTERNA' AND monto_adelanto_externo_cobrado >= monto_adelanto)
    );

UPDATE reservas SET reembolso_pendiente = false WHERE reembolso_pendiente;

ALTER TABLE reservas
    DROP CONSTRAINT IF EXISTS chk_reservas_sin_reembolso_pendiente,
    ADD CONSTRAINT chk_reservas_sin_reembolso_pendiente CHECK (NOT reembolso_pendiente);

COMMIT;
