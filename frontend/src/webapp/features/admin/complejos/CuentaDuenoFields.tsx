import { Eye, EyeOff, KeyRound, User } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";

interface CuentaDuenoFieldsProps {
  handleGeneratePassword: () => void;
  duenoNombre: string;
  setDuenoNombre: Dispatch<SetStateAction<string>>;
  createFieldErrors: Record<string, string>;
  duenoEmail: string;
  setDuenoEmail: Dispatch<SetStateAction<string>>;
  duenoTelefono: string;
  setDuenoTelefono: Dispatch<SetStateAction<string>>;
  showCreatePassword: boolean;
  duenoPassword: string;
  setDuenoPassword: Dispatch<SetStateAction<string>>;
  setShowCreatePassword: Dispatch<SetStateAction<boolean>>;
  duenoConfirmPassword: string;
  setDuenoConfirmPassword: Dispatch<SetStateAction<string>>;
}

export function CuentaDuenoFields({
  handleGeneratePassword,
  duenoNombre,
  setDuenoNombre,
  createFieldErrors,
  duenoEmail,
  setDuenoEmail,
  duenoTelefono,
  setDuenoTelefono,
  showCreatePassword,
  duenoPassword,
  setDuenoPassword,
  setShowCreatePassword,
  duenoConfirmPassword,
  setDuenoConfirmPassword,
}: CuentaDuenoFieldsProps) {
  return (
    <section className="space-y-3.5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/70 p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <User className="h-4 w-4 text-[#10B981]" />
          <h3 className="text-xs font-bold tracking-wider text-[#0F172A] uppercase">
            2. Cuenta del Dueño
          </h3>
        </div>

        <button
          type="button"
          onClick={handleGeneratePassword}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs font-semibold text-[#1E40AF] hover:bg-[#EFF6FF]"
        >
          <KeyRound className="h-3.5 w-3.5" />
          <span>Generar clave segura</span>
        </button>
      </div>

      <div>
        <label
          htmlFor="create-dueno-nombre"
          className="mb-1 block text-xs font-semibold text-[#475569]"
        >
          Nombre completo *
        </label>
        <input
          id="create-dueno-nombre"
          type="text"
          required
          maxLength={150}
          value={duenoNombre}
          onChange={(e) => setDuenoNombre(e.target.value)}
          placeholder="Ej. Carlos Mendoza Ríos"
          className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
        />
        {createFieldErrors["dueno.nombre_completo"] && (
          <p className="mt-1 text-xs font-medium text-[#DC2626]">
            {createFieldErrors["dueno.nombre_completo"]}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label
            htmlFor="create-dueno-email"
            className="mb-1 block text-xs font-semibold text-[#475569]"
          >
            Correo electrónico *
          </label>
          <input
            id="create-dueno-email"
            type="email"
            inputMode="email"
            autoCapitalize="none"
            autoCorrect="off"
            required
            maxLength={255}
            value={duenoEmail}
            onChange={(e) => setDuenoEmail(e.target.value)}
            placeholder="dueno@complejo.pe"
            className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
          />
          {createFieldErrors["dueno.email"] && (
            <p className="mt-1 text-xs font-medium text-[#DC2626]">
              {createFieldErrors["dueno.email"]}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="create-dueno-telefono"
            className="mb-1 block text-xs font-semibold text-[#475569]"
          >
            Teléfono WhatsApp *
          </label>
          <input
            id="create-dueno-telefono"
            type="tel"
            inputMode="tel"
            required
            maxLength={20}
            value={duenoTelefono}
            onChange={(e) => setDuenoTelefono(e.target.value)}
            placeholder="Ej. 998 112 233"
            className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
          />
          {createFieldErrors["dueno.telefono"] && (
            <p className="mt-1 text-xs font-medium text-[#DC2626]">
              {createFieldErrors["dueno.telefono"]}
            </p>
          )}
        </div>
      </div>

      <div>
        <label
          htmlFor="create-dueno-password"
          className="mb-1 block text-xs font-semibold text-[#475569]"
        >
          Contraseña inicial *{" "}
          <span className="font-normal text-[#64748B]">
            (mín. 8 caracteres)
          </span>
        </label>
        <div className="relative flex items-center">
          <input
            id="create-dueno-password"
            type={showCreatePassword ? "text" : "password"}
            required
            minLength={8}
            maxLength={128}
            autoComplete="new-password"
            value={duenoPassword}
            onChange={(e) => setDuenoPassword(e.target.value)}
            placeholder="Mínimo 8 caracteres"
            className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-white pr-12 pl-3.5 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setShowCreatePassword((v) => !v)}
            aria-label={
              showCreatePassword
                ? "Ocultar contraseña"
                : "Mostrar contraseña"
            }
            className="absolute right-1 flex h-11 w-11 items-center justify-center rounded-lg text-[#64748B] hover:text-[#0F172A]"
          >
            {showCreatePassword ? (
              <EyeOff className="h-4 w-4" />
            ) : (
              <Eye className="h-4 w-4" />
            )}
          </button>
        </div>
        {createFieldErrors["dueno.password"] && (
          <p className="mt-1 text-xs font-medium text-[#DC2626]">
            {createFieldErrors["dueno.password"]}
          </p>
        )}
      </div>

      <div>
        <label
          htmlFor="create-dueno-confirm-password"
          className="mb-1 block text-xs font-semibold text-[#475569]"
        >
          Confirmar contraseña *
        </label>
        <input
          id="create-dueno-confirm-password"
          type={showCreatePassword ? "text" : "password"}
          required
          minLength={8}
          maxLength={128}
          autoComplete="new-password"
          value={duenoConfirmPassword}
          onChange={(e) => setDuenoConfirmPassword(e.target.value)}
          placeholder="Repite la contraseña inicial"
          className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
        />
        {createFieldErrors.confirmPassword && (
          <p className="mt-1 text-xs font-medium text-[#DC2626]">
            {createFieldErrors.confirmPassword}
          </p>
        )}
      </div>
    </section>
  );
}
