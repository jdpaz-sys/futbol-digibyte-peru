"use client";

import {
  AlarmClock,
  AlertCircle,
  Banknote,
  Building2,
  CalendarCheck2,
  ChevronRight,
  FlaskConical,
  Plus,
  RefreshCw,
} from "lucide-react";
import Link from "next/link";
import { ADMIN_CACHE_KEYS, getAdminMetricas } from "@/webapp/api/admin";
import { useSwrResource } from "@/webapp/api/useSwrResource";
import { useAuth } from "@/webapp/features/auth/AuthContext";

function formatSoles(amount: number, moneda: string): string {
  const prefix = moneda === "PEN" || !moneda ? "S/" : moneda;
  return `${prefix} ${amount.toLocaleString("es-PE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatUpdatedTime(iso: string | undefined): string {
  if (!iso) {
    return "";
  }
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return "";
  }
  return parsed.toLocaleTimeString("es-PE", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getUserInitials(name: string | undefined): string {
  if (!name) {
    return "SA";
  }
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return "SA";
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function ResumenSkeleton() {
  return (
    <div className="space-y-4 lg:space-y-6" aria-busy="true">
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4 lg:gap-5">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="h-[126px] animate-pulse rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:p-5"
          >
            <div className="flex items-center justify-between">
              <div className="h-8 w-14 rounded-lg bg-slate-200/80" />
              <div className="h-11 w-11 rounded-2xl bg-slate-100" />
            </div>
            <div className="mt-5 h-4 w-24 rounded-md bg-slate-200/70" />
          </div>
        ))}
      </div>

      <div className="h-[92px] animate-pulse rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:p-5">
        <div className="flex items-center justify-between">
          <div className="space-y-2">
            <div className="h-3.5 w-36 rounded bg-slate-200/70" />
            <div className="h-6 w-28 rounded bg-slate-200/90" />
          </div>
          <div className="h-10 w-24 rounded-xl bg-slate-100" />
        </div>
      </div>
    </div>
  );
}

export function AdminResumenView() {
  const { user } = useAuth();
  const {
    data: metricas,
    error,
    isLoading,
    isValidating,
    revalidate,
  } = useSwrResource(ADMIN_CACHE_KEYS.metricas, getAdminMetricas);

  const updatedTime = formatUpdatedTime(metricas?.generado_at);

  return (
    <div className="space-y-5 lg:space-y-6">
      {/* Cabecera limpia fiel al boceto móvil + acciones rápidas en PC */}
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-bold tracking-tight text-[#0F172A] sm:text-3xl">
            Resumen
          </h1>
          {updatedTime && (
            <p className="mt-0.5 text-xs text-[#64748B]">
              Sincronizado{" "}
              <span className="tabular-mono font-medium text-[#475569]">
                {updatedTime}
              </span>
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5">
          <div className="hidden items-center gap-2.5 lg:flex">
            <Link
              href="/admin/complejos?nuevo=1"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#10B981] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#059669]"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              <span>Nuevo complejo</span>
            </Link>
            <Link
              href="/admin/planes?nuevo=1"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#1E40AF] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#1D4ED8]"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              <span>Nuevo plan</span>
            </Link>
          </div>

          <button
            type="button"
            onClick={() => {
              void revalidate();
            }}
            disabled={isValidating}
            aria-label="Actualizar métricas"
            title="Actualizar métricas"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-[#475569] shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors hover:border-slate-300 hover:text-[#0F172A] disabled:opacity-60"
          >
            <RefreshCw
              className={`h-4 w-4 ${isValidating ? "animate-spin text-[#1E40AF]" : ""}`}
            />
          </button>

          <Link
            href="/cuenta"
            aria-label="Ir a mi cuenta"
            className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-[#10B981] bg-[#EFF6FF] text-xs font-bold text-[#1E40AF] shadow-[0_1px_2px_rgba(15,23,42,0.05)] transition-transform active:scale-95 lg:hidden"
          >
            {getUserInitials(user?.nombre_completo)}
          </Link>
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FECDD3] bg-[#FFF1F2] px-4 py-3 text-sm text-[#DC2626]"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span className="font-medium">{error.message}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              void revalidate();
            }}
            className="min-h-[44px] rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] ring-1 ring-[#FECDD3] transition-colors hover:bg-slate-50"
          >
            Reintentar
          </button>
        </div>
      )}

      {isLoading ? (
        <ResumenSkeleton />
      ) : metricas ? (
        <div className="space-y-4 lg:space-y-5">
          {/* Grid KPI: 2x2 exacto en móvil como el boceto, 4 en fila en PC */}
          <section
            aria-label="Indicadores principales"
            className="grid grid-cols-2 gap-3.5 lg:grid-cols-4 lg:gap-5"
          >
            <article className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-5">
              <div className="flex items-start justify-between gap-2">
                <span className="tabular-mono text-3xl font-bold tracking-tight text-[#0F172A] sm:text-[34px]">
                  {metricas.complejos.activa}
                </span>
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#ECFDF5] text-[#059669]">
                  <Building2 className="h-5 w-5" />
                </div>
              </div>
              <p className="mt-3 text-sm font-medium leading-snug text-[#475569]">
                Complejos activos
              </p>
            </article>

            <article className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-5">
              <div className="flex items-start justify-between gap-2">
                <span className="tabular-mono text-3xl font-bold tracking-tight text-[#0F172A] sm:text-[34px]">
                  {metricas.complejos.prueba}
                </span>
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#1E40AF]">
                  <FlaskConical className="h-5 w-5" />
                </div>
              </div>
              <p className="mt-3 text-sm font-medium leading-snug text-[#475569]">
                En prueba
              </p>
            </article>

            <article className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-5">
              <div className="flex items-start justify-between gap-2">
                <span className="tabular-mono text-3xl font-bold tracking-tight text-[#0F172A] sm:text-[34px]">
                  {metricas.complejos.por_vencer_7_dias}
                </span>
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FFFBEB] text-[#D97706]">
                  <AlarmClock className="h-5 w-5" />
                </div>
              </div>
              <p className="mt-3 text-sm font-medium leading-snug text-[#475569]">
                Por vencer
              </p>
            </article>

            <article className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-5">
              <div className="flex items-start justify-between gap-2">
                <span className="tabular-mono text-3xl font-bold tracking-tight text-[#0F172A] sm:text-[34px]">
                  {metricas.reservas.total}
                </span>
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F0F9FF] text-[#0284C7]">
                  <CalendarCheck2 className="h-5 w-5" />
                </div>
              </div>
              <p className="mt-3 text-sm font-medium leading-snug text-[#475569]">
                Reservas totales
              </p>
            </article>
          </section>

          {/* Tarjeta compacta de Ingresos reales por suscripciones SaaS */}
          {metricas.ingresos_suscripciones && (
            <section
              aria-label="Ingresos por suscripciones"
              className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-5"
            >
              <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3.5">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#ECFDF5] text-[#059669]">
                    <Banknote className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold tracking-wide text-[#64748B] uppercase">
                      Ingresos por suscripciones
                    </p>
                    <p className="tabular-mono mt-0.5 text-xl font-bold text-[#0F172A] sm:text-2xl">
                      {formatSoles(
                        metricas.ingresos_suscripciones.mes_actual,
                        metricas.ingresos_suscripciones.moneda
                      )}
                      <span className="ml-2 font-sans text-xs font-medium text-[#64748B]">
                        este mes
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-3 sm:justify-end sm:border-t-0 sm:pt-0">
                  <div>
                    <p className="text-[11px] font-medium text-[#64748B]">
                      Acumulado histórico
                    </p>
                    <p className="tabular-mono text-sm font-bold text-[#0F172A]">
                      {formatSoles(
                        metricas.ingresos_suscripciones.total,
                        metricas.ingresos_suscripciones.moneda
                      )}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 text-xs text-[#475569]">
                    <span className="rounded-lg bg-[#F8FAFC] px-2.5 py-1 ring-1 ring-[#E2E8F0]">
                      Total complejos:{" "}
                      <strong className="tabular-mono text-[#0F172A]">
                        {metricas.complejos.total}
                      </strong>
                    </span>
                    {(metricas.complejos.vencida > 0 ||
                      metricas.complejos.suspendida > 0) && (
                      <span className="rounded-lg bg-[#FFFBEB] px-2.5 py-1 text-[#92400E] ring-1 ring-[#FDE68A]">
                        Vencidos/Susp.:{" "}
                        <strong className="tabular-mono">
                          {metricas.complejos.vencida +
                            metricas.complejos.suspendida}
                        </strong>
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </section>
          )}
        </div>
      ) : null}

      {/* Acciones anchas directas debajo en móvil (fiel al boceto) */}
      <section aria-label="Acciones rápidas" className="space-y-3 lg:hidden">
        <Link
          href="/admin/complejos?nuevo=1"
          className="flex min-h-[54px] w-full items-center justify-between rounded-2xl bg-[#10B981] px-5 py-3.5 text-base font-semibold text-white shadow-xs transition-colors hover:bg-[#059669] active:scale-[0.99]"
        >
          <span className="flex items-center gap-2.5">
            <Plus className="h-5 w-5 stroke-[2.5]" />
            <span>Nuevo complejo</span>
          </span>
          <ChevronRight className="h-5 w-5 opacity-90" />
        </Link>

        <Link
          href="/admin/planes?nuevo=1"
          className="flex min-h-[54px] w-full items-center justify-between rounded-2xl bg-[#1E40AF] px-5 py-3.5 text-base font-semibold text-white shadow-xs transition-colors hover:bg-[#1D4ED8] active:scale-[0.99]"
        >
          <span className="flex items-center gap-2.5">
            <Plus className="h-5 w-5 stroke-[2.5]" />
            <span>Nuevo plan</span>
          </span>
          <ChevronRight className="h-5 w-5 opacity-90" />
        </Link>
      </section>
    </div>
  );
}
