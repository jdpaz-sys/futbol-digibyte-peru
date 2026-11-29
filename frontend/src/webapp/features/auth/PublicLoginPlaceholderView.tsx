"use client";

import { ArrowLeft, Compass, MessageCircle, UserPlus } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import {
  getCommercialWhatsAppUrl,
  SITE_CONFIG,
} from "@/shared/site-config";

function NextDestinationHint() {
  const searchParams = useSearchParams();
  const next = searchParams.get("next");
  if (!next) {
    return null;
  }

  return (
    <div className="mb-4 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 py-2.5 text-xs text-[#334155]">
      Inicia sesión para continuar a tu vista solicitada.
    </div>
  );
}

export function PublicLoginPlaceholderView() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[#F8FAFC] px-4 py-8">
      <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-[0_2px_12px_rgba(15,23,42,0.04)] sm:p-8">
        <div className="mb-5 flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-2 text-xs font-semibold text-[#64748B] transition-colors hover:text-[#0F172A]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Inicio</span>
          </Link>

          <Link
            href="/explorar"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-2 text-xs font-semibold text-[#1E40AF] transition-colors hover:text-[#1D4ED8]"
          >
            <Compass className="h-4 w-4" />
            <span>Explorar</span>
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
            Acceso Jugadores y Dueños
          </h1>
          <p className="mt-1.5 text-sm text-[#475569]">
            El inicio de sesión público para reservas y complejos afiliados se
            activará en la siguiente entrega de la Fase 4B.
          </p>
        </div>

        <Suspense fallback={null}>
          <NextDestinationHint />
        </Suspense>

        <div className="space-y-3">
          <Link
            href="/explorar"
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#1E40AF] px-4 py-3 text-base font-semibold text-white transition-colors hover:bg-[#1D4ED8]"
          >
            <Compass className="h-5 w-5" />
            <span>Ver catálogo de canchas</span>
          </Link>

          <Link
            href="/registro"
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 text-base font-semibold text-[#0F172A] transition-colors hover:bg-[#F8FAFC]"
          >
            <UserPlus className="h-5 w-5 text-[#10B981]" />
            <span>Crear cuenta de jugador</span>
          </Link>

          <a
            href={getCommercialWhatsAppUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#ECFDF5] px-4 py-2.5 text-sm font-semibold text-[#059669] transition-colors hover:bg-[#D1FAE5]"
          >
            <MessageCircle className="h-4 w-4" />
            <span>Afiliar mi complejo deportivo</span>
          </a>
        </div>
      </div>
    </div>
  );
}
