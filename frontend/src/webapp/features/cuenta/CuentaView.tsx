"use client";

import {
  AlertCircle,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { changePassword, updateMe } from "@/webapp/api/auth";
import { useAuth } from "@/webapp/features/auth/AuthContext";
import { ApiClientError, isAbortError } from "@/webapp/types/api";
import type { UpdateProfileRequest, UserProfile } from "@/webapp/types/auth";

function formatRoleLabel(rol: string): string {
  if (rol === "SUPER_ADMIN") {
    return "Super Administrador";
  }
  if (rol === "DUENO") {
    return "Dueño de Complejo";
  }
  return "Jugador";
}

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) {
    return "—";
  }
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return "—";
  }
  return parsed.toLocaleDateString("es-PE", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

interface ProfileFormCardProps {
  user: UserProfile;
  onSynced: (updated: UserProfile) => void;
}

function ProfileFormCard({ user, onSynced }: ProfileFormCardProps) {
  const isSuperAdmin = user.rol === "SUPER_ADMIN";
  const [nombreCompleto, setNombreCompleto] = useState(user.nombre_completo);
  const [telefono, setTelefono] = useState(user.telefono ?? "");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileFieldErrors, setProfileFieldErrors] = useState<
    Record<string, string>
  >({});
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);

  const profileAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      profileAbortRef.current?.abort();
    };
  }, []);

  const handleProfileSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (savingProfile) {
      return;
    }

    setProfileError(null);
    setProfileSuccess(null);
    setProfileFieldErrors({});

    const cleanNombre = nombreCompleto.trim();
    const cleanTelefono = telefono.trim();
    const currentTelefono = (user.telefono ?? "").trim();

    const errs: Record<string, string> = {};
    if (cleanNombre.length < 2 || cleanNombre.length > 150) {
      errs.nombre_completo = "El nombre debe tener entre 2 y 150 caracteres.";
    }
    if (!isSuperAdmin && !cleanTelefono) {
      errs.telefono = "El celular de contacto es obligatorio.";
    } else if (
      cleanTelefono &&
      (cleanTelefono.length < 7 || cleanTelefono.length > 20)
    ) {
      errs.telefono = "Ingresa un teléfono válido (7 a 20 caracteres).";
    }

    if (Object.keys(errs).length > 0) {
      setProfileFieldErrors(errs);
      return;
    }

    const diffPayload: UpdateProfileRequest = {};
    if (cleanNombre !== user.nombre_completo) {
      diffPayload.nombre_completo = cleanNombre;
    }
    if (cleanTelefono !== currentTelefono) {
      diffPayload.telefono = cleanTelefono;
    }

    if (Object.keys(diffPayload).length === 0) {
      setProfileSuccess("Tus datos ya están actualizados.");
      return;
    }

    profileAbortRef.current?.abort();
    const controller = new AbortController();
    profileAbortRef.current = controller;

    setSavingProfile(true);
    try {
      const updated = await updateMe(diffPayload, controller.signal);
      if (controller.signal.aborted) {
        return;
      }
      onSynced(updated);
      setProfileSuccess("Perfil actualizado correctamente.");
    } catch (err: unknown) {
      if (controller.signal.aborted || isAbortError(err)) {
        return;
      }
      if (err instanceof ApiClientError) {
        if (Object.keys(err.details).length > 0) {
          setProfileFieldErrors(err.details);
        }
        setProfileError(err.message);
      } else {
        setProfileError("No se pudo guardar el perfil. Revisa tu conexión.");
      }
    } finally {
      if (!controller.signal.aborted) {
        setSavingProfile(false);
      }
    }
  };

  return (
    <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
      <div className="mb-4 flex items-center gap-2.5">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#1E40AF]">
          <UserCheck className="h-4 w-4" />
        </div>
        <h2 className="text-base font-bold text-[#0F172A]">Datos personales</h2>
      </div>

      {profileSuccess && (
        <output className="mb-4 flex items-center gap-2 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] p-3 text-xs font-medium text-[#065F46]">
          <Check className="h-4 w-4 shrink-0 text-[#059669]" />
          <span>{profileSuccess}</span>
        </output>
      )}

      {profileError && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] p-3 text-xs font-medium text-[#DC2626]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{profileError}</span>
        </div>
      )}

      <form onSubmit={handleProfileSubmit} noValidate className="space-y-4">
        <div>
          <label
            htmlFor="cuenta-email-readonly"
            className="mb-1.5 block text-xs font-semibold text-[#475569]"
          >
            Correo electrónico
          </label>
          <input
            id="cuenta-email-readonly"
            type="email"
            disabled
            value={user.email}
            className="min-h-[48px] w-full cursor-not-allowed rounded-xl border border-[#E2E8F0] bg-slate-100 px-3.5 text-base text-[#64748B]"
          />
        </div>

        <div>
          <label
            htmlFor="cuenta-nombre"
            className="mb-1.5 block text-xs font-semibold text-[#475569]"
          >
            Nombre completo
          </label>
          <input
            id="cuenta-nombre"
            type="text"
            autoComplete="name"
            maxLength={150}
            required
            value={nombreCompleto}
            onChange={(e) => setNombreCompleto(e.target.value)}
            disabled={savingProfile}
            className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-base text-[#0F172A] focus:border-[#1E40AF] focus:bg-white focus:outline-none"
          />
          {profileFieldErrors.nombre_completo && (
            <p className="mt-1 text-xs font-medium text-[#DC2626]">
              {profileFieldErrors.nombre_completo}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="cuenta-telefono"
            className="mb-1.5 block text-xs font-semibold text-[#475569]"
          >
            Teléfono WhatsApp{" "}
            {isSuperAdmin && (
              <span className="font-normal text-[#64748B]">(opcional)</span>
            )}
          </label>
          <input
            id="cuenta-telefono"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            maxLength={20}
            value={telefono}
            onChange={(e) => setTelefono(e.target.value)}
            disabled={savingProfile}
            placeholder="+51 999 999 999"
            className="tabular-mono min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-base text-[#0F172A] focus:border-[#1E40AF] focus:bg-white focus:outline-none"
          />
          {profileFieldErrors.telefono && (
            <p className="mt-1 text-xs font-medium text-[#DC2626]">
              {profileFieldErrors.telefono}
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={savingProfile}
          className="flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#1E40AF] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#1D4ED8] disabled:opacity-65"
        >
          {savingProfile ? "Guardando..." : "Guardar perfil"}
        </button>
      </form>
    </section>
  );
}

export function CuentaView() {
  const { user, syncUser, signOut } = useAuth();
  const router = useRouter();

  const [passwordActual, setPasswordActual] = useState("");
  const [passwordNueva, setPasswordNueva] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassActual, setShowPassActual] = useState(false);
  const [showPassNueva, setShowPassNueva] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordFieldErrors, setPasswordFieldErrors] = useState<
    Record<string, string>
  >({});
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  const [loggingOut, setLoggingOut] = useState(false);
  const passwordAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      passwordAbortRef.current?.abort();
    };
  }, []);

  if (!user) {
    return null;
  }

  const isSuperAdmin = user.rol === "SUPER_ADMIN";

  const handlePasswordSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (savingPassword) {
      return;
    }

    setPasswordError(null);
    setPasswordSuccess(null);
    setPasswordFieldErrors({});

    const errs: Record<string, string> = {};
    if (!passwordActual) {
      errs.password_actual = "Ingresa tu contraseña actual.";
    }
    if (passwordNueva.length < 8) {
      errs.password_nueva =
        "La nueva contraseña debe tener al menos 8 caracteres.";
    } else if (passwordNueva === passwordActual) {
      errs.password_nueva =
        "La nueva contraseña debe ser distinta a la actual.";
    }
    if (confirmPassword !== passwordNueva) {
      errs.confirm_password = "La confirmación no coincide con la nueva clave.";
    }

    if (Object.keys(errs).length > 0) {
      setPasswordFieldErrors(errs);
      return;
    }

    passwordAbortRef.current?.abort();
    const controller = new AbortController();
    passwordAbortRef.current = controller;

    setSavingPassword(true);
    try {
      const res = await changePassword(
        {
          password_actual: passwordActual,
          password_nueva: passwordNueva,
        },
        controller.signal
      );

      if (controller.signal.aborted) {
        return;
      }

      setPasswordActual("");
      setPasswordNueva("");
      setConfirmPassword("");
      setPasswordSuccess(res.message);
    } catch (err: unknown) {
      if (controller.signal.aborted || isAbortError(err)) {
        return;
      }
      if (err instanceof ApiClientError) {
        if (Object.keys(err.details).length > 0) {
          setPasswordFieldErrors(err.details);
        }
        if (err.code === "INVALID_CURRENT_PASSWORD") {
          setPasswordFieldErrors((prev) => ({
            ...prev,
            password_actual: "La contraseña actual es incorrecta.",
          }));
        }
        setPasswordError(err.message);
      } else {
        setPasswordError("No se pudo actualizar la contraseña.");
      }
    } finally {
      if (!controller.signal.aborted) {
        setSavingPassword(false);
      }
    }
  };

  const handleSignOut = async () => {
    if (loggingOut) {
      return;
    }
    setLoggingOut(true);
    const redirectTarget = isSuperAdmin ? "/admin/acceso" : "/login";
    try {
      await signOut();
      router.replace(redirectTarget);
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <div className="space-y-5 lg:space-y-6">
      <header>
        <h1 className="text-[28px] font-bold tracking-tight text-[#0F172A] sm:text-3xl">
          Cuenta
        </h1>
      </header>

      {/* Ficha superior de identidad */}
      <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#ECFDF5] text-sm font-bold text-[#059669] ring-1 ring-[#A7F3D0]">
              {user.nombre_completo.slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-lg font-bold text-[#0F172A]">
                  {user.nombre_completo}
                </h2>
                <span className="inline-flex items-center rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-bold text-[#1E40AF]">
                  {formatRoleLabel(user.rol)}
                </span>
              </div>
              <p className="truncate text-sm text-[#475569]">{user.email}</p>
            </div>
          </div>

          <div className="flex items-center gap-4 border-t border-slate-100 pt-3 text-xs text-[#64748B] sm:border-t-0 sm:pt-0">
            <div>
              <span className="block text-[11px]">Alta</span>
              <strong className="tabular-mono font-semibold text-[#0F172A]">
                {formatShortDate(user.created_at)}
              </strong>
            </div>
            <div>
              <span className="block text-[11px]">Último acceso</span>
              <strong className="tabular-mono font-semibold text-[#0F172A]">
                {formatShortDate(user.ultimo_login_at)}
              </strong>
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <ProfileFormCard
          key={`${user.id}:${user.nombre_completo}:${user.telefono ?? ""}`}
          user={user}
          onSynced={syncUser}
        />

        {/* Cambiar Contraseña */}
        <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="mb-2 flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#059669]">
              <KeyRound className="h-4 w-4" />
            </div>
            <h2 className="text-base font-bold text-[#0F172A]">
              Cambiar contraseña
            </h2>
          </div>

          <p className="mb-4 text-xs leading-relaxed text-[#64748B]">
            Al guardar una nueva clave se revocan automáticamente las sesiones
            de refresco activas en otros dispositivos.
          </p>

          {passwordSuccess && (
            <output className="mb-4 flex items-start gap-2 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] p-3 text-xs font-medium text-[#065F46]">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#059669]" />
              <span>{passwordSuccess}</span>
            </output>
          )}

          {passwordError && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] p-3 text-xs font-medium text-[#DC2626]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{passwordError}</span>
            </div>
          )}

          <form
            onSubmit={handlePasswordSubmit}
            noValidate
            className="space-y-4"
          >
            <div>
              <label
                htmlFor="cuenta-pass-actual"
                className="mb-1.5 block text-xs font-semibold text-[#475569]"
              >
                Contraseña actual
              </label>
              <div className="relative">
                <input
                  id="cuenta-pass-actual"
                  type={showPassActual ? "text" : "password"}
                  autoComplete="current-password"
                  value={passwordActual}
                  onChange={(e) => setPasswordActual(e.target.value)}
                  disabled={savingPassword}
                  className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] pr-12 pl-3.5 text-base text-[#0F172A] focus:border-[#1E40AF] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassActual((v) => !v)}
                  aria-label={
                    showPassActual
                      ? "Ocultar contraseña actual"
                      : "Mostrar contraseña actual"
                  }
                  className="absolute top-1/2 right-1 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg text-[#64748B] hover:text-[#0F172A]"
                >
                  {showPassActual ? (
                    <EyeOff className="h-5 w-5" />
                  ) : (
                    <Eye className="h-5 w-5" />
                  )}
                </button>
              </div>
              {passwordFieldErrors.password_actual && (
                <p className="mt-1 text-xs font-medium text-[#DC2626]">
                  {passwordFieldErrors.password_actual}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="cuenta-pass-nueva"
                className="mb-1.5 block text-xs font-semibold text-[#475569]"
              >
                Nueva contraseña (mín. 8 caracteres)
              </label>
              <div className="relative">
                <input
                  id="cuenta-pass-nueva"
                  type={showPassNueva ? "text" : "password"}
                  autoComplete="new-password"
                  value={passwordNueva}
                  onChange={(e) => setPasswordNueva(e.target.value)}
                  disabled={savingPassword}
                  className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] pr-12 pl-3.5 text-base text-[#0F172A] focus:border-[#1E40AF] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassNueva((v) => !v)}
                  aria-label={
                    showPassNueva
                      ? "Ocultar nueva contraseña"
                      : "Mostrar nueva contraseña"
                  }
                  className="absolute top-1/2 right-1 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg text-[#64748B] hover:text-[#0F172A]"
                >
                  {showPassNueva ? (
                    <EyeOff className="h-5 w-5" />
                  ) : (
                    <Eye className="h-5 w-5" />
                  )}
                </button>
              </div>
              {passwordFieldErrors.password_nueva && (
                <p className="mt-1 text-xs font-medium text-[#DC2626]">
                  {passwordFieldErrors.password_nueva}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="cuenta-pass-confirm"
                className="mb-1.5 block text-xs font-semibold text-[#475569]"
              >
                Confirmar nueva contraseña
              </label>
              <input
                id="cuenta-pass-confirm"
                type={showPassNueva ? "text" : "password"}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                disabled={savingPassword}
                className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-base text-[#0F172A] focus:border-[#1E40AF] focus:bg-white focus:outline-none"
              />
              {passwordFieldErrors.confirm_password && (
                <p className="mt-1 text-xs font-medium text-[#DC2626]">
                  {passwordFieldErrors.confirm_password}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={savingPassword}
              className="flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#10B981] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#059669] disabled:opacity-65"
            >
              {savingPassword ? "Actualizando..." : "Actualizar contraseña"}
            </button>
          </form>
        </section>
      </div>

      {/* Protección de cuenta maestra + Cerrar sesión */}
      <section className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        {isSuperAdmin && (
          <div className="flex items-start gap-3 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] p-3.5 text-xs leading-relaxed text-[#334155]">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#1E40AF]" />
            <div>
              <p className="font-bold text-[#0F172A]">
                Protección de cuenta maestra activa
              </p>
              <p className="mt-0.5">
                Por integridad y disponibilidad del sistema, la cuenta Super
                Administrador está protegida contra auto-eliminación y
                desactivación desde la interfaz.
              </p>
            </div>
          </div>
        )}

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-bold text-[#0F172A]">Sesión actual</p>
            <p className="text-xs text-[#64748B]">
              Cierra tu sesión de forma segura al terminar tus operaciones.
            </p>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            disabled={loggingOut}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-5 py-2.5 text-sm font-semibold text-[#DC2626] transition-colors hover:bg-red-100/80 disabled:opacity-60"
          >
            <LogOut className="h-4 w-4" />
            <span>{loggingOut ? "Cerrando sesión..." : "Cerrar sesión"}</span>
          </button>
        </div>
      </section>
    </div>
  );
}
