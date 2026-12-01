package auth

import (
	"context"
	"errors"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	apphttp "github.com/jdpaz-sys/futbol-digibyte-peru/backend/internal/http"
)

type recepcionista struct {
	ID             uuid.UUID `json:"id"`
	ComplejoID     uuid.UUID `json:"complejo_id"`
	Email          string    `json:"email"`
	NombreCompleto string    `json:"nombre_completo"`
	Telefono       string    `json:"telefono"`
	Activo         bool      `json:"activo"`
	CreadoPor      uuid.UUID `json:"creado_por"`
	CreatedAt      time.Time `json:"created_at"`
	UpdatedAt      time.Time `json:"updated_at"`
}

var errRecepcionistasLimite = errors.New("el complejo admite hasta dos cuentas de recepción")

const recepcionistaSelect = `SELECT u.id, r.complejo_id, u.email, u.nombre_completo,
	u.telefono, r.activo, r.creado_por, r.created_at, r.updated_at
	FROM recepcionistas_complejo r JOIN usuarios u ON u.id = r.usuario_id
	WHERE r.complejo_id = $1`

func (r *PostgresRepository) createRecepcionista(ctx context.Context, v recepcionista, hash string) (recepcionista, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return v, err
	}
	defer tx.Rollback(ctx)
	var locked uuid.UUID
	if err := tx.QueryRow(ctx, `SELECT id FROM complejos WHERE id = $1 AND dueno_id = $2 FOR UPDATE`,
		v.ComplejoID, v.CreadoPor).Scan(&locked); err != nil {
		return v, err
	}
	var count int
	if err := tx.QueryRow(ctx, `SELECT count(*) FROM recepcionistas_complejo WHERE complejo_id = $1`, v.ComplejoID).Scan(&count); err != nil {
		return v, err
	}
	if count >= 2 {
		return v, errRecepcionistasLimite
	}
	if err := tx.QueryRow(ctx, `INSERT INTO usuarios (rol, email, password_hash, nombre_completo, telefono)
			VALUES ('RECEPCIONISTA', $1, $2, $3, $4) RETURNING id`,
		v.Email, hash, v.NombreCompleto, v.Telefono).Scan(&v.ID); err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == pgUniqueViolationCode {
			return v, ErrEmailAlreadyExists
		}
		return v, err
	}
	err = tx.QueryRow(ctx, `INSERT INTO recepcionistas_complejo (usuario_id, complejo_id, creado_por) VALUES ($1, $2, $3)
		RETURNING activo, created_at, updated_at`, v.ID, v.ComplejoID, v.CreadoPor).
		Scan(&v.Activo, &v.CreatedAt, &v.UpdatedAt)
	if err != nil {
		return v, err
	}
	return v, tx.Commit(ctx)
}

func (r *PostgresRepository) setRecepcionistaActivo(ctx context.Context, complejoID, id uuid.UUID, activo bool) (recepcionista, int, error) {
	var result recepcionista
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return result, 0, err
	}
	defer tx.Rollback(ctx)

	var previous bool
	if err := tx.QueryRow(ctx, `SELECT activo FROM recepcionistas_complejo WHERE complejo_id = $1 AND usuario_id = $2 FOR UPDATE`,
		complejoID, id).Scan(&previous); err != nil {
		return result, 0, err
	}
	var version int
	if previous != activo {
		if _, err := tx.Exec(ctx, `UPDATE recepcionistas_complejo SET activo = $3 WHERE complejo_id = $1 AND usuario_id = $2`,
			complejoID, id, activo); err != nil {
			return result, 0, err
		}
		if err := tx.QueryRow(ctx, `UPDATE usuarios SET activo = $2, session_version = session_version + 1
			WHERE id = $1 AND rol = 'RECEPCIONISTA' RETURNING session_version - 1`, id, activo).Scan(&version); err != nil {
			return result, 0, err
		}
		if err := r.InvalidateAccessState(ctx, id); err != nil {
			return result, 0, err
		}
	} else if !activo {
		if err := tx.QueryRow(ctx, `SELECT session_version - 1 FROM usuarios WHERE id = $1`, id).Scan(&version); err != nil {
			return result, 0, err
		}
	}
	err = tx.QueryRow(ctx, recepcionistaSelect+` AND r.usuario_id = $2`, complejoID, id).Scan(
		&result.ID, &result.ComplejoID, &result.Email, &result.NombreCompleto, &result.Telefono,
		&result.Activo, &result.CreadoPor, &result.CreatedAt, &result.UpdatedAt)
	if err != nil {
		return result, 0, err
	}
	return result, version, tx.Commit(ctx)
}

func (h *Handler) RegisterRecepcionistasRoutes(r chi.Router, repo *PostgresRepository) {
	r.Get("/recepcionistas", func(w http.ResponseWriter, r *http.Request) {
		id, _ := apphttp.TenantIDFromContext(r.Context())
		rows, err := repo.pool.Query(r.Context(), recepcionistaSelect+" ORDER BY r.created_at, u.id", id)
		if err != nil {
			h.handleError(w, err)
			return
		}
		users, err := pgx.CollectRows(rows, pgx.RowToStructByPos[recepcionista])
		if err != nil {
			h.handleError(w, err)
			return
		}
		apphttp.WriteJSON(w, http.StatusOK, users)
	})
	r.Post("/recepcionistas", func(w http.ResponseWriter, r *http.Request) {
		var req RegisterRequest
		if err := apphttp.DecodeJSON(w, r, &req); err != nil {
			apphttp.WriteError(w, http.StatusBadRequest, "INVALID_JSON", err.Error())
			return
		}
		fields := make(map[string]string)
		email := NormalizeEmail(req.Email)
		if !ValidateEmail(email) {
			fields["email"] = "Correo inválido"
		}
		if problem := ValidatePassword(req.Password); problem != "" {
			fields["password"] = problem
		}
		name := strings.TrimSpace(req.NombreCompleto)
		if n := utf8.RuneCountInString(name); n < 2 || n > 150 {
			fields["nombre_completo"] = "Debe contener de 2 a 150 caracteres"
		}
		phone := strings.TrimSpace(req.Telefono)
		if !ValidatePhone(phone) {
			fields["telefono"] = "Teléfono inválido"
		}
		if len(fields) != 0 {
			apphttp.WriteValidationError(w, "Datos de recepción inválidos", fields)
			return
		}
		hash, err := HashPasswordContext(r.Context(), req.Password)
		if err != nil {
			h.handleError(w, err)
			return
		}
		actor, _ := apphttp.AuthUserFromContext(r.Context())
		complejoID, _ := apphttp.TenantIDFromContext(r.Context())
		user, err := repo.createRecepcionista(r.Context(), recepcionista{
			ComplejoID: complejoID, CreadoPor: actor.UserID, Email: email, NombreCompleto: name, Telefono: phone,
		}, hash)
		if errors.Is(err, errRecepcionistasLimite) {
			apphttp.WriteError(w, http.StatusUnprocessableEntity, "RECEPCIONISTAS_LIMITE", err.Error())
			return
		}
		if err != nil {
			h.handleError(w, err)
			return
		}
		apphttp.WriteJSON(w, http.StatusCreated, user)
	})
	r.Patch("/recepcionistas/{id}", func(w http.ResponseWriter, r *http.Request) {
		id, err := uuid.Parse(chi.URLParam(r, "id"))
		if err != nil {
			apphttp.WriteError(w, http.StatusBadRequest, "INVALID_ID", "Identificador de recepcionista inválido")
			return
		}
		var req struct {
			Activo *bool `json:"activo"`
		}
		if err := apphttp.DecodeJSON(w, r, &req); err != nil || req.Activo == nil {
			apphttp.WriteError(w, http.StatusBadRequest, "INVALID_ACTIVO", "Se requiere activo como booleano")
			return
		}
		complejoID, _ := apphttp.TenantIDFromContext(r.Context())
		user, version, err := repo.setRecepcionistaActivo(r.Context(), complejoID, id, *req.Activo)
		if errors.Is(err, pgx.ErrNoRows) {
			apphttp.WriteError(w, http.StatusNotFound, "RECEPCIONISTA_NOT_FOUND", "Recepcionista no encontrado")
			return
		}
		if err != nil {
			h.handleError(w, err)
			return
		}
		if !*req.Activo && version > 0 {
			ctx, cancel := context.WithTimeout(context.WithoutCancel(r.Context()), 2*time.Second)
			defer cancel()
			if err := h.service.sessions.RevokeAllUserRefreshTokens(ctx, id, version, h.service.refreshTTL); err != nil {
				h.logger.Warn("recepcionista_valkey_revoke_error", "error", err)
			}
		}
		apphttp.WriteJSON(w, http.StatusOK, user)
	})
}
