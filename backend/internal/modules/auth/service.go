package auth

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"log/slog"
	"net/mail"
	"strconv"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"golang.org/x/crypto/argon2"

	apphttp "github.com/jdpaz-sys/futbol-digibyte-peru/backend/internal/http"
)

const (
	jwtIssuer            = "futbol-digibyte-peru"
	jwtTokenTypeAccess   = "access"
	jwtAudience          = "futbol-digibyte-api"
	minPasswordLength    = 8
	maxPasswordLength    = 128
	argonMemoryKiB       = 47104 // 46 MiB (OWASP Argon2id)
	argonIterations      = 1
	argonParallelism     = 1
	argonSaltLength      = 16
	argonKeyLength       = 32
	refreshTokenNumBytes = 32
)

// dummyArgon2Hash se usa en login fallido por usuario inexistente para reducir
// diferencias de tiempo (mitigación de enumeración de correos).
var dummyArgon2Hash string

func init() {
	hash, err := HashPassword("dummy-password-for-timing-mitigation")
	if err != nil {
		panic(fmt.Sprintf("error inicializando hash dummy argon2id: %v", err))
	}
	dummyArgon2Hash = hash
}

// AccessClaims define las claims JWT del Access Token.
type AccessClaims struct {
	FamilyID       uuid.UUID `json:"fid"`
	Rol            string    `json:"rol"`
	ComplejoID     *string   `json:"complejo_id,omitempty"`
	TokenType      string    `json:"typ"`
	SessionVersion int       `json:"sv"`
	jwt.RegisteredClaims
}

// Service encapsula la lógica de autenticación, contraseñas, JWT y sesiones en Valkey.
type Service struct {
	repo       Repository
	sessions   SessionStore
	jwtSecret  []byte
	accessTTL  time.Duration
	refreshTTL time.Duration
	logger     *slog.Logger
	now        func() time.Time
}

// NewService crea una instancia del servicio de autenticación.
func NewService(repo Repository, sessions SessionStore, jwtSecret string, accessTTL, refreshTTL time.Duration) *Service {
	return &Service{
		repo:       repo,
		sessions:   sessions,
		jwtSecret:  []byte(jwtSecret),
		accessTTL:  accessTTL,
		refreshTTL: refreshTTL,
		logger:     slog.Default(),
		now:        time.Now,
	}
}

// WithLogger configura un logger estructurado para avisos operativos del módulo auth.
func (s *Service) WithLogger(logger *slog.Logger) *Service {
	if logger != nil {
		s.logger = logger
	}
	return s
}

// Register registra un nuevo JUGADOR con correo normalizado, password Argon2id y teléfono WhatsApp.
func (s *Service) Register(ctx context.Context, req RegisterRequest) (UserProfile, error) {
	email := NormalizeEmail(req.Email)
	nombre := strings.TrimSpace(req.NombreCompleto)
	telefono := strings.TrimSpace(req.Telefono)

	fields := make(map[string]string)
	if !ValidateEmail(email) {
		fields["email"] = "Ingresa un correo electrónico válido"
	}
	if errMsg := ValidatePassword(req.Password); errMsg != "" {
		fields["password"] = errMsg
	}
	if len([]rune(nombre)) < 2 || len([]rune(nombre)) > 150 {
		fields["nombre_completo"] = "El nombre completo debe tener entre 2 y 150 caracteres"
	}
	if !ValidatePhone(telefono) {
		fields["telefono"] = "Ingresa un número de celular WhatsApp válido (7 a 20 caracteres)"
	}
	if len(fields) > 0 {
		return UserProfile{}, &ValidationError{
			Message: "Revisa los datos de registro",
			Fields:  fields,
		}
	}

	passwordHash, err := HashPasswordContext(ctx, req.Password)
	if err != nil {
		return UserProfile{}, fmt.Errorf("error generando hash de contraseña: %w", err)
	}

	user, err := s.repo.CreateJugador(ctx, email, passwordHash, nombre, telefono)
	if err != nil {
		return UserProfile{}, err
	}

	return toUserProfile(user, nil), nil
}

// Login valida credenciales, actualiza ultimo_login_at y emite Access Token JWT + Refresh Token en Valkey.
func (s *Service) Login(ctx context.Context, req LoginRequest) (AuthTokensResponse, error) {
	email := NormalizeEmail(req.Email)

	fields := make(map[string]string)
	if email == "" {
		fields["email"] = "El correo electrónico es obligatorio"
	}
	if req.Password == "" {
		fields["password"] = "La contraseña es obligatoria"
	}
	if len(fields) > 0 {
		return AuthTokensResponse{}, &ValidationError{
			Message: "Credenciales incompletas",
			Fields:  fields,
		}
	}

	user, err := s.repo.FindByEmail(ctx, email)
	if err != nil {
		if errors.Is(err, ErrUserNotFound) {
			_, _ = VerifyPasswordContext(ctx, req.Password, dummyArgon2Hash)
			return AuthTokensResponse{}, ErrInvalidCredentials
		}
		return AuthTokensResponse{}, err
	}

	valid, err := VerifyPasswordContext(ctx, req.Password, user.PasswordHash)
	if err != nil || !valid {
		return AuthTokensResponse{}, ErrInvalidCredentials
	}

	if !user.Activo {
		return AuthTokensResponse{}, ErrAccountInactive
	}

	lastLogin, err := s.repo.UpdateLastLogin(ctx, user.ID)
	if err != nil {
		return AuthTokensResponse{}, err
	}
	user.UltimoLoginAt = &lastLogin

	return s.issueSession(ctx, user, "", uuid.New(), s.now().Add(s.refreshTTL))
}

// Refresh valida y rota atómicamente el Refresh Token en Valkey emitiendo un nuevo par de tokens.
func (s *Service) Refresh(ctx context.Context, req RefreshRequest) (AuthTokensResponse, error) {
	rawToken := strings.TrimSpace(req.RefreshToken)
	if rawToken == "" {
		return AuthTokensResponse{}, ErrInvalidToken
	}
	replacement, err := generateOpaqueToken()
	if err != nil {
		return AuthTokensResponse{}, err
	}
	session, err := s.sessions.RotateRefreshToken(ctx, hashToken(rawToken), hashToken(replacement))
	if err != nil {
		return AuthTokensResponse{}, err
	}
	user, err := s.repo.FindByID(ctx, session.UserID)
	if errors.Is(err, ErrUserNotFound) {
		return AuthTokensResponse{}, ErrInvalidToken
	}
	if err != nil {
		return AuthTokensResponse{}, err
	}
	if !user.Activo || user.SessionVersion != session.Version {
		return AuthTokensResponse{}, ErrInvalidToken
	}
	return s.issueSession(ctx, user, replacement, session.FamilyID, time.Unix(session.ExpiresAt, 0))
}

// Logout revoca el Refresh Token en Valkey de manera idempotente.
func (s *Service) Logout(ctx context.Context, req LogoutRequest) error {
	rawToken := strings.TrimSpace(req.RefreshToken)
	if rawToken == "" {
		return nil
	}
	return s.sessions.DeleteRefreshToken(ctx, hashToken(rawToken))
}

// Me obtiene el perfil actualizado del usuario autenticado (nunca expone password_hash).
func (s *Service) Me(ctx context.Context, userID uuid.UUID) (UserProfile, error) {
	user, err := s.repo.FindByID(ctx, userID)
	if err != nil {
		return UserProfile{}, err
	}
	if !user.Activo {
		return UserProfile{}, ErrAccountInactive
	}

	if user.Rol == apphttp.RoleRecepcionista {
		id, nombre, err := s.resolveRecepcionistaComplejo(ctx, user.ID)
		if err != nil {
			return UserProfile{}, err
		}
		profile := toUserProfile(user, id)
		profile.ComplejoNombre = nombre
		return profile, nil
	}
	complejoID, err := s.resolveComplejoID(ctx, user)
	if err != nil {
		return UserProfile{}, err
	}

	return toUserProfile(user, complejoID), nil
}

// UpdateProfile actualiza nombre_completo y/o telefono del usuario autenticado con validación estricta.
func (s *Service) UpdateProfile(ctx context.Context, userID uuid.UUID, req UpdateProfileRequest) (UserProfile, error) {
	if req.NombreCompleto == nil && req.Telefono == nil {
		return UserProfile{}, &ValidationError{
			Message: "Debe enviar al menos un campo para actualizar el perfil",
			Fields:  map[string]string{"body": "Envía nombre_completo y/o telefono"},
		}
	}

	user, err := s.repo.FindByID(ctx, userID)
	if err != nil {
		return UserProfile{}, err
	}
	if !user.Activo {
		return UserProfile{}, ErrAccountInactive
	}

	nombre := user.NombreCompleto
	telefono := user.Telefono
	fields := make(map[string]string)

	if req.NombreCompleto != nil {
		trimmed := strings.TrimSpace(*req.NombreCompleto)
		if n := utf8.RuneCountInString(trimmed); n < 2 || n > 150 {
			fields["nombre_completo"] = "El nombre completo debe tener entre 2 y 150 caracteres"
		} else {
			nombre = trimmed
		}
	}

	if req.Telefono != nil {
		trimmed := strings.TrimSpace(*req.Telefono)
		if trimmed == "" {
			if user.Rol == apphttp.RoleSuperAdmin {
				telefono = nil
			} else {
				fields["telefono"] = "El número de celular WhatsApp es obligatorio"
			}
		} else if !ValidatePhone(trimmed) {
			fields["telefono"] = "Ingresa un número de celular WhatsApp válido (7 a 20 caracteres)"
		} else {
			t := trimmed
			telefono = &t
		}
	}

	if len(fields) > 0 {
		return UserProfile{}, &ValidationError{
			Message: "Revisa los datos de perfil",
			Fields:  fields,
		}
	}

	updated, err := s.repo.UpdateProfile(ctx, userID, nombre, telefono)
	if err != nil {
		return UserProfile{}, err
	}

	complejoID, err := s.resolveComplejoID(ctx, updated)
	if err != nil {
		return UserProfile{}, err
	}

	return toUserProfile(updated, complejoID), nil
}

// ChangePassword verifica la contraseña actual con Argon2id, valida la nueva política de contraseña,
// actualiza password_hash en PostgreSQL y revoca todos los refresh tokens activos en Valkey.
// Nota: los access tokens JWT emitidos previamente son stateless de corta duración (JWT_ACCESS_TTL)
// y expirarán naturalmente; ningún dispositivo podrá refrescar sesión tras el cambio.
func (s *Service) ChangePassword(ctx context.Context, userID uuid.UUID, req ChangePasswordRequest) (ChangePasswordResponse, error) {
	fields := make(map[string]string)
	if req.PasswordActual == "" {
		fields["password_actual"] = "La contraseña actual es obligatoria"
	}
	if errMsg := ValidatePassword(req.PasswordNueva); errMsg != "" {
		fields["password_nueva"] = errMsg
	} else if req.PasswordActual != "" && req.PasswordNueva == req.PasswordActual {
		fields["password_nueva"] = "La nueva contraseña debe ser diferente a la contraseña actual"
	}
	if len(fields) > 0 {
		return ChangePasswordResponse{}, &ValidationError{
			Message: "Revisa los datos para cambiar tu contraseña",
			Fields:  fields,
		}
	}

	user, err := s.repo.FindByID(ctx, userID)
	if err != nil {
		return ChangePasswordResponse{}, err
	}
	if !user.Activo {
		return ChangePasswordResponse{}, ErrAccountInactive
	}

	valid, err := VerifyPasswordContext(ctx, req.PasswordActual, user.PasswordHash)
	if err != nil || !valid {
		return ChangePasswordResponse{}, ErrInvalidCurrentPassword
	}

	newHash, err := HashPasswordContext(ctx, req.PasswordNueva)
	if err != nil {
		return ChangePasswordResponse{}, fmt.Errorf("error generando hash Argon2id: %w", err)
	}

	if err := s.repo.UpdatePasswordHash(ctx, userID, newHash, user.SessionVersion); err != nil {
		return ChangePasswordResponse{}, err
	}

	revoked := false
	if s.sessions != nil {
		revokeCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 3*time.Second)
		defer cancel()
		if revokeErr := s.sessions.RevokeAllUserRefreshTokens(revokeCtx, userID, user.SessionVersion, s.refreshTTL); revokeErr != nil {
			if s.logger != nil {
				s.logger.Warn("auth_change_password_revoke_sessions_error",
					slog.String("user_id", userID.String()),
					slog.String("error", revokeErr.Error()),
				)
			}
		} else {
			revoked = true
		}
	}

	msg := "Contraseña actualizada correctamente. Se revocaron las sesiones activas."
	if !revoked {
		msg = "Contraseña actualizada correctamente."
	}

	return ChangePasswordResponse{
		Message:           msg,
		SesionesRevocadas: revoked,
	}, nil
}

// GenerateAccessToken firma un JWT HS256 de corta duración con {UserID, Rol, ComplejoID}.
func (s *Service) GenerateAccessToken(userID uuid.UUID, rol string, complejoID *uuid.UUID) (string, error) {
	return s.generateAccessToken(userID, rol, complejoID, 1, uuid.New())
}

func (s *Service) generateAccessToken(userID uuid.UUID, rol string, complejoID *uuid.UUID, version int, familyID uuid.UUID) (string, error) {
	now := s.now().UTC()

	var complejoStr *string
	if complejoID != nil {
		v := complejoID.String()
		complejoStr = &v
	}

	claims := AccessClaims{
		FamilyID:       familyID,
		Rol:            rol,
		ComplejoID:     complejoStr,
		TokenType:      jwtTokenTypeAccess,
		SessionVersion: version,
		RegisteredClaims: jwt.RegisteredClaims{
			Issuer:    jwtIssuer,
			Audience:  jwt.ClaimStrings{jwtAudience},
			Subject:   userID.String(),
			ID:        uuid.NewString(),
			IssuedAt:  jwt.NewNumericDate(now),
			NotBefore: jwt.NewNumericDate(now),
			ExpiresAt: jwt.NewNumericDate(now.Add(s.accessTTL)),
		},
	}

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	signed, err := token.SignedString(s.jwtSecret)
	if err != nil {
		return "", fmt.Errorf("error firmando access token JWT: %w", err)
	}
	return signed, nil
}

// ParseAccessToken valida firma HS256, vigencia, emisor y claims del Access Token JWT.
func (s *Service) ParseAccessToken(tokenString string) (apphttp.AuthUser, error) {
	claims := &AccessClaims{}

	parsed, err := jwt.ParseWithClaims(
		tokenString,
		claims,
		func(token *jwt.Token) (any, error) {
			if token.Method.Alg() != jwt.SigningMethodHS256.Alg() {
				return nil, fmt.Errorf("algoritmo JWT no permitido: %s", token.Method.Alg())
			}
			return s.jwtSecret, nil
		},
		jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()}),
		jwt.WithIssuer(jwtIssuer),
		jwt.WithAudience(jwtAudience),
		jwt.WithExpirationRequired(),
		jwt.WithIssuedAt(),
		jwt.WithTimeFunc(s.now),
	)
	if err != nil || !parsed.Valid {
		return apphttp.AuthUser{}, ErrInvalidToken
	}

	if _, err := uuid.Parse(claims.ID); err != nil || claims.FamilyID == uuid.Nil || claims.SessionVersion < 1 || claims.TokenType != jwtTokenTypeAccess {
		return apphttp.AuthUser{}, ErrInvalidToken
	}
	if !isValidRole(claims.Rol) {
		return apphttp.AuthUser{}, ErrInvalidToken
	}

	userID, err := uuid.Parse(claims.Subject)
	if err != nil || userID == uuid.Nil {
		return apphttp.AuthUser{}, ErrInvalidToken
	}

	var complejoID *uuid.UUID
	if claims.ComplejoID != nil && strings.TrimSpace(*claims.ComplejoID) != "" {
		cid, parseErr := uuid.Parse(*claims.ComplejoID)
		if parseErr != nil {
			return apphttp.AuthUser{}, ErrInvalidToken
		}
		complejoID = &cid
	}

	return apphttp.AuthUser{
		UserID:         userID,
		Rol:            claims.Rol,
		SessionVersion: claims.SessionVersion,
		FamilyID:       claims.FamilyID,
		ComplejoID:     complejoID,
	}, nil
}

func (s *Service) ValidateAccess(ctx context.Context, identity apphttp.AuthUser) error {
	if s.sessions == nil || s.sessions.ValidateFamily(ctx, identity.UserID, identity.FamilyID, identity.SessionVersion) != nil {
		return ErrInvalidToken
	}

	if repo, ok := s.repo.(*PostgresRepository); ok {
		return repo.validateAccess(ctx, identity)
	}
	user, err := s.repo.FindByID(ctx, identity.UserID)
	if err != nil || !user.Activo || user.Rol != identity.Rol || user.SessionVersion != identity.SessionVersion {
		return ErrInvalidToken
	}
	return nil
}

func (s *Service) issueSession(ctx context.Context, user User, refreshToken string, familyID uuid.UUID, expiresAt time.Time) (AuthTokensResponse, error) {
	complejoID, err := s.resolveComplejoID(ctx, user)
	if err != nil {
		return AuthTokensResponse{}, err
	}

	accessToken, err := s.generateAccessToken(user.ID, user.Rol, complejoID, user.SessionVersion, familyID)
	if err != nil {
		return AuthTokensResponse{}, err
	}

	if refreshToken == "" {
		refreshToken, err = generateOpaqueToken()
		if err != nil {
			return AuthTokensResponse{}, fmt.Errorf("error generando refresh token: %w", err)
		}
		session := refreshSession{UserID: user.ID, Version: user.SessionVersion, FamilyID: familyID, ExpiresAt: expiresAt.Unix()}
		if err := s.sessions.SaveRefreshToken(ctx, hashToken(refreshToken), session, s.refreshTTL); err != nil {
			return AuthTokensResponse{}, err
		}
	}

	return AuthTokensResponse{
		AccessToken:   accessToken,
		RefreshToken:  refreshToken,
		RefreshMaxAge: max(1, int(expiresAt.Sub(s.now()).Seconds())),
		TokenType:     "Bearer",
		ExpiresIn:     int64(s.accessTTL.Seconds()),
		User:          toUserProfile(user, complejoID),
	}, nil
}

func (s *Service) resolveComplejoID(ctx context.Context, user User) (*uuid.UUID, error) {
	if user.Rol == apphttp.RoleRecepcionista {
		id, _, err := s.resolveRecepcionistaComplejo(ctx, user.ID)
		return id, err
	}
	if user.Rol != apphttp.RoleDueno {
		return nil, nil
	}
	return s.repo.FindPrimaryComplejoIDByOwner(ctx, user.ID)
}

func (s *Service) resolveRecepcionistaComplejo(ctx context.Context, id uuid.UUID) (*uuid.UUID, string, error) {
	repo, ok := s.repo.(interface {
		FindComplejoByRecepcionista(context.Context, uuid.UUID) (*uuid.UUID, string, error)
	})
	if !ok {
		return nil, "", ErrInvalidToken
	}
	return repo.FindComplejoByRecepcionista(ctx, id)
}

// HashPassword genera un hash Argon2id en formato estándar PHC.
var argonSlots = make(chan struct{}, 4)

func deriveArgonKey(ctx context.Context, password string, salt []byte, iterations, memory uint32, parallelism uint8, length uint32) ([]byte, error) {
	select {
	case argonSlots <- struct{}{}:
		defer func() { <-argonSlots }()
	case <-ctx.Done():
		return nil, ctx.Err()
	}
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	return argon2.IDKey([]byte(password), salt, iterations, memory, parallelism, length), nil
}

func HashPassword(password string) (string, error) {
	return HashPasswordContext(context.Background(), password)
}

func HashPasswordContext(ctx context.Context, password string) (string, error) {
	salt := make([]byte, argonSaltLength)
	if _, err := rand.Read(salt); err != nil {
		return "", fmt.Errorf("error generando salt aleatorio: %w", err)
	}

	hash, err := deriveArgonKey(ctx, password, salt, argonIterations, argonMemoryKiB, argonParallelism, argonKeyLength)
	if err != nil {
		return "", err
	}

	b64Salt := base64.RawStdEncoding.EncodeToString(salt)
	b64Hash := base64.RawStdEncoding.EncodeToString(hash)

	return fmt.Sprintf("$argon2id$v=%d$m=%d,t=%d,p=%d$%s$%s",
		argon2.Version, argonMemoryKiB, argonIterations, argonParallelism, b64Salt, b64Hash,
	), nil
}

// VerifyPassword compara en tiempo constante una contraseña contra un hash Argon2id en formato PHC.
func VerifyPassword(password, encodedHash string) (bool, error) {
	return VerifyPasswordContext(context.Background(), password, encodedHash)
}

func VerifyPasswordContext(ctx context.Context, password, encodedHash string) (bool, error) {
	parts := strings.Split(encodedHash, "$")
	if len(parts) != 6 || parts[1] != "argon2id" {
		return false, errors.New("formato de hash argon2id inválido")
	}

	var version int
	if _, err := fmt.Sscanf(parts[2], "v=%d", &version); err != nil || version != argon2.Version {
		return false, errors.New("versión de argon2id no soportada")
	}

	var memory uint32
	var iterations uint32
	var parallelism uint8
	if err := parseArgonParams(parts[3], &memory, &iterations, &parallelism); err != nil {
		return false, err
	}

	salt, err := base64.RawStdEncoding.DecodeString(parts[4])
	if err != nil {
		return false, errors.New("salt inválido en hash argon2id")
	}

	expectedHash, err := base64.RawStdEncoding.DecodeString(parts[5])
	if err != nil || len(expectedHash) == 0 {
		return false, errors.New("digest inválido en hash argon2id")
	}

	if memory < 8*uint32(parallelism) || memory > 128*1024 || iterations > 6 || parallelism > 4 {
		return false, errors.New("parámetros argon2id fuera de rango")
	}
	derived, err := deriveArgonKey(ctx, password, salt, iterations, memory, parallelism, uint32(len(expectedHash)))
	if err != nil {
		return false, err
	}
	return subtle.ConstantTimeCompare(derived, expectedHash) == 1, nil
}

func parseArgonParams(raw string, memory, iterations *uint32, parallelism *uint8) error {
	kv := strings.Split(raw, ",")
	if len(kv) != 3 {
		return errors.New("parámetros argon2id inválidos")
	}

	var hasM, hasT, hasP bool
	for _, item := range kv {
		pair := strings.SplitN(item, "=", 2)
		if len(pair) != 2 {
			return errors.New("parámetro argon2id malformado")
		}
		val, err := strconv.ParseUint(pair[1], 10, 32)
		if err != nil || val == 0 {
			return errors.New("valor de parámetro argon2id inválido")
		}
		switch pair[0] {
		case "m":
			*memory = uint32(val)
			hasM = true
		case "t":
			*iterations = uint32(val)
			hasT = true
		case "p":
			if val > 255 {
				return errors.New("paralelismo argon2id fuera de rango")
			}
			*parallelism = uint8(val)
			hasP = true
		default:
			return errors.New("parámetro argon2id desconocido")
		}
	}

	if !hasM || !hasT || !hasP {
		return errors.New("parámetros argon2id incompletos")
	}
	return nil
}

// NormalizeEmail recorta espacios y convierte el correo a minúsculas.
func NormalizeEmail(raw string) string {
	return strings.ToLower(strings.TrimSpace(raw))
}

// ValidateEmail verifica un formato de correo limpio sin espacios ni nombre embebido.
func ValidateEmail(email string) bool {
	if email == "" || len(email) > 255 || strings.ContainsAny(email, " \t\r\n") {
		return false
	}
	addr, err := mail.ParseAddress(email)
	if err != nil || addr.Address != email {
		return false
	}
	atIdx := strings.LastIndex(email, "@")
	if atIdx <= 0 || atIdx >= len(email)-1 {
		return false
	}
	domain := email[atIdx+1:]
	return strings.Contains(domain, ".") && !strings.HasPrefix(domain, ".") && !strings.HasSuffix(domain, ".")
}

// ValidatePhone valida números de WhatsApp/celular (7 a 20 caracteres, al menos 7 dígitos).
func ValidatePhone(phone string) bool {
	trimmed := strings.TrimSpace(phone)
	if len(trimmed) < 7 || len(trimmed) > 20 {
		return false
	}
	digits := 0
	for i, r := range trimmed {
		switch {
		case unicode.IsDigit(r):
			digits++
		case r == '+' && i == 0:
			continue
		case r == ' ' || r == '-':
			continue
		default:
			return false
		}
	}
	return digits >= 7 && digits <= 15
}

// ValidatePassword valida las reglas mínimas de longitud y contenido para contraseñas.
func ValidatePassword(password string) string {
	if len(password) < minPasswordLength {
		return fmt.Sprintf("La contraseña debe tener al menos %d caracteres", minPasswordLength)
	}
	if len(password) > maxPasswordLength {
		return fmt.Sprintf("La contraseña no debe exceder %d caracteres", maxPasswordLength)
	}
	if strings.TrimSpace(password) == "" {
		return "La contraseña no puede contener solo espacios"
	}
	return ""
}

func isValidRole(role string) bool {
	return role == apphttp.RoleSuperAdmin || role == apphttp.RoleDueno || role == apphttp.RoleJugador || role == apphttp.RoleRecepcionista
}

func generateOpaqueToken() (string, error) {
	buf := make([]byte, refreshTokenNumBytes)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(buf), nil
}

func hashToken(raw string) string {
	sum := sha256.Sum256([]byte(raw))
	return hex.EncodeToString(sum[:])
}
