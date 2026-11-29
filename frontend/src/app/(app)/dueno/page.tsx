import { CalendarClock, CheckCircle2, QrCode, UserCog } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { RoleGuard } from "@/webapp/features/auth/RoleGuard";

export const metadata: Metadata = {
  title: "Panel del Complejo",
  robots: {
    index: false,
    follow: false,
  },
};

const OWNER_MODULES = [
  {
    title: "Agenda y canchas",
    detail:
      "Configuración de canchas, horarios de atención, tarifas por franja y bloqueos operativos.",
    icon: CalendarClock,
    tint: "bg-[#EFF6FF] text-[#1E40AF]",
  },
  {
    title: "Validación Yape / Plin",
    detail:
      "Aprobación o rechazo en un toque revisando el comprobante directo en tu celular.",
    icon: CheckCircle2,
    tint: "bg-[#ECFDF5] text-[#059669]",
  },
  {
    title: "Check-in QR y reportes",
    detail:
      "Lectura rápida de pases QR en puerta y consolidado de ingresos por cancha.",
    icon: QrCode,
    tint: "bg-[#F0F9FF] text-[#0284C7]",
  },
] as const;

export default function DuenoPage() {
  return (
    <RoleGuard allowedRoles={["DUENO"]}>
      <div className="space-y-5 lg:space-y-6">
        <header className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-[28px] font-bold tracking-tight text-[#0F172A] sm:text-3xl">
              Panel del complejo
            </h1>
            <p className="mt-0.5 text-sm text-[#64748B]">
              Operación diaria y control de reservas
            </p>
          </div>
          <Link
            href="/cuenta"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
          >
            <UserCog className="h-4 w-4 text-[#1E40AF]" />
            <span>Mi cuenta</span>
          </Link>
        </header>

        <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-8">
          <h2 className="text-lg font-bold text-[#0F172A]">
            Consola de autogestión para dueños afiliados
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[#475569]">
            Los módulos operativos de sede, validación de comprobantes y
            escáner QR se habilitarán progresivamente en las siguientes entregas
            de la Fase 4B.
          </p>

          <div className="mt-6 grid grid-cols-1 gap-3.5 md:grid-cols-3">
            {OWNER_MODULES.map((mod) => {
              const Icon = mod.icon;
              return (
                <div
                  key={mod.title}
                  className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4"
                >
                  <div
                    className={`mb-3 flex h-10 w-10 items-center justify-center rounded-xl ${mod.tint}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="text-sm font-bold text-[#0F172A]">
                    {mod.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                    {mod.detail}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </RoleGuard>
  );
}
