import { Building2 } from "lucide-react";
import type { Plan } from "@/webapp/types/admin";
import type { Dispatch, SetStateAction } from "react";
import { METODOS_PAGO_SAAS, deriveSlugPreview, formatPlanOptionLabel } from "./complejoHelpers";

interface ComplejoAltaFieldsProps {
  createNombre: string;
  setCreateNombre: Dispatch<SetStateAction<string>>;
  createFieldErrors: Record<string, string>;
  createTelefonoContacto: string;
  setCreateTelefonoContacto: Dispatch<SetStateAction<string>>;
  createSlug: string;
  setCreateSlug: Dispatch<SetStateAction<string>>;
  createDepartamento: string;
  setCreateDepartamento: Dispatch<SetStateAction<string>>;
  createProvincia: string;
  setCreateProvincia: Dispatch<SetStateAction<string>>;
  createDistrito: string;
  setCreateDistrito: Dispatch<SetStateAction<string>>;
  createDescripcion: string;
  setCreateDescripcion: Dispatch<SetStateAction<string>>;
  isPlanesLoading: boolean;
  selectedCreatePlan: Plan | null;
  planesActivos: Plan[];
  setCreatePlanId: Dispatch<SetStateAction<string>>;
  setCreateMontoTouched: Dispatch<SetStateAction<boolean>>;
  effectiveCreateMonto: string;
  setCreateMontoCobrado: Dispatch<SetStateAction<string>>;
  createMetodoPago: string;
  setCreateMetodoPago: Dispatch<SetStateAction<string>>;
  createReferenciaPago: string;
  setCreateReferenciaPago: Dispatch<SetStateAction<string>>;
  createReasonRequired: boolean;
  createObservaciones: string;
  setCreateObservaciones: Dispatch<SetStateAction<string>>;
}

export function ComplejoAltaFields({
  createNombre,
  setCreateNombre,
  createFieldErrors,
  createTelefonoContacto,
  setCreateTelefonoContacto,
  createSlug,
  setCreateSlug,
  createDepartamento,
  setCreateDepartamento,
  createProvincia,
  setCreateProvincia,
  createDistrito,
  setCreateDistrito,
  createDescripcion,
  setCreateDescripcion,
  isPlanesLoading,
  selectedCreatePlan,
  planesActivos,
  setCreatePlanId,
  setCreateMontoTouched,
  effectiveCreateMonto,
  setCreateMontoCobrado,
  createMetodoPago,
  setCreateMetodoPago,
  createReferenciaPago,
  setCreateReferenciaPago,
  createReasonRequired,
  createObservaciones,
  setCreateObservaciones,
}: ComplejoAltaFieldsProps) {
  return (
    <section className="space-y-3.5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/70 p-4">
      <div className="flex items-center gap-2">
        <Building2 className="h-4 w-4 text-[#1E40AF]" />
        <h3 className="text-xs font-bold tracking-wider text-[#0F172A] uppercase">
          1. Complejo y Suscripción
        </h3>
      </div>

      <div>
        <label
          htmlFor="create-complejo-nombre"
          className="mb-1 block text-xs font-semibold text-[#475569]"
        >
          Nombre del complejo *
        </label>
        <input
          id="create-complejo-nombre"
          type="text"
          required
          maxLength={150}
          value={createNombre}
          onChange={(e) => setCreateNombre(e.target.value)}
          placeholder="Ej. Complejo El Golazo"
          className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
        />
        {createFieldErrors.nombre && (
          <p className="mt-1 text-xs font-medium text-[#DC2626]">
            {createFieldErrors.nombre}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label
            htmlFor="create-complejo-tel"
            className="mb-1 block text-xs font-semibold text-[#475569]"
          >
            Teléfono de contacto{" "}
            <span className="font-normal text-[#64748B]">(opc.)</span>
          </label>
          <input
            id="create-complejo-tel"
            type="tel"
            inputMode="tel"
            maxLength={20}
            value={createTelefonoContacto}
            onChange={(e) =>
              setCreateTelefonoContacto(e.target.value)
            }
            placeholder="Ej. 987 654 321"
            className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
          />
          {createFieldErrors.telefono_contacto && (
            <p className="mt-1 text-xs font-medium text-[#DC2626]">
              {createFieldErrors.telefono_contacto}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="create-complejo-slug"
            className="mb-1 block text-xs font-semibold text-[#475569]"
          >
            Slug URL{" "}
            <span className="font-normal text-[#64748B]">(opc.)</span>
          </label>
          <input
            id="create-complejo-slug"
            type="text"
            maxLength={120}
            value={createSlug}
            onChange={(e) =>
              setCreateSlug(
                e.target.value.toLowerCase().replace(/\s+/g, "-")
              )
            }
            placeholder={`Auto: ${deriveSlugPreview(createNombre)}`}
            className="tabular-mono min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
          />
          {createFieldErrors.slug && (
            <p className="mt-1 text-xs font-medium text-[#DC2626]">
              {createFieldErrors.slug}
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2.5">
        <div>
          <label
            htmlFor="create-complejo-dep"
            className="mb-1 block text-xs font-semibold text-[#475569]"
          >
            Depto.
          </label>
          <input
            id="create-complejo-dep"
            type="text"
            maxLength={60}
            value={createDepartamento}
            onChange={(e) => setCreateDepartamento(e.target.value)}
            className="min-h-[46px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
          />
          {createFieldErrors.departamento && (
            <p className="mt-1 text-xs font-medium text-[#DC2626]">
              {createFieldErrors.departamento}
            </p>
          )}
        </div>
        <div>
          <label
            htmlFor="create-complejo-prov"
            className="mb-1 block text-xs font-semibold text-[#475569]"
          >
            Provincia
          </label>
          <input
            id="create-complejo-prov"
            type="text"
            maxLength={60}
            value={createProvincia}
            onChange={(e) => setCreateProvincia(e.target.value)}
            className="min-h-[46px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
          />
          {createFieldErrors.provincia && (
            <p className="mt-1 text-xs font-medium text-[#DC2626]">
              {createFieldErrors.provincia}
            </p>
          )}
        </div>
        <div>
          <label
            htmlFor="create-complejo-dist"
            className="mb-1 block text-xs font-semibold text-[#475569]"
          >
            Distrito
          </label>
          <input
            id="create-complejo-dist"
            type="text"
            maxLength={80}
            value={createDistrito}
            onChange={(e) => setCreateDistrito(e.target.value)}
            className="min-h-[46px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
          />
          {createFieldErrors.distrito && (
            <p className="mt-1 text-xs font-medium text-[#DC2626]">
              {createFieldErrors.distrito}
            </p>
          )}
        </div>
      </div>

      <div>
        <label
          htmlFor="create-complejo-desc"
          className="mb-1 block text-xs font-semibold text-[#475569]"
        >
          Descripción breve{" "}
          <span className="font-normal text-[#64748B]">(opc.)</span>
        </label>
        <input
          id="create-complejo-desc"
          type="text"
          maxLength={1000}
          value={createDescripcion}
          onChange={(e) => setCreateDescripcion(e.target.value)}
          placeholder="Ej. 3 canchas sintéticas FIFA con iluminación LED"
          className="min-h-[46px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
        />
        {createFieldErrors.descripcion && (
          <p className="mt-1 text-xs font-medium text-[#DC2626]">
            {createFieldErrors.descripcion}
          </p>
        )}
      </div>

      <div>
        <label
          htmlFor="create-complejo-plan"
          className="mb-1 block text-xs font-semibold text-[#475569]"
        >
          Plan activo inicial *
        </label>
        {isPlanesLoading ? (
          <div className="h-12 w-full animate-pulse rounded-xl bg-slate-200/70" />
        ) : (
          <select
            id="create-complejo-plan"
            value={selectedCreatePlan?.id ?? ""}
            disabled={planesActivos.length === 0}
            onChange={(e) => {
              setCreatePlanId(e.target.value);
              setCreateMontoTouched(false);
            }}
            className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none disabled:bg-slate-100 disabled:text-[#64748B]"
          >
            {planesActivos.map((plan) => (
              <option key={plan.id} value={plan.id}>
                {formatPlanOptionLabel(plan)}
              </option>
            ))}
          </select>
        )}
        {createFieldErrors.plan_id && (
          <p className="mt-1 text-xs font-medium text-[#DC2626]">
            {createFieldErrors.plan_id}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label
            htmlFor="create-complejo-monto"
            className="mb-1 block text-xs font-semibold text-[#475569]"
          >
            Monto cobrado (S/)
          </label>
          <input
            id="create-complejo-monto"
            type="number"
            inputMode="decimal"
            step="0.01"
            min={0}
            value={effectiveCreateMonto}
            onChange={(e) => {
              setCreateMontoTouched(true);
              setCreateMontoCobrado(e.target.value);
            }}
            className="tabular-mono min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
          />
          {createFieldErrors.monto_cobrado && (
            <p className="mt-1 text-xs font-medium text-[#DC2626]">
              {createFieldErrors.monto_cobrado}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="create-complejo-metodo"
            className="mb-1 block text-xs font-semibold text-[#475569]"
          >
            Método de pago SaaS
          </label>
          <select
            id="create-complejo-metodo"
            value={createMetodoPago}
            onChange={(e) => setCreateMetodoPago(e.target.value)}
            className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
          >
            {METODOS_PAGO_SAAS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          {createFieldErrors.metodo_pago_saas && (
            <p className="mt-1 text-xs font-medium text-[#DC2626]">
              {createFieldErrors.metodo_pago_saas}
            </p>
          )}
        </div>
      </div>

      <div>
        <label
          htmlFor="create-complejo-ref"
          className="mb-1 block text-xs font-semibold text-[#475569]"
        >
          Referencia de pago{" "}
          <span className="font-normal text-[#64748B]">(opc.)</span>
        </label>
        <input
          id="create-complejo-ref"
          type="text"
          maxLength={100}
          value={createReferenciaPago}
          onChange={(e) => setCreateReferenciaPago(e.target.value)}
          placeholder="Ej. Op. Yape 0842193"
          className="min-h-[46px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
        />
        {createFieldErrors.referencia_pago && (
          <p className="mt-1 text-xs font-medium text-[#DC2626]">
            {createFieldErrors.referencia_pago}
          </p>
        )}
      </div>

      <div>
        <label
          htmlFor="create-complejo-obs"
          className="mb-1 block text-xs font-semibold text-[#475569]"
        >
          Observaciones{" "}
          <span className="font-normal text-[#64748B]">
            {createReasonRequired ? "(indica el motivo del ajuste)" : "(opc.)"}
          </span>
        </label>
        <textarea
          id="create-complejo-obs"
          aria-required={createReasonRequired}
          rows={2}
          maxLength={2000}
          value={createObservaciones}
          onChange={(e) => setCreateObservaciones(e.target.value)}
          placeholder="Notas internas de afiliación o acuerdo comercial"
          className="w-full rounded-xl border border-[#E2E8F0] bg-white p-3 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
        />
        {createFieldErrors.observaciones && (
          <p className="mt-1 text-xs font-medium text-[#DC2626]">
            {createFieldErrors.observaciones}
          </p>
        )}
      </div>
    </section>
  );
}
