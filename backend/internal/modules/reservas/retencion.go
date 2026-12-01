package reservas

import (
	"context"
	"errors"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/jdpaz-sys/futbol-digibyte-peru/backend/internal/db"
)

func (r *PostgresRepository) alertarValidacionDemorada(ctx context.Context, batch int) ([]PushMessage, error) {
	const sql = `
		WITH candidatos AS (
			SELECT id, complejo_id FROM reservas
			WHERE estado = 'POR_VALIDAR' AND alerta_sla_enviada_at IS NULL
			  AND por_validar_desde < NOW() - interval '30 minutes'
			ORDER BY por_validar_desde LIMIT $1 FOR UPDATE SKIP LOCKED
		), marcadas AS (
			UPDATE reservas r SET alerta_sla_enviada_at = NOW()
			FROM candidatos a WHERE r.id = a.id RETURNING r.id, r.complejo_id
		)
		INSERT INTO notificaciones (usuario_id, complejo_id, reserva_id, tipo, titulo, mensaje)
		SELECT c.dueno_id, r.complejo_id, r.id, 'RESERVA_SLA_VALIDACION', 'Reserva pendiente de revisión',
		       'Tienes una solicitud que lleva más de 30 minutos esperando revisión.'
		FROM marcadas r JOIN complejos c ON c.id = r.complejo_id
		RETURNING usuario_id, complejo_id, reserva_id, tipo, titulo, mensaje`
	rows, err := r.pool.Query(ctx, sql, batch)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var messages []PushMessage
	for rows.Next() {
		var msg PushMessage
		if err := rows.Scan(&msg.UsuarioID, &msg.ComplejoID, &msg.ReservaID, &msg.Tipo, &msg.Titulo, &msg.Mensaje); err != nil {
			return nil, err
		}
		messages = append(messages, msg)
	}
	return messages, rows.Err()
}

func (r *PostgresRepository) aplicarRetencion(ctx context.Context, storage db.FileStorage, batch int) error {
	_, notificationErr := r.pool.Exec(ctx, `
		DELETE FROM notificaciones WHERE id IN (
			SELECT id FROM notificaciones WHERE created_at < NOW() - interval '30 days'
			  AND leida_at IS NOT NULL ORDER BY created_at LIMIT $1 FOR UPDATE SKIP LOCKED
		)`, batch)
	if storage == nil {
		return notificationErr
	}

	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return errors.Join(notificationErr, err)
	}
	defer tx.Rollback(ctx)
	const sql = `
		SELECT cp.id, cp.evidencia_storage_key
		FROM comprobantes_pago cp JOIN reservas r ON r.id = cp.reserva_id
		WHERE cp.imagen_purgada_at IS NULL
		  AND (cp.evidencia_storage_key IS NOT NULL OR cp.evidencia_url IS NOT NULL)
		  AND r.estado IN ('COMPLETADA', 'NO_SHOW', 'CANCELADA', 'RECHAZADA', 'EXPIRADA')
		  AND COALESCE(r.cancelado_at, r.checkin_at, (
			SELECT a.created_at FROM reserva_auditoria a
			WHERE a.reserva_id = r.id AND a.estado_nuevo = r.estado
			ORDER BY a.created_at DESC LIMIT 1
		  ), r.updated_at) < NOW() - interval '30 days'
		ORDER BY cp.created_at, cp.id LIMIT $1 FOR UPDATE OF cp SKIP LOCKED`
	type evidence struct {
		ID  uuid.UUID
		Key *string
	}
	rows, err := tx.Query(ctx, sql, batch)
	if err != nil {
		return errors.Join(notificationErr, err)
	}
	items, err := pgx.CollectRows(rows, pgx.RowToStructByPos[evidence])
	if err != nil {
		return errors.Join(notificationErr, err)
	}
	var deletionErrors []error
	for _, item := range items {
		if item.Key != nil && *item.Key != "" {
			if err := storage.Delete(ctx, *item.Key); err != nil && !errors.Is(err, db.ErrObjectNotFound) {
				deletionErrors = append(deletionErrors, fmt.Errorf("purgando comprobante %s: %w", item.ID, err))
				continue
			}
		}
		if _, err := tx.Exec(ctx, `UPDATE comprobantes_pago SET imagen_purgada_at = NOW(),
			evidencia_storage_key = NULL, evidencia_url = NULL WHERE id = $1`, item.ID); err != nil {
			return errors.Join(notificationErr, err, errors.Join(deletionErrors...))
		}
	}
	return errors.Join(notificationErr, tx.Commit(ctx), errors.Join(deletionErrors...))
}
