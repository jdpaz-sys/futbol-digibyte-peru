package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"
	"unicode/utf8"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/jdpaz-sys/futbol-digibyte-peru/backend/internal/db"
	apphttp "github.com/jdpaz-sys/futbol-digibyte-peru/backend/internal/http"
	"github.com/jdpaz-sys/futbol-digibyte-peru/backend/internal/modules/auth"
	"github.com/jdpaz-sys/futbol-digibyte-peru/backend/internal/modules/complejos"
	"github.com/jdpaz-sys/futbol-digibyte-peru/backend/internal/modules/geo"
	"github.com/jdpaz-sys/futbol-digibyte-peru/backend/internal/modules/reportes"
	"github.com/jdpaz-sys/futbol-digibyte-peru/backend/internal/modules/reservas"
	"github.com/jdpaz-sys/futbol-digibyte-peru/backend/internal/modules/suscripciones"
)

func main() {
	if err := run(); err != nil {
		slog.Error("server_startup_failed", slog.String("error", err.Error()))
		os.Exit(1)
	}
}

func run() error {
	seedAdmin := flag.Bool("seed-admin", false, "Ejecuta el bootstrap idempotente del primer SUPER_ADMIN y finaliza")
	flag.Parse()

	cfg, err := db.LoadConfig()
	if err != nil {
		return err
	}

	logger := newLogger(cfg.AppEnv)
	slog.SetDefault(logger)

	rootCtx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	pgPool, err := db.NewPostgresPool(rootCtx, cfg)
	if err != nil {
		return err
	}
	defer pgPool.Close()

	valkeyClient, err := db.NewValkeyClient(rootCtx, cfg)
	if err != nil {
		return err
	}
	defer func() {
		if closeErr := valkeyClient.Close(); closeErr != nil {
			logger.Warn("valkey_close_error", slog.String("error", closeErr.Error()))
		}
	}()

	authRepo := auth.NewRepository(pgPool).WithAccessCache(valkeyClient)
	if *seedAdmin {
		return bootstrapSuperAdmin(rootCtx, pgPool, authRepo, logger)
	}

	rateLimiter := apphttp.NewValkeyRateLimiter(valkeyClient)
	healthHandler := apphttp.NewHealthHandler(pgPool, valkeyClient, logger)

	fileStorage, err := db.NewLocalFileStorage(cfg.UploadDir)
	if err != nil {
		return err
	}

	geoRepo := geo.NewRepository(pgPool)
	geoCache := geo.NewValkeyCache(valkeyClient)
	geoService := geo.NewService(geoRepo, geoCache, geo.ServiceConfig{
		GeocoderBaseURL:   cfg.GeocoderBaseURL,
		GeocoderUserAgent: cfg.GeocoderUserAgent,
		Logger:            logger,
	})
	geoHandler := geo.NewHandler(geoService, rateLimiter, logger)

	authSessions := auth.NewValkeySessionStore(valkeyClient)
	authService := auth.NewService(authRepo, authSessions, cfg.JWTSecret, cfg.JWTAccessTTL, cfg.JWTRefreshTTL).
		WithLogger(logger)
	authHandler := auth.NewHandler(authService, rateLimiter, logger).WithHTTPConfig(cfg.AppEnv == "production", cfg.DevRateLimitMultiplier)

	suscripcionesRepo := suscripciones.NewRepository(pgPool)
	metricasCache := suscripciones.NewValkeyMetricsCache(valkeyClient)
	suscripcionesService := suscripciones.NewService(suscripcionesRepo, metricasCache).
		WithPublicCacheInvalidator(geoCache, logger)
	suscripcionesHandler := suscripciones.NewHandler(suscripcionesService, logger)

	credentialsCipher, err := db.NewCredentialsCipher(cfg.CredentialsEncryptionKey)
	if err != nil {
		return err
	}
	complejosRepo := complejos.NewRepository(pgPool)
	complejosService := complejos.NewService(complejosRepo, credentialsCipher).
		WithStorage(fileStorage).
		WithPublicCacheInvalidator(geoCache).
		WithLogger(logger)
	complejosHandler := complejos.NewHandler(complejosService, logger)

	reservasRepo := reservas.NewRepository(pgPool)
	pushDispatcher := reservas.NewWebPushDispatcher(reservas.WebPushConfig{
		Enabled:        cfg.PushEnabled,
		VAPIDPublicKey: cfg.VAPIDPublicKey,
		VAPIDPrivate:   cfg.VAPIDPrivateKey,
		VAPIDSubject:   cfg.VAPIDSubject,
	}, reservasRepo, logger)
	reservasService := reservas.NewService(reservasRepo, fileStorage, logger).
		WithPushDispatcher(pushDispatcher)
	reservasHandler := reservas.NewHandler(reservasService, rateLimiter, logger)
	expirationWorker := reservas.NewExpirationWorker(reservasRepo, reservas.DefaultWorkerInterval, logger).
		WithMaintenance(reservasRepo, reservas.DefaultMaintenanceInterval).
		WithRetencion(reservasRepo, fileStorage).
		WithPublicCacheInvalidator(geoCache).
		WithPushDispatcher(pushDispatcher)

	reportesRepo := reportes.NewRepository(pgPool)
	reportesService := reportes.NewService(reportesRepo)
	reportesHandler := reportes.NewHandler(reportesService, logger)

	disponibilidad := reservas.NewDisponibilidadUnificada(pgPool, valkeyClient)
	router := apphttp.NewRouter(apphttp.RouterConfig{
		CORSAllowedOrigins:  cfg.CORSAllowedOrigins,
		Development:         cfg.AppEnv == "development",
		TrustedProxyCIDRs:   cfg.TrustedProxyCIDRs,
		RateLimiter:         rateLimiter,
		RateLimitMultiplier: cfg.DevRateLimitMultiplier,
		Logger:              logger,
		HealthHandler:       healthHandler,
		TokenParser:         authService.ParseAccessToken,
		ValidateAccess:      authService.ValidateAccess,
		TenantChecker:       apphttp.NewPostgresTenantChecker(pgPool),
		MountV1: func(v1 chi.Router) {
			authHandler.RegisterRoutes(v1)
		},
		MountPublic: func(public chi.Router) {
			geoHandler.RegisterPublicRoutes(public)
			complejosHandler.RegisterPublicRoutes(public)
			reservasHandler.RegisterPublicRoutes(public)
			public.Get("/disponibilidad", disponibilidad.ServeHTTP)
		},
		MountAdmin: func(admin chi.Router) {
			admin.Use(disponibilidad.InvalidateOnMutation)
			suscripcionesHandler.RegisterAdminRoutes(admin)
		},
		MountRecepcionista: func(r chi.Router) {
			r.Use(disponibilidad.InvalidateOnMutation)
			reservasHandler.RegisterRecepcionistaRoutes(r)
			complejosHandler.RegisterRecepcionistaRoutes(r)
		},
		MountDueno: func(dueno chi.Router) {
			dueno.Use(disponibilidad.InvalidateOnMutation)
			authHandler.RegisterRecepcionistasRoutes(dueno, authRepo)
			complejosHandler.RegisterDuenoRoutes(dueno)
			geoHandler.RegisterDuenoRoutes(dueno)
			reservasHandler.RegisterDuenoRoutes(dueno)
			reportesHandler.RegisterDuenoRoutes(dueno)
		},
		MountJugador: func(jugador chi.Router) {
			jugador.Use(disponibilidad.InvalidateOnMutation)
			reservasHandler.RegisterJugadorRoutes(jugador)
		},
		MountAuthenticated: func(authed chi.Router) {
			reservasHandler.RegisterAuthenticatedRoutes(authed)
		},
	})

	server := &http.Server{
		Addr:              ":" + cfg.Port,
		Handler:           router,
		ReadHeaderTimeout: 5 * time.Second,
		MaxHeaderBytes:    64 << 10,
		ReadTimeout:       30 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	workerCtx, cancelWorker := context.WithCancel(rootCtx)
	defer cancelWorker()
	workerDone := make(chan struct{})
	go func() {
		defer close(workerDone)
		expirationWorker.Start(workerCtx)
	}()

	errCh := make(chan error, 1)
	go func() {
		logger.Info("api_server_started",
			slog.String("env", cfg.AppEnv),
			slog.String("addr", server.Addr),
			slog.Bool("push_enabled", pushDispatcher.Enabled()),
		)
		if serveErr := server.ListenAndServe(); serveErr != nil && !errors.Is(serveErr, http.ErrServerClosed) {
			errCh <- serveErr
		}
		close(errCh)
	}()

	var serveErr error
	select {
	case serveErr = <-errCh:
		cancelWorker()
	case <-rootCtx.Done():
		logger.Info("api_server_shutting_down")
		cancelWorker()
	}

	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	var shutdownErr error
	if serveErr == nil {
		shutdownErr = server.Shutdown(shutdownCtx)
	}

	select {
	case <-workerDone:
	case <-shutdownCtx.Done():
		logger.Warn("reservas_expiration_worker_shutdown_timeout")
	}

	pushDispatcher.Wait(shutdownCtx)

	if serveErr != nil {
		return serveErr
	}
	if shutdownErr != nil {
		return shutdownErr
	}

	logger.Info("api_server_stopped")
	return nil
}

func bootstrapSuperAdmin(ctx context.Context, pool *pgxpool.Pool, repo *auth.PostgresRepository, logger *slog.Logger) error {
	email := auth.NormalizeEmail(os.Getenv("BOOTSTRAP_ADMIN_EMAIL"))
	password := os.Getenv("BOOTSTRAP_ADMIN_PASSWORD")
	nombre := strings.TrimSpace(os.Getenv("BOOTSTRAP_ADMIN_NOMBRE"))

	if !auth.ValidateEmail(email) {
		return errors.New("BOOTSTRAP_ADMIN_EMAIL es obligatorio y debe tener formato válido")
	}
	if password == db.BootstrapAdminPasswordExample {
		return errors.New("BOOTSTRAP_ADMIN_PASSWORD contiene el valor público de ejemplo")
	}
	if passErr := auth.ValidatePassword(password); passErr != "" {
		return fmt.Errorf("BOOTSTRAP_ADMIN_PASSWORD inválido: %s", passErr)
	}
	if n := utf8.RuneCountInString(nombre); n < 2 || n > 150 {
		return errors.New("BOOTSTRAP_ADMIN_NOMBRE debe tener entre 2 y 150 caracteres")
	}

	opCtx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()

	tx, err := pool.Begin(opCtx)
	if err != nil {
		return fmt.Errorf("error iniciando transacción de bootstrap SUPER_ADMIN: %w", err)
	}
	defer func() {
		_ = tx.Rollback(opCtx)
	}()

	var (
		existingID       uuid.UUID
		existingRol      string
		existingPassHash string
		existingNombre   string
		existingActivo   bool
	)

	const selectSQL = `
		SELECT id, rol, password_hash, nombre_completo, activo
		FROM usuarios
		WHERE LOWER(email) = $1
		FOR UPDATE`

	err = tx.QueryRow(opCtx, selectSQL, email).Scan(
		&existingID,
		&existingRol,
		&existingPassHash,
		&existingNombre,
		&existingActivo,
	)

	if errors.Is(err, pgx.ErrNoRows) {
		passwordHash, hashErr := auth.HashPasswordContext(opCtx, password)
		if hashErr != nil {
			return fmt.Errorf("error hasheando contraseña de SUPER_ADMIN: %w", hashErr)
		}

		var createdID uuid.UUID
		const insertSQL = `
			INSERT INTO usuarios (rol, email, password_hash, nombre_completo, activo, email_verificado_at)
			VALUES ($1, $2, $3, $4, true, NOW())
			RETURNING id`

		if insertErr := tx.QueryRow(opCtx, insertSQL, apphttp.RoleSuperAdmin, email, passwordHash, nombre).Scan(&createdID); insertErr != nil {
			return fmt.Errorf("error insertando SUPER_ADMIN: %w", insertErr)
		}

		if commitErr := tx.Commit(opCtx); commitErr != nil {
			return fmt.Errorf("error confirmando alta de SUPER_ADMIN: %w", commitErr)
		}

		logger.Info("bootstrap_super_admin_created",
			slog.String("id", createdID.String()),
			slog.String("email", email),
		)
		return nil
	}
	if err != nil {
		return fmt.Errorf("error verificando existencia de SUPER_ADMIN: %w", err)
	}

	if existingRol != apphttp.RoleSuperAdmin {
		return fmt.Errorf("conflicto de seguridad: el correo %s pertenece al rol %s y no puede escalarse a SUPER_ADMIN", email, existingRol)
	}

	passwordMatches, verifyErr := auth.VerifyPasswordContext(opCtx, password, existingPassHash)
	passwordOutdated := verifyErr != nil || !passwordMatches
	nameOutdated := existingNombre != nombre

	if existingActivo && !passwordOutdated && !nameOutdated {
		if commitErr := tx.Commit(opCtx); commitErr != nil {
			return fmt.Errorf("error cerrando verificación de SUPER_ADMIN: %w", commitErr)
		}
		logger.Info("bootstrap_super_admin_intact",
			slog.String("id", existingID.String()),
			slog.String("email", email),
		)
		return nil
	}

	nextHash := existingPassHash
	if passwordOutdated {
		hashed, hashErr := auth.HashPasswordContext(opCtx, password)
		if hashErr != nil {
			return fmt.Errorf("error regenerando hash Argon2id de SUPER_ADMIN: %w", hashErr)
		}
		nextHash = hashed
	}

	const recoverSQL = `
		UPDATE usuarios
		SET email = $2,
		    nombre_completo = $3,
		    password_hash = $4,
		    session_version = session_version + 1,
		    activo = true,
		    email_verificado_at = COALESCE(email_verificado_at, NOW())
		WHERE id = $1`

	if _, updateErr := tx.Exec(opCtx, recoverSQL, existingID, email, nombre, nextHash); updateErr != nil {
		return fmt.Errorf("error recuperando cuenta SUPER_ADMIN: %w", updateErr)
	}

	if err := repo.InvalidateAccessState(opCtx, existingID); err != nil {
		return err
	}

	if commitErr := tx.Commit(opCtx); commitErr != nil {
		return fmt.Errorf("error confirmando recuperación de SUPER_ADMIN: %w", commitErr)
	}

	logger.Info("bootstrap_super_admin_recovered",
		slog.String("id", existingID.String()),
		slog.String("email", email),
		slog.Bool("reactivated", !existingActivo),
		slog.Bool("password_updated", passwordOutdated),
		slog.Bool("name_updated", nameOutdated),
	)
	return nil
}

func newLogger(appEnv string) *slog.Logger {
	opts := &slog.HandlerOptions{Level: slog.LevelInfo}
	if appEnv == "production" {
		return slog.New(slog.NewJSONHandler(os.Stdout, opts))
	}
	return slog.New(slog.NewTextHandler(os.Stdout, opts))
}
