"use client";

import { CalendarCheck2, Compass, LogIn, QrCode } from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/webapp/features/auth/AuthContext";

export function MisReservasPlaceholderView() {
  const { isAuthenticated, user } = useAuth();

  return (
    <div className="space-y-5 lg:space-y-6">
      <header>
        <h1 className="text-[28px] font-bold tracking-tight text-[#0F172A] sm:text-3xl">
          Mis reservas
        </h1>
        <p className="mt-0.5 text-sm text-[#64748B]">
          Seguimiento de turnos, comprobantes y pases QR
        </p>
      </header>

      <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-8">
        <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#ECFDF5] text-[#059669]">
              {isAuthenticated ? (
                <QrCode className="h-6 w-6" />
              ) : (
                <CalendarCheck2 className="h-6 w-6" />
              )}
            </div>
            <div className="max-w-lg">
              <h2 className="text-lg font-bold text-[#0F172A]">
                {isAuthenticated && user
                  ? `Hola, ${user.nombre_completo}`
                  : "Tus próximas reservas y tickets QR aparecerán aquí"}
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[#475569]">
                {isAuthenticated
                  ? "La billetera de reservas activas, carga de comprobantes y reprogramación se activará junto con el explorador de canchas."
                  : "Inicia sesión como jugador para consultar tus turnos confirmados y mostrar tu código QR en puerta."}
              </p>
            </div>
          </div>

          <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row">
            {!isAuthenticated && (
              <Link
                href="/login?next=%2Fmis-reservas"
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#1E40AF] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8]"
              >
                <LogIn className="h-4 w-4" />
                <span>Iniciar sesión</span>
              </Link>
            )}
            <Link
              href="/explorar"
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2.5 text-sm font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
            >
              <Compass className="h-4 w-4 text-[#059669]" />
              <span>Explorar canchas</span>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
