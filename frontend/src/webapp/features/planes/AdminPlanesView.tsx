"use client";

import { AlertCircle, Check, ChevronRight, Plus, RefreshCw } from "lucide-react";
import { NuevoQueryTrigger } from "../admin/NuevoQueryTrigger";
import { useTransientBanner } from "@/webapp/hooks/useTransientBanner";
import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { ADMIN_CACHE_KEYS, listAdminPlanes } from "@/webapp/api/admin";
import { useSwrResource } from "@/webapp/api/useSwrResource";
import {
  getServerPlanThemesSnapshot,
  type PlanPastelThemeId,
  readStoredPlanThemes,
  savePlanTheme,
  subscribePlanThemes,
} from "@/webapp/features/planes/planThemeStorage";
import type { FilterTab } from "./components/planHelpers";
import { PlanesListado } from "./components/PlanesListado";
import { PlanCrearDrawer } from "./components/PlanCrearDrawer";
import { PlanEditarDrawer } from "./components/PlanEditarDrawer";
import { PlanArchivarModal } from "./components/PlanArchivarModal";
import { usePlanCrear } from "./components/usePlanCrear";
import { usePlanEditar } from "./components/usePlanEditar";
import { usePlanEstado } from "./components/usePlanEstado";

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
  const { feedbackBanner, showTransientBanner } = useTransientBanner(3500);

  const mutationAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const abortMutation = () => mutationAbortRef.current?.abort();
    return abortMutation;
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
  const { createOpen, openCreateDrawer, crearPlan } = usePlanCrear({
    mutationAbortRef,
    setActiveTab,
    showTransientBanner,
    revalidate,
  });
  const { editingPlan, openEditDrawer, editarPlan } = usePlanEditar({
    themeOverrides,
    showTransientBanner,
    mutationAbortRef,
    revalidate,
  });
  const {
    archivingPlan,
    setArchivingPlan,
    togglingPlanId,
    toggleError,
    setToggleError,
    executeToggleActivo,
  } = usePlanEstado({
    mutationAbortRef,
    showTransientBanner,
    revalidate,
  });
  const handleQuickColorSelect = (
    planId: string,
    themeId: PlanPastelThemeId
  ) => {
    savePlanTheme(planId, themeId);
    setOpenColorPlanId(null);
  };

  return (
    <div className="space-y-5 lg:space-y-6">
      <Suspense fallback={null}>
        <NuevoQueryTrigger path="/admin/planes" onOpenCreate={openCreateDrawer} />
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

      <PlanesListado
        isLoading={isLoading}
        filteredPlanes={filteredPlanes}
        activeTab={activeTab}
        openCreateDrawer={openCreateDrawer}
        themeOverrides={themeOverrides}
        openColorPlanId={openColorPlanId}
        togglingPlanId={togglingPlanId}
        setOpenColorPlanId={setOpenColorPlanId}
        handleQuickColorSelect={handleQuickColorSelect}
        openEditDrawer={openEditDrawer}
        setArchivingPlan={setArchivingPlan}
        executeToggleActivo={executeToggleActivo}
      />
      {createOpen && (
        <PlanCrearDrawer {...crearPlan} />
      )}
      {editingPlan && (
        <PlanEditarDrawer {...editarPlan} editingPlan={editingPlan} />
      )}
      {archivingPlan && (
        <PlanArchivarModal
          archivingPlan={archivingPlan}
          setArchivingPlan={setArchivingPlan}
          togglingPlanId={togglingPlanId}
          executeToggleActivo={executeToggleActivo}
        />
      )}
    </div>
  );
}
