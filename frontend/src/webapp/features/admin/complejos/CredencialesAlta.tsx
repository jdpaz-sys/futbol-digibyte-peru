import { Check, Copy, X } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";
import type { EphemeralCreatedCredentials } from "./complejoHelpers";

interface CredencialesAltaProps {
  createdCredentials: EphemeralCreatedCredentials | null;
  setCreatedCredentials: Dispatch<SetStateAction<EphemeralCreatedCredentials | null>>;
  handleCopyCredentials: () => Promise<void>;
  credentialsCopied: boolean;
}

export function CredencialesAlta({
  createdCredentials,
  setCreatedCredentials,
  handleCopyCredentials,
  credentialsCopied,
}: CredencialesAltaProps) {
  return (
    <>
      {/* Confirmación efímera en memoria tras alta 201 para compartir credenciales por WhatsApp */}
      {createdCredentials && (
        <section
          aria-label="Credenciales iniciales del dueño recién creado"
          className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] p-4 shadow-2xs sm:p-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#10B981] text-white">
                <Check className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-[#0F172A] sm:text-base">
                  Complejo &ldquo;{createdCredentials.complejoNombre}&rdquo; dado
                  de alta
                </h2>
                <p className="mt-0.5 text-xs text-[#065F46]">
                  Copia las credenciales del dueño ahora. Por seguridad solo se
                  muestran en este aviso temporal.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setCreatedCredentials(null)}
              aria-label="Cerrar aviso de credenciales"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#065F46] hover:bg-white/60"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3.5 grid grid-cols-1 gap-2 rounded-xl border border-[#A7F3D0] bg-white p-3 text-xs sm:grid-cols-3">
            <div>
              <span className="block text-[11px] font-medium text-[#64748B]">
                Dueño
              </span>
              <span className="font-semibold text-[#0F172A]">
                {createdCredentials.duenoNombre}
              </span>
            </div>
            <div>
              <span className="block text-[11px] font-medium text-[#64748B]">
                Correo de acceso
              </span>
              <span className="tabular-mono font-semibold text-[#0F172A]">
                {createdCredentials.email}
              </span>
            </div>
            <div>
              <span className="block text-[11px] font-medium text-[#64748B]">
                Clave inicial
              </span>
              <span className="tabular-mono font-bold text-[#1E40AF]">
                {createdCredentials.password}
              </span>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                void handleCopyCredentials();
              }}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#10B981] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#059669]"
            >
              {credentialsCopied ? (
                <>
                  <Check className="h-4 w-4" />
                  <span>¡Credenciales copiadas para WhatsApp!</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  <span>Copiar credenciales para WhatsApp</span>
                </>
              )}
            </button>
            <span className="tabular-mono text-xs text-[#065F46]">
              /{createdCredentials.slug}
            </span>
          </div>
        </section>
      )}
    </>
  );
}
