import { useState, type RefObject } from "react";
import { updateAdminPlan } from "@/webapp/api/admin";
import { ApiClientError, isAbortError } from "@/webapp/types/api";
import type { Plan } from "@/webapp/types/admin";
import { useSubmitLock } from "@/webapp/hooks/useSubmitLock";

interface PlanEstadoOptions {
  mutationAbortRef: RefObject<AbortController | null>;
  showTransientBanner: (msg: string) => void;
  revalidate: () => Promise<void>;
}

export function usePlanEstado({
  mutationAbortRef,
  showTransientBanner,
  revalidate,
}: PlanEstadoOptions) {
  const acquireSubmit = useSubmitLock();
  const [archivingPlan, setArchivingPlan] = useState<Plan | null>(null);
  const [togglingPlanId, setTogglingPlanId] = useState<string | null>(null);
  const [toggleError, setToggleError] = useState<string | null>(null);
  const executeToggleActivo = async (plan: Plan, nextActivo: boolean) => {
    if (togglingPlanId) {
      return;
    }

    const releaseSubmit = acquireSubmit();
    if (!releaseSubmit) {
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
      releaseSubmit();
      if (!controller.signal.aborted) {
        setTogglingPlanId(null);
      }
    }
  };

  return {
    archivingPlan,
    setArchivingPlan,
    togglingPlanId,
    toggleError,
    setToggleError,
    executeToggleActivo,
  };
}
