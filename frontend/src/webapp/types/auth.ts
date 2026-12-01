export type UserRole = "SUPER_ADMIN" | "DUENO" | "RECEPCIONISTA" | "JUGADOR";

export interface AuthUser {
  id: string;
  rol: UserRole;
  email: string;
  nombre_completo: string;
  telefono: string | null;
  activo: boolean;
  complejo_id?: string | null;
  complejo_nombre?: string | null;
  email_verificado_at: string | null;
  ultimo_login_at: string | null;
  created_at: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface AuthTokensResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  user: AuthUser;
}

export interface MeResponse {
  user: AuthUser;
}

export interface UpdateProfileRequest {
  nombre_completo?: string;
  telefono?: string;
}

export interface ChangePasswordRequest {
  password_actual: string;
  password_nueva: string;
}
