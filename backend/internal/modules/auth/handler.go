package auth

import (
	"errors"
	"log/slog"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"

	apphttp "github.com/jdpaz-sys/futbol-digibyte-peru/backend/internal/http"
)

// Handler expone los endpoints HTTP del módulo de autenticación bajo /api/v1/auth.
type Handler struct {
	service        *Service
	rateLimiter    apphttp.RateLimiter
	logger         *slog.Logger
	secureCookie   bool
	rateMultiplier int
}

// NewHandler crea el handler HTTP del módulo auth.
func NewHandler(service *Service, rateLimiter apphttp.RateLimiter, logger *slog.Logger) *Handler {
	if logger == nil {
		logger = slog.Default()
	}
	return &Handler{
		service:     service,
		rateLimiter: rateLimiter,
		logger:      logger,
	}
}

func (h *Handler) WithHTTPConfig(production bool, rateMultiplier int) *Handler {
	h.secureCookie = production
	h.rateMultiplier = max(1, rateMultiplier)
	return h
}

func (h *Handler) authRateLimit(scope string, limit int) func(http.Handler) http.Handler {
	return apphttp.RateLimit(h.rateLimiter, "auth_"+scope, limit*max(1, h.rateMultiplier), time.Minute, h.logger)
}

func (h *Handler) allowEmail(w http.ResponseWriter, r *http.Request, scope, rawEmail string, limit int) bool {
	allowed := false
	apphttp.RateLimitBy(h.rateLimiter, "auth_"+scope+"_email", limit*max(1, h.rateMultiplier), time.Minute, h.logger,
		func(r *http.Request) string { return apphttp.ClientIP(r) + ":" + hashToken(NormalizeEmail(rawEmail)) },
	)(http.HandlerFunc(func(http.ResponseWriter, *http.Request) { allowed = true })).ServeHTTP(w, r)
	return allowed
}

const refreshCookieName = "refresh_token"

func (h *Handler) refreshCookie(w http.ResponseWriter, r *http.Request, value string, maxAge int) {
	w.Header().Set("Cache-Control", "no-store")
	http.SetCookie(w, &http.Cookie{
		Name: refreshCookieName, Value: value, Path: "/api/v1/auth",
		HttpOnly: true, Secure: h.secureCookie || r.TLS != nil, SameSite: http.SameSiteLaxMode,
		MaxAge: maxAge,
	})
}

func readRefreshCookie(r *http.Request) string {
	cookie, err := r.Cookie(refreshCookieName)
	if err != nil {
		return ""
	}
	return cookie.Value
}

// RegisterRoutes monta las rutas de /api/v1/auth con rate limiting en endpoints sensibles.
func (h *Handler) RegisterRoutes(r chi.Router) {
	r.Route("/auth", func(ar chi.Router) {
		ar.With(h.authRateLimit("register", 5)).
			Post("/register", h.Register)

		ar.With(h.authRateLimit("login", 10)).
			Post("/login", h.Login)

		ar.With(h.authRateLimit("refresh", 20)).
			Post("/refresh", h.Refresh)

		ar.With(h.authRateLimit("logout", 20)).
			Post("/logout", h.Logout)

		ar.With(h.authRateLimit("profile", 30), apphttp.RequireAuth(h.service.ParseAccessToken, h.service.ValidateAccess), apphttp.RequireRole(apphttp.RoleSuperAdmin, apphttp.RoleDueno, apphttp.RoleJugador, apphttp.RoleRecepcionista)).
			Get("/me", h.Me)

		ar.With(h.authRateLimit("profile", 30), apphttp.RequireAuth(h.service.ParseAccessToken, h.service.ValidateAccess), apphttp.RequireRole(apphttp.RoleSuperAdmin, apphttp.RoleDueno, apphttp.RoleJugador)).
			Patch("/me", h.UpdateMe)

		ar.With(
			apphttp.RequireAuth(h.service.ParseAccessToken, h.service.ValidateAccess),
			h.authRateLimit("change_password", 5),
		).Post("/change-password", h.ChangePassword)
	})
}

// Register maneja POST /api/v1/auth/register (registro rápido de JUGADOR).
func (h *Handler) Register(w http.ResponseWriter, r *http.Request) {
	var req RegisterRequest
	if err := apphttp.DecodeJSON(w, r, &req); err != nil {
		apphttp.WriteError(w, http.StatusBadRequest, "INVALID_JSON", err.Error())
		return
	}

	if !h.allowEmail(w, r, "register", req.Email, 3) {
		return
	}
	profile, err := h.service.Register(r.Context(), req)
	if err != nil {
		h.handleError(w, err)
		return
	}

	apphttp.WriteJSON(w, http.StatusCreated, RegisterResponse{User: profile})
}

// Login maneja POST /api/v1/auth/login.
func (h *Handler) Login(w http.ResponseWriter, r *http.Request) {
	var req LoginRequest
	if err := apphttp.DecodeJSON(w, r, &req); err != nil {
		apphttp.WriteError(w, http.StatusBadRequest, "INVALID_JSON", err.Error())
		return
	}

	if !h.allowEmail(w, r, "login", req.Email, 5) {
		return
	}
	tokens, err := h.service.Login(r.Context(), req)
	if err != nil {
		h.handleError(w, err)
		return
	}

	h.refreshCookie(w, r, tokens.RefreshToken, tokens.RefreshMaxAge)
	apphttp.WriteJSON(w, http.StatusOK, tokens)
}

// Refresh maneja POST /api/v1/auth/refresh rotando el Refresh Token en Valkey.
func (h *Handler) Refresh(w http.ResponseWriter, r *http.Request) {
	tokens, err := h.service.Refresh(r.Context(), RefreshRequest{RefreshToken: readRefreshCookie(r)})
	if err != nil {
		h.handleError(w, err)
		return
	}

	h.refreshCookie(w, r, tokens.RefreshToken, tokens.RefreshMaxAge)
	apphttp.WriteJSON(w, http.StatusOK, tokens)
}

// Logout maneja POST /api/v1/auth/logout revocando el Refresh Token en Valkey.
func (h *Handler) Logout(w http.ResponseWriter, r *http.Request) {
	h.refreshCookie(w, r, "", -1)
	if err := h.service.Logout(r.Context(), LogoutRequest{RefreshToken: readRefreshCookie(r)}); err != nil {
		h.handleError(w, err)
		return
	}

	apphttp.WriteJSON(w, http.StatusOK, MessageResponse{Message: "Sesión cerrada correctamente"})
}

// Me maneja GET /api/v1/auth/me devolviendo el perfil limpio del usuario autenticado.
func (h *Handler) Me(w http.ResponseWriter, r *http.Request) {
	authUser, ok := apphttp.AuthUserFromContext(r.Context())
	if !ok {
		apphttp.WriteError(w, http.StatusUnauthorized, "UNAUTHORIZED", "Autenticación requerida")
		return
	}

	profile, err := h.service.Me(r.Context(), authUser.UserID)
	if err != nil {
		h.handleError(w, err)
		return
	}

	apphttp.WriteJSON(w, http.StatusOK, MeResponse{User: profile})
}

// UpdateMe maneja PATCH /api/v1/auth/me actualizando nombre_completo y telefono del usuario autenticado.
func (h *Handler) UpdateMe(w http.ResponseWriter, r *http.Request) {
	authUser, ok := apphttp.AuthUserFromContext(r.Context())
	if !ok {
		apphttp.WriteError(w, http.StatusUnauthorized, "UNAUTHORIZED", "Autenticación requerida")
		return
	}

	var req UpdateProfileRequest
	if err := apphttp.DecodeJSON(w, r, &req); err != nil {
		apphttp.WriteError(w, http.StatusBadRequest, "INVALID_JSON", err.Error())
		return
	}

	profile, err := h.service.UpdateProfile(r.Context(), authUser.UserID, req)
	if err != nil {
		h.handleError(w, err)
		return
	}

	apphttp.WriteJSON(w, http.StatusOK, MeResponse{User: profile})
}

// ChangePassword maneja POST /api/v1/auth/change-password verificando la clave actual con Argon2id y revocando sesiones.
func (h *Handler) ChangePassword(w http.ResponseWriter, r *http.Request) {
	authUser, ok := apphttp.AuthUserFromContext(r.Context())
	if !ok {
		apphttp.WriteError(w, http.StatusUnauthorized, "UNAUTHORIZED", "Autenticación requerida")
		return
	}

	var req ChangePasswordRequest
	if err := apphttp.DecodeJSON(w, r, &req); err != nil {
		apphttp.WriteError(w, http.StatusBadRequest, "INVALID_JSON", err.Error())
		return
	}

	res, err := h.service.ChangePassword(r.Context(), authUser.UserID, req)
	if err != nil {
		h.handleError(w, err)
		return
	}

	h.refreshCookie(w, r, "", -1)
	apphttp.WriteJSON(w, http.StatusOK, res)
}

func (h *Handler) handleError(w http.ResponseWriter, err error) {
	var validationErr *ValidationError
	if errors.As(err, &validationErr) {
		apphttp.WriteValidationError(w, validationErr.Message, validationErr.Fields)
		return
	}

	switch {
	case errors.Is(err, ErrEmailAlreadyExists):
		apphttp.WriteError(w, http.StatusConflict, "EMAIL_ALREADY_EXISTS", "Ya existe una cuenta registrada con este correo")
	case errors.Is(err, ErrInvalidCredentials):
		apphttp.WriteError(w, http.StatusUnauthorized, "INVALID_CREDENTIALS", "Correo o contraseña incorrectos")
	case errors.Is(err, ErrInvalidCurrentPassword):
		apphttp.WriteError(w, http.StatusBadRequest, "INVALID_CURRENT_PASSWORD", "La contraseña actual es incorrecta")
	case errors.Is(err, ErrSessionStateUnavailable):
		apphttp.WriteError(w, http.StatusServiceUnavailable, "SESSION_STATE_UNAVAILABLE", "Estado de sesión temporalmente no disponible")
	case errors.Is(err, ErrInvalidToken):
		apphttp.WriteError(w, http.StatusUnauthorized, "INVALID_TOKEN", "Token inválido o expirado")
	case errors.Is(err, ErrUserNotFound):
		apphttp.WriteError(w, http.StatusUnauthorized, "UNAUTHORIZED", "Sesión inválida")
	case errors.Is(err, ErrAccountInactive):
		apphttp.WriteError(w, http.StatusForbidden, "ACCOUNT_INACTIVE", "La cuenta se encuentra desactivada")
	default:
		h.logger.Error("auth_internal_error", slog.String("error", err.Error()))
		apphttp.WriteError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Error interno del servidor")
	}
}
