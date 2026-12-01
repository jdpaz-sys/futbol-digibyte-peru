"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import { logout } from "@/webapp/api/auth";
import { refreshSession } from "@/webapp/api/client";
import {
  getSession,
  removeLegacySession,
  subscribeSessionChange,
} from "@/webapp/api/storage";
import type { AuthUser, UserRole } from "@/webapp/types/auth";

type AuthStatus = "loading" | "authenticated" | "unauthenticated";

interface AuthContextValue {
  user: AuthUser | null;
  status: AuthStatus;
  isAuthenticated: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const getServerSnapshot = () => null;
let bootstrap: Promise<unknown> | undefined;

export function getHomeRouteForRole(rol: UserRole): string {
  switch (rol) {
    case "SUPER_ADMIN":
      return "/admin";
    case "DUENO":
      return "/dueno";
    case "RECEPCIONISTA":
      return "/cuenta";
    case "JUGADOR":
      return "/explorar";
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const session = useSyncExternalStore(
    subscribeSessionChange,
    getSession,
    getServerSnapshot
  );
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    removeLegacySession();
    bootstrap ??= refreshSession().catch(() => undefined);
    let active = true;
    void bootstrap.then(() => {
      if (active) {
        setHydrated(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const user = hydrated ? session?.user ?? null : null;
  const status = hydrated ? (user ? "authenticated" : "unauthenticated") : "loading";

  return (
    <AuthContext.Provider
      value={{ user, status, isAuthenticated: status === "authenticated", signOut: logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth debe utilizarse dentro de AuthProvider");
  }
  return ctx;
}
