import type { AuthTokensResponse, UserProfile } from "@/webapp/types/auth";

const SESSION_STORAGE_KEY = "fdp_auth_session_v1";

export interface StoredSession {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  user: UserProfile;
}

type SessionListener = (session: StoredSession | null) => void;

let memorySession: StoredSession | null | undefined = undefined;
const listeners = new Set<SessionListener>();
let storageEventBound = false;

function isValidUserProfile(raw: unknown): raw is UserProfile {
  if (!raw || typeof raw !== "object") {
    return false;
  }
  const candidate = raw as Record<string, unknown>;
  return (
    typeof candidate.id === "string" &&
    (candidate.rol === "SUPER_ADMIN" ||
      candidate.rol === "DUENO" ||
      candidate.rol === "JUGADOR") &&
    typeof candidate.email === "string" &&
    typeof candidate.nombre_completo === "string"
  );
}

function parseRawSession(raw: string | null): StoredSession | null {
  if (!raw) {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    if (
      typeof parsed.accessToken !== "string" ||
      !parsed.accessToken ||
      typeof parsed.refreshToken !== "string" ||
      !parsed.refreshToken ||
      typeof parsed.expiresAt !== "number" ||
      !isValidUserProfile(parsed.user)
    ) {
      return null;
    }
    return {
      accessToken: parsed.accessToken,
      refreshToken: parsed.refreshToken,
      expiresAt: parsed.expiresAt,
      user: parsed.user,
    };
  } catch {
    return null;
  }
}

function ensureCrossTabSync(): void {
  if (storageEventBound || typeof window === "undefined") {
    return;
  }
  storageEventBound = true;
  window.addEventListener("storage", (event: StorageEvent) => {
    if (event.key !== SESSION_STORAGE_KEY) {
      return;
    }
    memorySession = parseRawSession(event.newValue);
    notifySessionListeners(memorySession);
  });
}

function notifySessionListeners(session: StoredSession | null): void {
  for (const listener of listeners) {
    listener(session);
  }
}

export function getStoredSession(): StoredSession | null {
  if (typeof window === "undefined") {
    return null;
  }
  ensureCrossTabSync();
  if (memorySession !== undefined) {
    return memorySession;
  }
  try {
    memorySession = parseRawSession(
      window.localStorage.getItem(SESSION_STORAGE_KEY)
    );
  } catch {
    memorySession = null;
  }
  return memorySession;
}

export function setStoredSession(tokens: AuthTokensResponse): StoredSession {
  const ttlSeconds =
    typeof tokens.expires_in === "number" && tokens.expires_in > 0
      ? tokens.expires_in
      : 900;
  const next: StoredSession = {
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    expiresAt: Date.now() + ttlSeconds * 1000,
    user: tokens.user,
  };
  memorySession = next;
  if (typeof window !== "undefined") {
    ensureCrossTabSync();
    try {
      window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Mantiene sesión en memoria si el almacenamiento privado bloquea escritura
    }
  }
  notifySessionListeners(next);
  return next;
}

export function updateStoredUser(user: UserProfile): void {
  const current = getStoredSession();
  if (!current) {
    return;
  }
  const next: StoredSession = {
    ...current,
    user,
  };
  memorySession = next;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignorado de forma segura
    }
  }
  notifySessionListeners(next);
}

export function clearStoredSession(): void {
  const hadSession = memorySession !== null;
  memorySession = null;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // Ignorado de forma segura
    }
  }
  if (hadSession) {
    notifySessionListeners(null);
  }
}

export function subscribeSessionChange(listener: SessionListener): () => void {
  ensureCrossTabSync();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
