import { ArrowLeft, Compass, LogIn } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { SITE_CONFIG } from "@/shared/site-config";

export const metadata: Metadata = {
  title: "Registro de Jugador",
  description:
    "Crea tu cuenta de jugador para separar canchas sintéticas y recibir tu pase QR.",
};

export default function RegistroPage() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[#F8FAFC] px-4 py-8">
      <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-[0_2px_12px_rgba(15,23,42,0.04)] sm:p-8">
        <div className="mb-5 flex items-center justify-between">
          <Link
            href="/login"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-2 text-xs font-semibold text-[#64748B] transition-colors hover:text-[#0F172A]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Volver</span>
          </Link>
        </div>

        <div className="mb-5 flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]">
            <Image
              src={SITE_CONFIG.media.logo}
              alt={SITE_CONFIG.shortName}
              width={32}
              height={32}
              className="h-8 w-8 object-contain"
            />
          </div>
          <h1 className="text-xl font-bold tracking-tight text-[#0F172A] sm:text-2xl">
            Registro de jugador
          </h1>
          <p className="mt-1.5 text-sm text-[#475569]">
            El alta rápida con correo y celular WhatsApp se habilitará junto con
            el flujo de reserva de canchas.
          </p>
        </div>

        <div className="space-y-3">
          <Link
            href="/explorar"
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#10B981] px-4 py-3 text-base font-semibold text-white transition-colors hover:bg-[#059669]"
          >
            <Compass className="h-5 w-5" />
            <span>Explorar complejos</span>
          </Link>

          <Link
            href="/login"
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 text-base font-semibold text-[#0F172A] transition-colors hover:bg-[#F8FAFC]"
          >
            <LogIn className="h-5 w-5 text-[#1E40AF]" />
            <span>Ya tengo una cuenta</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
