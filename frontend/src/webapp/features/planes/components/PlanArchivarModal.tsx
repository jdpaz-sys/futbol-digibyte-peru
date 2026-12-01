import { Archive } from "lucide-react";
import type { Plan } from "@/webapp/types/admin";
import type { Dispatch, SetStateAction } from "react";

interface PlanArchivarModalProps {
  archivingPlan: Plan;
  setArchivingPlan: Dispatch<SetStateAction<Plan | null>>;
  togglingPlanId: string | null;
  executeToggleActivo: (plan: Plan, nextActivo: boolean) => Promise<void>;
}

export function PlanArchivarModal({
  archivingPlan,
  setArchivingPlan,
  togglingPlanId,
  executeToggleActivo,
}: PlanArchivarModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-archive-plan-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 px-4 backdrop-blur-[1px]"
    >
      <div className="w-full max-w-sm rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xl">
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FFFBEB] text-[#D97706]">
          <Archive className="h-5 w-5" />
        </div>
        <h3
          id="modal-archive-plan-title"
          className="text-lg font-bold text-[#0F172A]"
        >
          ¿Archivar {archivingPlan.nombre}?
        </h3>
        <p className="mt-2 text-sm leading-relaxed text-[#475569]">
          El plan saldrá de la lista de planes activos para nuevas altas y
          renovaciones, manteniendo intacto el historial comercial de los
          complejos que ya lo usaron. Podrás restaurarlo en cualquier
          momento.
        </p>

        <div className="mt-5 flex gap-3">
          <button
            type="button"
            onClick={() => setArchivingPlan(null)}
            disabled={togglingPlanId === archivingPlan.id}
            className="min-h-[46px] flex-1 rounded-xl border border-[#E2E8F0] bg-white px-4 text-sm font-semibold text-[#475569] hover:bg-[#F8FAFC]"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => {
              void executeToggleActivo(archivingPlan, false);
            }}
            disabled={togglingPlanId === archivingPlan.id}
            className="min-h-[46px] flex-1 rounded-xl bg-[#DC2626] px-4 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-65"
          >
            {togglingPlanId === archivingPlan.id
              ? "Archivando..."
              : "Sí, archivar"}
          </button>
        </div>
      </div>
    </div>
  );
}
