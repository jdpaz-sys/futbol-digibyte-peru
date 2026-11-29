export interface ApiSuccessEnvelope<T> {
  data: T;
}

export interface RequisitoPublicacion {
  codigo: string;
  mensaje: string;
}

export interface ApiErrorDetail {
  code: string;
  message: string;
  details?: Record<string, string>;
  requisitos_faltantes?: RequisitoPublicacion[];
}

export interface ApiErrorEnvelope {
  error: ApiErrorDetail;
}

export interface ApiClientErrorInit {
  status: number;
  code: string;
  message: string;
  details?: Record<string, string>;
  requisitosFaltantes?: RequisitoPublicacion[];
  isNetworkError?: boolean;
  isTimeout?: boolean;
  retryAfterSeconds?: number | null;
}

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: Record<string, string>;
  readonly requisitosFaltantes: RequisitoPublicacion[];
  readonly isNetworkError: boolean;
  readonly isTimeout: boolean;
  readonly retryAfterSeconds: number | null;

  constructor(init: ApiClientErrorInit) {
    super(init.message);
    this.name = "ApiClientError";
    this.status = init.status;
    this.code = init.code;
    this.details = init.details ?? {};
    this.requisitosFaltantes = init.requisitosFaltantes ?? [];
    this.isNetworkError = init.isNetworkError ?? false;
    this.isTimeout = init.isTimeout ?? false;
    this.retryAfterSeconds = init.retryAfterSeconds ?? null;
  }
}

export function isAbortError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }
  if (error instanceof DOMException && error.name === "AbortError") {
    return true;
  }
  return "name" in error && (error as { name?: string }).name === "AbortError";
}
