package db

import (
	"context"

	"github.com/jackc/pgx/v5"

	apphttp "github.com/jdpaz-sys/futbol-digibyte-peru/backend/internal/http"
)

// SetAdminAuditContext propagates authenticated request metadata for this transaction only.
func SetAdminAuditContext(ctx context.Context, tx pgx.Tx, reason *string) error {
	actor, ok := apphttp.AuthUserFromContext(ctx)
	if !ok || actor.Rol != apphttp.RoleSuperAdmin {
		return nil
	}
	_, err := tx.Exec(ctx, `SELECT set_config('fdp.admin_actor', $1, true),
		set_config('fdp.admin_ip', $2, true), set_config('fdp.admin_user_agent', $3, true),
		set_config('fdp.admin_request_id', $4, true), set_config('fdp.admin_motivo', COALESCE($5::text, ''), true)`,
		actor.UserID.String(), actor.IP, actor.UserAgent, actor.RequestID, reason)
	return err
}
