package reservas

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	apphttp "github.com/jdpaz-sys/futbol-digibyte-peru/backend/internal/http"
	"github.com/jdpaz-sys/futbol-digibyte-peru/backend/internal/modules/auth"
	"github.com/jdpaz-sys/futbol-digibyte-peru/backend/internal/modules/reportes"
)

func openPase2APostgres(t *testing.T) (context.Context, *pgxpool.Pool) {
	t.Helper()
	dsn := os.Getenv("PASE2A_TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("requiere PASE2A_TEST_DATABASE_URL para PostgreSQL con PostGIS")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 35*time.Second)
	t.Cleanup(cancel)
	conn, err := pgx.Connect(ctx, dsn)
	if err != nil {
		t.Fatal("no se pudo conectar a la base de integración")
	}
	schema := pgx.Identifier{"pase2a_" + strings.ReplaceAll(uuid.NewString(), "-", "")}.Sanitize()
	if _, err := conn.Exec(ctx, "CREATE SCHEMA "+schema); err != nil {
		_ = conn.Close(ctx)
		t.Fatal(err)
	}
	t.Cleanup(func() {
		cleanupCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		defer conn.Close(cleanupCtx)
		if _, err := conn.Exec(cleanupCtx, "DROP SCHEMA "+schema+" CASCADE"); err != nil {
			t.Errorf("no se pudo limpiar el esquema aislado: %v", err)
		}
	})
	config, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		t.Fatal("configuración de PostgreSQL de integración inválida")
	}
	config.ConnConfig.RuntimeParams["search_path"] = schema + ", public"
	pool, err := pgxpool.NewWithConfig(ctx, config)
	if err != nil {
		t.Fatal("no se pudo crear el pool de integración")
	}
	t.Cleanup(pool.Close)
	for _, file := range []string{
		"000001_init.up.sql",
		"000002_srs_v02.up.sql", "000002_srs_v02.up.sql",
		"000003_cero_reembolsos.up.sql", "000003_cero_reembolsos.up.sql",
	} {
		sql, err := os.ReadFile(filepath.Join("..", "..", "..", "migrations", file))
		if err != nil {
			t.Fatal(err)
		}
		if _, err := pool.Exec(ctx, string(sql)); err != nil {
			t.Fatalf("%s: %v", file, err)
		}
	}
	return ctx, pool
}

func TestPase2APostgresReservaYRecepcion(t *testing.T) {
	ctx, pool := openPase2APostgres(t)
	repo := NewRepository(pool)

	id := func(sql string, args ...any) uuid.UUID {
		t.Helper()
		var out uuid.UUID
		if err := pool.QueryRow(ctx, sql, args...).Scan(&out); err != nil {
			t.Fatal(err)
		}
		return out
	}
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := pool.Exec(ctx, sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	user := func(role, local string) uuid.UUID {
		return id(`INSERT INTO usuarios (rol, email, password_hash, nombre_completo, telefono)
			VALUES ($1, $2, 'test', 'Usuario de prueba', '987654321') RETURNING id`, role, local+"@example.test")
	}
	owner, player, other := user("DUENO", "owner"), user("JUGADOR", "player"), user("JUGADOR", "other")
	venue := id(`INSERT INTO complejos
		(dueno_id, slug, nombre, publicado, ubicacion, direccion_escrita, terminos_reserva, suscripcion_vence_at)
		VALUES ($1, 'srs', 'Complejo SRS', true, ST_GeogFromText('SRID=4326;POINT(-77.6 -11.1)'),
			'Dirección temporal', 'Términos', NOW() + interval '30 days') RETURNING id`, owner)
	court := id(`INSERT INTO canchas (complejo_id, nombre, modalidad) VALUES ($1, 'Cancha 1', '7v7') RETURNING id`, venue)
	exec(`INSERT INTO horarios_atencion (complejo_id, dia_semana, minuto_apertura, minuto_cierre)
		SELECT $1, d, 0, 1440 FROM generate_series(0,6) d`, venue)
	exec(`INSERT INTO tarifas_franja (complejo_id, dia_semana, minuto_inicio, minuto_fin, precio_hora)
		SELECT $1, d, 0, 1440, 100 FROM generate_series(0,6) d`, venue)
	method := id(`INSERT INTO metodos_pago_complejo (complejo_id, tipo) VALUES ($1, 'YAPE') RETURNING id`, venue)
	now := time.Now().In(limaLocation)
	day, err := ParseFechaLima(now.AddDate(0, 0, 1).Format(time.DateOnly))
	if err != nil {
		t.Fatal(err)
	}
	start := day.Add(15 * time.Hour)
	newBooking := func() CreateHoldTxOutput {
		t.Helper()
		out, err := repo.CreateHoldTx(ctx, CreateHoldTxInput{ComplejoID: venue, CanchaID: court, JugadorID: player,
			Inicio: start, Fin: start.Add(time.Hour)})
		if err != nil {
			t.Fatal(err)
		}
		return out
	}
	view := func() disponibilidadUnificadaResponse {
		t.Helper()
		out, err := NewDisponibilidadUnificada(pool, nil).query(ctx, disponibilidadFiltro{Dia: day, Minuto: 15 * 60,
			Duracion: 60, Modalidad: "7v7", Buscar: "srs"})
		if err != nil {
			t.Fatal(err)
		}
		return out
	}

	if result := view(); len(result.Disponibles) != 1 {
		t.Fatalf("horario libre no listado: %+v", result)
	}
	onsite := newBooking()
	if onsite.Reserva.Estado != EstadoPorValidar || onsite.Reserva.MontoAdelanto != 0 || onsite.Reserva.SaldoPendiente != 100 ||
		!onsite.Reserva.HoldExpiraAt.IsZero() {
		t.Fatalf("reserva en recinto incorrecta: %+v", onsite.Reserva)
	}
	if result := view(); len(result.Disponibles) != 0 || len(result.Sugerencias) != 1 {
		t.Fatalf("horario ocupado no sugirió opción: %+v", result)
	}
	if _, err := repo.AprobarComprobanteTx(ctx, venue, onsite.Reserva.ID, owner, uuid.NewString()); err != nil {
		t.Fatalf("aprobar sin adelanto: %v", err)
	}
	if _, err := repo.CheckinReservaTx(ctx, venue, onsite.Reserva.ID, owner, "EFECTIVO"); !errors.Is(err, ErrCheckinTemprano) {
		t.Fatalf("check-in anticipado: %v", err)
	}
	if _, err := repo.MarkNoShowTx(ctx, venue, onsite.Reserva.ID, owner, ""); !errors.Is(err, ErrNoShowFueraVentana) {
		t.Fatalf("no-show anticipado: %v", err)
	}
	if canceled, err := repo.AvisarNoAsistenciaTx(ctx, player, onsite.Reserva.ID, ""); err != nil ||
		canceled.Estado != EstadoCancelada || canceled.ReembolsoPendiente {
		t.Fatalf("aviso de inasistencia: %+v %v", canceled, err)
	}
	if result := view(); len(result.Disponibles) != 1 {
		t.Fatalf("el aviso no liberó el horario: %+v", result)
	}

	closedBooking := func(minus time.Duration, fullyPaid bool) uuid.UUID {
		t.Helper()
		deposit := 0
		if fullyPaid {
			deposit = 100
		}
		end := now.Add(-minus)
		return id(`INSERT INTO reservas (complejo_id, cancha_id, jugador_id, origen, estado, rango_horario,
			terminos_aceptados_at, precio_base, monto_total, monto_adelanto, saldo_pendiente)
			VALUES ($1, $2, $3, 'APP', 'CONFIRMADA', tstzrange($4, $5, '[)'), NOW(), 100, 100, $6::numeric, 100 - $6::numeric)
			RETURNING id`, venue, court, player, end.Add(-30*time.Minute), end, deposit)
	}
	if _, err := repo.MarkNoShowTx(ctx, venue, closedBooking(49*time.Hour, false), owner, ""); !errors.Is(err, ErrNoShowFueraVentana) {
		t.Fatalf("no-show fuera de 48 horas: %v", err)
	}
	if _, err := repo.MarkNoShowTx(ctx, venue, closedBooking(time.Hour, true), owner, ""); err != nil {
		t.Fatal(err)
	}
	for i := 2; i <= 6; i++ {
		booking := closedBooking(time.Duration(i)*time.Hour, false)
		if _, err := repo.MarkNoShowTx(ctx, venue, booking, owner, ""); err != nil {
			t.Fatal(err)
		}
		if _, err := repo.MarkNoShowTx(ctx, venue, booking, owner, ""); !errors.Is(err, ErrInvalidReservaState) {
			t.Fatalf("no-show repetido: %v", err)
		}
	}
	var faults, notices int
	if err := pool.QueryRow(ctx, `SELECT faltas_count, (SELECT count(*) FROM notificaciones
		WHERE tipo = 'FALTAS_UMBRAL') FROM jugador_faltas_complejo WHERE jugador_id = $1 AND complejo_id = $2`, player, venue).
		Scan(&faults, &notices); err != nil || faults != 5 || notices != 1 {
		t.Fatalf("faltas=%d avisos=%d err=%v", faults, notices, err)
	}

	exec(`UPDATE complejos SET exigir_adelanto_si_4_faltas = true, valor_adelanto = 100 WHERE id = $1`, venue)
	hold := newBooking()
	if hold.Reserva.Estado != EstadoPendientePago || hold.Reserva.MontoAdelanto != 100 || hold.Reserva.SaldoPendiente != 0 {
		t.Fatalf("adelanto por faltas incorrecto: %+v", hold.Reserva)
	}
	comp := RegisterComprobanteParams{ComprobanteID: uuid.New(), ReservaID: hold.Reserva.ID, JugadorID: player,
		MetodoPagoID: method, CodigoOperacion: "op-de-prueba", MontoDeclarado: 99.99, EvidenciaStorageKey: "test/voucher.png"}
	if _, err := repo.RegisterComprobanteTx(ctx, comp); !errors.Is(err, ErrMontoNoConciliado) {
		t.Fatalf("monto distinto aceptado o error inesperado: %v", err)
	}
	comp.MontoDeclarado = 100
	if _, err := repo.RegisterComprobanteTx(ctx, comp); err != nil {
		t.Fatal(err)
	}
	// Ambos montos deben coincidir entre sí, aunque difieran del adelanto de la reserva.
	const updateComprobanteMonto = `UPDATE comprobantes_pago
		SET monto_declarado = $2::numeric, monto_conciliado = $2::numeric WHERE id = $1`
	exec(updateComprobanteMonto, comp.ComprobanteID, 99.99)
	if _, err := repo.AprobarComprobanteTx(ctx, venue, hold.Reserva.ID, owner, uuid.NewString()); !errors.Is(err, ErrMontoNoConciliado) {
		t.Fatalf("aprobar con monto adulterado: %v", err)
	}
	exec(updateComprobanteMonto, comp.ComprobanteID, 100.0)
	if _, err := repo.AprobarComprobanteTx(ctx, venue, hold.Reserva.ID, owner, uuid.NewString()); err != nil {
		t.Fatal(err)
	}
	exec(`UPDATE reservas SET rango_horario = tstzrange(NOW() - interval '1 minute', NOW() + interval '59 minutes', '[)')
		WHERE id = $1`, hold.Reserva.ID)
	detail, err := repo.CheckinReservaTx(ctx, venue, hold.Reserva.ID, owner, "")
	if err != nil || detail.Estado != EstadoCompletada || detail.MetodoPagoSaldo != nil || detail.SaldoPagadoAt != nil {
		t.Fatalf("check-in pagado 100%%: lugar=%s, %v", detail.Estado, err)
	}

	for _, avisoJugador := range []bool{true, false} {
		paid := newBooking()
		comp.ReservaID, comp.ComprobanteID, comp.CodigoOperacion = paid.Reserva.ID, uuid.New(), uuid.NewString()
		if _, err := repo.RegisterComprobanteTx(ctx, comp); err != nil {
			t.Fatal(err)
		}
		if _, err := repo.AprobarComprobanteTx(ctx, venue, paid.Reserva.ID, owner, uuid.NewString()); err != nil {
			t.Fatal(err)
		}
		if avisoJugador {
			cancelada, err := repo.AvisarNoAsistenciaTx(ctx, player, paid.Reserva.ID, "")
			if err != nil || cancelada.Estado != EstadoCancelada || cancelada.ReembolsoPendiente {
				t.Fatalf("aviso con adelanto aprobado: %+v %v", cancelada, err)
			}
			var faltasActuales, avisosComplejo int
			err = pool.QueryRow(ctx, `SELECT faltas_count, (SELECT count(*) FROM notificaciones
				WHERE reserva_id = $1 AND usuario_id = $2 AND tipo = 'RESERVA_CANCELADA')
				FROM jugador_faltas_complejo WHERE jugador_id = $3 AND complejo_id = $4`,
				paid.Reserva.ID, owner, player, venue).Scan(&faltasActuales, &avisosComplejo)
			if err != nil || faltasActuales != faults || avisosComplejo != 1 {
				t.Fatalf("aviso: faltas=%d, notificaciones=%d, error=%v", faltasActuales, avisosComplejo, err)
			}
		} else {
			cancelada, err := repo.CancelReservaDuenoTx(ctx, venue, paid.Reserva.ID, owner, "Motivo de prueba")
			if err != nil || cancelada.Estado != EstadoCancelada || cancelada.ReembolsoPendiente {
				t.Fatalf("cancelación del dueño con adelanto aprobado: %+v %v", cancelada, err)
			}
		}
		if result := view(); len(result.Disponibles) != 1 {
			t.Fatalf("la cancelación no liberó el horario: %+v", result)
		}
	}

	for i := 0; i < 5; i++ {
		_, err := repo.UpsertPushSubscription(ctx, player, UpsertPushSubscriptionInput{
			Endpoint: fmt.Sprintf("https://fcm.googleapis.com/%d", i), P256dh: "test", Auth: "test",
		})
		if err != nil {
			t.Fatal(err)
		}
	}
	route := chi.NewRouter()
	NewHandler(NewService(repo, nil, nil), nil, nil).RegisterAuthenticatedRoutes(route)
	req := httptest.NewRequest(http.MethodPost, "/push-subscriptions", strings.NewReader(
		`{"endpoint":"https://fcm.googleapis.com/sixth","p256dh":"test","auth":"test"}`))
	req = req.WithContext(apphttp.WithAuthUser(ctx, apphttp.AuthUser{UserID: player, Rol: apphttp.RoleJugador}))
	w := httptest.NewRecorder()
	route.ServeHTTP(w, req)
	if w.Code != 422 || !strings.Contains(w.Body.String(), "PUSH_SUBSCRIPTION_LIMIT") {
		t.Fatalf("sexta suscripción: %d %s", w.Code, w.Body.String())
	}
	if _, err := repo.UpsertPushSubscription(ctx, other, UpsertPushSubscriptionInput{
		Endpoint: "https://fcm.googleapis.com/0", P256dh: "test", Auth: "test",
	}); !errors.Is(err, ErrPushEndpointConflict) {
		t.Fatalf("endpoint reasignado o error inesperado: %v", err)
	}

	authRepo := auth.NewRepository(pool)
	h := auth.NewHandler(auth.NewService(authRepo, nil, "secreto de integración con más de 32 caracteres", time.Minute, time.Hour), nil, nil)
	mux := apphttp.NewRouter(apphttp.RouterConfig{
		TokenParser: func(string) (apphttp.AuthUser, error) {
			return apphttp.AuthUser{UserID: owner, Rol: apphttp.RoleDueno, ComplejoID: &venue}, nil
		},
		TenantChecker: apphttp.NewPostgresTenantChecker(pool),
		MountDueno:    func(r chi.Router) { h.RegisterRecepcionistasRoutes(r, authRepo) },
	})
	var wg sync.WaitGroup
	statuses := make(chan int, 3)
	for i := 0; i < cap(statuses); i++ {
		wg.Go(func() {
			data, _ := json.Marshal(map[string]string{
				"email": fmt.Sprintf("recepcion-%d@example.test", i), "password": "ContraseñaPrueba2026!",
				"nombre_completo": "Recepción prueba", "telefono": "987654321",
			})
			r := httptest.NewRequest(http.MethodPost, "/api/v1/dueno/recepcionistas", strings.NewReader(string(data))).WithContext(ctx)
			r.Header.Set("Authorization", "Bearer owner")
			w := httptest.NewRecorder()
			mux.ServeHTTP(w, r)
			statuses <- w.Code
		})
	}
	wg.Wait()
	close(statuses)
	counts := make(map[int]int)
	for status := range statuses {
		counts[status]++
	}
	if counts[201] != 2 || counts[422] != 1 {
		t.Fatalf("altas concurrentes: %v", counts)
	}
	staffID := id(`SELECT usuario_id FROM recepcionistas_complejo WHERE complejo_id = $1 ORDER BY usuario_id LIMIT 1`, venue)
	staffRouter := apphttp.NewRouter(apphttp.RouterConfig{
		TokenParser: func(string) (apphttp.AuthUser, error) {
			return apphttp.AuthUser{UserID: staffID, Rol: apphttp.RoleRecepcionista, ComplejoID: &venue}, nil
		},
		MountRecepcionista: NewHandler(NewService(repo, nil, nil), nil, nil).RegisterRecepcionistaRoutes,
	})
	mark := func(booking uuid.UUID) int {
		req := httptest.NewRequest(http.MethodPost, "/api/v1/recepcionista/reservas/"+booking.String()+"/no-show", nil).WithContext(ctx)
		req.Header.Set("Authorization", "Bearer staff")
		w := httptest.NewRecorder()
		staffRouter.ServeHTTP(w, req)
		return w.Code
	}
	if status := mark(closedBooking(50*time.Hour, false)); status != 422 {
		t.Fatalf("no-show fuera de ventana por recepción: %d", status)
	}
	booking := closedBooking(8*time.Hour, false)
	if status := mark(booking); status != 200 {
		t.Fatalf("no-show por recepción: %d", status)
	}
	if status := mark(booking); status != 409 {
		t.Fatalf("no-show repetido por recepción: %d", status)
	}
	var actorRole string
	if err := pool.QueryRow(ctx, `SELECT actor_rol FROM reserva_auditoria
		WHERE reserva_id = $1 AND estado_nuevo = 'NO_SHOW' AND actor_id = $2`, booking, staffID).
		Scan(&actorRole); err != nil || actorRole != "RECEPCIONISTA" {
		t.Fatalf("actor de auditoría: %q, %v", actorRole, err)
	}

	for i, state := range []string{"CONFIRMADA", "NO_SHOW", "COMPLETADA", "CANCELADA"} {
		slot := day.Add(time.Duration(i+1) * time.Hour)
		exec(`INSERT INTO reservas (complejo_id, cancha_id, origen, cliente_externo_nombre, estado, rango_horario,
			precio_base, monto_total, monto_adelanto, saldo_pendiente, saldo_pagado_at)
			VALUES ($1::uuid, $2::uuid, 'EXTERNA', 'Cliente prueba', $3::varchar,
				tstzrange($4::timestamptz, $5::timestamptz, '[)'),100,100,25,75,
				CASE WHEN $3::varchar = 'COMPLETADA' THEN NOW() END)`,
			venue, court, state, slot, slot.Add(time.Hour))
	}
	exec(`INSERT INTO reservas (complejo_id, cancha_id, origen, motivo_bloqueo, estado, rango_horario,
		precio_base, monto_total, monto_adelanto, saldo_pendiente)
		VALUES ($1,$2,'BLOQUEO_MANTENIMIENTO','Prueba','CONFIRMADA',tstzrange($3::timestamptz, $4::timestamptz, '[)'),100,100,25,75)`,
		venue, court, day.Add(7*time.Hour), day.Add(8*time.Hour))
	web := id(`INSERT INTO reservas (complejo_id, cancha_id, jugador_id, origen, estado, rango_horario,
		terminos_aceptados_at, precio_base, monto_total, monto_adelanto, saldo_pendiente, saldo_pagado_at)
		VALUES ($1,$2,$3,'APP','COMPLETADA',tstzrange($4::timestamptz, $5::timestamptz, '[)'),NOW(),100,100,40,60,NOW()) RETURNING id`,
		venue, court, player, day.Add(9*time.Hour), day.Add(10*time.Hour))
	exec(`INSERT INTO comprobantes_pago (reserva_id, complejo_id, metodo_pago_id, estado_revision, monto_declarado, monto_conciliado)
		VALUES ($1,$2,$3,'APROBADO',40,40), ($1,$2,$3,'PENDIENTE',20,20)`, web, venue, method)

	totalExterno, adelantoExterno := 150.0, 125.0
	external, err := repo.CreateExternaTx(ctx, CreateExternaTxInput{
		ComplejoID: venue, CanchaID: court, DuenoUserID: owner,
		Inicio: day.Add(11 * time.Hour), Fin: day.Add(12 * time.Hour), ClienteExternoNombre: "Cliente",
		MontoTotalOverride: &totalExterno, MontoAdelanto: &adelantoExterno, CodigoQR: uuid.NewString(),
	})
	if err != nil {
		t.Fatal(err)
	}
	reprogramada, err := repo.ReprogramarDuenoTx(ctx, ReprogramarTxInput{
		ReservaID: external.ID, ComplejoID: &venue, IsDueno: true, ActorID: owner,
		NuevoInicio: day.Add(12 * time.Hour), NuevoFin: day.Add(13 * time.Hour),
	})
	if err != nil || reprogramada.MontoAdelanto != 100 || reprogramada.SaldoPendiente != 0 || reprogramada.ReembolsoPendiente {
		t.Fatalf("reprogramación de externa con adelanto mayor al nuevo total: %+v %v", reprogramada, err)
	}

	finance, err := reportes.NewRepository(pool).GetPeriodoAggregates(ctx, venue, day, day.AddDate(0, 0, 1))
	if err != nil {
		t.Fatal(err)
	}
	if got := finance.Finanzas; got.IngresosConfirmadosTotal != 600 || got.AdelantosCobrados != 465 ||
		got.SaldosCobrados != 135 || got.SaldosPendientesPorCobrar != 75 || got.ReembolsosPendientesCount != 0 {
		t.Fatalf("finanzas conciliadas inesperadas: %+v", got)
	}

}
