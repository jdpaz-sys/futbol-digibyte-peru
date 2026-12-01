package auth

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/redis/go-redis/v9"
)

type refreshSession struct {
	UserID    uuid.UUID `json:"user_id"`
	FamilyID  uuid.UUID `json:"family_id"`
	Version   int       `json:"version"`
	ExpiresAt int64     `json:"expires_at"`
}

type SessionStore interface {
	SaveRefreshToken(context.Context, string, refreshSession, time.Duration) error
	RotateRefreshToken(context.Context, string, string) (refreshSession, error)
	DeleteRefreshToken(context.Context, string) error
	ValidateFamily(context.Context, uuid.UUID, uuid.UUID, int) error
	RevokeAllUserRefreshTokens(context.Context, uuid.UUID, int, time.Duration) error
}

const refreshKeyPrefix = "auth:v2:refresh:"
const activeFamilyPrefix = "auth:v2:family:"
const revokedVersionPrefix = "auth:v2:revoked_version:"

type ValkeySessionStore struct {
	client *redis.Client
}

func NewValkeySessionStore(client *redis.Client) *ValkeySessionStore {
	return &ValkeySessionStore{client: client}
}

func (s *ValkeySessionStore) SaveRefreshToken(ctx context.Context, hash string, session refreshSession, ttl time.Duration) error {
	value, err := json.Marshal(session)
	if err != nil {
		return err
	}
	_, err = s.client.TxPipelined(ctx, func(pipe redis.Pipeliner) error {
		pipe.Set(ctx, refreshKeyPrefix+hash, value, ttl)
		pipe.Set(ctx, activeFamilyPrefix+session.FamilyID.String(), session.UserID.String(), ttl)
		return nil
	})
	return err
}

// A family keeps its original expiry. Each spent token is retained until then.
var rotateSessionScript = redis.NewScript(`
local raw = redis.call("GET", KEYS[1])
if not raw then return nil end
local ttl = redis.call("PTTL", KEYS[1])
if ttl < 1 then return nil end
local session = cjson.decode(raw)
local family = ARGV[3] .. session.family_id
if redis.call("EXISTS", family) == 0 then return nil end
if session.spent or ARGV[1] == "logout" then
	redis.call("DEL", family)
	return nil
end
local revoked = tonumber(redis.call("GET", ARGV[2] .. session.user_id) or "0")
if session.version <= revoked then return nil end
redis.call("SET", KEYS[2], raw, "PX", ttl)
session.spent = true
redis.call("SET", KEYS[1], cjson.encode(session), "KEEPTTL")
return raw
`)

func (s *ValkeySessionStore) RotateRefreshToken(ctx context.Context, oldHash, newHash string) (refreshSession, error) {
	raw, err := rotateSessionScript.Run(ctx, s.client, []string{
		refreshKeyPrefix + oldHash, refreshKeyPrefix + newHash,
	}, "rotate", revokedVersionPrefix, activeFamilyPrefix).Text()
	if errors.Is(err, redis.Nil) {
		return refreshSession{}, ErrInvalidToken
	}
	if err != nil {
		return refreshSession{}, err
	}
	var session refreshSession
	err = json.Unmarshal([]byte(raw), &session)
	return session, err
}

func (s *ValkeySessionStore) DeleteRefreshToken(ctx context.Context, hash string) error {
	err := rotateSessionScript.Run(ctx, s.client, []string{refreshKeyPrefix + hash}, "logout", revokedVersionPrefix, activeFamilyPrefix).Err()
	if errors.Is(err, redis.Nil) {
		return nil
	}
	return err
}

var revokeVersionsScript = redis.NewScript(`
local current = tonumber(redis.call("GET", KEYS[1]) or "0")
local version = tonumber(ARGV[1])
if version > current then
	redis.call("SET", KEYS[1], version, "PX", ARGV[2])
end
return 1
`)

func (s *ValkeySessionStore) RevokeAllUserRefreshTokens(ctx context.Context, id uuid.UUID, version int, ttl time.Duration) error {
	return revokeVersionsScript.Run(ctx, s.client, []string{revokedVersionPrefix + id.String()}, version, ttl.Milliseconds()).Err()
}

var validateFamilyScript = redis.NewScript(`
local owner = redis.call("GET", KEYS[1])
local revoked = tonumber(redis.call("GET", KEYS[2]) or "0")
if owner == ARGV[1] and tonumber(ARGV[2]) > revoked then return 1 end
return 0
`)

func (s *ValkeySessionStore) ValidateFamily(ctx context.Context, userID, familyID uuid.UUID, version int) error {
	valid, err := validateFamilyScript.Run(ctx, s.client, []string{
		activeFamilyPrefix + familyID.String(), revokedVersionPrefix + userID.String(),
	}, userID.String(), version).Int()
	if err != nil {
		return err
	}
	if valid == 0 {
		return ErrInvalidToken
	}
	return nil
}
