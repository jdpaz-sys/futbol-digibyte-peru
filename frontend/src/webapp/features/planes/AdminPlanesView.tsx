"use client";

import {
  AlertCircle,
  Archive,
  Building2,
  CalendarRange,
  Check,
  ChevronRight,
  FlaskConical,
  Palette,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  X,
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  type FormEvent,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  ADMIN_CACHE_KEYS,
  createAdminPlan,
  listAdminPlanes,
  updateAdminPlan,
} from "@/webapp/api/admin";
import { useSwrResource } from "@/webapp/api/useSwrResource";
import {
  getDefaultThemeIdForPeriodicidad,
  getServerPlanThemesSnapshot,
  getThemeById,
  PLAN_PASTEL_THEMES,
  type PlanPastelThemeId,
  readStoredPlanThemes,
  resolvePlanTheme,
  savePlanTheme,
  subscribePlanThemes,
} from "@/webapp/features/planes/planThemeStorage";
import { ApiClientError, isAbortError } from "@/webapp/types/api";
import type {
  Plan,
  PlanPeriodicidad,
  PlanUnidadDuracion,
  UpdatePlanRequest,
} from "@/webapp/types/admin";

type FilterTab = "activos" | "archivados" | "todos";

function formatPlanPrice(precio: number): string {
  return `S/ ${precio.toLocaleString("es-PE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatPlanDuration(
  cantidad: number,
  unidad: PlanUnidadDuracion
): string {
  if (unidad === "MESES") {
    return cantidad === 1 ? "Duración: 1 mes" : `Duración: ${cantidad} meses`;
  }
  return cantidad === 1 ? "Duración: 1 día" : `Duración: ${cantidad} días`;
}

function deriveCodePreview(nombre: string): string {
  const normalized = nombre
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
  return normalized || "PLAN_PRO";
}

function PeriodicidadBadge({
  periodicidad,
}: {
  periodicidad: PlanPeriodicidad;
}) {
  if (periodicidad === "PRUEBA") {
    return (
      <span className="inline-flex items-center rounded-full bg-[#DBEAFE] px-2.5 py-1 text-[11px] font-bold tracking-wide text-[#1E40AF]">
        PRUEBA
      </span>
    );
  }
  if (periodicidad === "MENSUAL") {
    return (
      <span className="inline-flex items-center rounded-full bg-[#D1FAE5] px-2.5 py-1 text-[11px] font-bold tracking-wide text-[#065F46]">
        MENSUAL
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-[#1E40AF] px-2.5 py-1 text-[11px] font-bold tracking-wide text-white">
      ANUAL
    </span>
  );
}

function PeriodicidadIcon({
  periodicidad,
}: {
  periodicidad: PlanPeriodicidad;
}) {
  if (periodicidad === "PRUEBA") {
    return (
      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-900/6 bg-white/85 text-[#1E40AF] shadow-2xs">
        <FlaskConical className="h-6 w-6" />
      </div>
    );
  }
  if (periodicidad === "MENSUAL") {
    return (
      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-900/6 bg-white/85 text-[#059669] shadow-2xs">
        <CalendarRange className="h-6 w-6" />
      </div>
    );
  }
  return (
    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-900/6 bg-white/85 text-[#1E40AF] shadow-2xs">
      <Building2 className="h-6 w-6" />
    </div>
  );
}

function PastelSwatchesField({
  value,
  onChange,
}: {
  value: PlanPastelThemeId;
  onChange: (next: PlanPastelThemeId) => void;
}) {
  const selectedTheme = getThemeById(value);

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-semibold text-[#475569]">
          Color pastel de tarjeta
        </span>
        <span className="text-xs font-medium text-[#334155]">
          {selectedTheme.name}
        </span>
      </div>
      <div className="grid grid-cols-9 gap-2">
        {PLAN_PASTEL_THEMES.map((theme) => {
          const selected = theme.id === value;
          return (
            <button
              key={theme.id}
              type="button"
              onClick={() => onChange(theme.id)}
              title={theme.name}
              aria-label={`Color ${theme.name}`}
              aria-pressed={selected}
              className={`flex h-9 w-9 items-center justify-center rounded-full border-2 transition-transform active:scale-95 ${
                selected ? "scale-105 ring-2 ring-[#1E40AF] ring-offset-1" : ""
              }`}
              style={{
                backgroundColor: theme.bg,
                borderColor: selected ? "#1E40AF" : theme.border,
              }}
            >
              {selected && <Check className="h-4 w-4 text-[#0F172A]" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function PlanesSkeleton() {
  return (
    <div
      className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
      aria-busy="true"
    >
      {[0, 1, 2].map((idx) => (
        <div
          key={idx}
          className="h-[196px] animate-pulse rounded-2xl border border-[#E2E8F0] bg-white p-5"
        >
          <div className="flex items-center justify-between">
            <div className="h-6 w-20 rounded-full bg-slate-200/80" />
            <div className="h-8 w-24 rounded-lg bg-slate-100" />
          </div>
          <div className="mt-4 flex items-center justify-between">
            <div className="space-y-2.5">
              <div className="h-5 w-36 rounded bg-slate-200/80" />
              <div className="h-7 w-28 rounded bg-slate-200/90" />
              <div className="h-4 w-32 rounded bg-slate-100" />
            </div>
            <div className="h-14 w-14 rounded-2xl bg-slate-100" />
          </div>
        </div>
      ))}
    </div>
  );
}

function NewPlanQueryTrigger({ onOpenCreate }: { onOpenCreate: () => void }) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const nuevoParam = searchParams.get("nuevo");

  useEffect(() => {
    if (nuevoParam === "1") {
      onOpenCreate();
      router.replace("/admin/planes", { scroll: false });
    }
  }, [nuevoParam, onOpenCreate, router]);

  return null;
}

export function AdminPlanesView() {
  const fetchAllPlanes = useCallback(
    (signal: AbortSignal) => listAdminPlanes(undefined, signal),
    []
  );

  const {
    data: planes,
    error,
    isLoading,
    isValidating,
    revalidate,
  } = useSwrResource(ADMIN_CACHE_KEYS.planesAll, fetchAllPlanes);

  const [activeTab, setActiveTab] = useState<FilterTab>("activos");
  const themeOverrides = useSyncExternalStore(
    subscribePlanThemes,
    readStoredPlanThemes,
    getServerPlanThemesSnapshot
  );
  const [openColorPlanId, setOpenColorPlanId] = useState<string | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);

  // Estado modal Crear Plan
  const [createOpen, setCreateOpen] = useState(false);
  const [createNombre, setCreateNombre] = useState("");
  const [createCodigo, setCreateCodigo] = useState("");
  const [createPeriodicidad, setCreatePeriodicidad] =
    useState<PlanPeriodicidad>("MENSUAL");
  const [createUnidad, setCreateUnidad] = useState<PlanUnidadDuracion>("DIAS");
  const [createCantidad, setCreateCantidad] = useState("30");
  const [createPrecio, setCreatePrecio] = useState("79.00");
  const [createDescripcion, setCreateDescripcion] = useState("");
  const [createThemeId, setCreateThemeId] =
    useState<PlanPastelThemeId>("menta_suave");
  const [createCustomThemeTouched, setCreateCustomThemeTouched] =
    useState(false);
  const [createFieldErrors, setCreateFieldErrors] = useState<
    Record<string, string>
  >({});
  const [createGeneralError, setCreateGeneralError] = useState<string | null>(
    null
  );
  const [creating, setCreating] = useState(false);

  // Estado modal Editar Plan
  const [editingPlan, setEditingPlan] = useState<Plan | null>(null);
  const [editNombre, setEditNombre] = useState("");
  const [editPrecio, setEditPrecio] = useState("0.00");
  const [editDescripcion, setEditDescripcion] = useState("");
  const [editActivo, setEditActivo] = useState(true);
  const [editThemeId, setEditThemeId] =
    useState<PlanPastelThemeId>("blanco_nube");
  const [editFieldErrors, setEditFieldErrors] = useState<
    Record<string, string>
  >({});
  const [editGeneralError, setEditGeneralError] = useState<string | null>(null);
  const [updating, setUpdating] = useState(false);

  // Estado confirmación Archivar y Restaurar rápido
  const [archivingPlan, setArchivingPlan] = useState<Plan | null>(null);
  const [togglingPlanId, setTogglingPlanId] = useState<string | null>(null);
  const [toggleError, setToggleError] = useState<string | null>(null);

  const mutationAbortRef = useRef<AbortController | null>(null);
  const bannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      mutationAbortRef.current?.abort();
      if (bannerTimerRef.current) {
        clearTimeout(bannerTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!openColorPlanId) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenColorPlanId(null);
      }
    };
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-color-popover-root]")) {
        return;
      }
      setOpenColorPlanId(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("mousedown", handlePointerDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("mousedown", handlePointerDown);
    };
  }, [openColorPlanId]);

  const showTransientBanner = useCallback((msg: string) => {
    setFeedbackBanner(msg);
    if (bannerTimerRef.current) {
      clearTimeout(bannerTimerRef.current);
    }
    bannerTimerRef.current = setTimeout(() => {
      setFeedbackBanner(null);
    }, 3500);
  }, []);

  const allPlanes = useMemo(() => planes ?? [], [planes]);

  const counts = useMemo(() => {
    let activos = 0;
    let archivados = 0;
    for (const plan of allPlanes) {
      if (plan.activo) {
        activos += 1;
      } else {
        archivados += 1;
      }
    }
    return {
      activos,
      archivados,
      todos: allPlanes.length,
    };
  }, [allPlanes]);

  const filteredPlanes = useMemo(() => {
    if (activeTab === "activos") {
      return allPlanes.filter((p) => p.activo);
    }
    if (activeTab === "archivados") {
      return allPlanes.filter((p) => !p.activo);
    }
    return allPlanes;
  }, [allPlanes, activeTab]);

  const openCreateDrawer = useCallback(() => {
    setCreateNombre("");
    setCreateCodigo("");
    setCreatePeriodicidad("MENSUAL");
    setCreateUnidad("DIAS");
    setCreateCantidad("30");
    setCreatePrecio("79.00");
    setCreateDescripcion("");
    setCreateThemeId("menta_suave");
    setCreateCustomThemeTouched(false);
    setCreateFieldErrors({});
    setCreateGeneralError(null);
    setCreateOpen(true);
  }, []);

  const handlePeriodicidadChange = (next: PlanPeriodicidad) => {
    setCreatePeriodicidad(next);
    if (next === "PRUEBA") {
      setCreatePrecio("0.00");
      setCreateUnidad("DIAS");
      setCreateCantidad("15");
    } else if (next === "MENSUAL") {
      if (createPrecio === "0.00") {
        setCreatePrecio("79.00");
      }
      setCreateUnidad("DIAS");
      setCreateCantidad("30");
    } else if (next === "ANUAL") {
      if (createPrecio === "0.00") {
        setCreatePrecio("790.00");
      }
      setCreateUnidad("DIAS");
      setCreateCantidad("365");
    }
    if (!createCustomThemeTouched) {
      setCreateThemeId(getDefaultThemeIdForPeriodicidad(next));
    }
  };

  const openEditDrawer = (plan: Plan) => {
    const resolvedTheme = resolvePlanTheme(
      plan.id,
      plan.periodicidad,
      themeOverrides
    );
    setEditingPlan(plan);
    setEditNombre(plan.nombre);
    setEditPrecio(
      plan.periodicidad === "PRUEBA" ? "0.00" : plan.precio.toFixed(2)
    );
    setEditDescripcion(plan.descripcion ?? "");
    setEditActivo(plan.activo);
    setEditThemeId(resolvedTheme.id);
    setEditFieldErrors({});
    setEditGeneralError(null);
  };

  const handleQuickColorSelect = (
    planId: string,
    themeId: PlanPastelThemeId
  ) => {
    savePlanTheme(planId, themeId);
    setOpenColorPlanId(null);
  };

  const handleCreateSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (creating) {
      return;
    }

    const fieldErrs: Record<string, string> = {};
    const cleanNombre = createNombre.trim();
    if (cleanNombre.length < 2 || cleanNombre.length > 100) {
      fieldErrs.nombre = "Ingresa un nombre entre 2 y 100 caracteres.";
    }

    const cantidadNum = Number.parseInt(createCantidad, 10);
    if (
      !Number.isFinite(cantidadNum) ||
      cantidadNum < 1 ||
      cantidadNum > 1200
    ) {
      fieldErrs.cantidad_duracion = "Ingresa una cantidad entre 1 y 1200.";
    }

    const precioNum =
      createPeriodicidad === "PRUEBA" ? 0 : Number(createPrecio);
    if (!Number.isFinite(precioNum) || precioNum < 0) {
      fieldErrs.precio = "Ingresa un monto válido mayor o igual a 0.00.";
    }

    if (Object.keys(fieldErrs).length > 0) {
      setCreateFieldErrors(fieldErrs);
      return;
    }

    mutationAbortRef.current?.abort();
    const controller = new AbortController();
    mutationAbortRef.current = controller;

    setCreating(true);
    setCreateFieldErrors({});
    setCreateGeneralError(null);

    try {
      const created = await createAdminPlan(
        {
          codigo: createCodigo.trim() || undefined,
          nombre: cleanNombre,
          periodicidad: createPeriodicidad,
          unidad_duracion: createUnidad,
          cantidad_duracion: cantidadNum,
          precio: precioNum,
          descripcion: createDescripcion.trim() || undefined,
          activo: true,
        },
        controller.signal
      );

      if (controller.signal.aborted) {
        return;
      }

      savePlanTheme(created.id, createThemeId);
      setCreateOpen(false);
      setActiveTab("activos");
      showTransientBanner(`Plan "${created.nombre}" creado correctamente.`);
      await revalidate();
    } catch (err: unknown) {
      if (controller.signal.aborted || isAbortError(err)) {
        return;
      }
      if (err instanceof ApiClientError) {
        if (Object.keys(err.details).length > 0) {
          setCreateFieldErrors(err.details);
        }
        if (err.status === 409 || err.code === "PLAN_CODE_ALREADY_EXISTS") {
          setCreateFieldErrors((prev) => ({
            ...prev,
            codigo:
              "Ya existe un plan con este código. Ingresa un código distinto.",
          }));
        }
        setCreateGeneralError(err.message);
      } else {
        setCreateGeneralError("No se pudo crear el plan. Inténtalo de nuevo.");
      }
    } finally {
      if (!controller.signal.aborted) {
        setCreating(false);
      }
    }
  };

  const handleEditSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editingPlan || updating) {
      return;
    }

    const fieldErrs: Record<string, string> = {};
    const cleanNombre = editNombre.trim();
    if (cleanNombre.length < 2 || cleanNombre.length > 100) {
      fieldErrs.nombre = "Ingresa un nombre entre 2 y 100 caracteres.";
    }

    const parsedPrecio =
      editingPlan.periodicidad === "PRUEBA" ? 0 : Number(editPrecio);
    if (!Number.isFinite(parsedPrecio) || parsedPrecio < 0) {
      fieldErrs.precio = "Ingresa un monto válido mayor o igual a 0.00.";
    }

    if (Object.keys(fieldErrs).length > 0) {
      setEditFieldErrors(fieldErrs);
      return;
    }

    const roundedPrecio = Math.round(parsedPrecio * 100) / 100;
    const cleanDesc = editDescripcion.trim();
    const prevDesc = (editingPlan.descripcion ?? "").trim();

    const patchPayload: UpdatePlanRequest = {};
    if (cleanNombre !== editingPlan.nombre) {
      patchPayload.nombre = cleanNombre;
    }
    if (
      editingPlan.periodicidad !== "PRUEBA" &&
      Math.abs(roundedPrecio - editingPlan.precio) > 0.001
    ) {
      patchPayload.precio = roundedPrecio;
    }
    if (cleanDesc !== prevDesc) {
      patchPayload.descripcion = cleanDesc;
    }
    if (editActivo !== editingPlan.activo) {
      patchPayload.activo = editActivo;
    }

    // Siempre persiste el color pastel localmente por plan.id
    savePlanTheme(editingPlan.id, editThemeId);

    if (Object.keys(patchPayload).length === 0) {
      setEditingPlan(null);
      showTransientBanner("Personalización de tarjeta guardada.");
      return;
    }

    mutationAbortRef.current?.abort();
    const controller = new AbortController();
    mutationAbortRef.current = controller;

    setUpdating(true);
    setEditFieldErrors({});
    setEditGeneralError(null);

    try {
      const updated = await updateAdminPlan(
        editingPlan.id,
        patchPayload,
        controller.signal
      );

      if (controller.signal.aborted) {
        return;
      }

      setEditingPlan(null);
      showTransientBanner(`Plan "${updated.nombre}" actualizado.`);
      await revalidate();
    } catch (err: unknown) {
      if (controller.signal.aborted || isAbortError(err)) {
        return;
      }
      if (err instanceof ApiClientError) {
        if (Object.keys(err.details).length > 0) {
          setEditFieldErrors(err.details);
        }
        setEditGeneralError(err.message);
      } else {
        setEditGeneralError(
          "No se pudo actualizar el plan. Revisa tu conexión."
        );
      }
    } finally {
      if (!controller.signal.aborted) {
        setUpdating(false);
      }
    }
  };

  const executeToggleActivo = async (plan: Plan, nextActivo: boolean) => {
    if (togglingPlanId) {
      return;
    }

    mutationAbortRef.current?.abort();
    const controller = new AbortController();
    mutationAbortRef.current = controller;

    setTogglingPlanId(plan.id);
    setToggleError(null);

    try {
      await updateAdminPlan(plan.id, { activo: nextActivo }, controller.signal);
      if (controller.signal.aborted) {
        return;
      }
      setArchivingPlan(null);
      showTransientBanner(
        nextActivo
          ? `Plan "${plan.nombre}" restaurado a planes activos.`
          : `Plan "${plan.nombre}" archivado correctamente.`
      );
      await revalidate();
    } catch (err: unknown) {
      if (controller.signal.aborted || isAbortError(err)) {
        return;
      }
      setToggleError(
        err instanceof ApiClientError
          ? err.message
          : "No se pudo cambiar el estado del plan."
      );
    } finally {
      if (!controller.signal.aborted) {
        setTogglingPlanId(null);
      }
    }
  };

  return (
    <div className="space-y-5 lg:space-y-6">
      <Suspense fallback={null}>
        <NewPlanQueryTrigger onOpenCreate={openCreateDrawer} />
      </Suspense>

      {/* Cabecera limpia fiel al boceto móvil */}
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h1 className="text-[28px] font-bold tracking-tight text-[#0F172A] sm:text-3xl">
            Planes
          </h1>
          <button
            type="button"
            onClick={() => {
              void revalidate();
            }}
            disabled={isValidating}
            aria-label="Refrescar planes"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-[#64748B] transition-colors hover:text-[#0F172A] disabled:opacity-60"
          >
            <RefreshCw
              className={`h-4 w-4 ${isValidating ? "animate-spin text-[#1E40AF]" : ""}`}
            />
          </button>
        </div>

        <button
          type="button"
          onClick={openCreateDrawer}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#10B981] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#059669] active:scale-[0.98]"
        >
          <Plus className="h-4 w-4 stroke-[2.5]" />
          <span>Nuevo plan</span>
          <ChevronRight className="h-4 w-4 opacity-90" />
        </button>
      </header>

      {/* Tabs rápidos con contador real */}
      <div
        role="tablist"
        aria-label="Filtrar planes por estado"
        className="flex flex-wrap items-center gap-2"
      >
        {(
          [
            { id: "activos", label: "Activos", count: counts.activos },
            { id: "archivados", label: "Archivados", count: counts.archivados },
            { id: "todos", label: "Todos", count: counts.todos },
          ] as const
        ).map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                selected
                  ? "bg-[#1E40AF] text-white shadow-xs"
                  : "border border-[#E2E8F0] bg-white text-[#475569] hover:text-[#0F172A]"
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`tabular-mono rounded-full px-2 py-0.5 text-[11px] font-bold ${
                  selected
                    ? "bg-white/20 text-white"
                    : "bg-[#F8FAFC] text-[#475569]"
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {feedbackBanner && (
        <output className="flex items-center gap-2.5 rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-3 text-sm font-medium text-[#065F46]">
          <Check className="h-4 w-4 shrink-0 text-[#059669]" />
          <span>{feedbackBanner}</span>
        </output>
      )}

      {(error || toggleError) && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FECDD3] bg-[#FFF1F2] px-4 py-3 text-sm text-[#DC2626]"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{toggleError ?? error?.message}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setToggleError(null);
              void revalidate();
            }}
            className="min-h-[44px] rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] ring-1 ring-[#FECDD3]"
          >
            Reintentar
          </button>
        </div>
      )}

      {/* Listado de tarjetas */}
      {isLoading ? (
        <PlanesSkeleton />
      ) : filteredPlanes.length === 0 ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <p className="text-base font-bold text-[#0F172A]">
            {activeTab === "archivados"
              ? "No hay planes archivados"
              : "Aún no hay planes registrados"}
          </p>
          <p className="mt-1 text-sm text-[#64748B]">
            {activeTab === "archivados"
              ? "Los planes que retires del catálogo activo aparecerán aquí sin afectar complejos históricos."
              : "Crea tus planes de prueba, mensuales o anuales para dar de alta complejos deportivos."}
          </p>
          {activeTab !== "archivados" && (
            <button
              type="button"
              onClick={openCreateDrawer}
              className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#1E40AF] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8]"
            >
              <Plus className="h-4 w-4" />
              <span>Crear primer plan</span>
            </button>
          )}
        </div>
      ) : (
        <section
          aria-label="Catálogo de planes"
          className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
        >
          {filteredPlanes.map((plan) => {
            const theme = resolvePlanTheme(
              plan.id,
              plan.periodicidad,
              themeOverrides
            );
            const colorMenuOpen = openColorPlanId === plan.id;
            const isToggling = togglingPlanId === plan.id;

            return (
              <article
                key={plan.id}
                className="relative flex flex-col justify-between rounded-2xl border p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition-colors sm:p-5"
                style={{
                  backgroundColor: theme.bg,
                  borderColor: theme.border,
                  color: theme.textPrimary,
                }}
              >
                <div>
                  {/* Fila superior: Periodicidad + Acciones rápidas Color / Editar */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <PeriodicidadBadge periodicidad={plan.periodicidad} />
                      {!plan.activo && (
                        <span className="inline-flex items-center rounded-full bg-slate-200/90 px-2.5 py-0.5 text-[11px] font-semibold text-[#334155]">
                          Archivado
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <div className="relative" data-color-popover-root>
                        <button
                          type="button"
                          onClick={() =>
                            setOpenColorPlanId(colorMenuOpen ? null : plan.id)
                          }
                          aria-label={`Cambiar color de tarjeta para ${plan.nombre}`}
                          aria-expanded={colorMenuOpen}
                          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#334155] transition-colors hover:bg-white/75 hover:text-[#0F172A]"
                          title="Personalizar color pastel"
                        >
                          <Palette className="h-4 w-4" />
                        </button>

                        {colorMenuOpen && (
                          <div
                            role="dialog"
                            aria-label="Selector rápido de color pastel"
                            className="absolute top-12 right-0 z-30 w-56 rounded-2xl border border-[#E2E8F0] bg-white p-3 shadow-lg"
                          >
                            <p className="mb-2 text-[11px] font-semibold text-[#475569]">
                              Color de tarjeta
                            </p>
                            <div className="grid grid-cols-5 gap-2">
                              {PLAN_PASTEL_THEMES.map((item) => {
                                const selected = item.id === theme.id;
                                return (
                                  <button
                                    key={item.id}
                                    type="button"
                                    onClick={() =>
                                      handleQuickColorSelect(plan.id, item.id)
                                    }
                                    title={item.name}
                                    aria-label={item.name}
                                    className="flex h-9 w-9 items-center justify-center rounded-full border-2 transition-transform hover:scale-105"
                                    style={{
                                      backgroundColor: item.bg,
                                      borderColor: selected
                                        ? "#1E40AF"
                                        : item.border,
                                    }}
                                  >
                                    {selected && (
                                      <Check className="h-3.5 w-3.5 text-[#0F172A]" />
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => openEditDrawer(plan)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-2.5 text-sm font-semibold text-[#1E40AF] transition-colors hover:bg-white/75"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Editar</span>
                      </button>
                    </div>
                  </div>

                  {/* Cuerpo fiel al boceto: nombre, precio mono grande, duración e ícono limpio */}
                  <div className="mt-2.5 flex items-center justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <h2 className="truncate text-lg font-bold text-[#0F172A]">
                        {plan.nombre}
                      </h2>
                      <p className="tabular-mono mt-0.5 text-[26px] font-bold leading-tight text-[#0F172A]">
                        {formatPlanPrice(plan.precio)}
                      </p>
                      <p className="mt-1 text-sm font-medium text-[#334155]">
                        {formatPlanDuration(
                          plan.cantidad_duracion,
                          plan.unidad_duracion
                        )}
                      </p>
                    </div>

                    <PeriodicidadIcon periodicidad={plan.periodicidad} />
                  </div>

                  {plan.descripcion && (
                    <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-[#334155]">
                      {plan.descripcion}
                    </p>
                  )}
                </div>

                {/* Pie compacto: código técnico + Archivar / Restaurar */}
                <div className="mt-3.5 flex items-center justify-between border-t border-slate-900/8 pt-2.5">
                  <span className="tabular-mono truncate text-[11px] font-medium text-[#334155]">
                    {plan.codigo}
                  </span>

                  {plan.activo ? (
                    <button
                      type="button"
                      onClick={() => setArchivingPlan(plan)}
                      disabled={isToggling}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold text-[#334155] transition-colors hover:bg-white/80 hover:text-[#DC2626] disabled:opacity-60"
                    >
                      <Archive className="h-3.5 w-3.5" />
                      <span>Archivar</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        void executeToggleActivo(plan, true);
                      }}
                      disabled={isToggling}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-white/90 px-3 text-xs font-semibold text-[#059669] ring-1 ring-[#A7F3D0] transition-colors hover:bg-[#ECFDF5] disabled:opacity-60"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>{isToggling ? "Restaurando..." : "Restaurar"}</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* Drawer / Modal: Crear Plan */}
      {createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="drawer-create-plan-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 backdrop-blur-[1px] lg:items-stretch lg:justify-end"
        >
          <div
            className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl lg:h-full lg:max-h-none lg:max-w-md lg:rounded-t-none lg:rounded-l-2xl"
            style={{
              paddingBottom: "env(safe-area-inset-bottom, 0px)",
            }}
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
              <h2
                id="drawer-create-plan-title"
                className="text-lg font-bold text-[#0F172A]"
              >
                Nuevo plan
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Cerrar formulario"
                className="flex h-11 w-11 items-center justify-center rounded-full text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={handleCreateSubmit}
              noValidate
              className="flex-1 space-y-4 overflow-y-auto px-5 py-5"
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

              <div>
                <label
                  htmlFor="create-plan-nombre"
                  className="mb-1.5 block text-xs font-semibold text-[#475569]"
                >
                  Nombre del plan
                </label>
                <input
                  id="create-plan-nombre"
                  type="text"
                  required
                  maxLength={100}
                  value={createNombre}
                  onChange={(e) => setCreateNombre(e.target.value)}
                  placeholder="Ej. Plan Pro Mensual"
                  className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-base text-[#0F172A] focus:border-[#1E40AF] focus:bg-white focus:outline-none"
                />
                {createFieldErrors.nombre && (
                  <p className="mt-1 text-xs font-medium text-[#DC2626]">
                    {createFieldErrors.nombre}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="create-plan-codigo"
                  className="mb-1.5 block text-xs font-semibold text-[#475569]"
                >
                  Código interno{" "}
                  <span className="font-normal text-[#64748B]">(opcional)</span>
                </label>
                <input
                  id="create-plan-codigo"
                  type="text"
                  maxLength={40}
                  value={createCodigo}
                  onChange={(e) =>
                    setCreateCodigo(
                      e.target.value.toUpperCase().replace(/\s+/g, "_")
                    )
                  }
                  placeholder={`Auto: ${deriveCodePreview(createNombre)}`}
                  className="tabular-mono min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-base text-[#0F172A] uppercase focus:border-[#1E40AF] focus:bg-white focus:outline-none"
                />
                {createFieldErrors.codigo && (
                  <p className="mt-1 text-xs font-medium text-[#DC2626]">
                    {createFieldErrors.codigo}
                  </p>
                )}
              </div>

              <div>
                <span className="mb-1.5 block text-xs font-semibold text-[#475569]">
                  Periodicidad
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(["PRUEBA", "MENSUAL", "ANUAL"] as const).map((option) => {
                    const selected = createPeriodicidad === option;
                    return (
                      <button
                        key={option}
                        type="button"
                        onClick={() => handlePeriodicidadChange(option)}
                        className={`min-h-[44px] rounded-xl border text-xs font-bold transition-colors ${
                          selected
                            ? "border-[#1E40AF] bg-[#1E40AF] text-white"
                            : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:bg-white"
                        }`}
                      >
                        {option}
                      </button>
                    );
                  })}
                </div>
                {createFieldErrors.periodicidad && (
                  <p className="mt-1 text-xs font-medium text-[#DC2626]">
                    {createFieldErrors.periodicidad}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="create-plan-cantidad"
                    className="mb-1.5 block text-xs font-semibold text-[#475569]"
                  >
                    Duración
                  </label>
                  <input
                    id="create-plan-cantidad"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={1200}
                    required
                    value={createCantidad}
                    onChange={(e) => setCreateCantidad(e.target.value)}
                    className="tabular-mono min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-base text-[#0F172A] focus:border-[#1E40AF] focus:bg-white focus:outline-none"
                  />
                  {createFieldErrors.cantidad_duracion && (
                    <p className="mt-1 text-xs font-medium text-[#DC2626]">
                      {createFieldErrors.cantidad_duracion}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="create-plan-unidad"
                    className="mb-1.5 block text-xs font-semibold text-[#475569]"
                  >
                    Unidad
                  </label>
                  <select
                    id="create-plan-unidad"
                    value={createUnidad}
                    onChange={(e) =>
                      setCreateUnidad(e.target.value as PlanUnidadDuracion)
                    }
                    className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-base text-[#0F172A] focus:border-[#1E40AF] focus:bg-white focus:outline-none"
                  >
                    <option value="DIAS">Días</option>
                    <option value="MESES">Meses</option>
                  </select>
                  {createFieldErrors.unidad_duracion && (
                    <p className="mt-1 text-xs font-medium text-[#DC2626]">
                      {createFieldErrors.unidad_duracion}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label
                  htmlFor="create-plan-precio"
                  className="mb-1.5 block text-xs font-semibold text-[#475569]"
                >
                  Precio en Soles (S/)
                </label>
                <input
                  id="create-plan-precio"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min={0}
                  disabled={createPeriodicidad === "PRUEBA"}
                  value={
                    createPeriodicidad === "PRUEBA" ? "0.00" : createPrecio
                  }
                  onChange={(e) => setCreatePrecio(e.target.value)}
                  className="tabular-mono min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-base text-[#0F172A] focus:border-[#1E40AF] focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-[#64748B]"
                />
                {createPeriodicidad === "PRUEBA" && (
                  <p className="mt-1 text-[11px] text-[#64748B]">
                    Los planes de prueba tienen costo S/ 0.00 por regla de
                    negocio.
                  </p>
                )}
                {createFieldErrors.precio && (
                  <p className="mt-1 text-xs font-medium text-[#DC2626]">
                    {createFieldErrors.precio}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="create-plan-desc"
                  className="mb-1.5 block text-xs font-semibold text-[#475569]"
                >
                  Descripción breve{" "}
                  <span className="font-normal text-[#64748B]">(opcional)</span>
                </label>
                <textarea
                  id="create-plan-desc"
                  rows={2}
                  maxLength={1000}
                  value={createDescripcion}
                  onChange={(e) => setCreateDescripcion(e.target.value)}
                  placeholder="Incluye agenda digital, validación QR y reportes..."
                  className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-base text-[#0F172A] focus:border-[#1E40AF] focus:bg-white focus:outline-none"
                />
                {createFieldErrors.descripcion && (
                  <p className="mt-1 text-xs font-medium text-[#DC2626]">
                    {createFieldErrors.descripcion}
                  </p>
                )}
              </div>

              <PastelSwatchesField
                value={createThemeId}
                onChange={(id) => {
                  setCreateThemeId(id);
                  setCreateCustomThemeTouched(true);
                }}
              />

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  disabled={creating}
                  className="min-h-[48px] flex-1 rounded-xl border border-[#E2E8F0] bg-white px-4 text-sm font-semibold text-[#475569] hover:bg-[#F8FAFC]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="min-h-[48px] flex-1 rounded-xl bg-[#1E40AF] px-4 text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-65"
                >
                  {creating ? "Guardando..." : "Crear plan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Drawer / Modal: Editar Plan */}
      {editingPlan && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="drawer-edit-plan-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 backdrop-blur-[1px] lg:items-stretch lg:justify-end"
        >
          <div
            className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl lg:h-full lg:max-h-none lg:max-w-md lg:rounded-t-none lg:rounded-l-2xl"
            style={{
              paddingBottom: "env(safe-area-inset-bottom, 0px)",
            }}
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
              <div>
                <h2
                  id="drawer-edit-plan-title"
                  className="text-lg font-bold text-[#0F172A]"
                >
                  Editar plan
                </h2>
                <p className="tabular-mono text-xs text-[#64748B]">
                  {editingPlan.codigo} · {editingPlan.periodicidad}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingPlan(null)}
                aria-label="Cerrar edición"
                className="flex h-11 w-11 items-center justify-center rounded-full text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={handleEditSubmit}
              noValidate
              className="flex-1 space-y-4 overflow-y-auto px-5 py-5"
            >
              {editGeneralError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] p-3 text-xs font-medium text-[#DC2626]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{editGeneralError}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="edit-plan-nombre"
                  className="mb-1.5 block text-xs font-semibold text-[#475569]"
                >
                  Nombre del plan
                </label>
                <input
                  id="edit-plan-nombre"
                  type="text"
                  required
                  maxLength={100}
                  value={editNombre}
                  onChange={(e) => setEditNombre(e.target.value)}
                  className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-base text-[#0F172A] focus:border-[#1E40AF] focus:bg-white focus:outline-none"
                />
                {editFieldErrors.nombre && (
                  <p className="mt-1 text-xs font-medium text-[#DC2626]">
                    {editFieldErrors.nombre}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="edit-plan-precio"
                  className="mb-1.5 block text-xs font-semibold text-[#475569]"
                >
                  Precio en Soles (S/)
                </label>
                <input
                  id="edit-plan-precio"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min={0}
                  disabled={editingPlan.periodicidad === "PRUEBA"}
                  value={
                    editingPlan.periodicidad === "PRUEBA" ? "0.00" : editPrecio
                  }
                  onChange={(e) => setEditPrecio(e.target.value)}
                  className="tabular-mono min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-base text-[#0F172A] focus:border-[#1E40AF] focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-[#64748B]"
                />
                {editingPlan.periodicidad === "PRUEBA" && (
                  <p className="mt-1 text-[11px] text-[#64748B]">
                    Bloqueado en S/ 0.00 por tratarse de un plan de prueba.
                  </p>
                )}
                {editFieldErrors.precio && (
                  <p className="mt-1 text-xs font-medium text-[#DC2626]">
                    {editFieldErrors.precio}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="edit-plan-desc"
                  className="mb-1.5 block text-xs font-semibold text-[#475569]"
                >
                  Descripción
                </label>
                <textarea
                  id="edit-plan-desc"
                  rows={2}
                  maxLength={1000}
                  value={editDescripcion}
                  onChange={(e) => setEditDescripcion(e.target.value)}
                  placeholder="Descripción comercial opcional"
                  className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-base text-[#0F172A] focus:border-[#1E40AF] focus:bg-white focus:outline-none"
                />
                {editFieldErrors.descripcion && (
                  <p className="mt-1 text-xs font-medium text-[#DC2626]">
                    {editFieldErrors.descripcion}
                  </p>
                )}
              </div>

              <div>
                <span className="mb-1.5 block text-xs font-semibold text-[#475569]">
                  Estado en catálogo
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setEditActivo(true)}
                    className={`min-h-[44px] rounded-xl border text-xs font-semibold transition-colors ${
                      editActivo
                        ? "border-[#10B981] bg-[#ECFDF5] text-[#065F46]"
                        : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]"
                    }`}
                  >
                    Activo
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditActivo(false)}
                    className={`min-h-[44px] rounded-xl border text-xs font-semibold transition-colors ${
                      !editActivo
                        ? "border-[#D97706] bg-[#FFFBEB] text-[#92400E]"
                        : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]"
                    }`}
                  >
                    Archivado
                  </button>
                </div>
              </div>

              <PastelSwatchesField
                value={editThemeId}
                onChange={setEditThemeId}
              />

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingPlan(null)}
                  disabled={updating}
                  className="min-h-[48px] flex-1 rounded-xl border border-[#E2E8F0] bg-white px-4 text-sm font-semibold text-[#475569] hover:bg-[#F8FAFC]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={updating}
                  className="min-h-[48px] flex-1 rounded-xl bg-[#1E40AF] px-4 text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-65"
                >
                  {updating ? "Guardando..." : "Guardar cambios"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de confirmación: Archivar / retirar de activos */}
      {archivingPlan && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-archive-plan-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 px-4 backdrop-blur-[1px]"
        >
          <div className="w-full max-w-sm rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xl">
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FFFBEB] text-[#D97706]">
              <Archive className="h-5 w-5" />
            </div>
            <h3
              id="modal-archive-plan-title"
              className="text-lg font-bold text-[#0F172A]"
            >
              ¿Archivar {archivingPlan.nombre}?
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#475569]">
              El plan saldrá de la lista de planes activos para nuevas altas y
              renovaciones, manteniendo intacto el historial comercial de los
              complejos que ya lo usaron. Podrás restaurarlo en cualquier
              momento.
            </p>

            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => setArchivingPlan(null)}
                disabled={togglingPlanId === archivingPlan.id}
                className="min-h-[46px] flex-1 rounded-xl border border-[#E2E8F0] bg-white px-4 text-sm font-semibold text-[#475569] hover:bg-[#F8FAFC]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  void executeToggleActivo(archivingPlan, false);
                }}
                disabled={togglingPlanId === archivingPlan.id}
                className="min-h-[46px] flex-1 rounded-xl bg-[#DC2626] px-4 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-65"
              >
                {togglingPlanId === archivingPlan.id
                  ? "Archivando..."
                  : "Sí, archivar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
