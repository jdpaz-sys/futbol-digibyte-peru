import { AlertTriangle, Ban, Building2, FlaskConical } from "lucide-react";
import type { EstadoHistorialSuscripcion, EstadoSuscripcion, PlanPeriodicidad } from "@/webapp/types/admin";

export function EstadoSuscripcionBadge({
  estado,
}: {
  estado: EstadoHistorialSuscripcion;
}) {
  if (estado === "ACTIVA") {
    return (
      <span className="inline-flex shrink-0 items-center rounded-full bg-[#DCFCE7] px-2.5 py-1 text-xs font-bold text-[#059669]">
        Activa
      </span>
    );
  }
  if (estado === "PRUEBA") {
    return (
      <span className="inline-flex shrink-0 items-center rounded-full bg-[#DBEAFE] px-2.5 py-1 text-xs font-bold text-[#1E40AF]">
        Prueba
      </span>
    );
  }
  if (estado === "VENCIDA") {
    return (
      <span className="inline-flex shrink-0 items-center rounded-full bg-[#FEF3C7] px-2.5 py-1 text-xs font-bold text-[#B45309]">
        Vencida
      </span>
    );
  }
  if (estado === "SUSPENDIDA") {
    return (
      <span className="inline-flex shrink-0 items-center rounded-full bg-[#64748B] px-2.5 py-1 text-xs font-bold text-white">
        Suspendida
      </span>
    );
  }
  return (
    <span className="inline-flex shrink-0 items-center rounded-full bg-slate-200 px-2.5 py-1 text-xs font-bold text-[#334155]">
      Cancelada
    </span>
  );
}

export function ComplejoEstadoCircleIcon({ estado }: { estado: EstadoSuscripcion }) {
  if (estado === "ACTIVA") {
    return (
      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#ECFDF5] text-[#10B981] ring-1 ring-[#A7F3D0]/70">
        <Building2 className="h-5 w-5" />
      </div>
    );
  }
  if (estado === "PRUEBA") {
    return (
      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#EFF6FF] text-[#1E40AF] ring-1 ring-[#BFDBFE]/80">
        <FlaskConical className="h-5 w-5" />
      </div>
    );
  }
  if (estado === "VENCIDA") {
    return (
      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#FFFBEB] text-[#D97706] ring-1 ring-[#FDE68A]">
        <AlertTriangle className="h-5 w-5" />
      </div>
    );
  }
  return (
    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#F1F5F9] text-[#475569] ring-1 ring-[#E2E8F0]">
      <Ban className="h-5 w-5" />
    </div>
  );
}

export function PeriodicidadTag({
  periodicidad,
}: {
  periodicidad: PlanPeriodicidad;
}) {
  if (periodicidad === "PRUEBA") {
    return (
      <span className="inline-flex items-center rounded-md bg-[#EFF6FF] px-2 py-0.5 text-[11px] font-bold text-[#1E40AF]">
        PRUEBA
      </span>
    );
  }
  if (periodicidad === "ANUAL") {
    return (
      <span className="inline-flex items-center rounded-md bg-[#1E40AF] px-2 py-0.5 text-[11px] font-bold text-white">
        ANUAL
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-md bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-bold text-[#059669]">
      MENSUAL
    </span>
  );
}
