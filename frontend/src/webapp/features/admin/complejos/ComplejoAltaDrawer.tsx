import type { useComplejoAlta } from "./useComplejoAlta";
import { AlertCircle, ArrowRight, X } from "lucide-react";
import Link from "next/link";
import type { FormEvent, RefObject } from "react";
import type { Plan } from "@/webapp/types/admin";
import { ApiClientError } from "@/webapp/types/api";
import { CuentaDuenoFields } from "./CuentaDuenoFields";
import { ComplejoAltaFields } from "./ComplejoAltaFields";

interface ComplejoAltaDrawerProps {
  duenoFields: ReturnType<typeof useComplejoAlta>["duenoFields"];
  complejoFields: ReturnType<typeof useComplejoAlta>["complejoFields"];
  closeCreateDrawer: () => void;
  creating: boolean;
  createFormScrollRef: RefObject<HTMLFormElement | null>;
  handleCreateSubmit: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  createGeneralError: string | null;
  planesError: ApiClientError | null;
  revalidatePlanes: () => Promise<void>;
  isPlanesLoading: boolean;
  planesActivos: Plan[];
}

export function ComplejoAltaDrawer({
  duenoFields,
  complejoFields,
  closeCreateDrawer,
  creating,
  createFormScrollRef,
  handleCreateSubmit,
  createGeneralError,
  planesError,
  revalidatePlanes,
  isPlanesLoading,
  planesActivos,
}: ComplejoAltaDrawerProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-create-complejo-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 backdrop-blur-[1px] lg:items-stretch lg:justify-end"
    >
      <div
        className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl lg:h-full lg:max-h-none lg:max-w-lg lg:rounded-t-none lg:rounded-l-2xl"
        style={{
          paddingBottom: "env(safe-area-inset-bottom, 0px)",
        }}
      >
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
          <div>
            <h2
              id="drawer-create-complejo-title"
              className="text-lg font-bold text-[#0F172A]"
            >
              Nuevo complejo
            </h2>
            <p className="text-xs text-[#64748B]">
              Alta atómica de complejo, suscripción y cuenta del dueño
            </p>
          </div>
          <button
            type="button"
            onClick={closeCreateDrawer}
            disabled={creating}
            aria-label="Cerrar alta de complejo"
            className="flex h-11 w-11 items-center justify-center rounded-full text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A] disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          ref={createFormScrollRef}
          onSubmit={handleCreateSubmit}
          noValidate
          className="flex-1 space-y-5 overflow-y-auto px-5 py-5"
        >
          {createGeneralError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] p-3 text-xs font-medium text-[#DC2626]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{createGeneralError}</span>
            </div>
          )}

          {planesError && (
            <div
              role="alert"
              className="flex items-center justify-between gap-2 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] p-3 text-xs text-[#DC2626]"
            >
              <span>No se pudieron cargar los planes activos.</span>
              <button
                type="button"
                onClick={() => {
                  void revalidatePlanes();
                }}
                className="min-h-[36px] rounded-lg bg-white px-2.5 py-1 font-semibold text-[#0F172A] ring-1 ring-[#FECDD3]"
              >
                Reintentar
              </button>
            </div>
          )}

          {!isPlanesLoading && !planesError && planesActivos.length === 0 && (
            <div className="rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] p-4 text-xs text-[#92400E]">
              <p className="font-bold text-[#0F172A]">
                No hay planes activos en el catálogo
              </p>
              <p className="mt-1 leading-relaxed">
                Crea o activa al menos un plan SaaS antes de registrar un
                nuevo complejo deportivo.
              </p>
              <Link
                href="/admin/planes?nuevo=1"
                className="mt-3 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#1E40AF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
              >
                <span>Ir a Planes</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}

          {/* SECCIÓN 1: COMPLEJO Y SUSCRIPCIÓN */}
          <ComplejoAltaFields {...complejoFields} isPlanesLoading={isPlanesLoading} planesActivos={planesActivos} />

          {/* SECCIÓN 2: CUENTA DEL DUEÑO */}
          <CuentaDuenoFields {...duenoFields} />

          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={closeCreateDrawer}
              disabled={creating}
              className="min-h-[48px] flex-1 rounded-xl border border-[#E2E8F0] bg-white px-4 text-sm font-semibold text-[#475569] hover:bg-[#F8FAFC] disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={creating || planesActivos.length === 0}
              className="min-h-[48px] flex-1 rounded-xl bg-[#10B981] px-4 text-sm font-semibold text-white hover:bg-[#059669] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {creating ? "Registrando..." : "Crear complejo"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
