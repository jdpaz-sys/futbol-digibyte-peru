BEGIN;
DROP INDEX IF EXISTS idx_notificaciones_retencion, idx_reservas_alerta_sla, idx_reservas_historial,
    idx_reservas_agenda_activa, idx_comprobantes_purga, idx_complejos_orden_publicos,
    idx_complejos_direccion_trgm, idx_complejos_referencias_trgm, idx_complejos_nombre_trgm, idx_complejos_distrito_trgm, idx_complejos_provincia_trgm;
DROP TRIGGER IF EXISTS trg_capturar_admin_audit ON usuarios;
DROP TRIGGER IF EXISTS trg_capturar_admin_audit ON planes_suscripcion;
DROP TRIGGER IF EXISTS trg_capturar_admin_audit ON complejos;
DROP TRIGGER IF EXISTS trg_capturar_admin_audit ON suscripciones_historial;
DROP FUNCTION IF EXISTS fn_capturar_admin_audit();
DROP TABLE IF EXISTS admin_audit;
DROP FUNCTION IF EXISTS fn_admin_audit_append_only();
DROP TRIGGER IF EXISTS trg_reserva_auditoria_actor_rol ON reserva_auditoria;
DROP FUNCTION IF EXISTS fn_reserva_auditoria_actor_rol();
ALTER TABLE reserva_auditoria DROP COLUMN IF EXISTS actor_rol,
    DROP CONSTRAINT IF EXISTS reserva_auditoria_reserva_id_fkey,
    DROP CONSTRAINT IF EXISTS reserva_auditoria_complejo_id_fkey,
    DROP CONSTRAINT IF EXISTS reserva_auditoria_actor_id_fkey;
ALTER TABLE reserva_auditoria
    ADD CONSTRAINT reserva_auditoria_reserva_id_fkey FOREIGN KEY (reserva_id) REFERENCES reservas(id) ON DELETE CASCADE,
    ADD CONSTRAINT reserva_auditoria_complejo_id_fkey FOREIGN KEY (complejo_id) REFERENCES complejos(id) ON DELETE CASCADE,
    ADD CONSTRAINT reserva_auditoria_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES usuarios(id) ON DELETE SET NULL;
ALTER TABLE comprobantes_pago DROP COLUMN IF EXISTS monto_conciliado, DROP COLUMN IF EXISTS imagen_purgada_at,
    DROP CONSTRAINT IF EXISTS fk_comprobantes_reserva_complejo;
ALTER TABLE comprobantes_pago ADD CONSTRAINT fk_comprobantes_reserva_complejo FOREIGN KEY (reserva_id, complejo_id)
    REFERENCES reservas(id, complejo_id) ON DELETE CASCADE;
ALTER TABLE reservas DROP COLUMN IF EXISTS falta_contabilizada, DROP COLUMN IF EXISTS alerta_sla_enviada_at,
    DROP CONSTRAINT IF EXISTS ex_reservas_cancha_no_solape;
ALTER TABLE reservas ADD CONSTRAINT ex_reservas_cancha_no_solape EXCLUDE USING gist (
    cancha_id WITH =, rango_horario WITH &&
) WHERE (estado IN ('PENDIENTE_PAGO', 'POR_VALIDAR', 'CONFIRMADA'));
DROP TABLE IF EXISTS jugador_faltas_complejo, recepcionistas_complejo;
ALTER TABLE complejos DROP COLUMN IF EXISTS modalidad_pago, DROP COLUMN IF EXISTS margen_anticipacion_min,
    DROP COLUMN IF EXISTS exigir_adelanto_si_4_faltas;
ALTER TABLE usuarios DROP COLUMN IF EXISTS session_version, DROP CONSTRAINT IF EXISTS chk_usuarios_rol;
ALTER TABLE usuarios ADD CONSTRAINT chk_usuarios_rol CHECK (rol IN ('SUPER_ADMIN', 'DUENO', 'JUGADOR'));
COMMIT;
