import { AlertCircle, X } from "lucide-react";
import type { FormEvent, Dispatch, SetStateAction } from "react";
import type { PlanPastelThemeId } from "@/webapp/features/planes/planThemeStorage";
import type { PlanPeriodicidad, PlanUnidadDuracion } from "@/webapp/types/admin";
import { deriveCodePreview } from "./planHelpers";
import { PastelSwatchesField } from "./PastelSwatchesField";

interface PlanCrearDrawerProps {
  setCreateOpen: Dispatch<SetStateAction<boolean>>;
  handleCreateSubmit: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  createGeneralError: string | null;
  createNombre: string;
  setCreateNombre: Dispatch<SetStateAction<string>>;
  createFieldErrors: Record<string, string>;
  createCodigo: string;
  setCreateCodigo: Dispatch<SetStateAction<string>>;
  createPeriodicidad: PlanPeriodicidad;
  handlePeriodicidadChange: (next: PlanPeriodicidad) => void;
  createCantidad: string;
  setCreateCantidad: Dispatch<SetStateAction<string>>;
  createUnidad: PlanUnidadDuracion;
  setCreateUnidad: Dispatch<SetStateAction<PlanUnidadDuracion>>;
  createPrecio: string;
  setCreatePrecio: Dispatch<SetStateAction<string>>;
  createDescripcion: string;
  setCreateDescripcion: Dispatch<SetStateAction<string>>;
  createThemeId: PlanPastelThemeId;
  setCreateThemeId: Dispatch<SetStateAction<PlanPastelThemeId>>;
  setCreateCustomThemeTouched: Dispatch<SetStateAction<boolean>>;
  creating: boolean;
}

export function PlanCrearDrawer({
  setCreateOpen,
  handleCreateSubmit,
  createGeneralError,
  createNombre,
  setCreateNombre,
  createFieldErrors,
  createCodigo,
  setCreateCodigo,
  createPeriodicidad,
  handlePeriodicidadChange,
  createCantidad,
  setCreateCantidad,
  createUnidad,
  setCreateUnidad,
  createPrecio,
  setCreatePrecio,
  createDescripcion,
  setCreateDescripcion,
  createThemeId,
  setCreateThemeId,
  setCreateCustomThemeTouched,
  creating,
}: PlanCrearDrawerProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-create-plan-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 backdrop-blur-[1px] lg:items-stretch lg:justify-end"
    >
      <div
        className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl lg:h-full lg:max-h-none lg:max-w-md lg:rounded-t-none lg:rounded-l-2xl"
        style={{
          paddingBottom: "env(safe-area-inset-bottom, 0px)",
        }}
      >
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
          <h2
            id="drawer-create-plan-title"
            className="text-lg font-bold text-[#0F172A]"
          >
            Nuevo plan
          </h2>
          <button
            type="button"
            onClick={() => setCreateOpen(false)}
            aria-label="Cerrar formulario"
            className="flex h-11 w-11 items-center justify-center rounded-full text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          onSubmit={handleCreateSubmit}
          noValidate
          className="flex-1 space-y-4 overflow-y-auto px-5 py-5"
        >
          {createGeneralError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] p-3 text-xs font-medium text-[#DC2626]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{createGeneralError}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="create-plan-nombre"
              className="mb-1.5 block text-xs font-semibold text-[#475569]"
            >
              Nombre del plan
            </label>
            <input
              id="create-plan-nombre"
              type="text"
              required
              maxLength={100}
              value={createNombre}
              onChange={(e) => setCreateNombre(e.target.value)}
              placeholder="Ej. Plan Pro Mensual"
              className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-base text-[#0F172A] focus:border-[#1E40AF] focus:bg-white focus:outline-none"
            />
            {createFieldErrors.nombre && (
              <p className="mt-1 text-xs font-medium text-[#DC2626]">
                {createFieldErrors.nombre}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="create-plan-codigo"
              className="mb-1.5 block text-xs font-semibold text-[#475569]"
            >
              Código interno{" "}
              <span className="font-normal text-[#64748B]">(opcional)</span>
            </label>
            <input
              id="create-plan-codigo"
              type="text"
              maxLength={40}
              value={createCodigo}
              onChange={(e) =>
                setCreateCodigo(
                  e.target.value.toUpperCase().replace(/\s+/g, "_")
                )
              }
              placeholder={`Auto: ${deriveCodePreview(createNombre)}`}
              className="tabular-mono min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-base text-[#0F172A] uppercase focus:border-[#1E40AF] focus:bg-white focus:outline-none"
            />
            {createFieldErrors.codigo && (
              <p className="mt-1 text-xs font-medium text-[#DC2626]">
                {createFieldErrors.codigo}
              </p>
            )}
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-semibold text-[#475569]">
              Periodicidad
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(["PRUEBA", "MENSUAL", "ANUAL"] as const).map((option) => {
                const selected = createPeriodicidad === option;
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => handlePeriodicidadChange(option)}
                    className={`min-h-[44px] rounded-xl border text-xs font-bold transition-colors ${
                      selected
                        ? "border-[#1E40AF] bg-[#1E40AF] text-white"
                        : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:bg-white"
                    }`}
                  >
                    {option}
                  </button>
                );
              })}
            </div>
            {createFieldErrors.periodicidad && (
              <p className="mt-1 text-xs font-medium text-[#DC2626]">
                {createFieldErrors.periodicidad}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="create-plan-cantidad"
                className="mb-1.5 block text-xs font-semibold text-[#475569]"
              >
                Duración
              </label>
              <input
                id="create-plan-cantidad"
                type="number"
                inputMode="numeric"
                min={1}
                max={1200}
                required
                value={createCantidad}
                onChange={(e) => setCreateCantidad(e.target.value)}
                className="tabular-mono min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-base text-[#0F172A] focus:border-[#1E40AF] focus:bg-white focus:outline-none"
              />
              {createFieldErrors.cantidad_duracion && (
                <p className="mt-1 text-xs font-medium text-[#DC2626]">
                  {createFieldErrors.cantidad_duracion}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="create-plan-unidad"
                className="mb-1.5 block text-xs font-semibold text-[#475569]"
              >
                Unidad
              </label>
              <select
                id="create-plan-unidad"
                value={createUnidad}
                onChange={(e) =>
                  setCreateUnidad(e.target.value as PlanUnidadDuracion)
                }
                className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-base text-[#0F172A] focus:border-[#1E40AF] focus:bg-white focus:outline-none"
              >
                <option value="DIAS">Días</option>
                <option value="MESES">Meses</option>
              </select>
              {createFieldErrors.unidad_duracion && (
                <p className="mt-1 text-xs font-medium text-[#DC2626]">
                  {createFieldErrors.unidad_duracion}
                </p>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="create-plan-precio"
              className="mb-1.5 block text-xs font-semibold text-[#475569]"
            >
              Precio en Soles (S/)
            </label>
            <input
              id="create-plan-precio"
              type="number"
              inputMode="decimal"
              step="0.01"
              min={0}
              disabled={createPeriodicidad === "PRUEBA"}
              value={
                createPeriodicidad === "PRUEBA" ? "0.00" : createPrecio
              }
              onChange={(e) => setCreatePrecio(e.target.value)}
              className="tabular-mono min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-base text-[#0F172A] focus:border-[#1E40AF] focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-[#64748B]"
            />
            {createPeriodicidad === "PRUEBA" && (
              <p className="mt-1 text-[11px] text-[#64748B]">
                Los planes de prueba tienen costo S/ 0.00 por regla de
                negocio.
              </p>
            )}
            {createFieldErrors.precio && (
              <p className="mt-1 text-xs font-medium text-[#DC2626]">
                {createFieldErrors.precio}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="create-plan-desc"
              className="mb-1.5 block text-xs font-semibold text-[#475569]"
            >
              Descripción breve{" "}
              <span className="font-normal text-[#64748B]">(opcional)</span>
            </label>
            <textarea
              id="create-plan-desc"
              rows={2}
              maxLength={1000}
              value={createDescripcion}
              onChange={(e) => setCreateDescripcion(e.target.value)}
              placeholder="Incluye agenda digital, validación QR y reportes..."
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-base text-[#0F172A] focus:border-[#1E40AF] focus:bg-white focus:outline-none"
            />
            {createFieldErrors.descripcion && (
              <p className="mt-1 text-xs font-medium text-[#DC2626]">
                {createFieldErrors.descripcion}
              </p>
            )}
          </div>

          <PastelSwatchesField
            value={createThemeId}
            onChange={(id) => {
              setCreateThemeId(id);
              setCreateCustomThemeTouched(true);
            }}
          />

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              disabled={creating}
              className="min-h-[48px] flex-1 rounded-xl border border-[#E2E8F0] bg-white px-4 text-sm font-semibold text-[#475569] hover:bg-[#F8FAFC]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={creating}
              className="min-h-[48px] flex-1 rounded-xl bg-[#1E40AF] px-4 text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-65"
            >
              {creating ? "Guardando..." : "Crear plan"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
