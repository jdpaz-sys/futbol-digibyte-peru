package reservas

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/redis/go-redis/v9"
	"golang.org/x/sync/singleflight"

	apphttp "github.com/jdpaz-sys/futbol-digibyte-peru/backend/internal/http"
)

const disponibilidadVersionKey = "reservas:disponibilidad:version"

type DisponibilidadUnificada struct {
	pool    *pgxpool.Pool
	client  *redis.Client
	queries singleflight.Group
}

func NewDisponibilidadUnificada(pool *pgxpool.Pool, client *redis.Client) *DisponibilidadUnificada {
	return &DisponibilidadUnificada{pool: pool, client: client}
}

type disponibilidadFiltro struct {
	Dia       time.Time
	Minuto    int
	Duracion  int
	Modalidad string
	Zona      string
	Buscar    string
}

type disponibilidadCancha struct {
	ComplejoID uuid.UUID `json:"complejo_id"`
	CanchaID   uuid.UUID `json:"cancha_id"`
	Slug       string    `json:"slug"`
	Complejo   string    `json:"complejo"`
	Cancha     string    `json:"cancha"`
	Modalidad  string    `json:"modalidad"`
	Distrito   string    `json:"distrito"`
	Inicio     time.Time `json:"inicio"`
	Fin        time.Time `json:"fin"`
}

type disponibilidadUnificadaResponse struct {
	Disponibles []disponibilidadCancha `json:"disponibles"`
	Sugerencias []disponibilidadCancha `json:"sugerencias"`
}

func (s *DisponibilidadUnificada) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	filter, fields := parseDisponibilidadFiltro(r)
	if len(fields) > 0 {
		apphttp.WriteValidationError(w, "Parámetros de disponibilidad inválidos", fields)
		return
	}
	result, err := s.list(r.Context(), filter)
	if err != nil {
		slog.Error("disponibilidad_unificada_error", "error", err)
		apphttp.WriteError(w, http.StatusServiceUnavailable, "DISPONIBILIDAD_NO_DISPONIBLE", "No se pudo consultar la disponibilidad")
		return
	}
	apphttp.WriteJSON(w, http.StatusOK, result)
}

func parseDisponibilidadFiltro(r *http.Request) (disponibilidadFiltro, map[string]string) {
	q := r.URL.Query()
	fields := make(map[string]string)
	day, err := ParseFechaLima(q.Get("fecha"))
	if err != nil {
		fields["fecha"] = "Usa YYYY-MM-DD"
	}
	hour, err := time.Parse("15:04", q.Get("hora"))
	if err != nil || hour.Format("15:04") != q.Get("hora") {
		fields["hora"] = "Usa HH:MM"
	}
	start := hour.Hour()*60 + hour.Minute()
	duration, err := strconv.Atoi(q.Get("duracion_min"))
	if err != nil || duration < 30 || duration%30 != 0 || duration > 1440-start {
		fields["duracion_min"] = "Usa un múltiplo positivo de 30 minutos que termine el mismo día"
	}
	mode := q.Get("modalidad")
	switch mode {
	case "", "5v5", "6v6", "7v7", "8v8", "9v9", "11v11":
	default:
		fields["modalidad"] = "Modalidad de cancha inválida"
	}
	zone, query := strings.ToLower(strings.TrimSpace(q.Get("zona"))), strings.ToLower(strings.TrimSpace(q.Get("q")))
	if utf8.RuneCountInString(zone) > 80 {
		fields["zona"] = "Usa hasta 80 caracteres"
	}
	if utf8.RuneCountInString(query) > 150 {
		fields["q"] = "Usa hasta 150 caracteres"
	}
	return disponibilidadFiltro{Dia: day, Minuto: start, Duracion: duration, Modalidad: mode, Zona: zone, Buscar: query}, fields
}

func (s *DisponibilidadUnificada) list(ctx context.Context, filter disponibilidadFiltro) (disponibilidadUnificadaResponse, error) {
	version, err := s.client.Get(ctx, disponibilidadVersionKey).Result()
	if err == redis.Nil {
		version = uuid.NewString()
		var created bool
		created, err = s.client.SetNX(ctx, disponibilidadVersionKey, version, 0).Result()
		if err == nil && !created {
			version, err = s.client.Get(ctx, disponibilidadVersionKey).Result()
		}
	}
	useCache := err == nil
	keyData, err := json.Marshal(filter)
	if err != nil {
		return disponibilidadUnificadaResponse{}, err
	}
	key := fmt.Sprintf("reservas:disponibilidad:%s:%x", version, sha256.Sum256(keyData))
	readCache := func(ctx context.Context) (disponibilidadUnificadaResponse, bool) {
		var result disponibilidadUnificadaResponse
		if !useCache {
			return result, false
		}
		cached, err := s.client.Get(ctx, key).Bytes()
		if err != nil || json.Unmarshal(cached, &result) != nil {
			return disponibilidadUnificadaResponse{}, false
		}
		return result, true
	}
	if result, ok := readCache(ctx); ok {
		return result, nil
	}
	ch := s.queries.DoChan(key, func() (any, error) {
		queryCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 6*time.Second)
		defer cancel()
		if result, ok := readCache(queryCtx); ok {
			return result, nil
		}
		result, err := s.query(queryCtx, filter)
		if useCache && err == nil {
			if data, marshalErr := json.Marshal(result); marshalErr == nil {
				_ = s.client.Set(queryCtx, key, data, 5*time.Second).Err()
			}
		}
		return result, err
	})
	select {
	case <-ctx.Done():
		return disponibilidadUnificadaResponse{}, ctx.Err()
	case result := <-ch:
		if result.Err != nil {
			return disponibilidadUnificadaResponse{}, result.Err
		}
		return result.Val.(disponibilidadUnificadaResponse), nil
	}
}

func (s *DisponibilidadUnificada) query(ctx context.Context, f disponibilidadFiltro) (disponibilidadUnificadaResponse, error) {
	const sql = `
		WITH slots AS (
			SELECT c.id AS complejo_id, ca.id AS cancha_id, c.slug, c.nombre AS complejo, ca.nombre AS cancha,
				ca.modalidad, c.distrito, m.minuto,
				$1::timestamptz + make_interval(mins => m.minuto) AS inicio,
				$1::timestamptz + make_interval(mins => m.minuto + $3::int) AS fin
			FROM complejos c JOIN canchas ca ON ca.complejo_id = c.id AND ca.activa
			JOIN horarios_atencion h ON h.complejo_id = c.id AND h.dia_semana = $4 AND NOT h.cerrado
			CROSS JOIN LATERAL generate_series(
				h.minuto_apertura::int + GREATEST(0, (($2::int - 120 - h.minuto_apertura + c.unidad_reserva_min - 1) / c.unidad_reserva_min)) * c.unidad_reserva_min,
				LEAST(h.minuto_cierre - $3::int, $2::int + 120), c.unidad_reserva_min::int) m(minuto)
			WHERE c.publicado AND c.estado_suscripcion IN ('PRUEBA','ACTIVA') AND c.suscripcion_vence_at > NOW()
			  AND ($5::text = '' OR ca.modalidad = $5::text)
			  AND ($6::text = '' OR LOWER(c.distrito) LIKE $6::text OR LOWER(c.provincia) LIKE $6::text)
			  AND ($7::text = '' OR LOWER(c.nombre) LIKE $7::text OR LOWER(c.distrito) LIKE $7::text OR LOWER(c.provincia) LIKE $7::text)
			  AND m.minuto >= h.minuto_apertura AND m.minuto + $3::int <= h.minuto_cierre
			  AND $3::int % c.unidad_reserva_min = 0
			  AND $1::timestamptz + make_interval(mins => m.minuto) >= NOW() + make_interval(mins => c.margen_anticipacion_min)
			  AND COALESCE((
			    SELECT range_agg(int4range(tf.minuto_inicio::int, tf.minuto_fin::int, '[)'))
			    FROM tarifas_franja tf
			    WHERE tf.complejo_id = c.id AND tf.dia_semana = h.dia_semana AND tf.activa
			      AND (tf.cancha_id IS NULL OR tf.cancha_id = ca.id)
			      AND int4range(tf.minuto_inicio::int, tf.minuto_fin::int, '[)') && int4range(m.minuto, m.minuto + $3::int, '[)')
			  ) @> int4range(m.minuto, m.minuto + $3::int, '[)'), false)
		), disponibles AS (
			SELECT slots.*, row_number() OVER (PARTITION BY cancha_id ORDER BY abs(minuto - $2::int), minuto) AS prioridad
			FROM slots
			WHERE NOT EXISTS (SELECT 1 FROM reservas r WHERE r.cancha_id = slots.cancha_id
			    AND r.estado IN ('PENDIENTE_PAGO','POR_VALIDAR','CONFIRMADA','COMPLETADA')
			    AND (r.estado <> 'PENDIENTE_PAGO' OR r.hold_expira_at > NOW())
			    AND r.rango_horario && tstzrange(slots.inicio, slots.fin, '[)'))
		)
		SELECT complejo_id, cancha_id, slug, complejo, cancha, modalidad, distrito, inicio, fin, minuto = $2::int
		FROM disponibles WHERE prioridad = 1 ORDER BY complejo, cancha, cancha_id`
	rows, err := s.pool.Query(ctx, sql, f.Dia, f.Minuto, f.Duracion, int(f.Dia.Weekday()), f.Modalidad, filtroLike(f.Zona), filtroLike(f.Buscar))
	if err != nil {
		return disponibilidadUnificadaResponse{}, err
	}
	defer rows.Close()
	out := disponibilidadUnificadaResponse{Disponibles: []disponibilidadCancha{}, Sugerencias: []disponibilidadCancha{}}
	for rows.Next() {
		var row disponibilidadCancha
		var exact bool
		if err := rows.Scan(&row.ComplejoID, &row.CanchaID, &row.Slug, &row.Complejo, &row.Cancha,
			&row.Modalidad, &row.Distrito, &row.Inicio, &row.Fin, &exact); err != nil {
			return disponibilidadUnificadaResponse{}, err
		}
		row.Inicio, row.Fin = row.Inicio.In(limaLocation), row.Fin.In(limaLocation)
		if exact {
			out.Disponibles = append(out.Disponibles, row)
		} else {
			out.Sugerencias = append(out.Sugerencias, row)
		}
	}
	return out, rows.Err()
}

func filtroLike(value string) string {
	if value == "" {
		return ""
	}
	return "%" + strings.NewReplacer("\\", "\\\\", "%", "\\%", "_", "\\_").Replace(value) + "%"
}

func (s *DisponibilidadUnificada) InvalidateOnMutation(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasSuffix(r.URL.Path, "/cotizar") {
			next.ServeHTTP(w, r)
			return
		}
		switch r.Method {
		case http.MethodPost, http.MethodPut, http.MethodPatch, http.MethodDelete:
		default:
			next.ServeHTTP(w, r)
			return
		}
		next.ServeHTTP(&disponibilidadMutationWriter{
			ResponseWriter: w,
			invalidate: func() {
				ctx, cancel := context.WithTimeout(context.WithoutCancel(r.Context()), time.Second)
				defer cancel()
				if err := s.client.Set(ctx, disponibilidadVersionKey, uuid.NewString(), 0).Err(); err != nil {
					slog.Warn("disponibilidad_invalidate_error", "error", err)
				}
			},
		}, r)
	})
}

type disponibilidadMutationWriter struct {
	http.ResponseWriter
	invalidate func()
	sent       bool
}

func (w *disponibilidadMutationWriter) WriteHeader(status int) {
	if !w.sent && status >= 200 {
		w.sent = true
		if status < 300 {
			w.invalidate()
		}
	}
	w.ResponseWriter.WriteHeader(status)
}

func (w *disponibilidadMutationWriter) Write(data []byte) (int, error) {
	if !w.sent {
		w.WriteHeader(http.StatusOK)
	}
	return w.ResponseWriter.Write(data)
}

func (w *disponibilidadMutationWriter) Unwrap() http.ResponseWriter {
	return w.ResponseWriter
}
