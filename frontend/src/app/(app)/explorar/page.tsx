import { CalendarCheck2, Compass, MapPin, QrCode } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Explorar Canchas",
  description:
    "Catálogo geolocalizado de complejos sintéticos y disponibilidad horaria en tiempo real.",
};

const HIGHLIGHTS = [
  {
    title: "Canchas cercanas con horario real",
    detail:
      "Consulta complejos publicados, tarifas por franja y turnos disponibles sin llamadas.",
    icon: MapPin,
    tint: "bg-[#ECFDF5] text-[#059669]",
  },
  {
    title: "Bloqueo temporal anticolisión",
    detail:
      "Separa tu turno con protección en tiempo real mientras adjuntas tu comprobante Yape o Plin.",
    icon: CalendarCheck2,
    tint: "bg-[#EFF6FF] text-[#1E40AF]",
  },
  {
    title: "Pase digital QR en puerta",
    detail:
      "Recibe confirmación directa del complejo y presenta tu código QR al llegar a jugar.",
    icon: QrCode,
    tint: "bg-[#F0F9FF] text-[#0284C7]",
  },
] as const;

export default function ExplorarPage() {
  return (
    <div className="space-y-5 lg:space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-bold tracking-tight text-[#0F172A] sm:text-3xl">
            Explorar
          </h1>
          <p className="mt-0.5 text-sm text-[#64748B]">
            Complejos sintéticos afiliados y disponibilidad en vivo
          </p>
        </div>

        <Link
          href="/mis-reservas"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-semibold text-[#0F172A] shadow-2xs transition-colors hover:bg-[#F8FAFC]"
        >
          <CalendarCheck2 className="h-4 w-4 text-[#1E40AF]" />
          <span>Mis reservas</span>
        </Link>
      </header>

      <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-8">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#1E40AF]">
            <Compass className="h-6 w-6" />
          </div>
          <div className="max-w-xl">
            <h2 className="text-lg font-bold text-[#0F172A] sm:text-xl">
              Buscador geolocalizado y mapa interactivo en preparación
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[#475569]">
              Esta vista conectará el catálogo público de complejos deportivos,
              filtros por distrito/modalidad y la grilla horaria instantánea.
            </p>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-3.5 md:grid-cols-3">
          {HIGHLIGHTS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4"
              >
                <div
                  className={`mb-3 flex h-10 w-10 items-center justify-center rounded-xl ${item.tint}`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="text-sm font-bold text-[#0F172A]">
                  {item.title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                  {item.detail}
                </p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
