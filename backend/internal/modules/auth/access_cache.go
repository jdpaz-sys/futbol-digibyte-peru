package auth

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/redis/go-redis/v9"

	apphttp "github.com/jdpaz-sys/futbol-digibyte-peru/backend/internal/http"
)

const accessStatePrefix = "auth:v2:user_state:"
const accessStateTTL = 10 * time.Second

func (r *PostgresRepository) WithAccessCache(client *redis.Client) *PostgresRepository {
	r.accessCache = client
	return r
}

// InvalidateAccessState runs while the user's row is write-locked, before commit.
func (r *PostgresRepository) InvalidateAccessState(ctx context.Context, id uuid.UUID) error {
	if r.accessCache == nil {
		return nil
	}
	if err := r.accessCache.Del(ctx, accessStatePrefix+id.String()).Err(); err != nil {
		return fmt.Errorf("%w: %v", ErrSessionStateUnavailable, err)
	}
	return nil
}

type userStateQuerier interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}

func accessStateValue(actor apphttp.AuthUser) string {
	var venue uuid.UUID
	if actor.Rol == apphttp.RoleRecepcionista && actor.ComplejoID != nil {
		venue = *actor.ComplejoID
	}
	return fmt.Sprintf("%s:%d:%s", actor.Rol, actor.SessionVersion, venue)
}

var fillAccessStateScript = redis.NewScript(`
if redis.call("GET", KEYS[1]) == ARGV[1] then
	redis.call("SET", KEYS[1], ARGV[2], "PX", ARGV[3])
end
return 1
`)

func (r *PostgresRepository) validateAccess(ctx context.Context, actor apphttp.AuthUser) error {
	if r.accessCache == nil {
		return validateAccessState(ctx, r.pool, actor)
	}
	key, expected := accessStatePrefix+actor.UserID.String(), accessStateValue(actor)
	cached, err := r.accessCache.Get(ctx, key).Result()
	if err == nil && cached == expected {
		return nil
	}
	if err == redis.Nil {
		marker := "?" + uuid.NewString()
		if created, err := r.accessCache.SetNX(ctx, key, marker, accessStateTTL).Result(); err == nil && created {
			cached = marker
		}
	}
	if !strings.HasPrefix(cached, "?") {
		return validateAccessState(ctx, r.pool, actor)
	}

	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return ErrInvalidToken
	}
	defer tx.Rollback(ctx)

	// Fill a cache miss under a shared row lock. Invalidation and version updates
	// run under a conflicting lock, so a paused read can't restore a revoked state.
	var locked uuid.UUID
	if err := tx.QueryRow(ctx, `SELECT id FROM usuarios WHERE id = $1 FOR SHARE`, actor.UserID).Scan(&locked); err != nil {
		return ErrInvalidToken
	}
	if err := validateAccessState(ctx, tx, actor); err != nil {
		return err
	}
	_ = fillAccessStateScript.Run(ctx, r.accessCache, []string{key}, cached, expected, accessStateTTL.Milliseconds()).Err()
	return tx.Commit(ctx)
}

func validateAccessState(ctx context.Context, q userStateQuerier, actor apphttp.AuthUser) error {
	var valid bool
	err := q.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM usuarios u
		WHERE u.id = $1 AND u.rol = $2 AND u.session_version = $3 AND u.activo
		  AND (u.rol <> 'RECEPCIONISTA' OR EXISTS (SELECT 1 FROM recepcionistas_complejo r
		    WHERE r.usuario_id = u.id AND r.complejo_id = $4 AND r.activo)))`,
		actor.UserID, actor.Rol, actor.SessionVersion, actor.ComplejoID).Scan(&valid)
	if err != nil || !valid {
		return ErrInvalidToken
	}
	return nil
}
