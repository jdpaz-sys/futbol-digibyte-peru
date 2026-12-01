import { Building2, CalendarRange, FlaskConical } from "lucide-react";
import type { PlanPeriodicidad } from "@/webapp/types/admin";

export function PeriodicidadBadge({
  periodicidad,
}: {
  periodicidad: PlanPeriodicidad;
}) {
  if (periodicidad === "PRUEBA") {
    return (
      <span className="inline-flex items-center rounded-full bg-[#DBEAFE] px-2.5 py-1 text-[11px] font-bold tracking-wide text-[#1E40AF]">
        PRUEBA
      </span>
    );
  }
  if (periodicidad === "MENSUAL") {
    return (
      <span className="inline-flex items-center rounded-full bg-[#D1FAE5] px-2.5 py-1 text-[11px] font-bold tracking-wide text-[#065F46]">
        MENSUAL
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-[#1E40AF] px-2.5 py-1 text-[11px] font-bold tracking-wide text-white">
      ANUAL
    </span>
  );
}

export function PeriodicidadIcon({
  periodicidad,
}: {
  periodicidad: PlanPeriodicidad;
}) {
  if (periodicidad === "PRUEBA") {
    return (
      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-900/6 bg-white/85 text-[#1E40AF] shadow-2xs">
        <FlaskConical className="h-6 w-6" />
      </div>
    );
  }
  if (periodicidad === "MENSUAL") {
    return (
      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-900/6 bg-white/85 text-[#059669] shadow-2xs">
        <CalendarRange className="h-6 w-6" />
      </div>
    );
  }
  return (
    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-900/6 bg-white/85 text-[#1E40AF] shadow-2xs">
      <Building2 className="h-6 w-6" />
    </div>
  );
}
