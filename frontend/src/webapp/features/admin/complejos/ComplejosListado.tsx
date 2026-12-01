import { AlarmClock, Building2, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import type { ComplejoItem } from "@/webapp/types/admin";
import type { Dispatch, SetStateAction } from "react";
import { formatSoles, formatDateLima } from "@/webapp/lib/peruFormat";
import { isExpiringWithin7Days, getExpirationPrefix } from "./complejoHelpers";
import { EstadoSuscripcionBadge, ComplejoEstadoCircleIcon, PeriodicidadTag } from "./ComplejoIndicadores";
import { ComplejosListSkeleton } from "./ComplejoSkeletons";

interface ComplejosListadoProps {
  isListLoading: boolean;
  items: ComplejoItem[];
  hasActiveFilters: boolean;
  handleClearFilters: () => void;
  openCreateDrawer: () => void;
  openDetailDrawer: (complejoId: string) => void;
  total: number;
  totalPages: number;
  currentPage: number;
  isListValidating: boolean;
  setPage: Dispatch<SetStateAction<number>>;
}

export function ComplejosListado({
  isListLoading,
  items,
  hasActiveFilters,
  handleClearFilters,
  openCreateDrawer,
  openDetailDrawer,
  total,
  totalPages,
  currentPage,
  isListValidating,
  setPage,
}: ComplejosListadoProps) {
  return (
    <>
      {/* Contenido principal: Skeletons | Vacío | Lista móvil + Tabla PC */}
      {isListLoading ? (
        <ComplejosListSkeleton />
      ) : items.length === 0 ? (
        <section className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#ECFDF5] text-[#10B981]">
            <Building2 className="h-6 w-6" />
          </div>
          <h2 className="text-base font-bold text-[#0F172A] sm:text-lg">
            {hasActiveFilters
              ? "No se encontraron complejos con este filtro"
              : "Aún no hay complejos registrados"}
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-[#64748B]">
            {hasActiveFilters
              ? "Prueba cambiando el estado seleccionado o limpia los filtros activos."
              : "Registra el primer complejo deportivo junto con la cuenta de su dueño y su suscripción inicial."}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="inline-flex min-h-[44px] items-center rounded-xl border border-[#E2E8F0] bg-white px-4 py-2.5 text-sm font-semibold text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
              >
                Ver todos
              </button>
            )}
            <button
              type="button"
              onClick={openCreateDrawer}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#10B981] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#059669]"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              <span>Nuevo complejo</span>
            </button>
          </div>
        </section>
      ) : (
        <>
          {/* Vista MÓVIL (< lg): tarjetas blancas rounded-2xl fieles al boceto */}
          <section
            aria-label="Lista de complejos deportivos"
            className="space-y-3 lg:hidden"
          >
            {items.map((complejo) => {
              const expPrefix = getExpirationPrefix(
                complejo.estado_suscripcion,
                complejo.suscripcion_vence_at
              );
              const expSoon = isExpiringWithin7Days(complejo);

              return (
                <button
                  key={complejo.id}
                  type="button"
                  onClick={() => openDetailDrawer(complejo.id)}
                  className="flex w-full items-center gap-3.5 rounded-2xl border border-[#E2E8F0] bg-white p-4 text-left shadow-[0_1px_3px_rgba(15,23,42,0.05)] transition-all hover:border-slate-300 active:scale-[0.99]"
                >
                  <ComplejoEstadoCircleIcon
                    estado={complejo.estado_suscripcion}
                  />

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2.5">
                      <h2 className="line-clamp-2 text-base font-bold leading-snug text-[#0F172A]">
                        {complejo.nombre}
                      </h2>
                      <EstadoSuscripcionBadge
                        estado={complejo.estado_suscripcion}
                      />
                    </div>

                    <p className="mt-0.5 truncate text-xs font-medium text-[#64748B]">
                      {complejo.distrito}, {complejo.provincia}
                      {complejo.plan_actual
                        ? ` · ${complejo.plan_actual.nombre}`
                        : ""}
                    </p>

                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[#475569]">
                      <span>
                        {expPrefix}{" "}
                        <strong className="tabular-mono font-semibold text-[#0F172A]">
                          {formatDateLima(complejo.suscripcion_vence_at)}
                        </strong>
                      </span>
                      {expSoon && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-[#FFFBEB] px-1.5 py-0.5 text-[11px] font-semibold text-[#D97706]">
                          <AlarmClock className="h-3 w-3" />
                          <span>Por vencer</span>
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </section>

          {/* Vista ESCRITORIO (>= lg): tabla limpia y aireada */}
          <section
            aria-label="Tabla de complejos deportivos"
            className="hidden overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)] lg:block"
          >
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-bold tracking-wider text-[#64748B] uppercase">
                    <th className="px-5 py-3.5">Complejo / Ubicación</th>
                    <th className="px-4 py-3.5">Dueño</th>
                    <th className="px-4 py-3.5">Plan actual</th>
                    <th className="px-4 py-3.5">Vencimiento</th>
                    <th className="px-4 py-3.5">Estado</th>
                    <th className="px-5 py-3.5 text-right">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-sm">
                  {items.map((complejo) => {
                    const expSoon = isExpiringWithin7Days(complejo);
                    const expPrefix = getExpirationPrefix(
                      complejo.estado_suscripcion,
                      complejo.suscripcion_vence_at
                    );

                    return (
                      <tr
                        key={complejo.id}
                        onClick={() => openDetailDrawer(complejo.id)}
                        className="cursor-pointer transition-colors hover:bg-[#F8FAFC]/90"
                      >
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <ComplejoEstadoCircleIcon
                              estado={complejo.estado_suscripcion}
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="truncate font-bold text-[#0F172A]">
                                  {complejo.nombre}
                                </span>
                                <span
                                  className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                                    complejo.publicado
                                      ? "bg-[#ECFDF5] text-[#059669]"
                                      : "bg-slate-100 text-[#64748B]"
                                  }`}
                                >
                                  {complejo.publicado
                                    ? "Publicado"
                                    : "Borrador"}
                                </span>
                              </div>
                              <p className="mt-0.5 text-xs text-[#64748B]">
                                {complejo.distrito}, {complejo.provincia} ·{" "}
                                <span className="tabular-mono">
                                  /{complejo.slug}
                                </span>
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-4">
                          <p className="font-semibold text-[#0F172A]">
                            {complejo.dueno.nombre_completo}
                          </p>
                          <p className="text-xs text-[#64748B]">
                            {complejo.dueno.email}
                          </p>
                          {complejo.dueno.telefono && (
                            <p className="tabular-mono mt-0.5 text-xs text-[#475569]">
                              {complejo.dueno.telefono}
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-4">
                          {complejo.plan_actual ? (
                            <div>
                              <p className="font-semibold text-[#0F172A]">
                                {complejo.plan_actual.nombre}
                              </p>
                              <div className="mt-1 flex items-center gap-1.5">
                                <PeriodicidadTag
                                  periodicidad={
                                    complejo.plan_actual.periodicidad
                                  }
                                />
                                <span className="tabular-mono text-xs font-medium text-[#475569]">
                                  {formatSoles(complejo.plan_actual.precio, 0)}
                                </span>
                              </div>
                            </div>
                          ) : (
                            <span className="text-xs text-[#64748B]">
                              Sin plan asignado
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-4">
                          <span className="block text-[11px] font-medium text-[#64748B]">
                            {expPrefix}
                          </span>
                          <span className="tabular-mono font-semibold text-[#0F172A]">
                            {formatDateLima(complejo.suscripcion_vence_at)}
                          </span>
                          {expSoon && (
                            <span className="mt-1 inline-flex items-center gap-1 rounded-md bg-[#FFFBEB] px-2 py-0.5 text-[11px] font-semibold text-[#D97706]">
                              <AlarmClock className="h-3 w-3" />
                              <span>Por vencer</span>
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-4">
                          <EstadoSuscripcionBadge
                            estado={complejo.estado_suscripcion}
                          />
                        </td>

                        <td className="px-5 py-4 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openDetailDrawer(complejo.id);
                            }}
                            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-xs font-semibold text-[#1E40AF] transition-colors hover:border-[#1E40AF]/30 hover:bg-[#EFF6FF]"
                          >
                            <span>Gestionar</span>
                            <ChevronRight className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Paginación real conectada a page y total_pages */}
          <footer className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white px-4 py-3 text-xs text-[#475569] sm:px-5">
            <div>
              Total:{" "}
              <strong className="tabular-mono font-bold text-[#0F172A]">
                {total}
              </strong>{" "}
              {total === 1 ? "complejo" : "complejos"}
              {totalPages > 1 && (
                <span>
                  {" "}
                  · Página{" "}
                  <strong className="tabular-mono text-[#0F172A]">
                    {currentPage}
                  </strong>{" "}
                  de{" "}
                  <strong className="tabular-mono text-[#0F172A]">
                    {totalPages}
                  </strong>
                </span>
              )}
            </div>

            {totalPages > 1 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentPage <= 1 || isListValidating}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>Anterior</span>
                </button>
                <button
                  type="button"
                  disabled={currentPage >= totalPages || isListValidating}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span>Siguiente</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </footer>
        </>
      )}
    </>
  );
}
