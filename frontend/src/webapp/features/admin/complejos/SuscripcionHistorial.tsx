import { useMemo } from "react";
import { History } from "lucide-react";
import type { SuscripcionHistorialItem } from "@/webapp/types/admin";
import { formatSoles, formatDateLima, formatDateTimeLima } from "@/webapp/lib/peruFormat";
import { EstadoSuscripcionBadge, PeriodicidadTag } from "./ComplejoIndicadores";

interface SuscripcionHistorialProps {
  historial: SuscripcionHistorialItem[] | undefined;
}

export function SuscripcionHistorial({
  historial,
}: SuscripcionHistorialProps) {
  const sortedHistorial = useMemo<SuscripcionHistorialItem[]>(() => {
    if (!historial) {
      return [];
    }
    return [...historial].sort((a, b) => {
      const tsB = new Date(b.created_at || b.inicio_at).getTime();
      const tsA = new Date(a.created_at || a.inicio_at).getTime();
      return (Number.isFinite(tsB) ? tsB : 0) - (Number.isFinite(tsA) ? tsA : 0);
    });
  }, [historial]);

  return (
    <section className="space-y-3 pt-1">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-[#475569]" />
          <h3 className="text-sm font-bold text-[#0F172A]">
            Historial de suscripciones
          </h3>
        </div>
        <span className="tabular-mono rounded-full bg-[#F8FAFC] px-2.5 py-0.5 text-xs font-semibold text-[#475569] ring-1 ring-[#E2E8F0]">
          {sortedHistorial.length}
        </span>
      </div>

      {sortedHistorial.length === 0 ? (
        <p className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-center text-xs text-[#64748B]">
          Sin movimientos registrados en el historial.
        </p>
      ) : (
        <ol className="relative ml-2 space-y-3.5 border-l-2 border-[#E2E8F0] pl-4">
          {sortedHistorial.map((evento, idx) => (
            <li
              key={evento.id}
              className="relative rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-3.5"
            >
              <span
                aria-hidden="true"
                className={`absolute top-4 -left-[23px] h-3 w-3 rounded-full border-2 border-white ${
                  idx === 0 ? "bg-[#1E40AF]" : "bg-[#64748B]"
                }`}
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-sm font-bold text-[#0F172A]">
                    {evento.plan_nombre}
                  </span>
                  <PeriodicidadTag
                    periodicidad={evento.periodicidad}
                  />
                </div>

                <div className="flex items-center gap-2">
                  <span className="tabular-mono text-sm font-bold text-[#0F172A]">
                    {formatSoles(evento.monto_cobrado, 0)}
                  </span>
                  <EstadoSuscripcionBadge
                    estado={evento.estado}
                  />
                </div>
              </div>

              <p className="tabular-mono mt-2 text-xs font-medium text-[#334155]">
                {formatDateLima(evento.inicio_at)} →{" "}
                {formatDateLima(evento.fin_at)}
              </p>

              {(evento.metodo_pago_saas ||
                evento.referencia_pago) && (
                <p className="mt-1 text-xs text-[#475569]">
                  {evento.metodo_pago_saas && (
                    <span className="font-semibold">
                      {evento.metodo_pago_saas}
                    </span>
                  )}
                  {evento.metodo_pago_saas &&
                    evento.referencia_pago &&
                    " · "}
                  {evento.referencia_pago && (
                    <span className="tabular-mono">
                      Ref: {evento.referencia_pago}
                    </span>
                  )}
                </p>
              )}

              {evento.observaciones && (
                <p className="mt-1.5 rounded-lg bg-white px-2.5 py-1.5 text-xs leading-relaxed text-[#475569] ring-1 ring-[#E2E8F0]">
                  {evento.observaciones}
                </p>
              )}

              <p className="mt-2 text-[11px] text-[#64748B]">
                Registrado{" "}
                <span className="tabular-mono">
                  {formatDateTimeLima(evento.created_at)}
                </span>
                {evento.registrado_por_nombre
                  ? ` por ${evento.registrado_por_nombre}`
                  : ""}
              </p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
