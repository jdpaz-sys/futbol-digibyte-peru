import { invalidateCache } from "@/webapp/api/cache";
import type { AuthTokensResponse, AuthUser } from "@/webapp/types/auth";

const LEGACY_SESSION_KEY = "fdp_auth_session_v1";
const CHANNEL_NAME = "futbol-digibyte-auth";

interface Session {
  accessToken: string;
  expiresAt: number;
  user: AuthUser;
}

type SessionMessage =
  | { type: "SESSION_UPDATED"; session: Session; newLogin: boolean }
  | { type: "SESSION_CLEARED" };

let session: Session | null = null;
let sessionScope = 0;
let channel: BroadcastChannel | null | undefined;
const listeners = new Set<() => void>();

export function removeLegacySession(): void {
  if (typeof window === "undefined") {
    return;
  }
  for (const storage of ["localStorage", "sessionStorage"] as const) {
    try {
      window[storage].removeItem(LEGACY_SESSION_KEY);
    } catch {
      // El navegador puede bloquear el acceso al almacenamiento.
    }
  }
}

function applySession(next: Session | null, newLogin = false): void {
  const scopeChanged =
    !next ||
    newLogin ||
    session?.user.id !== next.user.id ||
    session.user.rol !== next.user.rol ||
    (session.user.complejo_id ?? null) !== (next.user.complejo_id ?? null) ||
    session.user.activo !== next.user.activo;
  session = next;
  if (scopeChanged) {
    sessionScope += 1;
    invalidateCache();
  }
  for (const listener of listeners) {
    listener();
  }
}

export function getAuthChannel(): BroadcastChannel | null {
  if (channel !== undefined) {
    return channel;
  }
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") {
    return null;
  }
  try {
    channel = new BroadcastChannel(CHANNEL_NAME);
    channel.addEventListener("message", (event: MessageEvent<SessionMessage>) => {
      const message = event.data;
      if (message?.type === "SESSION_UPDATED") {
        applySession(message.session, message.newLogin);
      } else if (message?.type === "SESSION_CLEARED") {
        removeLegacySession();
        applySession(null);
      }
    });
  } catch {
    channel = null;
  }
  return channel;
}

export function getSession() {
  return session;
}

export function getSessionScope(): number {
  return sessionScope;
}

export function setSession(tokens: AuthTokensResponse, newLogin = false): Session {
  const next = {
    accessToken: tokens.access_token,
    expiresAt: Date.now() + tokens.expires_in * 1000,
    user: tokens.user,
  };
  applySession(next, newLogin);
  getAuthChannel()?.postMessage({ type: "SESSION_UPDATED", session: next, newLogin });
  return next;
}

export function updateSessionUser(user: AuthUser): void {
  if (session?.user.id === user.id) {
    applySession({ ...session, user });
  }
}

export function clearSession(): void {
  removeLegacySession();
  applySession(null);
  getAuthChannel()?.postMessage({ type: "SESSION_CLEARED" });
}

export function subscribeSessionChange(listener: () => void): () => void {
  getAuthChannel();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
