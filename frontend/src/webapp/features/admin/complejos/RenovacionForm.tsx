import { AlertCircle } from "lucide-react";
import Link from "next/link";
import type { FormEvent, Dispatch, SetStateAction } from "react";
import type { Plan } from "@/webapp/types/admin";
import { type DetailOperationTab, METODOS_PAGO_SAAS, formatPlanOptionLabel } from "./complejoHelpers";

interface RenovacionFormProps {
  handleRenovarSubmit: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  setActiveOperation: Dispatch<SetStateAction<DetailOperationTab>>;
  renovarGeneralError: string | null;
  isPlanesLoading: boolean;
  planesActivos: Plan[];
  selectedRenovarPlan: Plan | null;
  setRenovarPlanId: Dispatch<SetStateAction<string>>;
  setRenovarMontoTouched: Dispatch<SetStateAction<boolean>>;
  renovarFieldErrors: Record<string, string>;
  effectiveRenovarMonto: string;
  setRenovarMontoCobrado: Dispatch<SetStateAction<string>>;
  renovarMetodoPago: string;
  setRenovarMetodoPago: Dispatch<SetStateAction<string>>;
  renovarReferenciaPago: string;
  setRenovarReferenciaPago: Dispatch<SetStateAction<string>>;
  renovarReasonRequired: boolean;
  renovarObservaciones: string;
  setRenovarObservaciones: Dispatch<SetStateAction<string>>;
  renovando: boolean;
}

export function RenovacionForm({
  handleRenovarSubmit,
  setActiveOperation,
  renovarGeneralError,
  isPlanesLoading,
  planesActivos,
  selectedRenovarPlan,
  setRenovarPlanId,
  setRenovarMontoTouched,
  renovarFieldErrors,
  effectiveRenovarMonto,
  setRenovarMontoCobrado,
  renovarMetodoPago,
  setRenovarMetodoPago,
  renovarReferenciaPago,
  setRenovarReferenciaPago,
  renovarReasonRequired,
  renovarObservaciones,
  setRenovarObservaciones,
  renovando,
}: RenovacionFormProps) {
  return (
    <form
      onSubmit={handleRenovarSubmit}
      noValidate
      className="space-y-3.5 rounded-2xl border border-[#A7F3D0] bg-[#F8FAFC] p-4"
    >
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold text-[#0F172A]">
          Renovar o asignar plan SaaS
        </h3>
        <button
          type="button"
          onClick={() => setActiveOperation(null)}
          className="text-xs font-semibold text-[#64748B] hover:text-[#0F172A]"
        >
          Cerrar
        </button>
      </div>

      {renovarGeneralError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] p-3 text-xs font-medium text-[#DC2626]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{renovarGeneralError}</span>
        </div>
      )}

      {!isPlanesLoading && planesActivos.length === 0 ? (
        <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3 text-xs text-[#92400E]">
          <p className="font-semibold">
            No hay planes activos disponibles.
          </p>
          <Link
            href="/admin/planes"
            className="mt-2 inline-flex min-h-[40px] items-center gap-1 font-bold text-[#1E40AF] underline"
          >
            Ir a gestionar planes
          </Link>
        </div>
      ) : (
        <>
          <div>
            <label
              htmlFor="renovar-plan-id"
              className="mb-1 block text-xs font-semibold text-[#475569]"
            >
              Plan a renovar *
            </label>
            <select
              id="renovar-plan-id"
              value={selectedRenovarPlan?.id ?? ""}
              onChange={(e) => {
                setRenovarPlanId(e.target.value);
                setRenovarMontoTouched(false);
              }}
              className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
            >
              {planesActivos.map((plan) => (
                <option key={plan.id} value={plan.id}>
                  {formatPlanOptionLabel(plan)}
                </option>
              ))}
            </select>
            {renovarFieldErrors.plan_id && (
              <p className="mt-1 text-xs font-medium text-[#DC2626]">
                {renovarFieldErrors.plan_id}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="renovar-monto"
                className="mb-1 block text-xs font-semibold text-[#475569]"
              >
                Monto cobrado (S/)
              </label>
              <input
                id="renovar-monto"
                type="number"
                inputMode="decimal"
                step="0.01"
                min={0}
                value={effectiveRenovarMonto}
                onChange={(e) => {
                  setRenovarMontoTouched(true);
                  setRenovarMontoCobrado(e.target.value);
                }}
                className="tabular-mono min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
              />
              {renovarFieldErrors.monto_cobrado && (
                <p className="mt-1 text-xs font-medium text-[#DC2626]">
                  {renovarFieldErrors.monto_cobrado}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="renovar-metodo"
                className="mb-1 block text-xs font-semibold text-[#475569]"
              >
                Método de pago
              </label>
              <select
                id="renovar-metodo"
                value={renovarMetodoPago}
                onChange={(e) =>
                  setRenovarMetodoPago(e.target.value)
                }
                className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
              >
                {METODOS_PAGO_SAAS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              {renovarFieldErrors.metodo_pago_saas && (
                <p className="mt-1 text-xs font-medium text-[#DC2626]">
                  {renovarFieldErrors.metodo_pago_saas}
                </p>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="renovar-ref"
              className="mb-1 block text-xs font-semibold text-[#475569]"
            >
              Referencia de pago{" "}
              <span className="font-normal text-[#64748B]">
                (opc.)
              </span>
            </label>
            <input
              id="renovar-ref"
              type="text"
              maxLength={100}
              value={renovarReferenciaPago}
              onChange={(e) =>
                setRenovarReferenciaPago(e.target.value)
              }
              placeholder="N° operación / comprobante"
              className="min-h-[46px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
            />
            {renovarFieldErrors.referencia_pago && (
              <p className="mt-1 text-xs font-medium text-[#DC2626]">
                {renovarFieldErrors.referencia_pago}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="renovar-obs"
              className="mb-1 block text-xs font-semibold text-[#475569]"
            >
              Observaciones{" "}
              <span className="font-normal text-[#64748B]">
                {renovarReasonRequired ? "(indica el motivo del ajuste)" : "(opc.)"}
              </span>
            </label>
            <textarea
              id="renovar-obs"
              aria-required={renovarReasonRequired}
              rows={2}
              maxLength={2000}
              value={renovarObservaciones}
              onChange={(e) =>
                setRenovarObservaciones(e.target.value)
              }
              placeholder="Detalle comercial de la renovación"
              className="w-full rounded-xl border border-[#E2E8F0] bg-white p-3 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
            />
            {renovarFieldErrors.observaciones && (
              <p className="mt-1 text-xs font-medium text-[#DC2626]">
                {renovarFieldErrors.observaciones}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={renovando}
            className="min-h-[48px] w-full rounded-xl bg-[#10B981] px-4 text-sm font-semibold text-white hover:bg-[#059669] disabled:opacity-60"
          >
            {renovando
              ? "Registrando renovación..."
              : "Confirmar renovación"}
          </button>
        </>
      )}
    </form>
  );
}
