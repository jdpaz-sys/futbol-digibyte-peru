import type { ComplejoItem, EstadoSuscripcion, Plan } from "@/webapp/types/admin";
import { ApiClientError } from "@/webapp/types/api";
import { formatSoles, toCentimos } from "@/webapp/lib/peruFormat";

export type EstadoFilter = "TODOS" | EstadoSuscripcion;
export type DetailOperationTab = "renovar" | "estado" | null;

export interface EphemeralCreatedCredentials {
  complejoNombre: string;
  slug: string;
  duenoNombre: string;
  email: string;
  password: string;
}

export const PAGE_LIMIT = 20;

export const METODOS_PAGO_SAAS = [
  { value: "", label: "Sin especificar" },
  { value: "YAPE", label: "Yape" },
  { value: "PLIN", label: "Plin" },
  { value: "TRANSFERENCIA", label: "Transferencia bancaria" },
  { value: "EFECTIVO", label: "Efectivo" },
  { value: "TARJETA", label: "Tarjeta" },
  { value: "CORTESIA", label: "Cortesía / Prueba" },
] as const;

export const FILTER_CHIPS: readonly { id: EstadoFilter; label: string }[] = [
  { id: "TODOS", label: "Todos" },
  { id: "ACTIVA", label: "Activa" },
  { id: "PRUEBA", label: "Prueba" },
  { id: "VENCIDA", label: "Vencida" },
  { id: "SUSPENDIDA", label: "Suspendida" },
];

export const ESTADOS_SUSCRIPCION_OPTIONS: readonly {
  value: EstadoSuscripcion;
  label: string;
}[] = [
  { value: "ACTIVA", label: "Activa" },
  { value: "PRUEBA", label: "Prueba" },
  { value: "VENCIDA", label: "Vencida" },
  { value: "SUSPENDIDA", label: "Suspendida" },
];

export const EMAIL_SIMPLE_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@.]+$/;
export const SLUG_FORMAT_REGEX = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function requiresPriceReason(amount: string, plan: Plan | null): boolean {
  return (
    plan !== null &&
    amount.trim() !== "" &&
    Number.isFinite(Number(amount)) &&
    toCentimos(Number(amount)) !== toCentimos(plan.precio)
  );
}

export function defaultSubscriptionAmount(plan: Plan | null): string {
  return !plan || plan.periodicidad === "PRUEBA" ? "0.00" : plan.precio.toFixed(2);
}

export function validateSubscriptionAmount(
  fieldErrors: Record<string, string>,
  amount: string,
  reasonRequired: boolean,
  reason: string
): number {
  const parsed = Number(amount);
  if (
    amount.trim() === "" ||
    !Number.isFinite(parsed) ||
    parsed < 0 ||
    parsed > 99999999.99
  ) {
    fieldErrors.monto_cobrado = "Ingresa un monto válido mayor o igual a 0.00.";
  } else if (reasonRequired && !reason.trim()) {
    fieldErrors.observaciones = "Indica el motivo por el que el monto difiere del precio del plan.";
  }
  return parsed;
}

export function subscriptionFieldErrors(error: ApiClientError): Record<string, string> {
  const fields = { ...error.details };
  if (error.status === 400 && !fields.observaciones && fields.motivo) {
    fields.observaciones = fields.motivo;
  }
  return fields;
}

export function isPastDate(iso: string | null | undefined): boolean {
  if (!iso) {
    return false;
  }
  const ts = new Date(iso).getTime();
  return Number.isFinite(ts) && ts < Date.now();
}

export function isExpiringWithin7Days(complejo: ComplejoItem): boolean {
  if (
    complejo.estado_suscripcion !== "ACTIVA" &&
    complejo.estado_suscripcion !== "PRUEBA"
  ) {
    return false;
  }
  if (!complejo.suscripcion_vence_at) {
    return false;
  }
  const ts = new Date(complejo.suscripcion_vence_at).getTime();
  if (!Number.isFinite(ts)) {
    return false;
  }
  const now = Date.now();
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  return ts >= now && ts <= now + sevenDaysMs;
}

export function getExpirationPrefix(
  estado: EstadoSuscripcion,
  venceAt: string | null
): string {
  if (!venceAt) {
    return "Vigencia:";
  }
  if (estado === "VENCIDA" || isPastDate(venceAt)) {
    return "Venció:";
  }
  return "Vence:";
}

export function deriveSlugPreview(nombre: string): string {
  const normalized = nombre
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120)
    .replace(/-+$/g, "");
  return normalized || "complejo-el-golazo";
}

export function validatePhoneClient(raw: string): boolean {
  const trimmed = raw.trim();
  if (trimmed.length < 7 || trimmed.length > 20) {
    return false;
  }
  let digits = 0;
  for (let i = 0; i < trimmed.length; i += 1) {
    const ch = trimmed[i];
    if (ch >= "0" && ch <= "9") {
      digits += 1;
    } else if (ch === "+" && i === 0) {
      continue;
    } else if (ch === " " || ch === "-") {
      continue;
    } else {
      return false;
    }
  }
  return digits >= 7 && digits <= 15;
}

export function generateSecurePassword(): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const symbols = "#!@*";
  const all = upper + lower + digits + symbols;

  const bytes = new Uint32Array(12);
  if (typeof window !== "undefined" && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 100000);
    }
  }

  const chars = [
    upper[bytes[0] % upper.length],
    lower[bytes[1] % lower.length],
    digits[bytes[2] % digits.length],
    symbols[bytes[3] % symbols.length],
  ];

  for (let i = 4; i < 12; i += 1) {
    chars.push(all[bytes[i] % all.length]);
  }

  return chars.join("");
}

export function formatPlanOptionLabel(plan: Plan): string {
  const unidadLabel =
    plan.unidad_duracion === "MESES"
      ? plan.cantidad_duracion === 1
        ? "1 mes"
        : `${plan.cantidad_duracion} meses`
      : plan.cantidad_duracion === 1
        ? "1 día"
        : `${plan.cantidad_duracion} días`;
  return `${plan.nombre} (${plan.periodicidad}) — ${formatSoles(plan.precio, 0)} · ${unidadLabel}`;
}
