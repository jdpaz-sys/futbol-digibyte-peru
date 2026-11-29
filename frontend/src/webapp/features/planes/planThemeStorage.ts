import type { PlanPeriodicidad } from "@/webapp/types/admin";

export type PlanPastelThemeId =
  | "blanco_nube"
  | "azul_cielo"
  | "menta_suave"
  | "azul_hielo"
  | "turquesa_claro"
  | "arena_crema"
  | "durazno_suave"
  | "rosa_palido"
  | "lima_pastel";

export interface PlanPastelTheme {
  id: PlanPastelThemeId;
  name: string;
  bg: string;
  border: string;
  swatch: string;
  textPrimary: "#0F172A";
  textSecondary: "#334155";
}

export const PLAN_PASTEL_THEMES: readonly PlanPastelTheme[] = [
  {
    id: "blanco_nube",
    name: "Blanco Nube",
    bg: "#FFFFFF",
    border: "#E2E8F0",
    swatch: "#F8FAFC",
    textPrimary: "#0F172A",
    textSecondary: "#334155",
  },
  {
    id: "azul_cielo",
    name: "Azul Cielo",
    bg: "#F0F9FF",
    border: "#BAE6FD",
    swatch: "#BAE6FD",
    textPrimary: "#0F172A",
    textSecondary: "#334155",
  },
  {
    id: "menta_suave",
    name: "Menta Suave",
    bg: "#ECFDF5",
    border: "#A7F3D0",
    swatch: "#A7F3D0",
    textPrimary: "#0F172A",
    textSecondary: "#334155",
  },
  {
    id: "azul_hielo",
    name: "Azul Hielo",
    bg: "#EFF6FF",
    border: "#BFDBFE",
    swatch: "#BFDBFE",
    textPrimary: "#0F172A",
    textSecondary: "#334155",
  },
  {
    id: "turquesa_claro",
    name: "Turquesa Claro",
    bg: "#F0FDFA",
    border: "#99F6E4",
    swatch: "#99F6E4",
    textPrimary: "#0F172A",
    textSecondary: "#334155",
  },
  {
    id: "arena_crema",
    name: "Arena Crema",
    bg: "#FFFBEB",
    border: "#FDE68A",
    swatch: "#FDE68A",
    textPrimary: "#0F172A",
    textSecondary: "#334155",
  },
  {
    id: "durazno_suave",
    name: "Durazno Suave",
    bg: "#FFF7ED",
    border: "#FED7AA",
    swatch: "#FED7AA",
    textPrimary: "#0F172A",
    textSecondary: "#334155",
  },
  {
    id: "rosa_palido",
    name: "Rosa Pálido",
    bg: "#FFF1F2",
    border: "#FECDD3",
    swatch: "#FECDD3",
    textPrimary: "#0F172A",
    textSecondary: "#334155",
  },
  {
    id: "lima_pastel",
    name: "Lima Pastel",
    bg: "#F7FEE7",
    border: "#D9F99D",
    swatch: "#D9F99D",
    textPrimary: "#0F172A",
    textSecondary: "#334155",
  },
] as const;

const THEME_BY_ID = new Map<PlanPastelThemeId, PlanPastelTheme>(
  PLAN_PASTEL_THEMES.map((theme) => [theme.id, theme])
);

const STORAGE_KEY = "fdp_admin_plan_themes_v1";
const EMPTY_THEMES: Record<string, PlanPastelThemeId> = {};

let cachedThemesSnapshot: Record<string, PlanPastelThemeId> | null = null;
const themeListeners = new Set<() => void>();

function notifyThemeListeners(): void {
  for (const listener of themeListeners) {
    listener();
  }
}

export function getDefaultThemeIdForPeriodicidad(
  periodicidad: PlanPeriodicidad
): PlanPastelThemeId {
  switch (periodicidad) {
    case "PRUEBA":
      return "azul_hielo";
    case "MENSUAL":
      return "menta_suave";
    case "ANUAL":
      return "azul_cielo";
  }
}

export function getThemeById(id: PlanPastelThemeId): PlanPastelTheme {
  return THEME_BY_ID.get(id) ?? PLAN_PASTEL_THEMES[0];
}

export function getServerPlanThemesSnapshot(): Record<
  string,
  PlanPastelThemeId
> {
  return EMPTY_THEMES;
}

export function readStoredPlanThemes(): Record<string, PlanPastelThemeId> {
  if (typeof window === "undefined") {
    return EMPTY_THEMES;
  }
  if (cachedThemesSnapshot !== null) {
    return cachedThemesSnapshot;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      cachedThemesSnapshot = EMPTY_THEMES;
      return cachedThemesSnapshot;
    }
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") {
      cachedThemesSnapshot = EMPTY_THEMES;
      return cachedThemesSnapshot;
    }
    const sanitized: Record<string, PlanPastelThemeId> = {};
    for (const [planId, value] of Object.entries(parsed)) {
      if (
        typeof value === "string" &&
        THEME_BY_ID.has(value as PlanPastelThemeId)
      ) {
        sanitized[planId] = value as PlanPastelThemeId;
      }
    }
    cachedThemesSnapshot = sanitized;
    return cachedThemesSnapshot;
  } catch {
    cachedThemesSnapshot = EMPTY_THEMES;
    return cachedThemesSnapshot;
  }
}

export function subscribePlanThemes(listener: () => void): () => void {
  themeListeners.add(listener);
  return () => {
    themeListeners.delete(listener);
  };
}

export function savePlanTheme(
  planId: string,
  themeId: PlanPastelThemeId
): Record<string, PlanPastelThemeId> {
  const current = readStoredPlanThemes();
  const next: Record<string, PlanPastelThemeId> = {
    ...current,
    [planId]: themeId,
  };
  cachedThemesSnapshot = next;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignorado si localStorage está restringido
    }
  }
  notifyThemeListeners();
  return next;
}

export function resolvePlanTheme(
  planId: string,
  periodicidad: PlanPeriodicidad,
  overrides: Record<string, PlanPastelThemeId>
): PlanPastelTheme {
  const chosenId =
    overrides[planId] ?? getDefaultThemeIdForPeriodicidad(periodicidad);
  return getThemeById(chosenId);
}
