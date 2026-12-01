BEGIN;

CREATE EXTENSION IF NOT EXISTS pg_trgm;

ALTER TABLE usuarios
    ADD COLUMN IF NOT EXISTS session_version INTEGER NOT NULL DEFAULT 1,
    DROP CONSTRAINT IF EXISTS chk_usuarios_rol;
ALTER TABLE usuarios ADD CONSTRAINT chk_usuarios_rol
    CHECK (rol IN ('SUPER_ADMIN', 'DUENO', 'JUGADOR', 'RECEPCIONISTA'));

-- Preserve the payment configuration of existing venues.
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_attribute
                   WHERE attrelid = 'complejos'::regclass AND attname = 'modalidad_pago' AND NOT attisdropped) THEN
        ALTER TABLE complejos ADD COLUMN modalidad_pago VARCHAR(20) NOT NULL DEFAULT 'CON_ADELANTO';
        ALTER TABLE complejos ALTER COLUMN modalidad_pago SET DEFAULT 'SIN_ADELANTO';
    END IF;
END $$;
ALTER TABLE complejos
    ADD COLUMN IF NOT EXISTS margen_anticipacion_min INTEGER NOT NULL DEFAULT 60,
    ADD COLUMN IF NOT EXISTS exigir_adelanto_si_4_faltas BOOLEAN NOT NULL DEFAULT false,
    DROP CONSTRAINT IF EXISTS chk_complejos_modalidad_pago,
    DROP CONSTRAINT IF EXISTS chk_complejos_margen_anticipacion;
ALTER TABLE complejos
    ADD CONSTRAINT chk_complejos_modalidad_pago CHECK (modalidad_pago IN ('SIN_ADELANTO', 'CON_ADELANTO')),
    ADD CONSTRAINT chk_complejos_margen_anticipacion CHECK (margen_anticipacion_min >= 0);

CREATE TABLE IF NOT EXISTS recepcionistas_complejo (
    usuario_id UUID PRIMARY KEY REFERENCES usuarios(id) ON DELETE RESTRICT,
    complejo_id UUID NOT NULL REFERENCES complejos(id) ON DELETE RESTRICT,
    activo BOOLEAN NOT NULL DEFAULT true,
    creado_por UUID NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_recepcionistas_complejo ON recepcionistas_complejo (complejo_id);
DROP TRIGGER IF EXISTS trg_recepcionistas_updated_at ON recepcionistas_complejo;
CREATE TRIGGER trg_recepcionistas_updated_at BEFORE UPDATE ON recepcionistas_complejo
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

CREATE TABLE IF NOT EXISTS jugador_faltas_complejo (
    jugador_id UUID NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT,
    complejo_id UUID NOT NULL REFERENCES complejos(id) ON DELETE RESTRICT,
    faltas_count INTEGER NOT NULL DEFAULT 0 CHECK (faltas_count >= 0),
    ultima_falta_at TIMESTAMPTZ,
    alerta_umbral_enviada_at TIMESTAMPTZ,
    PRIMARY KEY (jugador_id, complejo_id)
);
ALTER TABLE reservas
    ADD COLUMN IF NOT EXISTS falta_contabilizada BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS alerta_sla_enviada_at TIMESTAMPTZ,
    DROP CONSTRAINT IF EXISTS ex_reservas_cancha_no_solape;
ALTER TABLE reservas ADD CONSTRAINT ex_reservas_cancha_no_solape EXCLUDE USING gist (
    cancha_id WITH =, rango_horario WITH &&
) WHERE (estado IN ('PENDIENTE_PAGO', 'POR_VALIDAR', 'CONFIRMADA', 'COMPLETADA'));

ALTER TABLE comprobantes_pago
    ADD COLUMN IF NOT EXISTS monto_conciliado NUMERIC(10,2),
    ADD COLUMN IF NOT EXISTS imagen_purgada_at TIMESTAMPTZ,
    DROP CONSTRAINT IF EXISTS fk_comprobantes_reserva_complejo,
    DROP CONSTRAINT IF EXISTS chk_comprobantes_conciliacion,
    DROP CONSTRAINT IF EXISTS chk_comprobantes_imagen_purgada;
UPDATE comprobantes_pago SET monto_conciliado = monto_declarado
    WHERE estado_revision = 'APROBADO' AND monto_conciliado IS NULL;
ALTER TABLE comprobantes_pago
    ADD CONSTRAINT fk_comprobantes_reserva_complejo FOREIGN KEY (reserva_id, complejo_id)
        REFERENCES reservas(id, complejo_id) ON DELETE RESTRICT,
    ADD CONSTRAINT chk_comprobantes_conciliacion
        CHECK (monto_conciliado IS NULL OR monto_conciliado = monto_declarado),
    ADD CONSTRAINT chk_comprobantes_imagen_purgada
        CHECK (imagen_purgada_at IS NULL OR (evidencia_url IS NULL AND evidencia_storage_key IS NULL));

ALTER TABLE reserva_auditoria
    ADD COLUMN IF NOT EXISTS actor_rol VARCHAR(20),
    DROP CONSTRAINT IF EXISTS reserva_auditoria_reserva_id_fkey,
    DROP CONSTRAINT IF EXISTS reserva_auditoria_complejo_id_fkey,
    DROP CONSTRAINT IF EXISTS reserva_auditoria_actor_id_fkey,
    DROP CONSTRAINT IF EXISTS chk_reserva_auditoria_actor_rol;
UPDATE reserva_auditoria a SET actor_rol = u.rol FROM usuarios u
    WHERE a.actor_id = u.id AND a.actor_rol IS NULL;
UPDATE reserva_auditoria SET actor_rol = 'SISTEMA' WHERE actor_rol IS NULL;
ALTER TABLE reserva_auditoria
    ALTER COLUMN actor_rol SET NOT NULL,
    ADD CONSTRAINT reserva_auditoria_reserva_id_fkey FOREIGN KEY (reserva_id) REFERENCES reservas(id) ON DELETE RESTRICT,
    ADD CONSTRAINT reserva_auditoria_complejo_id_fkey FOREIGN KEY (complejo_id) REFERENCES complejos(id) ON DELETE RESTRICT,
    ADD CONSTRAINT reserva_auditoria_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES usuarios(id) ON DELETE RESTRICT,
    ADD CONSTRAINT chk_reserva_auditoria_actor_rol CHECK (
        (actor_id IS NULL AND actor_rol = 'SISTEMA') OR
        (actor_id IS NOT NULL AND actor_rol IN ('SUPER_ADMIN', 'DUENO', 'JUGADOR', 'RECEPCIONISTA'))
    );

CREATE OR REPLACE FUNCTION fn_reserva_auditoria_actor_rol() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    NEW.actor_rol := COALESCE((SELECT rol FROM usuarios WHERE id = NEW.actor_id), 'SISTEMA');
    RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_reserva_auditoria_actor_rol ON reserva_auditoria;
CREATE TRIGGER trg_reserva_auditoria_actor_rol BEFORE INSERT ON reserva_auditoria
    FOR EACH ROW EXECUTE FUNCTION fn_reserva_auditoria_actor_rol();

CREATE TABLE IF NOT EXISTS admin_audit (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    actor_id UUID NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT,
    accion TEXT NOT NULL,
    entidad TEXT NOT NULL,
    entidad_id UUID NOT NULL,
    antes_json JSONB,
    despues_json JSONB,
    motivo TEXT,
    ip INET,
    user_agent TEXT,
    request_id TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_admin_audit_entidad ON admin_audit (entidad, entidad_id, created_at DESC);
CREATE OR REPLACE FUNCTION fn_admin_audit_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'admin_audit es de solo inserción';
END $$;
DROP TRIGGER IF EXISTS trg_admin_audit_append_only ON admin_audit;
CREATE TRIGGER trg_admin_audit_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON admin_audit
    FOR EACH STATEMENT EXECUTE FUNCTION fn_admin_audit_append_only();

CREATE OR REPLACE FUNCTION fn_capturar_admin_audit() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    actor UUID := NULLIF(current_setting('fdp.admin_actor', true), '')::uuid;
    anterior JSONB;
    posterior JSONB;
BEGIN
    IF actor IS NULL THEN
        RETURN NULL;
    END IF;
    IF TG_OP <> 'INSERT' THEN
        anterior := to_jsonb(OLD) - 'password_hash';
    END IF;
    IF TG_OP <> 'DELETE' THEN
        posterior := to_jsonb(NEW) - 'password_hash';
    END IF;
    INSERT INTO admin_audit (actor_id, accion, entidad, entidad_id, antes_json, despues_json, motivo, ip, user_agent, request_id)
    VALUES (actor, TG_OP, TG_TABLE_NAME, COALESCE(posterior->>'id', anterior->>'id')::uuid, anterior, posterior,
        NULLIF(current_setting('fdp.admin_motivo', true), ''),
        CASE WHEN pg_input_is_valid(NULLIF(current_setting('fdp.admin_ip', true), ''), 'inet')
             THEN current_setting('fdp.admin_ip', true)::inet END,
        NULLIF(current_setting('fdp.admin_user_agent', true), ''),
        NULLIF(current_setting('fdp.admin_request_id', true), ''));
    RETURN NULL;
END $$;

DO $$
DECLARE tabla text;
BEGIN
    FOREACH tabla IN ARRAY ARRAY['usuarios', 'planes_suscripcion', 'complejos', 'suscripciones_historial'] LOOP
        EXECUTE format('DROP TRIGGER IF EXISTS trg_capturar_admin_audit ON %I', tabla);
        EXECUTE format('CREATE TRIGGER trg_capturar_admin_audit AFTER INSERT OR UPDATE OR DELETE ON %I
            FOR EACH ROW EXECUTE FUNCTION fn_capturar_admin_audit()', tabla);
    END LOOP;
END $$;

WITH activas AS (
    SELECT id, row_number() OVER (PARTITION BY usuario_id ORDER BY updated_at DESC, id) AS numero
    FROM push_subscriptions WHERE activa
)
UPDATE push_subscriptions p SET activa = false
FROM activas a WHERE p.id = a.id AND a.numero > 5;

CREATE INDEX IF NOT EXISTS idx_complejos_direccion_trgm ON complejos USING gin (LOWER(COALESCE(direccion_escrita, '')) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_complejos_referencias_trgm ON complejos USING gin (LOWER(COALESCE(referencias, '')) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_complejos_orden_publicos ON complejos (LOWER(nombre), id)
    WHERE publicado AND ubicacion IS NOT NULL AND estado_suscripcion IN ('PRUEBA', 'ACTIVA');
CREATE INDEX IF NOT EXISTS idx_comprobantes_purga ON comprobantes_pago (created_at, id)
    WHERE imagen_purgada_at IS NULL AND (evidencia_storage_key IS NOT NULL OR evidencia_url IS NOT NULL);
CREATE INDEX IF NOT EXISTS idx_complejos_nombre_trgm ON complejos USING gin (LOWER(nombre) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_complejos_distrito_trgm ON complejos USING gin (LOWER(distrito) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_complejos_provincia_trgm ON complejos USING gin (LOWER(provincia) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_reservas_agenda_activa ON reservas (complejo_id, lower(rango_horario), id)
    WHERE estado IN ('PENDIENTE_PAGO', 'POR_VALIDAR', 'CONFIRMADA');
CREATE INDEX IF NOT EXISTS idx_reservas_historial ON reservas (complejo_id, lower(rango_horario), id)
    WHERE estado IN ('COMPLETADA', 'CANCELADA', 'NO_SHOW', 'EXPIRADA', 'RECHAZADA');
CREATE INDEX IF NOT EXISTS idx_reservas_alerta_sla ON reservas (por_validar_desde)
    WHERE estado = 'POR_VALIDAR' AND alerta_sla_enviada_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_notificaciones_retencion ON notificaciones (created_at);
COMMIT;
