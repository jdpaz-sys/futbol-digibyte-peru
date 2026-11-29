"use client";

import { ArrowRight, Building2, Layers, Plus, Tag } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

const STATUS_PREVIEW_PILLS = [
  "Todos",
  "Activa",
  "Prueba",
  "Vencida",
  "Suspendida",
] as const;

function NuevoComplejoNotice() {
  const searchParams = useSearchParams();
  if (searchParams.get("nuevo") !== "1") {
    return null;
  }

  return (
    <div className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] p-4 text-sm text-[#065F46]">
      <p className="font-bold text-[#0F172A]">
        Alta atómica de complejo y dueño lista en el módulo 4B.2
      </p>
      <p className="mt-1 text-xs leading-relaxed text-[#334155]">
        Asegúrate de tener tus planes activos listos en la pestaña{" "}
        <strong>Planes</strong> para asignarlos directamente al crear cada
        complejo deportivo.
      </p>
    </div>
  );
}

export function AdminComplejosPlaceholderView() {
  return (
    <div className="space-y-5 lg:space-y-6">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-[28px] font-bold tracking-tight text-[#0F172A] sm:text-3xl">
          Complejos
        </h1>
        <Link
          href="/admin/planes"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#10B981] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#059669]"
        >
          <Plus className="h-4 w-4 stroke-[2.5]" />
          <span>Ver planes</span>
        </Link>
      </header>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {STATUS_PREVIEW_PILLS.map((pill, idx) => (
          <span
            key={pill}
            className={`inline-flex min-h-[40px] shrink-0 items-center rounded-full px-4 text-xs font-semibold ${
              idx === 0
                ? "bg-[#1E40AF] text-white"
                : "border border-[#E2E8F0] bg-white text-[#64748B]"
            }`}
          >
            {pill}
          </span>
        ))}
      </div>

      <Suspense fallback={null}>
        <NuevoComplejoNotice />
      </Suspense>

      <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-8">
        <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#ECFDF5] text-[#059669]">
              <Building2 className="h-6 w-6" />
            </div>
            <div className="max-w-xl">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-bold text-[#1E40AF]">
                <Layers className="h-3 w-3" />
                <span>MÓDULO 4B.2</span>
              </span>
              <h2 className="mt-2 text-lg font-bold text-[#0F172A] sm:text-xl">
                Directorio y suscripciones de complejos afiliados
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[#475569]">
                Desde aquí gestionarás el alta atómica de complejo + cuenta de
                dueño, renovaciones comerciales e historial de vigencia SaaS.
              </p>
            </div>
          </div>

          <Link
            href="/admin/planes"
            className="inline-flex min-h-[46px] w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-[#1E40AF] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1D4ED8] sm:w-auto"
          >
            <Tag className="h-4 w-4" />
            <span>Configurar planes</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
    </div>
  );
}
