import { apiRequest, FRESH_TOKEN_MARGIN_MS, refreshSession } from "@/webapp/api/client";
import { withSessionLock } from "@/webapp/api/sessionLock";
import {
  clearSession,
  getSession,
  getSessionScope,
  removeLegacySession,
  setSession,
  updateSessionUser,
} from "@/webapp/api/storage";
import { ApiClientError } from "@/webapp/types/api";
import type {
  AuthTokensResponse,
  AuthUser,
  ChangePasswordRequest,
  LoginRequest,
  MeResponse,
  UpdateProfileRequest,
  UserRole,
} from "@/webapp/types/auth";

async function endSession(): Promise<void> {
  try {
    await apiRequest("/auth/logout", {
      method: "POST",
      auth: false,
      credentials: "include",
      timeoutMs: 6_000,
    });
  } catch {
    // El cierre local también se aplica si la cookie ya expiró o no hay red.
  } finally {
    clearSession();
  }
}

export function login(
  input: LoginRequest,
  requiredRole: UserRole,
  signal?: AbortSignal
): Promise<void> {
  return withSessionLock(async () => {
    signal?.throwIfAborted();
    removeLegacySession();
    const tokens = await apiRequest<AuthTokensResponse>("/auth/login", {
      method: "POST",
      body: { email: input.email.trim(), password: input.password },
      auth: false,
      credentials: "include",
    });

    if (tokens.user.rol !== requiredRole || !tokens.user.activo) {
      await endSession();
      throw new ApiClientError({
        status: 401,
        code: "INVALID_CREDENTIALS",
        message: "Credenciales inválidas",
      });
    }

    setSession(tokens, true);
  });
}

export async function logout(scope = getSessionScope()): Promise<void> {
  try {
    await withSessionLock(async () => {
      if (scope === getSessionScope()) {
        await endSession();
      }
    });
  } catch {
    if (scope === getSessionScope()) {
      clearSession();
    }
  }
}

export async function getMe(signal?: AbortSignal): Promise<AuthUser> {
  const response = await apiRequest<MeResponse>("/auth/me", { signal });
  return response.user;
}

export async function updateMe(
  input: UpdateProfileRequest,
  signal?: AbortSignal
): Promise<void> {
  const payload: Record<string, unknown> = {};
  if (input.nombre_completo !== undefined) {
    payload.nombre_completo = input.nombre_completo.trim();
  }
  if (input.telefono !== undefined) {
    payload.telefono = input.telefono.trim();
  }

  const scope = getSessionScope();
  const response = await apiRequest<MeResponse>("/auth/me", {
    method: "PATCH",
    body: payload,
    signal,
  });
  if (getSessionScope() === scope) {
    updateSessionUser(response.user);
  }
}

export async function changePassword(
  input: ChangePasswordRequest,
  signal?: AbortSignal
): Promise<void> {
  const scope = getSessionScope();
  const current = getSession();
  if (current && current.expiresAt <= Date.now() + FRESH_TOKEN_MARGIN_MS) {
    await refreshSession();
  }

  await withSessionLock(async () => {
    if (scope !== getSessionScope()) {
      throw new DOMException("La sesión cambió.", "AbortError");
    }
    signal?.throwIfAborted();
    try {
      await apiRequest("/auth/change-password", {
        method: "POST",
        body: {
          password_actual: input.password_actual,
          password_nueva: input.password_nueva,
        },
        credentials: "include",
        retryUnauthorized: false,
      });
    } catch (error) {
      if (
        error instanceof ApiClientError &&
        error.status === 401 &&
        error.code !== "INVALID_CURRENT_PASSWORD"
      ) {
        clearSession();
      }
      throw error;
    }
    clearSession();
  });
}
