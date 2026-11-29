"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from "react";
import { getMe, logout as apiLogout } from "@/webapp/api/auth";
import { invalidateCache } from "@/webapp/api/cache";
import {
  clearStoredSession,
  getStoredSession,
  type StoredSession,
  setStoredSession,
  subscribeSessionChange,
  updateStoredUser,
} from "@/webapp/api/storage";
import { ApiClientError } from "@/webapp/types/api";
import type {
  AuthTokensResponse,
  UserProfile,
  UserRole,
} from "@/webapp/types/auth";

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";

export interface AuthContextValue {
  user: UserProfile | null;
  status: AuthStatus;
  isAuthenticated: boolean;
  applySession: (tokens: AuthTokensResponse) => void;
  syncUser: (nextUser: UserProfile) => void;
  refreshProfile: () => Promise<UserProfile | null>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const SERVER_UNHYDRATED = Symbol("fdp_auth_unhydrated");
type SessionSnapshot = StoredSession | null | typeof SERVER_UNHYDRATED;

function subscribeStore(onStoreChange: () => void): () => void {
  return subscribeSessionChange(() => {
    onStoreChange();
  });
}

function getClientSessionSnapshot(): SessionSnapshot {
  return getStoredSession();
}

function getServerSessionSnapshot(): SessionSnapshot {
  return SERVER_UNHYDRATED;
}

let hydrationMePromise: Promise<UserProfile> | null = null;

function fetchDeduplicatedMe(): Promise<UserProfile> {
  if (!hydrationMePromise) {
    hydrationMePromise = getMe().finally(() => {
      hydrationMePromise = null;
    });
  }
  return hydrationMePromise;
}

export function getHomeRouteForRole(rol: UserRole): string {
  switch (rol) {
    case "SUPER_ADMIN":
      return "/admin";
    case "DUENO":
      return "/dueno";
    case "JUGADOR":
      return "/explorar";
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const snapshot = useSyncExternalStore(
    subscribeStore,
    getClientSessionSnapshot,
    getServerSessionSnapshot
  );

  const status: AuthStatus =
    snapshot === SERVER_UNHYDRATED
      ? "loading"
      : snapshot === null
        ? "unauthenticated"
        : "authenticated";

  const user: UserProfile | null =
    snapshot === SERVER_UNHYDRATED || snapshot === null ? null : snapshot.user;

  const activeUserId = user?.id ?? null;

  useEffect(() => {
    if (!activeUserId) {
      return;
    }
    let active = true;

    fetchDeduplicatedMe().catch((err: unknown) => {
      if (!active) {
        return;
      }
      if (
        err instanceof ApiClientError &&
        (err.status === 401 || err.status === 403)
      ) {
        clearStoredSession();
        invalidateCache();
      }
    });

    return () => {
      active = false;
    };
  }, [activeUserId]);

  const applySession = useCallback((tokens: AuthTokensResponse) => {
    setStoredSession(tokens);
  }, []);

  const syncUser = useCallback((nextUser: UserProfile) => {
    updateStoredUser(nextUser);
  }, []);

  const refreshProfile = useCallback(async (): Promise<UserProfile | null> => {
    const current = getStoredSession();
    if (!current) {
      return null;
    }
    return fetchDeduplicatedMe();
  }, []);

  const signOut = useCallback(async () => {
    await apiLogout();
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      status,
      isAuthenticated: status === "authenticated" && user !== null,
      applySession,
      syncUser,
      refreshProfile,
      signOut,
    }),
    [user, status, applySession, syncUser, refreshProfile, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth debe utilizarse dentro de AuthProvider");
  }
  return ctx;
}
