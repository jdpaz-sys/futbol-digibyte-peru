package apphttp

import (
	"errors"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"testing"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
)

func TestTrustedClientIPIgnoresUntrustedForwarding(t *testing.T) {
	trusted := []netip.Prefix{netip.MustParsePrefix("10.0.0.0/24")}
	for _, tc := range []struct{ remote, forwarded, want string }{
		{"192.168.1.9:47123", "1.2.3.4", "192.168.1.9"},
		{"10.0.0.2:47123", "1.2.3.4, 192.168.1.9, 10.0.0.3", "192.168.1.9"},
		{"10.0.0.2:47123", "malformed", "10.0.0.2"},
	} {
		r := httptest.NewRequest(http.MethodGet, "/", nil)
		r.RemoteAddr = tc.remote
		r.Header.Set("X-Forwarded-For", tc.forwarded)
		r.Header.Set("X-Real-IP", "1.2.3.4")
		TrustedClientIP(trusted)(http.HandlerFunc(func(_ http.ResponseWriter, r *http.Request) {
			if ip := ClientIP(r); ip != tc.want {
				t.Errorf("IP = %s, esperada %s", ip, tc.want)
			}
		})).ServeHTTP(httptest.NewRecorder(), r)
	}
}

func TestCORSDevLANYProduccion(t *testing.T) {
	handler := func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusNoContent) }
	for _, tc := range []struct {
		dev     bool
		origin  string
		allowed bool
	}{
		{true, "http://localhost:3000", true},
		{true, "http://127.0.0.1:3000", true},
		{true, "http://192.168.1.9:3000", true},
		{true, "http://192.168.1.9:3001", false},
		{true, "http://192.168.1.9.example.test:3000", false},
		{false, "http://192.168.1.9:3000", false},
		{false, "https://app.example.test", true},
		{false, "*", false},
	} {
		mux := NewRouter(RouterConfig{Development: tc.dev, CORSAllowedOrigins: []string{"https://app.example.test", "*"}, HealthHandler: handler})
		req := httptest.NewRequest(http.MethodOptions, "/api/v1/health", nil)
		req.Header.Set("Origin", tc.origin)
		req.Header.Set("Access-Control-Request-Method", "GET")
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, req)
		if tc.allowed != (w.Header().Get("Access-Control-Allow-Origin") == tc.origin && w.Header().Get("Access-Control-Allow-Credentials") == "true") {
			t.Errorf("origen %s, dev %v, headers %v", tc.origin, tc.dev, w.Header())
		}
	}
}

func TestRecepcionistaTenantYRutasRestringidas(t *testing.T) {
	venue := uuid.New()
	user := AuthUser{UserID: uuid.New(), Rol: RoleRecepcionista, ComplejoID: &venue}
	mux := NewRouter(RouterConfig{
		TokenParser: func(token string) (AuthUser, error) {
			if token != "recepcionista" {
				return AuthUser{}, errors.New("token inválido")
			}
			return user, nil
		},
		MountRecepcionista: func(r chi.Router) {
			r.Get("/reservas", func(w http.ResponseWriter, r *http.Request) {
				if id, _ := TenantIDFromContext(r.Context()); id != venue {
					t.Errorf("complejo = %s, esperado %s", id, venue)
				}
				w.WriteHeader(http.StatusOK)
			})
		},
		MountDueno: func(r chi.Router) {
			r.Get("/reportes", func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusOK) })
		},
	})
	for _, tc := range []struct {
		path, tenant string
		status       int
	}{
		{"/recepcionista/reservas", venue.String(), 200},
		{"/recepcionista/reservas", uuid.NewString(), 403},
		{"/recepcionista/reservas/historial", "", 403},
		{"/dueno/reportes", "", 403},
	} {
		req := httptest.NewRequest(http.MethodGet, "/api/v1"+tc.path, nil)
		req.Header.Set("Authorization", "Bearer recepcionista")
		req.Header.Set("X-Complejo-ID", tc.tenant)
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, req)
		if w.Code != tc.status {
			t.Errorf("%s = %d, esperado %d", tc.path, w.Code, tc.status)
		}
	}
}
