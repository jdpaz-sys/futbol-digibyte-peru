BEGIN;

ALTER TABLE reservas
    DROP CONSTRAINT chk_reservas_sin_reembolso_pendiente,
    DROP CONSTRAINT chk_reservas_adelanto_externo_cobrado,
    DROP COLUMN monto_adelanto_externo_cobrado;

COMMIT;
