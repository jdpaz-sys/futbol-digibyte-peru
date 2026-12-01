import type { useComplejoDetalle } from "./useComplejoDetalle";
import { RefreshCw, SlidersHorizontal } from "lucide-react";
import type { Plan } from "@/webapp/types/admin";
import type { DetailOperationTab } from "./complejoHelpers";
import { RenovacionForm } from "./RenovacionForm";
import { CambioEstadoForm } from "./CambioEstadoForm";

interface SuscripcionAccionesProps {
  cambioEstado: ReturnType<typeof useComplejoDetalle>["cambioEstado"];
  renovacion: ReturnType<typeof useComplejoDetalle>["renovacion"];
  activeOperation: DetailOperationTab;
  handleToggleOperation: (tab: Exclude<DetailOperationTab, null>) => void;
  isPlanesLoading: boolean;
  planesActivos: Plan[];
}

export function SuscripcionAcciones({
  cambioEstado,
  renovacion,
  activeOperation,
  handleToggleOperation,
  isPlanesLoading,
  planesActivos,
}: SuscripcionAccionesProps) {
  return (
    <section className="space-y-3">
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          aria-expanded={activeOperation === "renovar"}
          onClick={() => handleToggleOperation("renovar")}
          className={`inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold transition-colors sm:text-sm ${
            activeOperation === "renovar"
              ? "border-[#10B981] bg-[#10B981] text-white shadow-xs"
              : "border-[#E2E8F0] bg-[#ECFDF5]/60 text-[#065F46] hover:bg-[#ECFDF5]"
          }`}
        >
          <RefreshCw className="h-4 w-4 shrink-0" />
          <span>Renovar suscripción</span>
        </button>

        <button
          type="button"
          aria-expanded={activeOperation === "estado"}
          onClick={() => handleToggleOperation("estado")}
          className={`inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold transition-colors sm:text-sm ${
            activeOperation === "estado"
              ? "border-[#1E40AF] bg-[#1E40AF] text-white shadow-xs"
              : "border-[#E2E8F0] bg-[#F8FAFC] text-[#1E40AF] hover:bg-[#EFF6FF]"
          }`}
        >
          <SlidersHorizontal className="h-4 w-4 shrink-0" />
          <span>Cambiar estado</span>
        </button>
      </div>

      {/* Acción 1: Renovar suscripción */}
      {activeOperation === "renovar" && (
        <RenovacionForm
          {...renovacion}
          isPlanesLoading={isPlanesLoading}
          planesActivos={planesActivos}
        />
      )}

      {/* Acción 2: Cambiar estado (RN-02) */}
      {activeOperation === "estado" && (
        <CambioEstadoForm {...cambioEstado} />
      )}
    </section>
  );
}
