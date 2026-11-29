"use client";

import { AlertCircle, Clock, Eye, EyeOff, Shield } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { SITE_CONFIG } from "@/shared/site-config";
import { getAdminMetricas, listAdminPlanes } from "@/webapp/api/admin";
import { login, logout } from "@/webapp/api/auth";
import { AdminEntryLoader } from "@/webapp/features/auth/AdminEntryLoader";
import { useAuth } from "@/webapp/features/auth/AuthContext";
import { ApiClientError, isAbortError } from "@/webapp/types/api";

export function AdminAccesoView() {
  const { user, status, applySession } = useAuth();
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [enteringAdmin, setEnteringAdmin] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isRateLimited, setIsRateLimited] = useState(false);

  const submitAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      submitAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (status === "authenticated" && user?.rol === "SUPER_ADMIN") {
      router.replace("/admin");
    }
  }, [status, user, router]);

  if (
    enteringAdmin ||
    (status === "authenticated" && user?.rol === "SUPER_ADMIN")
  ) {
    return <AdminEntryLoader label="Sincronizando panel administrativo..." />;
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) {
      return;
    }

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setIsRateLimited(false);
      setErrorMessage("Ingresa tu correo y contraseña.");
      return;
    }

    submitAbortRef.current?.abort();
    const controller = new AbortController();
    submitAbortRef.current = controller;

    setSubmitting(true);
    setErrorMessage(null);
    setIsRateLimited(false);

    try {
      const tokens = await login(
        { email: cleanEmail, password },
        { signal: controller.signal, persistSession: false }
      );

      if (controller.signal.aborted) {
        return;
      }

      if (tokens.user.rol !== "SUPER_ADMIN") {
        await logout(tokens.refresh_token);
        if (!controller.signal.aborted) {
          setErrorMessage("Credenciales inválidas");
          setSubmitting(false);
        }
        return;
      }

      applySession(tokens);
      setEnteringAdmin(true);

      await Promise.allSettled([
        getAdminMetricas(controller.signal),
        listAdminPlanes(undefined, controller.signal),
      ]);

      if (!controller.signal.aborted) {
        router.replace("/admin");
      }
    } catch (err: unknown) {
      if (controller.signal.aborted || isAbortError(err)) {
        return;
      }

      setEnteringAdmin(false);
      setSubmitting(false);

      if (err instanceof ApiClientError) {
        if (err.status === 429 || err.code === "RATE_LIMIT_EXCEEDED") {
          setIsRateLimited(true);
          const waitHint = err.retryAfterSeconds
            ? ` Intenta nuevamente en ${err.retryAfterSeconds} s.`
            : " Espera unos segundos antes de reintentar.";
          setErrorMessage(`Demasiados intentos seguidos.${waitHint}`);
          return;
        }

        if (err.status === 401 || err.code === "INVALID_CREDENTIALS") {
          setErrorMessage("Credenciales inválidas");
          return;
        }

        if (err.status === 403 || err.code === "ACCOUNT_INACTIVE") {
          setErrorMessage("La cuenta se encuentra desactivada.");
          return;
        }

        if (err.isTimeout || err.isNetworkError) {
          setErrorMessage(err.message);
          return;
        }

        setErrorMessage(err.message || "Credenciales inválidas");
        return;
      }

      setErrorMessage("No se pudo verificar el acceso. Revisa tu conexión.");
    }
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[#F8FAFC] px-4 py-8">
      <div className="w-full max-w-sm rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-[0_2px_12px_rgba(15,23,42,0.04)] sm:p-8">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]">
            <Image
              src={SITE_CONFIG.media.logo}
              alt={SITE_CONFIG.shortName}
              width={32}
              height={32}
              priority
              className="h-8 w-8 object-contain"
            />
          </div>
          <h1 className="text-xl font-bold tracking-tight text-[#0F172A] sm:text-2xl">
            Acceso administrativo
          </h1>
          <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B]">
            <Shield className="h-3.5 w-3.5 text-[#10B981]" />
            <span>{SITE_CONFIG.organization}</span>
          </p>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className={`mb-4 flex items-start gap-2.5 rounded-xl border p-3.5 text-sm font-medium ${
              isRateLimited
                ? "border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]"
                : "border-[#FECDD3] bg-[#FFF1F2] text-[#DC2626]"
            }`}
          >
            {isRateLimited ? (
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" />
            )}
            <span>{errorMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label
              htmlFor="admin-email"
              className="mb-1.5 block text-xs font-semibold text-[#475569]"
            >
              Correo electrónico
            </label>
            <input
              id="admin-email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={submitting}
              placeholder="correo@dominio.pe"
              className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-base text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1E40AF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/15 disabled:opacity-60"
            />
          </div>

          <div>
            <label
              htmlFor="admin-password"
              className="mb-1.5 block text-xs font-semibold text-[#475569]"
            >
              Contraseña
            </label>
            <div className="relative">
              <input
                id="admin-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={submitting}
                placeholder="••••••••"
                className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] py-2.5 pr-12 pl-3.5 text-base text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1E40AF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/15 disabled:opacity-60"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={
                  showPassword ? "Ocultar contraseña" : "Mostrar contraseña"
                }
                className="absolute top-1/2 right-1 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg text-[#64748B] transition-colors hover:text-[#0F172A]"
              >
                {showPassword ? (
                  <EyeOff className="h-5 w-5" />
                ) : (
                  <Eye className="h-5 w-5" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="mt-2 flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#1E40AF] px-4 py-3 text-base font-semibold text-white shadow-xs transition-colors hover:bg-[#1D4ED8] active:scale-[0.99] disabled:opacity-65"
          >
            {submitting ? "Verificando..." : "Ingresar"}
          </button>
        </form>
      </div>
    </div>
  );
}
