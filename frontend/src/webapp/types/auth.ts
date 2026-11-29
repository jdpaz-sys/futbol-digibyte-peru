export type UserRole = "SUPER_ADMIN" | "DUENO" | "JUGADOR";

export interface UserProfile {
  id: string;
  rol: UserRole;
  email: string;
  nombre_completo: string;
  telefono: string | null;
  activo: boolean;
  complejo_id: string | null;
  email_verificado_at: string | null;
  ultimo_login_at: string | null;
  created_at: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterJugadorRequest {
  email: string;
  password: string;
  nombre_completo: string;
  telefono: string;
}

export interface RefreshRequest {
  refresh_token: string;
}

export interface LogoutRequest {
  refresh_token: string;
}

export interface AuthTokensResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
  user: UserProfile;
}

export interface RegisterResponse {
  user: UserProfile;
}

export interface MeResponse {
  user: UserProfile;
}

export interface MessageResponse {
  message: string;
}

export interface UpdateProfileRequest {
  nombre_completo?: string;
  telefono?: string;
}

export interface ChangePasswordRequest {
  password_actual: string;
  password_nueva: string;
}

export interface ChangePasswordResponse {
  message: string;
  sesiones_revocadas: boolean;
}
