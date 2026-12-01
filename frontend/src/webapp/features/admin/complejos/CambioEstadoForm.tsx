import { AlertCircle, ShieldAlert } from "lucide-react";
import type { FormEvent, Dispatch, SetStateAction } from "react";
import type { EstadoSuscripcion } from "@/webapp/types/admin";
import { type DetailOperationTab, ESTADOS_SUSCRIPCION_OPTIONS } from "./complejoHelpers";

interface CambioEstadoFormProps {
  handleCambiarEstadoSubmit: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  setActiveOperation: Dispatch<SetStateAction<DetailOperationTab>>;
  estadoGeneralError: string | null;
  nuevoEstado: EstadoSuscripcion;
  setNuevoEstado: Dispatch<SetStateAction<EstadoSuscripcion>>;
  estadoFieldErrors: Record<string, string>;
  cambioMotivo: string;
  setCambioMotivo: Dispatch<SetStateAction<string>>;
  cambiandoEstado: boolean;
}

export function CambioEstadoForm({
  handleCambiarEstadoSubmit,
  setActiveOperation,
  estadoGeneralError,
  nuevoEstado,
  setNuevoEstado,
  estadoFieldErrors,
  cambioMotivo,
  setCambioMotivo,
  cambiandoEstado,
}: CambioEstadoFormProps) {
  return (
    <form
      onSubmit={handleCambiarEstadoSubmit}
      noValidate
      className="space-y-3.5 rounded-2xl border border-[#BFDBFE] bg-[#F8FAFC] p-4"
    >
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold text-[#0F172A]">
          Cambiar estado de suscripción
        </h3>
        <button
          type="button"
          onClick={() => setActiveOperation(null)}
          className="text-xs font-semibold text-[#64748B] hover:text-[#0F172A]"
        >
          Cerrar
        </button>
      </div>

      {estadoGeneralError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] p-3 text-xs font-medium text-[#DC2626]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{estadoGeneralError}</span>
        </div>
      )}

      <div>
        <span className="mb-1.5 block text-xs font-semibold text-[#475569]">
          Nuevo estado *
        </span>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {ESTADOS_SUSCRIPCION_OPTIONS.map((opt) => {
            const selected = nuevoEstado === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setNuevoEstado(opt.value)}
                className={`min-h-[44px] rounded-xl border text-xs font-bold transition-colors ${
                  selected
                    ? "border-[#1E40AF] bg-[#1E40AF] text-white"
                    : "border-[#E2E8F0] bg-white text-[#475569] hover:text-[#0F172A]"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
        {estadoFieldErrors.estado && (
          <p className="mt-1 text-xs font-medium text-[#DC2626]">
            {estadoFieldErrors.estado}
          </p>
        )}
      </div>

      <div>
        <label
          htmlFor="cambio-estado-motivo"
          className="mb-1 block text-xs font-semibold text-[#475569]"
        >
          Motivo u observación *{" "}
          <span className="font-normal text-[#64748B]">
            (mín. 3 caracteres)
          </span>
        </label>
        <textarea
          id="cambio-estado-motivo"
          required
          minLength={3}
          maxLength={2000}
          rows={2}
          value={cambioMotivo}
          onChange={(e) => setCambioMotivo(e.target.value)}
          placeholder="Ej. Suspensión preventiva por falta de pago mensual"
          className="w-full rounded-xl border border-[#E2E8F0] bg-white p-3 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
        />
        {estadoFieldErrors.motivo && (
          <p className="mt-1 text-xs font-medium text-[#DC2626]">
            {estadoFieldErrors.motivo}
          </p>
        )}
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3 text-xs leading-relaxed text-[#92400E]">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" />
        <span>
          <strong>RN-02:</strong> Marcar como Vencida o
          Suspendida bloquea reservas nuevas en el portal
          público, pero mantiene operativas las reservas ya
          confirmadas.
        </span>
      </div>

      <button
        type="submit"
        disabled={cambiandoEstado}
        className="min-h-[48px] w-full rounded-xl bg-[#1E40AF] px-4 text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
      >
        {cambiandoEstado
          ? "Aplicando cambio..."
          : "Guardar nuevo estado"}
      </button>
    </form>
  );
}
