import type { PlanUnidadDuracion } from "@/webapp/types/admin";

export type FilterTab = "activos" | "archivados" | "todos";

export function formatPlanDuration(
  cantidad: number,
  unidad: PlanUnidadDuracion
): string {
  if (unidad === "MESES") {
    return cantidad === 1 ? "Duración: 1 mes" : `Duración: ${cantidad} meses`;
  }
  return cantidad === 1 ? "Duración: 1 día" : `Duración: ${cantidad} días`;
}

export function deriveCodePreview(nombre: string): string {
  const normalized = nombre
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
  return normalized || "PLAN_PRO";
}

export function validatePlanName(name: string): string | undefined {
  if (name.length < 2 || name.length > 100) {
    return "Ingresa un nombre entre 2 y 100 caracteres.";
  }
}

export function validatePlanPrice(price: number): string | undefined {
  if (!Number.isFinite(price) || price < 0) {
    return "Ingresa un monto válido mayor o igual a 0.00.";
  }
}
