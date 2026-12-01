import { AlertCircle, CalendarClock, Check, Mail, MapPin, Phone, RefreshCw, X } from "lucide-react";
import type { ComplejoDetalleResponse } from "@/webapp/types/admin";
import { ApiClientError } from "@/webapp/types/api";
import type { ReactNode } from "react";
import { formatSoles, formatDateLima } from "@/webapp/lib/peruFormat";
import { getExpirationPrefix } from "./complejoHelpers";
import { EstadoSuscripcionBadge, PeriodicidadTag } from "./ComplejoIndicadores";
import { ComplejoDetailSkeleton } from "./ComplejoSkeletons";

interface ComplejoDetalleDrawerProps {
  complejoDetail: ComplejoDetalleResponse | undefined;
  revalidateDetail: () => Promise<void>;
  isDetailValidating: boolean;
  closeDetailDrawer: () => void;
  renovando: boolean;
  cambiandoEstado: boolean;
  isDetailLoading: boolean;
  detailError: ApiClientError | null;
  detailInlineNotice: string | null;
  acciones: ReactNode;
  historial: ReactNode;
}

export function ComplejoDetalleDrawer({
  complejoDetail,
  revalidateDetail,
  isDetailValidating,
  closeDetailDrawer,
  renovando,
  cambiandoEstado,
  isDetailLoading,
  detailError,
  detailInlineNotice,
  acciones,
  historial,
}: ComplejoDetalleDrawerProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-detail-complejo-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 backdrop-blur-[1px] lg:items-stretch lg:justify-end"
    >
      <div
        className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl lg:h-full lg:max-h-none lg:max-w-xl lg:rounded-t-none lg:rounded-l-2xl"
        style={{
          paddingBottom: "env(safe-area-inset-bottom, 0px)",
        }}
      >
        {/* Cabecera fija del Drawer */}
        <div className="flex items-center justify-between gap-3 border-b border-[#E2E8F0] px-5 py-4">
          <div className="min-w-0">
            <h2
              id="drawer-detail-complejo-title"
              className="truncate text-lg font-bold text-[#0F172A]"
            >
              {complejoDetail?.nombre ?? "Detalle del complejo"}
            </h2>
            {complejoDetail?.slug && (
              <p className="tabular-mono truncate text-xs text-[#64748B]">
                /{complejoDetail.slug}
              </p>
            )}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                void revalidateDetail();
              }}
              disabled={isDetailValidating}
              aria-label="Refrescar detalle"
              className="flex h-10 w-10 items-center justify-center rounded-full text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A] disabled:opacity-50"
            >
              <RefreshCw
                className={`h-4 w-4 ${isDetailValidating ? "animate-spin text-[#1E40AF]" : ""}`}
              />
            </button>
            <button
              type="button"
              onClick={closeDetailDrawer}
              disabled={renovando || cambiandoEstado}
              aria-label="Cerrar detalle"
              className="flex h-11 w-11 items-center justify-center rounded-full text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A] disabled:opacity-50"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Cuerpo scrollable del Drawer */}
        <div className="flex-1 overflow-y-auto">
          {isDetailLoading && !complejoDetail ? (
            <ComplejoDetailSkeleton />
          ) : detailError && !complejoDetail ? (
            <div className="p-5">
              <div
                role="alert"
                className="space-y-3 rounded-2xl border border-[#FECDD3] bg-[#FFF1F2] p-4 text-sm text-[#DC2626]"
              >
                <div className="flex items-center gap-2 font-semibold">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{detailError.message}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void revalidateDetail();
                  }}
                  className="min-h-[44px] rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#0F172A] ring-1 ring-[#FECDD3]"
                >
                  Reintentar carga
                </button>
              </div>
            </div>
          ) : complejoDetail ? (
            <div className="space-y-5 p-5">
              {detailInlineNotice && (
                <output className="flex items-center gap-2 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2.5 text-xs font-semibold text-[#065F46]">
                  <Check className="h-4 w-4 shrink-0 text-[#059669]" />
                  <span>{detailInlineNotice}</span>
                </output>
              )}

              {/* Resumen de estado, publicación, ubicación y vigencia */}
              <section className="space-y-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <EstadoSuscripcionBadge
                      estado={complejoDetail.estado_suscripcion}
                    />
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold ${
                        complejoDetail.publicado
                          ? "bg-[#ECFDF5] text-[#059669] ring-1 ring-[#A7F3D0]"
                          : "bg-white text-[#475569] ring-1 ring-[#E2E8F0]"
                      }`}
                    >
                      {complejoDetail.publicado ? "Publicado" : "Borrador"}
                    </span>
                  </div>

                  {complejoDetail.plan_actual && (
                    <PeriodicidadTag
                      periodicidad={complejoDetail.plan_actual.periodicidad}
                    />
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 pt-1 text-xs sm:grid-cols-2">
                  <div className="flex items-start gap-2 text-[#475569]">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#64748B]" />
                    <div>
                      <span className="block text-[11px] text-[#64748B]">
                        Ubicación
                      </span>
                      <span className="font-semibold text-[#0F172A]">
                        {complejoDetail.distrito}, {complejoDetail.provincia}
                        , {complejoDetail.departamento}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-start gap-2 text-[#475569]">
                    <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-[#64748B]" />
                    <div>
                      <span className="block text-[11px] text-[#64748B]">
                        {getExpirationPrefix(
                          complejoDetail.estado_suscripcion,
                          complejoDetail.suscripcion_vence_at
                        )}
                      </span>
                      <span className="tabular-mono font-bold text-[#0F172A]">
                        {formatDateLima(
                          complejoDetail.suscripcion_vence_at
                        )}
                      </span>
                    </div>
                  </div>
                </div>

                {complejoDetail.plan_actual && (
                  <div className="flex items-center justify-between border-t border-[#E2E8F0] pt-2.5 text-xs">
                    <span className="text-[#64748B]">Plan vigente</span>
                    <span className="font-semibold text-[#0F172A]">
                      {complejoDetail.plan_actual.nombre} ·{" "}
                      <span className="tabular-mono">
                        {formatSoles(complejoDetail.plan_actual.precio, 0)}
                      </span>
                    </span>
                  </div>
                )}

                {complejoDetail.descripcion && (
                  <p className="border-t border-[#E2E8F0] pt-2.5 text-xs leading-relaxed text-[#475569]">
                    {complejoDetail.descripcion}
                  </p>
                )}
              </section>

              {/* Bloque de datos del Dueño */}
              <section className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
                <div className="mb-2.5 flex items-center justify-between">
                  <span className="text-xs font-bold tracking-wider text-[#64748B] uppercase">
                    Cuenta del Dueño
                  </span>
                  {!complejoDetail.dueno.activo && (
                    <span className="rounded-md bg-[#FFF1F2] px-2 py-0.5 text-[10px] font-bold text-[#DC2626]">
                      Usuario inactivo
                    </span>
                  )}
                </div>

                <p className="text-sm font-bold text-[#0F172A]">
                  {complejoDetail.dueno.nombre_completo}
                </p>

                <div className="mt-2 space-y-1.5 text-xs text-[#475569]">
                  <div className="flex items-center gap-2">
                    <Mail className="h-3.5 w-3.5 shrink-0 text-[#64748B]" />
                    <span className="truncate">
                      {complejoDetail.dueno.email}
                    </span>
                  </div>
                  {(complejoDetail.dueno.telefono ||
                    complejoDetail.telefono_contacto) && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      {complejoDetail.dueno.telefono && (
                        <span className="inline-flex items-center gap-1.5">
                          <Phone className="h-3.5 w-3.5 shrink-0 text-[#64748B]" />
                          <span className="tabular-mono font-medium text-[#0F172A]">
                            {complejoDetail.dueno.telefono}
                          </span>
                        </span>
                      )}
                      {complejoDetail.telefono_contacto &&
                        complejoDetail.telefono_contacto !==
                          complejoDetail.dueno.telefono && (
                          <span className="tabular-mono text-[#64748B]">
                            · Sede: {complejoDetail.telefono_contacto}
                          </span>
                        )}
                    </div>
                  )}
                </div>
              </section>

              {/* Botones de acciones operativas colapsables dentro del mismo drawer */}
              {acciones}

              {/* Historial de suscripciones (Línea de tiempo) */}
              {historial}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
