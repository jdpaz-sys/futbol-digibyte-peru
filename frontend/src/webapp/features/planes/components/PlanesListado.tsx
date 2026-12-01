import { formatSoles } from "@/webapp/lib/peruFormat";
import { Archive, Check, Palette, Pencil, Plus, RotateCcw } from "lucide-react";
import { PLAN_PASTEL_THEMES, type PlanPastelThemeId, resolvePlanTheme } from "@/webapp/features/planes/planThemeStorage";
import type { Plan } from "@/webapp/types/admin";
import type { Dispatch, SetStateAction } from "react";
import { type FilterTab, formatPlanDuration } from "./planHelpers";
import { PeriodicidadBadge, PeriodicidadIcon } from "./PlanPeriodicidad";
import { PlanesSkeleton } from "./PlanesSkeleton";

interface PlanesListadoProps {
  isLoading: boolean;
  filteredPlanes: Plan[];
  activeTab: FilterTab;
  openCreateDrawer: () => void;
  themeOverrides: Record<string, PlanPastelThemeId>;
  openColorPlanId: string | null;
  togglingPlanId: string | null;
  setOpenColorPlanId: Dispatch<SetStateAction<string | null>>;
  handleQuickColorSelect: (planId: string, themeId: PlanPastelThemeId) => void;
  openEditDrawer: (plan: Plan) => void;
  setArchivingPlan: Dispatch<SetStateAction<Plan | null>>;
  executeToggleActivo: (plan: Plan, nextActivo: boolean) => Promise<void>;
}

export function PlanesListado({
  isLoading,
  filteredPlanes,
  activeTab,
  openCreateDrawer,
  themeOverrides,
  openColorPlanId,
  togglingPlanId,
  setOpenColorPlanId,
  handleQuickColorSelect,
  openEditDrawer,
  setArchivingPlan,
  executeToggleActivo,
}: PlanesListadoProps) {
  return (
    <>
      {/* Listado de tarjetas */}
      {isLoading ? (
        <PlanesSkeleton />
      ) : filteredPlanes.length === 0 ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <p className="text-base font-bold text-[#0F172A]">
            {activeTab === "archivados"
              ? "No hay planes archivados"
              : "Aún no hay planes registrados"}
          </p>
          <p className="mt-1 text-sm text-[#64748B]">
            {activeTab === "archivados"
              ? "Los planes que retires del catálogo activo aparecerán aquí sin afectar complejos históricos."
              : "Crea tus planes de prueba, mensuales o anuales para dar de alta complejos deportivos."}
          </p>
          {activeTab !== "archivados" && (
            <button
              type="button"
              onClick={openCreateDrawer}
              className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#1E40AF] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8]"
            >
              <Plus className="h-4 w-4" />
              <span>Crear primer plan</span>
            </button>
          )}
        </div>
      ) : (
        <section
          aria-label="Catálogo de planes"
          className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
        >
          {filteredPlanes.map((plan) => {
            const theme = resolvePlanTheme(
              plan.id,
              plan.periodicidad,
              themeOverrides
            );
            const colorMenuOpen = openColorPlanId === plan.id;
            const isToggling = togglingPlanId === plan.id;

            return (
              <article
                key={plan.id}
                className="relative flex flex-col justify-between rounded-2xl border p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition-colors sm:p-5"
                style={{
                  backgroundColor: theme.bg,
                  borderColor: theme.border,
                  color: theme.textPrimary,
                }}
              >
                <div>
                  {/* Fila superior: Periodicidad + Acciones rápidas Color / Editar */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <PeriodicidadBadge periodicidad={plan.periodicidad} />
                      {!plan.activo && (
                        <span className="inline-flex items-center rounded-full bg-slate-200/90 px-2.5 py-0.5 text-[11px] font-semibold text-[#334155]">
                          Archivado
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <div className="relative" data-color-popover-root>
                        <button
                          type="button"
                          onClick={() =>
                            setOpenColorPlanId(colorMenuOpen ? null : plan.id)
                          }
                          aria-label={`Cambiar color de tarjeta para ${plan.nombre}`}
                          aria-expanded={colorMenuOpen}
                          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#334155] transition-colors hover:bg-white/75 hover:text-[#0F172A]"
                          title="Personalizar color pastel"
                        >
                          <Palette className="h-4 w-4" />
                        </button>

                        {colorMenuOpen && (
                          <div
                            role="dialog"
                            aria-label="Selector rápido de color pastel"
                            className="absolute top-12 right-0 z-30 w-56 rounded-2xl border border-[#E2E8F0] bg-white p-3 shadow-lg"
                          >
                            <p className="mb-2 text-[11px] font-semibold text-[#475569]">
                              Color de tarjeta
                            </p>
                            <div className="grid grid-cols-5 gap-2">
                              {PLAN_PASTEL_THEMES.map((item) => {
                                const selected = item.id === theme.id;
                                return (
                                  <button
                                    key={item.id}
                                    type="button"
                                    onClick={() =>
                                      handleQuickColorSelect(plan.id, item.id)
                                    }
                                    title={item.name}
                                    aria-label={item.name}
                                    className="flex h-9 w-9 items-center justify-center rounded-full border-2 transition-transform hover:scale-105"
                                    style={{
                                      backgroundColor: item.bg,
                                      borderColor: selected
                                        ? "#1E40AF"
                                        : item.border,
                                    }}
                                  >
                                    {selected && (
                                      <Check className="h-3.5 w-3.5 text-[#0F172A]" />
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => openEditDrawer(plan)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-2.5 text-sm font-semibold text-[#1E40AF] transition-colors hover:bg-white/75"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Editar</span>
                      </button>
                    </div>
                  </div>

                  {/* Cuerpo fiel al boceto: nombre, precio mono grande, duración e ícono limpio */}
                  <div className="mt-2.5 flex items-center justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <h2 className="truncate text-lg font-bold text-[#0F172A]">
                        {plan.nombre}
                      </h2>
                      <p className="tabular-mono mt-0.5 text-[26px] font-bold leading-tight text-[#0F172A]">
                        {formatSoles(plan.precio)}
                      </p>
                      <p className="mt-1 text-sm font-medium text-[#334155]">
                        {formatPlanDuration(
                          plan.cantidad_duracion,
                          plan.unidad_duracion
                        )}
                      </p>
                    </div>

                    <PeriodicidadIcon periodicidad={plan.periodicidad} />
                  </div>

                  {plan.descripcion && (
                    <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-[#334155]">
                      {plan.descripcion}
                    </p>
                  )}
                </div>

                {/* Pie compacto: código técnico + Archivar / Restaurar */}
                <div className="mt-3.5 flex items-center justify-between border-t border-slate-900/8 pt-2.5">
                  <span className="tabular-mono truncate text-[11px] font-medium text-[#334155]">
                    {plan.codigo}
                  </span>

                  {plan.activo ? (
                    <button
                      type="button"
                      onClick={() => setArchivingPlan(plan)}
                      disabled={isToggling}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold text-[#334155] transition-colors hover:bg-white/80 hover:text-[#DC2626] disabled:opacity-60"
                    >
                      <Archive className="h-3.5 w-3.5" />
                      <span>Archivar</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        void executeToggleActivo(plan, true);
                      }}
                      disabled={isToggling}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-white/90 px-3 text-xs font-semibold text-[#059669] ring-1 ring-[#A7F3D0] transition-colors hover:bg-[#ECFDF5] disabled:opacity-60"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>{isToggling ? "Restaurando..." : "Restaurar"}</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      )}
    </>
  );
}
