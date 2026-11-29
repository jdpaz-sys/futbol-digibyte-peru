import { invalidateCache } from "@/webapp/api/cache";
import { apiRequest, refreshSessionWithMutex } from "@/webapp/api/client";
import {
  clearStoredSession,
  getStoredSession,
  setStoredSession,
  updateStoredUser,
} from "@/webapp/api/storage";
import type {
  AuthTokensResponse,
  ChangePasswordRequest,
  ChangePasswordResponse,
  LoginRequest,
  MeResponse,
  MessageResponse,
  RegisterJugadorRequest,
  RegisterResponse,
  UpdateProfileRequest,
  UserProfile,
} from "@/webapp/types/auth";

export interface LoginOptions {
  signal?: AbortSignal;
  persistSession?: boolean;
}

export async function login(
  input: LoginRequest,
  options: LoginOptions = {}
): Promise<AuthTokensResponse> {
  const { signal, persistSession = true } = options;
  const payload: Record<string, unknown> = {
    email: input.email.trim(),
    password: input.password,
  };

  const tokens = await apiRequest<AuthTokensResponse>("/auth/login", {
    method: "POST",
    body: payload,
    auth: false,
    signal,
  });

  if (persistSession) {
    setStoredSession(tokens);
  }

  return tokens;
}

export async function registerJugador(
  input: RegisterJugadorRequest,
  signal?: AbortSignal
): Promise<UserProfile> {
  const payload: Record<string, unknown> = {
    email: input.email.trim(),
    password: input.password,
    nombre_completo: input.nombre_completo.trim(),
    telefono: input.telefono.trim(),
  };

  const res = await apiRequest<RegisterResponse>("/auth/register", {
    method: "POST",
    body: payload,
    auth: false,
    signal,
  });

  return res.user;
}

export async function refreshTokens(
  refreshTokenOverride?: string,
  signal?: AbortSignal
): Promise<AuthTokensResponse> {
  return refreshSessionWithMutex(refreshTokenOverride, signal);
}

export async function logout(refreshTokenOverride?: string): Promise<void> {
  const token =
    refreshTokenOverride ?? getStoredSession()?.refreshToken ?? "";

  try {
    if (token) {
      await apiRequest<MessageResponse>("/auth/logout", {
        method: "POST",
        body: { refresh_token: token },
        auth: false,
        timeoutMs: 6_000,
      });
    }
  } catch {
    // El cierre local continúa incluso si el token ya expiró o no hay red
  } finally {
    clearStoredSession();
    invalidateCache();
  }
}

export async function getMe(signal?: AbortSignal): Promise<UserProfile> {
  const res = await apiRequest<MeResponse>("/auth/me", {
    method: "GET",
    auth: true,
    signal,
  });
  updateStoredUser(res.user);
  return res.user;
}

export async function updateMe(
  input: UpdateProfileRequest,
  signal?: AbortSignal
): Promise<UserProfile> {
  const payload: Record<string, unknown> = {};
  if (input.nombre_completo !== undefined) {
    payload.nombre_completo = input.nombre_completo.trim();
  }
  if (input.telefono !== undefined) {
    payload.telefono = input.telefono.trim();
  }

  const res = await apiRequest<MeResponse>("/auth/me", {
    method: "PATCH",
    body: payload,
    auth: true,
    signal,
  });
  updateStoredUser(res.user);
  return res.user;
}

export async function changePassword(
  input: ChangePasswordRequest,
  signal?: AbortSignal
): Promise<ChangePasswordResponse> {
  const payload: Record<string, unknown> = {
    password_actual: input.password_actual,
    password_nueva: input.password_nueva,
  };

  return apiRequest<ChangePasswordResponse>("/auth/change-password", {
    method: "POST",
    body: payload,
    auth: true,
    signal,
  });
}
