import { SITE_CONFIG } from "@/shared/site-config";
import { invalidateCache } from "@/webapp/api/cache";
import {
  clearStoredSession,
  getStoredSession,
  setStoredSession,
} from "@/webapp/api/storage";
import {
  ApiClientError,
  type ApiErrorEnvelope,
  type ApiSuccessEnvelope,
  isAbortError,
} from "@/webapp/types/api";
import type { AuthTokensResponse } from "@/webapp/types/auth";

const REQUEST_TIMEOUT_MS = 12_000;

let refreshInFlightPromise: Promise<AuthTokensResponse> | null = null;

export interface ApiRequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: Record<string, unknown> | FormData;
  headers?: Record<string, string>;
  auth?: boolean;
  signal?: AbortSignal;
  timeoutMs?: number;
}

export function getApiBaseUrl(): string {
  const configured = SITE_CONFIG.apiBaseUrl.replace(/\/+$/, "");
  if (typeof window === "undefined") {
    return configured;
  }
  const browserHost = window.location.hostname;
  if (
    browserHost &&
    browserHost !== "localhost" &&
    browserHost !== "127.0.0.1"
  ) {
    return configured.replace(
      /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?/,
      (_match, _localHost, port?: string) =>
        `http://${browserHost}${port ?? ""}`
    );
  }
  return configured;
}

function buildUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) {
    return path;
  }
  const base = getApiBaseUrl();
  if (path.startsWith("/api/v1/")) {
    const originBase = base.replace(/\/api\/v1$/, "");
    return `${originBase}${path}`;
  }
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${base}${normalizedPath}`;
}

function createTimedSignal(
  callerSignal: AbortSignal | undefined,
  timeoutMs: number
): {
  signal: AbortSignal;
  didTimeout: () => boolean;
  cleanup: () => void;
} {
  const controller = new AbortController();
  let timedOut = false;

  const onCallerAbort = () => {
    controller.abort(callerSignal?.reason);
  };

  if (callerSignal) {
    if (callerSignal.aborted) {
      controller.abort(callerSignal.reason);
    } else {
      callerSignal.addEventListener("abort", onCallerAbort, { once: true });
    }
  }

  const timerId = setTimeout(() => {
    if (!controller.signal.aborted) {
      timedOut = true;
      controller.abort();
    }
  }, timeoutMs);

  const cleanup = () => {
    clearTimeout(timerId);
    if (callerSignal) {
      callerSignal.removeEventListener("abort", onCallerAbort);
    }
  };

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup,
  };
}

function parseRetryAfterHeader(headerValue: string | null): number | null {
  if (!headerValue) {
    return null;
  }
  const parsed = Number.parseInt(headerValue, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

async function parseErrorResponse(response: Response): Promise<ApiClientError> {
  const retryAfterSeconds = parseRetryAfterHeader(
    response.headers.get("Retry-After")
  );
  let code = `HTTP_${response.status}`;
  let message = "No se pudo completar la solicitud.";
  let details: Record<string, string> = {};
  let requisitosFaltantes: ApiClientError["requisitosFaltantes"] = [];

  try {
    const json = (await response.json()) as Partial<ApiErrorEnvelope>;
    if (json && typeof json === "object" && json.error) {
      if (typeof json.error.code === "string" && json.error.code) {
        code = json.error.code;
      }
      if (typeof json.error.message === "string" && json.error.message) {
        message = json.error.message;
      }
      if (json.error.details && typeof json.error.details === "object") {
        details = json.error.details;
      }
      if (Array.isArray(json.error.requisitos_faltantes)) {
        requisitosFaltantes = json.error.requisitos_faltantes;
      }
    }
  } catch {
    if (response.status === 429) {
      code = "RATE_LIMIT_EXCEEDED";
      message = "Demasiadas solicitudes. Intenta nuevamente en unos segundos.";
    } else if (response.status >= 500) {
      code = "INTERNAL_ERROR";
      message = "El servidor experimentó un inconveniente temporal.";
    }
  }

  return new ApiClientError({
    status: response.status,
    code,
    message,
    details,
    requisitosFaltantes,
    retryAfterSeconds,
  });
}

async function executeRawRefresh(
  refreshToken: string,
  signal?: AbortSignal
): Promise<AuthTokensResponse> {
  const timed = createTimedSignal(signal, REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(buildUrl("/auth/refresh"), {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ refresh_token: refreshToken }),
      signal: timed.signal,
    });

    if (!response.ok) {
      const apiErr = await parseErrorResponse(response);
      if (
        response.status === 401 ||
        response.status === 403 ||
        response.status === 400
      ) {
        clearStoredSession();
        invalidateCache();
      }
      throw apiErr;
    }

    const envelope =
      (await response.json()) as ApiSuccessEnvelope<AuthTokensResponse>;
    setStoredSession(envelope.data);
    return envelope.data;
  } catch (error) {
    if (timed.didTimeout()) {
      throw new ApiClientError({
        status: 0,
        code: "REQUEST_TIMEOUT",
        message:
          "Tiempo de espera agotado al renovar la sesión. Verifica tu red.",
        isTimeout: true,
        isNetworkError: true,
      });
    }
    if (isAbortError(error) || error instanceof ApiClientError) {
      throw error;
    }
    throw new ApiClientError({
      status: 0,
      code: "NETWORK_ERROR",
      message: "Sin conexión con el servidor. Verifica tu red móvil o Wi-Fi.",
      isNetworkError: true,
    });
  } finally {
    timed.cleanup();
  }
}

/**
 * Mutex atómico para rotación GETDEL de Refresh Token en Valkey.
 * Garantiza que múltiples 401 concurrentes compartan una sola promesa en vuelo.
 */
export function refreshSessionWithMutex(
  overrideRefreshToken?: string,
  signal?: AbortSignal
): Promise<AuthTokensResponse> {
  if (refreshInFlightPromise) {
    return refreshInFlightPromise;
  }

  const token = overrideRefreshToken ?? getStoredSession()?.refreshToken ?? "";
  if (!token) {
    clearStoredSession();
    invalidateCache();
    return Promise.reject(
      new ApiClientError({
        status: 401,
        code: "UNAUTHORIZED",
        message: "Sesión expirada. Ingresa nuevamente.",
      })
    );
  }

  refreshInFlightPromise = executeRawRefresh(token, signal).finally(() => {
    refreshInFlightPromise = null;
  });

  return refreshInFlightPromise;
}

async function performFetch(
  path: string,
  options: ApiRequestOptions,
  isRetry: boolean
): Promise<Response> {
  const {
    method = "GET",
    body,
    headers: customHeaders,
    auth = true,
    signal: callerSignal,
    timeoutMs = REQUEST_TIMEOUT_MS,
  } = options;

  const headers: Record<string, string> = {
    Accept: "application/json",
    ...customHeaders,
  };

  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;
  if (body !== undefined && !isFormData && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  if (auth) {
    const session = getStoredSession();
    if (session?.accessToken) {
      headers.Authorization = `Bearer ${session.accessToken}`;
    }
  }

  const timed = createTimedSignal(callerSignal, timeoutMs);

  try {
    const response = await fetch(buildUrl(path), {
      method,
      headers,
      body:
        body === undefined
          ? undefined
          : isFormData
            ? body
            : JSON.stringify(body),
      signal: timed.signal,
    });

    if (response.status === 401 && auth && !isRetry) {
      const currentSession = getStoredSession();
      if (!currentSession?.refreshToken) {
        clearStoredSession();
        invalidateCache();
        throw await parseErrorResponse(response);
      }

      await refreshSessionWithMutex(undefined, callerSignal);
      return performFetch(path, options, true);
    }

    return response;
  } catch (error) {
    if (timed.didTimeout()) {
      throw new ApiClientError({
        status: 0,
        code: "REQUEST_TIMEOUT",
        message:
          "El servidor tardó demasiado en responder. Revisa tu conexión e inténtalo de nuevo.",
        isTimeout: true,
        isNetworkError: true,
      });
    }
    if (isAbortError(error) || error instanceof ApiClientError) {
      throw error;
    }
    throw new ApiClientError({
      status: 0,
      code: "NETWORK_ERROR",
      message:
        "No se pudo conectar con el servidor. Verifica tu conexión a internet.",
      isNetworkError: true,
    });
  } finally {
    timed.cleanup();
  }
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {}
): Promise<T> {
  const response = await performFetch(path, options, false);

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const envelope = (await response.json()) as ApiSuccessEnvelope<T>;
  return envelope.data;
}

export function toFiniteNumber(value: unknown, fallback = 0): number {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : fallback;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
}

export function resolveMediaUrl(path: string | null | undefined): string {
  if (!path) {
    return "";
  }
  const trimmed = path.trim();
  if (!trimmed) {
    return "";
  }
  if (/^(https?:|blob:|data:)/i.test(trimmed)) {
    return trimmed;
  }
  return buildUrl(trimmed);
}

export async function fetchAuthenticatedBlobUrl(
  path: string,
  signal?: AbortSignal
): Promise<string> {
  const response = await performFetch(
    path,
    {
      method: "GET",
      headers: { Accept: "*/*" },
      auth: true,
      signal,
    },
    false
  );

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  const blob = await response.blob();
  return URL.createObjectURL(blob);
}
