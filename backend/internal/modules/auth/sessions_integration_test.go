package auth

import (
	"context"
	"errors"
	"os"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/redis/go-redis/v9"
)

func TestPase2AValkeyRotacionYReplayRevocanFamilia(t *testing.T) {
	raw := os.Getenv("PASE2A_TEST_VALKEY_URL")
	if raw == "" {
		t.Skip("requiere PASE2A_TEST_VALKEY_URL")
	}
	cfg, err := redis.ParseURL(raw)
	if err != nil {
		t.Fatal("URL Valkey de integración inválida")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	client := redis.NewClient(cfg)
	defer client.Close()
	store := NewValkeySessionStore(client)
	session := refreshSession{UserID: uuid.New(), FamilyID: uuid.New(), Version: 1, ExpiresAt: time.Now().Add(time.Minute).Unix()}
	first, second, replay, afterReplay := uuid.NewString(), uuid.NewString(), uuid.NewString(), uuid.NewString()
	defer func() {
		cleanupCtx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
		defer cancel()
		if err := client.Del(cleanupCtx, refreshKeyPrefix+first, refreshKeyPrefix+second,
			refreshKeyPrefix+replay, refreshKeyPrefix+afterReplay, activeFamilyPrefix+session.FamilyID.String()).Err(); err != nil {
			t.Errorf("falló la limpieza de las claves propias de integración Valkey")
		}
	}()
	if err := store.SaveRefreshToken(ctx, first, session, time.Minute); err != nil {
		t.Fatal("no se pudo guardar la sesión de integración")
	}
	if _, err := store.RotateRefreshToken(ctx, first, second); err != nil {
		t.Fatal(err)
	}
	if err := store.ValidateFamily(ctx, session.UserID, session.FamilyID, session.Version); err != nil {
		t.Fatal(err)
	}
	if _, err := store.RotateRefreshToken(ctx, first, replay); !errors.Is(err, ErrInvalidToken) {
		t.Fatalf("se esperaba detectar reutilización, obtenido %v", err)
	}
	if _, err := store.RotateRefreshToken(ctx, second, afterReplay); !errors.Is(err, ErrInvalidToken) {
		t.Fatalf("el refresh actual sobrevivió a la reutilización, obtenido %v", err)
	}
	if err := store.ValidateFamily(ctx, session.UserID, session.FamilyID, session.Version); !errors.Is(err, ErrInvalidToken) {
		t.Fatalf("el access token de la familia sobrevivió a la reutilización, obtenido %v", err)
	}
}
