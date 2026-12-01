import { AlertCircle, X } from "lucide-react";
import type { FormEvent, Dispatch, SetStateAction } from "react";
import type { PlanPastelThemeId } from "@/webapp/features/planes/planThemeStorage";
import type { Plan } from "@/webapp/types/admin";
import { PastelSwatchesField } from "./PastelSwatchesField";

interface PlanEditarDrawerProps {
  editingPlan: Plan;
  setEditingPlan: Dispatch<SetStateAction<Plan | null>>;
  handleEditSubmit: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  editGeneralError: string | null;
  editNombre: string;
  setEditNombre: Dispatch<SetStateAction<string>>;
  editFieldErrors: Record<string, string>;
  editPrecio: string;
  setEditPrecio: Dispatch<SetStateAction<string>>;
  editDescripcion: string;
  setEditDescripcion: Dispatch<SetStateAction<string>>;
  setEditActivo: Dispatch<SetStateAction<boolean>>;
  editActivo: boolean;
  editThemeId: PlanPastelThemeId;
  setEditThemeId: Dispatch<SetStateAction<PlanPastelThemeId>>;
  updating: boolean;
}

export function PlanEditarDrawer({
  editingPlan,
  setEditingPlan,
  handleEditSubmit,
  editGeneralError,
  editNombre,
  setEditNombre,
  editFieldErrors,
  editPrecio,
  setEditPrecio,
  editDescripcion,
  setEditDescripcion,
  setEditActivo,
  editActivo,
  editThemeId,
  setEditThemeId,
  updating,
}: PlanEditarDrawerProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-edit-plan-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 backdrop-blur-[1px] lg:items-stretch lg:justify-end"
    >
      <div
        className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl lg:h-full lg:max-h-none lg:max-w-md lg:rounded-t-none lg:rounded-l-2xl"
        style={{
          paddingBottom: "env(safe-area-inset-bottom, 0px)",
        }}
      >
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
          <div>
            <h2
              id="drawer-edit-plan-title"
              className="text-lg font-bold text-[#0F172A]"
            >
              Editar plan
            </h2>
            <p className="tabular-mono text-xs text-[#64748B]">
              {editingPlan.codigo} · {editingPlan.periodicidad}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setEditingPlan(null)}
            aria-label="Cerrar edición"
            className="flex h-11 w-11 items-center justify-center rounded-full text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          onSubmit={handleEditSubmit}
          noValidate
          className="flex-1 space-y-4 overflow-y-auto px-5 py-5"
        >
          {editGeneralError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] p-3 text-xs font-medium text-[#DC2626]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{editGeneralError}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="edit-plan-nombre"
              className="mb-1.5 block text-xs font-semibold text-[#475569]"
            >
              Nombre del plan
            </label>
            <input
              id="edit-plan-nombre"
              type="text"
              required
              maxLength={100}
              value={editNombre}
              onChange={(e) => setEditNombre(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-base text-[#0F172A] focus:border-[#1E40AF] focus:bg-white focus:outline-none"
            />
            {editFieldErrors.nombre && (
              <p className="mt-1 text-xs font-medium text-[#DC2626]">
                {editFieldErrors.nombre}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="edit-plan-precio"
              className="mb-1.5 block text-xs font-semibold text-[#475569]"
            >
              Precio en Soles (S/)
            </label>
            <input
              id="edit-plan-precio"
              type="number"
              inputMode="decimal"
              step="0.01"
              min={0}
              disabled={editingPlan.periodicidad === "PRUEBA"}
              value={
                editingPlan.periodicidad === "PRUEBA" ? "0.00" : editPrecio
              }
              onChange={(e) => setEditPrecio(e.target.value)}
              className="tabular-mono min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-base text-[#0F172A] focus:border-[#1E40AF] focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-[#64748B]"
            />
            {editingPlan.periodicidad === "PRUEBA" && (
              <p className="mt-1 text-[11px] text-[#64748B]">
                Bloqueado en S/ 0.00 por tratarse de un plan de prueba.
              </p>
            )}
            {editFieldErrors.precio && (
              <p className="mt-1 text-xs font-medium text-[#DC2626]">
                {editFieldErrors.precio}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="edit-plan-desc"
              className="mb-1.5 block text-xs font-semibold text-[#475569]"
            >
              Descripción
            </label>
            <textarea
              id="edit-plan-desc"
              rows={2}
              maxLength={1000}
              value={editDescripcion}
              onChange={(e) => setEditDescripcion(e.target.value)}
              placeholder="Descripción comercial opcional"
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-base text-[#0F172A] focus:border-[#1E40AF] focus:bg-white focus:outline-none"
            />
            {editFieldErrors.descripcion && (
              <p className="mt-1 text-xs font-medium text-[#DC2626]">
                {editFieldErrors.descripcion}
              </p>
            )}
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-semibold text-[#475569]">
              Estado en catálogo
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setEditActivo(true)}
                className={`min-h-[44px] rounded-xl border text-xs font-semibold transition-colors ${
                  editActivo
                    ? "border-[#10B981] bg-[#ECFDF5] text-[#065F46]"
                    : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]"
                }`}
              >
                Activo
              </button>
              <button
                type="button"
                onClick={() => setEditActivo(false)}
                className={`min-h-[44px] rounded-xl border text-xs font-semibold transition-colors ${
                  !editActivo
                    ? "border-[#D97706] bg-[#FFFBEB] text-[#92400E]"
                    : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]"
                }`}
              >
                Archivado
              </button>
            </div>
          </div>

          <PastelSwatchesField
            value={editThemeId}
            onChange={setEditThemeId}
          />

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={() => setEditingPlan(null)}
              disabled={updating}
              className="min-h-[48px] flex-1 rounded-xl border border-[#E2E8F0] bg-white px-4 text-sm font-semibold text-[#475569] hover:bg-[#F8FAFC]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={updating}
              className="min-h-[48px] flex-1 rounded-xl bg-[#1E40AF] px-4 text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-65"
            >
              {updating ? "Guardando..." : "Guardar cambios"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
