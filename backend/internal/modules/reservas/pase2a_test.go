package reservas

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"testing"
)

func TestWebPushEndpointYDireccionesPermitidas(t *testing.T) {
	for _, endpoint := range []string{
		"https://127.0.0.1/test", "https://10.0.0.1", "https://169.254.169.254", "https://[::1]",
		"https://push.example.test", "https://fcm.googleapis.com.example.test", "https://fcm.googleapis.com:8443",
		"http://fcm.googleapis.com", "https://user@fcm.googleapis.com", "https://fcm.googleapis.com/path#fragment",
	} {
		if _, err := parsePushEndpoint(endpoint); err == nil {
			t.Errorf("endpoint aceptado indebidamente: %s", endpoint)
		}
	}
	for _, endpoint := range []string{
		"https://fcm.googleapis.com:443/send", "https://updates.push.services.mozilla.com/push",
		"https://client.notify.windows.com", "https://web.push.apple.com", "https://region.push.apple.com",
	} {
		if _, err := parsePushEndpoint(endpoint); err != nil {
			t.Errorf("endpoint autorizado rechazado: %s: %v", endpoint, err)
		}
	}
	for _, ip := range []string{"127.0.0.1", "10.0.0.1", "172.16.0.1", "192.168.1.9", "169.254.169.254",
		"100.64.0.1", "::1", "fc00::1", "fe80::1", "::ffff:127.0.0.1", "64:ff9b::a00:1"} {
		if publicPushIP(netip.MustParseAddr(ip)) {
			t.Errorf("destino de red autorizado indebidamente: %s", ip)
		}
	}
}

func TestVistaUnificadaValidaFiltros(t *testing.T) {
	for _, tc := range []struct {
		query string
		valid bool
	}{
		{"fecha=2026-12-01&hora=16:15&duracion_min=60&modalidad=7v7&zona=Huacho", true},
		{"fecha=2026-12-01&hora=23:30&duracion_min=60", false},
		{"fecha=2026-12-01&hora=23:30&duracion_min=30", true},
		{"fecha=2026-02-31&hora=17:00&duracion_min=60", false},
		{"fecha=2026-12-01&hora=17:00&duracion_min=45&modalidad=12v12", false},
	} {
		r := httptest.NewRequest(http.MethodGet, fmt.Sprintf("/api/v1/public/disponibilidad?%s", tc.query), nil)
		f, fields := parseDisponibilidadFiltro(r)
		if tc.valid != (len(fields) == 0) {
			t.Errorf("%s produjo %+v", tc.query, fields)
		}
		if f.Modalidad == "7v7" && (f.Zona != "huacho" || f.Minuto != 975) {
			t.Errorf("normalización inesperada: %+v", f)
		}
	}
}
